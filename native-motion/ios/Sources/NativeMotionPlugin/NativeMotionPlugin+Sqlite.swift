import Foundation
import Capacitor
import SQLite3

private enum NativeSqliteError: Error {
    case openFailed(String)
    case queryFailed(String)

    var message: String {
        switch self {
        case .openFailed(let m): return m
        case .queryFailed(let m): return m
        }
    }
}

private struct NativeQueryResult {
    let columns: [String]
    let rows: [[Any]]
}

// MARK: - Group 5 (#2): Native iOS libsqlite3 Engine (Zero WASM RAM, C-speed)

extension NativeMotionPlugin {

    private static let sqliteMaxRowsPerQuery = 2000
    private static let sqliteMaxPreviewTables = 24
    private static let sqliteMaxPreviewRows = 200
    private static let sqliteMaxExportBytes = 24 * 1024 * 1024

    private func sqliteColumnValue(_ stmt: OpaquePointer, index: Int32) -> Any {
        let colType = sqlite3_column_type(stmt, index)
        switch colType {
        case SQLITE_INTEGER:
            return NSNumber(value: sqlite3_column_int64(stmt, index))
        case SQLITE_FLOAT:
            let d = sqlite3_column_double(stmt, index)
            if d.isNaN || d.isInfinite {
                return String(d)
            }
            return NSNumber(value: d)
        case SQLITE_TEXT:
            if let cText = sqlite3_column_text(stmt, index) {
                return String(cString: cText)
            }
            return ""
        case SQLITE_BLOB:
            let len = sqlite3_column_bytes(stmt, index)
            return "<BLOB \(len)B>"
        default:
            return NSNull()
        }
    }

    private func executeNativeSqlScript(
        db: OpaquePointer,
        sql: String,
        maxRows: Int
    ) throws -> [NativeQueryResult] {
        var results: [NativeQueryResult] = []
        let trimmed = sql.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return results }

        try trimmed.withCString { basePtr in
            var cursor: UnsafePointer<CChar>? = basePtr
            while let ptr = cursor, ptr.pointee != 0 {
                var stmt: OpaquePointer? = nil
                var tail: UnsafePointer<CChar>? = nil
                let rc = sqlite3_prepare_v2(db, ptr, -1, &stmt, &tail)
                if rc != SQLITE_OK {
                    let msg = sqlite3_errmsg(db).map { String(cString: $0) } ?? "SQLite syntax error"
                    if let s = stmt { sqlite3_finalize(s) }
                    throw NativeSqliteError.queryFailed(msg)
                }

                if let activeStmt = stmt {
                    let colCount = Int(sqlite3_column_count(activeStmt))
                    var columns: [String] = []
                    if colCount > 0 {
                        columns.reserveCapacity(colCount)
                        for i in 0..<colCount {
                            if let cName = sqlite3_column_name(activeStmt, Int32(i)) {
                                columns.append(String(cString: cName))
                            } else {
                                columns.append("col_\(i + 1)")
                            }
                        }
                    }

                    var rows: [[Any]] = []
                    var stepRc = sqlite3_step(activeStmt)
                    while stepRc == SQLITE_ROW {
                        if colCount > 0 && rows.count < maxRows {
                            var row: [Any] = []
                            row.reserveCapacity(colCount)
                            for i in 0..<colCount {
                                row.append(sqliteColumnValue(activeStmt, index: Int32(i)))
                            }
                            rows.append(row)
                        }
                        stepRc = sqlite3_step(activeStmt)
                    }

                    if stepRc != SQLITE_DONE {
                        let msg = sqlite3_errmsg(db).map { String(cString: $0) } ?? "SQLite execution error"
                        sqlite3_finalize(activeStmt)
                        throw NativeSqliteError.queryFailed(msg)
                    }

                    sqlite3_finalize(activeStmt)

                    if colCount > 0 {
                        results.append(NativeQueryResult(columns: columns, rows: rows))
                    }
                }

                if tail == nil || tail == ptr {
                    break
                }
                cursor = tail
            }
        }

