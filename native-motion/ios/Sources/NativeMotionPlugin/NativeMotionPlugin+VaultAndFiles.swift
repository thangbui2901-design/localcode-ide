import Foundation
import UIKit
import Security
import Capacitor
#if canImport(UniformTypeIdentifiers)
import UniformTypeIdentifiers
#endif

// MARK: - Folder Picker Delegate Coordinator

internal final class WorkspaceFolderPickerCoordinator: NSObject, UIDocumentPickerDelegate {
    private let onComplete: (URL?) -> Void

    init(onComplete: @escaping (URL?) -> Void) {
        self.onComplete = onComplete
        super.init()
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        onComplete(urls.first)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        onComplete(nil)
    }
}

// MARK: - Group 1 (#1 & #2): Apple Keychain Vault + Real Files / iCloud Drive Bookmark Sync

extension NativeMotionPlugin {

    private static let keychainService = "com.localcode.ide.secure.vault"
    private static let folderBookmarkDefaultsKey = "com.localcode.ide.linked_folder_bookmark_v1"
    private static let folderNameDefaultsKey = "com.localcode.ide.linked_folder_name_v1"

    // MARK: 1. Apple Keychain Secure Vault (Gemini API Key, GitHub PAT)

    @objc func keychainSet(_ call: CAPPluginCall) {
        guard let key = call.getString("key")?.trimmingCharacters(in: .whitespacesAndNewlines), !key.isEmpty else {
            call.reject("Missing key")
            return
        }
        let value = call.getString("value") ?? ""
        guard let data = value.data(using: .utf8) else {
            call.reject("Invalid UTF-8 value")
            return
        }

        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: Self.keychainService,
            kSecAttrAccount as String: key
        ]

        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlock
        ]

        var status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            var addQuery = query
            addQuery[kSecValueData as String] = data
            addQuery[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            status = SecItemAdd(addQuery as CFDictionary, nil)
        }

        if status == errSecSuccess {
            call.resolve(["saved": true])
        } else {
            call.reject("Keychain save failed (OSStatus \(status))")
        }
    }

    @objc func keychainGet(_ call: CAPPluginCall) {
        guard let key = call.getString("key")?.trimmingCharacters(in: .whitespacesAndNewlines), !key.isEmpty else {
            call.resolve(["value": NSNull()])
            return
        }

        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: Self.keychainService,
            kSecAttrAccount as String: key,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]

        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        if status == errSecSuccess, let data = item as? Data, let str = String(data: data, encoding: .utf8) {
            call.resolve(["value": str])
        } else {
            call.resolve(["value": NSNull()])
        }
    }

    @objc func keychainDelete(_ call: CAPPluginCall) {
        guard let key = call.getString("key")?.trimmingCharacters(in: .whitespacesAndNewlines), !key.isEmpty else {
            call.resolve(["deleted": false])
            return
        }

        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: Self.keychainService,
            kSecAttrAccount as String: key
        ]
        let status = SecItemDelete(query as CFDictionary)
        call.resolve(["deleted": status == errSecSuccess || status == errSecItemNotFound])
    }

    // MARK: 2. Security-Scoped Real iPadOS Files / iCloud Drive Folder Sync

    private func resolveSavedFolderURL() -> URL? {
        guard let data = UserDefaults.standard.data(forKey: Self.folderBookmarkDefaultsKey) else {
            return nil
        }
        var isStale = false
        guard let url = try? URL(
            resolvingBookmarkData: data,
            options: [],
            relativeTo: nil,
            bookmarkDataIsStale: &isStale
        ) else {
            return nil
        }

        if isStale {
            let accessed = url.startAccessingSecurityScopedResource()
            defer { if accessed { url.stopAccessingSecurityScopedResource() } }
            if let refreshed = try? url.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil) {
                UserDefaults.standard.set(refreshed, forKey: Self.folderBookmarkDefaultsKey)
            }
        }
        return url
    }

    private func sanitizeRelativePath(_ raw: String) -> String? {
        let cleaned = raw
            .replacingOccurrences(of: "\\", with: "/")
            .trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        guard !cleaned.isEmpty else { return nil }
        let parts = cleaned.split(separator: "/").map(String.init)
        guard !parts.contains(".."), !parts.contains(".") else { return nil }
        return parts.joined(separator: "/")
    }

    private func isBinaryAssetExtension(_ ext: String) -> Bool {
        let lower = ext.lowercased()
        return ["png", "jpg", "jpeg", "gif", "webp", "ico", "bmp", "woff", "woff2", "ttf", "otf"].contains(lower)
    }

    private func isSupportedCodeExtension(_ ext: String) -> Bool {
        let lower = ext.lowercased()
        return [
            "cpp", "cc", "cxx", "c", "h", "hpp", "py",
            "html", "htm", "css", "js", "mjs", "cjs", "json", "md", "txt", "svg", "xml"
        ].contains(lower)
    }

    private func mimeTypeForExtension(_ ext: String) -> String {
        switch ext.lowercased() {
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "otf": return "font/otf"
        default: return "application/octet-stream"
        }
    }

    @objc func pickWorkspaceFolder(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                call.reject("ViewController unavailable")
                return
            }

            let picker: UIDocumentPickerViewController
            if #available(iOS 14.0, *) {
                picker = UIDocumentPickerViewController(forOpeningContentTypes: [UTType.folder])
            } else {
                picker = UIDocumentPickerViewController(documentTypes: ["public.folder"], in: .open)
            }
            picker.allowsMultipleSelection = false

            let coordinator = WorkspaceFolderPickerCoordinator { [weak self] selectedUrl in
                guard let self = self else { return }
                self.activeFolderPickerCoordinator = nil
                guard let url = selectedUrl else {
                    call.resolve(["linked": false, "cancelled": true])
                    return
                }

                let accessed = url.startAccessingSecurityScopedResource()
                defer { if accessed { url.stopAccessingSecurityScopedResource() } }

                do {
                    let bookmark = try url.bookmarkData(
                        options: .minimalBookmark,
                        includingResourceValuesForKeys: nil,
                        relativeTo: nil
                    )
                    UserDefaults.standard.set(bookmark, forKey: Self.folderBookmarkDefaultsKey)
                    UserDefaults.standard.set(url.lastPathComponent, forKey: Self.folderNameDefaultsKey)
                    call.resolve([
                        "linked": true,
                        "cancelled": false,
                        "folderName": url.lastPathComponent,
                        "path": url.path
                    ])
                } catch {
                    call.reject("Failed to persist folder permission: \(error.localizedDescription)")
                }
            }

            self.activeFolderPickerCoordinator = coordinator
            picker.delegate = coordinator
            presenter.present(picker, animated: true, completion: nil)
        }
    }

    @objc func getLinkedFolderInfo(_ call: CAPPluginCall) {
        guard let url = resolveSavedFolderURL() else {
            call.resolve(["linked": false])
            return
        }
        let savedName = UserDefaults.standard.string(forKey: Self.folderNameDefaultsKey) ?? url.lastPathComponent
        call.resolve([
            "linked": true,
            "folderName": savedName,
            "path": url.path
        ])
    }

    @objc func unlinkWorkspaceFolder(_ call: CAPPluginCall) {
        UserDefaults.standard.removeObject(forKey: Self.folderBookmarkDefaultsKey)
        UserDefaults.standard.removeObject(forKey: Self.folderNameDefaultsKey)
        call.resolve(["unlinked": true])
    }

    @objc func writeSingleFileToLinkedFolder(_ call: CAPPluginCall) {
        guard let rawPath = call.getString("path"),
              let relPath = sanitizeRelativePath(rawPath) else {
            call.resolve(["written": false])
            return
        }
        let content = call.getString("content") ?? ""

        DispatchQueue.global(qos: .utility).async { [weak self] in
            guard let self = self, let folderUrl = self.resolveSavedFolderURL() else {
                call.resolve(["written": false])
                return
            }

            let accessed = folderUrl.startAccessingSecurityScopedResource()
            defer { if accessed { folderUrl.stopAccessingSecurityScopedResource() } }

            do {
                let targetUrl = folderUrl.appendingPathComponent(relPath)
                try FileManager.default.createDirectory(
                    at: targetUrl.deletingLastPathComponent(),
                    withIntermediateDirectories: true,
                    attributes: nil
                )
                if content.hasPrefix("data:"), let commaIdx = content.firstIndex(of: ",") {
                    let base64Part = String(content[content.index(after: commaIdx)...])
                    if let binary = Data(base64Encoded: base64Part) {
                        try binary.write(to: targetUrl, options: .atomic)
                    } else {
                        try content.write(to: targetUrl, atomically: true, encoding: .utf8)
                    }
                } else {
                    try content.write(to: targetUrl, atomically: true, encoding: .utf8)
                }
                call.resolve(["written": true, "path": relPath])
            } catch {
                call.reject("Write failed: \(error.localizedDescription)")
            }
        }
    }

    @objc func syncLinkedFolder(_ call: CAPPluginCall) {
        let direction = call.getString("direction") ?? "push"
        let incomingFiles = call.getArray("files") as? [[String: Any]] ?? []

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self, let folderUrl = self.resolveSavedFolderURL() else {
                call.reject("No linked iPadOS Files folder. Please pick a folder first.")
                return
            }

            let accessed = folderUrl.startAccessingSecurityScopedResource()
            defer { if accessed { folderUrl.stopAccessingSecurityScopedResource() } }

            let fm = FileManager.default

            if direction == "push" {
                var writtenCount = 0
                for item in incomingFiles {
                    guard let rawPath = item["path"] as? String,
                          let relPath = self.sanitizeRelativePath(rawPath) else { continue }
                    let content = (item["content"] as? String) ?? ""
                    let targetUrl = folderUrl.appendingPathComponent(relPath)
                    do {
                        try fm.createDirectory(
                            at: targetUrl.deletingLastPathComponent(),
                            withIntermediateDirectories: true,
                            attributes: nil
                        )
                        if content.hasPrefix("data:"), let commaIdx = content.firstIndex(of: ",") {
                            let base64Part = String(content[content.index(after: commaIdx)...])
                            if let binary = Data(base64Encoded: base64Part) {
                                try binary.write(to: targetUrl, options: .atomic)
                            } else {
                                try content.write(to: targetUrl, atomically: true, encoding: .utf8)
                            }
                        } else {
                            try content.write(to: targetUrl, atomically: true, encoding: .utf8)
                        }
                        writtenCount += 1
                    } catch {
                        // Skip unreadable single entry and continue syncing the rest
                    }
                }

                call.resolve([
                    "direction": "push",
                    "count": writtenCount,
                    "folderName": folderUrl.lastPathComponent
                ])
                return
            }

            // PULL: Recursively read real files from iPadOS Files / iCloud Drive folder
            var pulled: [[String: Any]] = []
            let skippedDirs: Set<String> = [".git", "node_modules", ".DS_Store", "__pycache__", "build", "dist"]
            let maxFileSizeBytes: Int = 4 * 1024 * 1024 // 4 MB safety guard

            if let enumerator = fm.enumerator(
                at: folderUrl,
                includingPropertiesForKeys: [.isDirectoryKey, .fileSizeKey, .contentModificationDateKey],
                options: [.skipsHiddenFiles]
            ) {
                let basePath = folderUrl.standardizedFileURL.path
                for case let fileUrl as URL in enumerator {
                    let name = fileUrl.lastPathComponent
                    if skippedDirs.contains(name) {
                        enumerator.skipDescendants()
                        continue
                    }

                    guard let vals = try? fileUrl.resourceValues(forKeys: [.isDirectoryKey, .fileSizeKey, .contentModificationDateKey]) else {
                        continue
                    }
                    if vals.isDirectory == true { continue }
                    if let size = vals.fileSize, size > maxFileSizeBytes { continue }

                    let ext = fileUrl.pathExtension
                    let isAsset = self.isBinaryAssetExtension(ext)
                    if !isAsset && !self.isSupportedCodeExtension(ext) {
                        continue
                    }

                    let stdPath = fileUrl.standardizedFileURL.path
                    var relPath = stdPath
                    if relPath.hasPrefix(basePath) {
                        relPath = String(relPath.dropFirst(basePath.count))
                    }
                    guard let cleanRel = self.sanitizeRelativePath(relPath) else { continue }

                    let mtimeMs = Int64((vals.contentModificationDate?.timeIntervalSince1970 ?? Date().timeIntervalSince1970) * 1000)

                    if isAsset {
                        if let raw = try? Data(contentsOf: fileUrl) {
                            let mime = self.mimeTypeForExtension(ext)
                            let dataUrl = "data:\(mime);base64,\(raw.base64EncodedString())"
                            pulled.append([
                                "path": cleanRel,
                                "content": dataUrl,
                                "isAsset": true,
                                "updatedAt": mtimeMs
                            ])
                        }
                    } else if let text = try? String(contentsOf: fileUrl, encoding: .utf8) {
                        pulled.append([
                            "path": cleanRel,
                            "content": text,
                            "isAsset": false,
                            "updatedAt": mtimeMs
                        ])
                    }
                }
            }

            call.resolve([
                "direction": "pull",
                "count": pulled.count,
                "folderName": folderUrl.lastPathComponent,
                "files": pulled
            ])
        }
    }
}
