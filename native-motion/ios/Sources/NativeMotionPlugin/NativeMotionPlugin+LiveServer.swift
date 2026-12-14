import Foundation
import Network
import Capacitor

// MARK: - Lightweight Local Loopback HTTP Server (Network.framework — Zero External Dependencies)

internal final class LocalLoopbackWebServer {
    private let queue = DispatchQueue(label: "com.localcode.ide.liveserver", qos: .userInitiated)
    private let lock = NSLock()
    private var listener: NWListener?
    private var filesByPath: [String: (data: Data, mime: String)] = [:]
    private(set) var port: UInt16 = 0

    func updateFiles(_ items: [[String: Any]]) {
        var nextMap: [String: (data: Data, mime: String)] = [:]
        for item in items {
            guard let rawPath = item["path"] as? String else { continue }
            let cleanPath = rawPath
                .replacingOccurrences(of: "\\", with: "/")
                .trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
            guard !cleanPath.isEmpty else { continue }
            let content = (item["content"] as? String) ?? ""

            let data: Data
            if content.hasPrefix("data:"), let commaIdx = content.firstIndex(of: ",") {
                let b64 = String(content[content.index(after: commaIdx)...])
                data = Data(base64Encoded: b64) ?? Data(content.utf8)
            } else {
                data = Data(content.utf8)
            }

            let ext = (cleanPath as NSString).pathExtension.lowercased()
            nextMap[cleanPath.lowercased()] = (data: data, mime: Self.mimeType(for: ext))
        }

        lock.lock()
        self.filesByPath = nextMap
        lock.unlock()
    }

    func start(completion: @escaping (Result<UInt16, Error>) -> Void) {
        if let existing = listener, port > 0, existing.state == .ready {
            completion(.success(port))
            return
        }

        stop()

        do {
            let params = NWParameters.tcp
            params.allowLocalEndpointReuse = true
            params.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: .any)

            let nwListener = try NWListener(using: params)
            var didResolve = false

            nwListener.stateUpdateHandler = { [weak self] state in
                guard let self = self else { return }
                switch state {
                case .ready:
                    let boundPort = nwListener.port?.rawValue ?? 0
                    self.port = boundPort
                    if !didResolve {
                        didResolve = true
                        completion(.success(boundPort))
                    }
                case .failed(let err):
                    if !didResolve {
                        didResolve = true
                        completion(.failure(err))
                    }
                    self.stop()
                default:
                    break
                }
            }

            nwListener.newConnectionHandler = { [weak self] conn in
                self?.handleConnection(conn)
            }

            self.listener = nwListener
            nwListener.start(queue: queue)
        } catch {
            completion(.failure(error))
        }
    }

    func stop() {
        listener?.cancel()
        listener = nil
        port = 0
    }

    private func handleConnection(_ connection: NWConnection) {
        connection.start(queue: queue)
        connection.receive(minimumIncompleteLength: 1, maximumLength: 16384) { [weak self] data, _, _, _ in
            guard let self = self, let data = data, let requestText = String(data: data, encoding: .utf8) else {
                connection.cancel()
                return
            }

            let firstLine = requestText.split(separator: "\r\n", maxSplits: 1, omittingEmptySubsequences: false).first ?? ""
            let parts = firstLine.split(separator: " ")
            let rawTarget = parts.count >= 2 ? String(parts[1]) : "/"

            // Strip query/hash & percent-decode
            let withoutQuery = rawTarget.split(separator: "?", maxSplits: 1).first.map(String.init) ?? "/"
            let decoded = withoutQuery.removingPercentEncoding ?? withoutQuery
            var relPath = decoded.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
            if relPath.isEmpty {
                relPath = "index.html"
            }

            self.lock.lock()
            var entry = self.filesByPath[relPath.lowercased()]
            if entry == nil && !relPath.contains(".") {
                entry = self.filesByPath["\(relPath.lowercased())/index.html"]
            }
            if entry == nil && relPath.lowercased() == "index.html" {
                // Fallback to any .html file in workspace root
                if let firstHtml = self.filesByPath.first(where: { $0.key.hasSuffix(".html") }) {
                    entry = firstHtml.value
                }
            }
            self.lock.unlock()

            let responseData: Data
            if let found = entry {
                let header = [
                    "HTTP/1.1 200 OK",
                    "Content-Type: \(found.mime)",
                    "Content-Length: \(found.data.count)",
                    "Cache-Control: no-store, no-cache, must-revalidate",
                    "Access-Control-Allow-Origin: *",
                    "Connection: close",
                    "",
                    ""
                ].joined(separator: "\r\n")
                var full = Data(header.utf8)
                full.append(found.data)
                responseData = full
            } else {
                let notFoundBody = Data("404 Not Found: \(relPath)".utf8)
                let header = [
                    "HTTP/1.1 404 Not Found",
                    "Content-Type: text/plain; charset=utf-8",
                    "Content-Length: \(notFoundBody.count)",
                    "Connection: close",
                    "",
                    ""
                ].joined(separator: "\r\n")
                var full = Data(header.utf8)
                full.append(notFoundBody)
                responseData = full
            }

            connection.send(content: responseData, completion: .contentProcessed { _ in
                connection.cancel()
            })
        }
    }

    private static func mimeType(for ext: String) -> String {
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "js", "mjs", "cjs": return "application/javascript; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "otf": return "font/otf"
        case "md", "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}

// MARK: - Group 2 (#8): Local Live HTTP Server Capacitor Methods

extension NativeMotionPlugin {

    internal func stopLocalWebServerInternal() {
        if let server = localWebServer as? LocalLoopbackWebServer {
            server.stop()
        }
        localWebServer = nil
    }

    @objc func startLocalWebServer(_ call: CAPPluginCall) {
        let incomingFiles = call.getArray("files") as? [[String: Any]] ?? []
        let entryPath = (call.getString("entryPath") ?? "index.html")
            .replacingOccurrences(of: "\\", with: "/")
            .trimmingCharacters(in: CharacterSet(charactersIn: "/ "))

        let server: LocalLoopbackWebServer
        if let existing = localWebServer as? LocalLoopbackWebServer {
            server = existing
        } else {
            let created = LocalLoopbackWebServer()
            localWebServer = created
            server = created
        }

        server.updateFiles(incomingFiles)
        server.start { result in
            switch result {
            case .success(let port):
                let target = entryPath.isEmpty ? "index.html" : entryPath
                call.resolve([
                    "running": true,
                    "port": Int(port),
                    "url": "http://127.0.0.1:\(port)/\(target)"
                ])
            case .failure(let err):
                call.reject("Local Live Server failed: \(err.localizedDescription)")
            }
        }
    }

    @objc func updateLocalWebServerFiles(_ call: CAPPluginCall) {
        let incomingFiles = call.getArray("files") as? [[String: Any]] ?? []
        guard let server = localWebServer as? LocalLoopbackWebServer else {
            call.resolve(["updated": false])
            return
        }
        server.updateFiles(incomingFiles)
        call.resolve(["updated": true, "port": Int(server.port)])
    }

    @objc func stopLocalWebServer(_ call: CAPPluginCall) {
        stopLocalWebServerInternal()
        call.resolve(["stopped": true])
    }
}