        return results
    }

    private func inspectNativeSqliteSchema(db: OpaquePointer) -> (schema: [[String: Any]], tablePreviews: [String: [String: Any]]) {
        var schema: [[String: Any]] = []
        var tablePreviews: [String: [String: Any]] = [:]

        // Collect triggers grouped by table
        var triggersByTable: [String: [String]] = [:]
        if let trigRes = try? executeNativeSqlScript(
            db: db,
            sql: "SELECT tbl_name, name FROM sqlite_master WHERE type = 'trigger' AND name NOT LIKE 'sqlite_%' ORDER BY tbl_name, name;",
            maxRows: 500
        ), let first = trigRes.first {
            for row in first.rows {
                guard row.count >= 2,
                      let tbl = row[0] as? String,
                      let trigName = row[1] as? String,
                      !tbl.isEmpty, !trigName.isEmpty else { continue }
                triggersByTable[tbl, default: []].append(trigName)
            }
        }

        guard let masterRes = try? executeNativeSqlScript(
            db: db,
            sql: "SELECT name, type FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY type ASC, name ASC;",
            maxRows: 200
        ), let master = masterRes.first else {
            return (schema, tablePreviews)
        }

        for row in master.rows {
            guard row.count >= 2,
                  let name = row[0] as? String,
                  let rawType = row[1] as? String,
                  !name.isEmpty else { continue }
            let kind = rawType == "view" ? "view" : "table"
            let escaped = name.replacingOccurrences(of: "\"", with: "\"\"")

            // Columns via PRAGMA table_info
            var columns: [[String: Any]] = []
            if let colRes = try? executeNativeSqlScript(
                db: db,
                sql: "PRAGMA table_info(\"\(escaped)\");",
                maxRows: 256
            ), let first = colRes.first {
                for c in first.rows where c.count >= 6 {
                    let colName = (c[1] as? String) ?? ""
                    let colType = ((c[2] as? String) ?? "").isEmpty ? "ANY" : ((c[2] as? String) ?? "ANY")
                    let notnull = ((c[3] as? NSNumber)?.intValue ?? 0) != 0
                    let pk = ((c[5] as? NSNumber)?.intValue ?? 0) > 0
                    columns.append([
                        "name": colName,
                        "type": colType,
                        "pk": pk,
                        "notnull": notnull
                    ])
                }
            }

            // Foreign keys via PRAGMA foreign_key_list
            var foreignKeys: [[String: Any]] = []
            if kind == "table",
               let fkRes = try? executeNativeSqlScript(
                db: db,
                sql: "PRAGMA foreign_key_list(\"\(escaped)\");",
                maxRows: 128
               ), let first = fkRes.first {
                for fk in first.rows where fk.count >= 5 {
                    foreignKeys.append([
                        "table": (fk[2] as? String) ?? "",
                        "from": (fk[3] as? String) ?? "",
                        "to": (fk[4] as? String) ?? ""
                    ])
                }
            }

            // Row count
            var rowCount: Int64 = 0
            if let cntRes = try? executeNativeSqlScript(
                db: db,
                sql: "SELECT COUNT(*) FROM \"\(escaped)\";",
                maxRows: 1
            ), let val = cntRes.first?.rows.first?.first as? NSNumber {
                rowCount = val.int64Value
            }

            // Row preview (up to 200 rows for first 24 tables/views)
            if schema.count < Self.sqliteMaxPreviewTables {
                if let prevRes = try? executeNativeSqlScript(
                    db: db,
                    sql: "SELECT * FROM \"\(escaped)\" LIMIT \(Self.sqliteMaxPreviewRows);",
                    maxRows: Self.sqliteMaxPreviewRows
                ), let first = prevRes.first {
                    tablePreviews[name] = [
                        "title": name,
                        "columns": first.columns,
                        "rows": first.rows
                    ]
                } else {
                    let colNames = columns.compactMap { $0["name"] as? String }
                    tablePreviews[name] = [
                        "title": name,
                        "columns": colNames,
                        "rows": []
                    ]
                }
            }

            var tableDict: [String: Any] = [
                "name": name,
                "kind": kind,
                "rowCount": NSNumber(value: rowCount),
                "columns": columns,
                "foreignKeys": foreignKeys
            ]
            if let trigs = triggersByTable[name], !trigs.isEmpty {
                tableDict["triggers"] = trigs
            }
            schema.append(tableDict)
        }

        return (schema, tablePreviews)
    }

    @objc func runNativeSqlite(_ call: CAPPluginCall) {
        let mainSql = call.getString("sql") ?? ""
        let setupSqls = (call.getArray("setupSqls") as? [String]) ?? []
        let dbBase64 = call.getString("dbBase64")
        let shouldExport = call.getBool("exportDb") ?? true

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            let startTime = CFAbsoluteTimeGetCurrent()

            let tempUrl = FileManager.default.temporaryDirectory
                .appendingPathComponent("cwy_sql_\(UUID().uuidString).sqlite")
            defer {
                try? FileManager.default.removeItem(at: tempUrl)
                try? FileManager.default.removeItem(atPath: tempUrl.path + "-wal")
                try? FileManager.default.removeItem(atPath: tempUrl.path + "-shm")
            }

            if let rawB64 = dbBase64, !rawB64.isEmpty {
                guard let binary = Data(base64Encoded: rawB64, options: .ignoreUnknownCharacters) else {
                    call.reject("Invalid SQLite base64 payload")
                    return
                }
                do {
                    try binary.write(to: tempUrl, options: .atomic)
                } catch {
                    call.reject("Failed to stage SQLite file: \(error.localizedDescription)")
                    return
                }
            }

            var db: OpaquePointer? = nil
            let openRc = sqlite3_open_v2(
                tempUrl.path,
                &db,
                SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE,
                nil
            )
            guard openRc == SQLITE_OK, let activeDb = db else {
                let errMsg = db.flatMap { sqlite3_errmsg($0) }.map { String(cString: $0) } ?? "Failed to open SQLite database"
                if let d = db { sqlite3_close(d) }
                call.reject(errMsg)
                return
            }

            var queryTables: [[String: Any]] = []
            var rowsModified: Int32 = 0
            var errorMessage: String? = nil

            do {
                _ = try self.executeNativeSqlScript(db: activeDb, sql: "PRAGMA foreign_keys = ON;", maxRows: 1)

                for setup in setupSqls {
                    if !setup.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        _ = try self.executeNativeSqlScript(db: activeDb, sql: setup, maxRows: 1)
                    }
                }

                let changesBefore = sqlite3_total_changes(activeDb)
                if !mainSql.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    let results = try self.executeNativeSqlScript(
                        db: activeDb,
                        sql: mainSql,
                        maxRows: Self.sqliteMaxRowsPerQuery
                    )
                    for (idx, res) in results.enumerated() {
                        let title = results.count > 1 ? "Kết quả #\(idx + 1)" : "Kết quả truy vấn"
                        queryTables.append([
                            "title": title,
                            "columns": res.columns,
                            "rows": res.rows
                        ])
                    }
                }
                let changesAfter = sqlite3_total_changes(activeDb)
                rowsModified = max(0, changesAfter - changesBefore)
            } catch let sqlErr as NativeSqliteError {
                errorMessage = sqlErr.message
            } catch {
                errorMessage = error.localizedDescription
            }

            // Always introspect schema & table previews (even on query error so SQL Studio Diagram/Tables stay live)
            let (schema, tablePreviews) = self.inspectNativeSqliteSchema(db: activeDb)
            sqlite3_close(activeDb)

            var exportedBase64: String? = nil
            if shouldExport,
               let attrs = try? FileManager.default.attributesOfItem(atPath: tempUrl.path),
               let fileSize = attrs[.size] as? Int,
               fileSize > 0 && fileSize <= Self.sqliteMaxExportBytes,
               let bytes = try? Data(contentsOf: tempUrl) {
                exportedBase64 = bytes.base64EncodedString()
            }

            let execMs = max(1, Int(round((CFAbsoluteTimeGetCurrent() - startTime) * 1000.0)))
            var payload: [String: Any] = [
                "ok": errorMessage == nil,
                "tables": queryTables,
                "schema": schema,
                "tablePreviews": tablePreviews,
                "rowsModified": NSNumber(value: rowsModified),
                "execMs": NSNumber(value: execMs)
            ]
            if let err = errorMessage {
                payload["errorMessage"] = err
            }
            if let b64 = exportedBase64 {
                payload["dbBase64"] = b64
            }

            call.resolve(payload)
        }
    }
}
