import Foundation
import UIKit
import Capacitor

/// Open-In từ Zalo / AirDrop / Files App + Home Screen Quick Actions (nhấn giữ icon iPad/iPhone)
extension NativeMotionPlugin {

    internal static let quickActionNotificationName = Notification.Name("CodeWithYouQuickAction")
    internal static let quickActionDefaultsKey = "com.localcode.ide.pendingQuickAction"

    private static let supportedOpenInTextExtensions: Set<String> = [
        "c", "cpp", "cc", "cxx", "h", "hpp", "hh",
        "py", "html", "htm", "css", "js", "mjs", "jsx", "ts", "tsx",
        "json", "md", "markdown", "txt", "in", "inp", "out", "csv", "dat", "log", "xml", "svg"
    ]

    private static let supportedOpenInImageExtensions: Set<String> = [
        "png", "jpg", "jpeg", "gif", "webp"
    ]

    internal func setupIncomingAndQuickActionObservers() {
        registerDynamicHomeScreenQuickActions()

        let nc = NotificationCenter.default

        // 1. Capacitor 6 posts `Notification.Name.capacitorOpenURL` with `object: ["url": url, "options": options]`
        let openUrlObserver = nc.addObserver(
            forName: Notification.Name.capacitorOpenURL,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            guard let self = self else { return }
            let url: URL? =
                (notification.object as? [String: Any])?["url"] as? URL ??
                (notification.object as? URL) ??
                (notification.userInfo?["url"] as? URL)
            if let fileUrl = url {
                self.ingestIncomingFileURL(fileUrl)
            }
        }

        // 2. Quick Actions triggered from AppDelegate (warm launch or cold launch)
        let quickActionObserver = nc.addObserver(
            forName: Self.quickActionNotificationName,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            guard let self = self else { return }
            if let actionType = notification.userInfo?["type"] as? String, !actionType.isEmpty {
                self.recordAndEmitQuickAction(actionType)
            }
        }

        // 3. Re-scan Documents/Inbox & UserDefaults quick action whenever app becomes active
        let activeInboxObserver = nc.addObserver(
            forName: UIApplication.didBecomeActiveNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.drainDocumentsInbox()
            self?.drainPersistedQuickAction()
        }

        self.incomingAndShortcutObservers = [openUrlObserver, quickActionObserver, activeInboxObserver]

        // Check immediately on plugin load for cold-launched Open-In / Quick Actions
        DispatchQueue.main.async { [weak self] in
            self?.drainDocumentsInbox()
            self?.drainPersistedQuickAction()
        }
    }

    internal func teardownIncomingAndQuickActionObservers() {
        let nc = NotificationCenter.default
        for obs in incomingAndShortcutObservers {
            nc.removeObserver(obs)
        }
        incomingAndShortcutObservers.removeAll()
    }

    private func registerDynamicHomeScreenQuickActions() {
        DispatchQueue.main.async {
            let resumeItem = UIApplicationShortcutItem(
                type: "com.localcode.ide.quick.resume",
                localizedTitle: "Bài đang làm",
                localizedSubtitle: "Mở ngay tệp gần nhất",
                icon: UIApplicationShortcutIcon(systemImageName: "play.circle.fill"),
                userInfo: nil
            )
            let newFileItem = UIApplicationShortcutItem(
                type: "com.localcode.ide.quick.newfile",
                localizedTitle: "Tạo tệp mới",
                localizedSubtitle: "C++, Python, HTML, JS...",
                icon: UIApplicationShortcutIcon(systemImageName: "doc.badge.plus"),
                userInfo: nil
            )
            let scanProblemItem = UIApplicationShortcutItem(
                type: "com.localcode.ide.quick.scan",
                localizedTitle: "Quét đề bài (OCR)",
                localizedSubtitle: "Chụp giấy/bảng bằng VisionKit",
                icon: UIApplicationShortcutIcon(systemImageName: "doc.text.viewfinder"),
                userInfo: nil
            )
            let githubItem = UIApplicationShortcutItem(
                type: "com.localcode.ide.quick.github",
                localizedTitle: "GitHub Sync",
                localizedSubtitle: "Pull / Commit & Push",
                icon: UIApplicationShortcutIcon(systemImageName: "arrow.triangle.branch"),
                userInfo: nil
            )
            UIApplication.shared.shortcutItems = [resumeItem, newFileItem, scanProblemItem, githubItem]
        }
    }

    private func drainPersistedQuickAction() {
        if let pending = UserDefaults.standard.string(forKey: Self.quickActionDefaultsKey), !pending.isEmpty {
            UserDefaults.standard.removeObject(forKey: Self.quickActionDefaultsKey)
            recordAndEmitQuickAction(pending)
        }
    }

    private func recordAndEmitQuickAction(_ actionType: String) {
        self.pendingQuickAction = actionType
        self.notifyListeners("quickActionTriggered", data: [
            "action": actionType,
            "timestamp": Date().timeIntervalSince1970
        ])
    }

    private func drainDocumentsInbox() {
        let fm = FileManager.default
        guard let docsUrl = fm.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
        let inboxUrl = docsUrl.appendingPathComponent("Inbox", isDirectory: true)
        guard fm.fileExists(atPath: inboxUrl.path) else { return }

        guard let items = try? fm.contentsOfDirectory(
            at: inboxUrl,
            includingPropertiesForKeys: [.isRegularFileKey],
            options: [.skipsHiddenFiles]
        ) else {
            return
        }

        for fileUrl in items {
            ingestIncomingFileURL(fileUrl, removeAfterRead: true)
        }
    }

    private func mimeTypeForImageExt(_ ext: String) -> String {
        switch ext {
        case "png": return "image/png"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        default: return "image/jpeg"
        }
    }

    private func ingestIncomingFileURL(_ url: URL, removeAfterRead: Bool = false) {
        guard url.isFileURL else { return }

        let ext = url.pathExtension.lowercased()
        let isImage = Self.supportedOpenInImageExtensions.contains(ext)
        let isText = Self.supportedOpenInTextExtensions.contains(ext) || ext.isEmpty

        guard isImage || isText else { return }

        let accessed = url.startAccessingSecurityScopedResource()
        defer {
            if accessed {
                url.stopAccessingSecurityScopedResource()
            }
            if removeAfterRead || url.path.contains("/Documents/Inbox/") {
                try? FileManager.default.removeItem(at: url)
            }
        }

        do {
            let values = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey])
            if values.isRegularFile == false { return }
            if let size = values.fileSize, size > 2_000_000 { return }

            let data = try Data(contentsOf: url)
            let rawName = url.lastPathComponent.trimmingCharacters(in: .whitespacesAndNewlines)
            let safeName = rawName.isEmpty ? "imported.txt" : rawName.replacingOccurrences(of: "/", with: "_")

            let content: String
            if isImage {
                let mime = mimeTypeForImageExt(ext)
                content = "data:\(mime);base64,\(data.base64EncodedString())"
            } else if let utf8 = String(data: data, encoding: .utf8) {
                content = utf8
            } else if let latin = String(data: data, encoding: .isoLatin1) {
                content = latin
            } else {
                return
            }

            let entry: [String: Any] = [
                "fileName": safeName,
                "content": content,
                "isAsset": isImage,
                "receivedAt": Date().timeIntervalSince1970
            ]

            self.pendingIncomingFiles.append(entry)
            if self.pendingIncomingFiles.count > 12 {
                self.pendingIncomingFiles.removeFirst(self.pendingIncomingFiles.count - 12)
            }

            self.notifyListeners("incomingFileOpened", data: entry)
        } catch {
            // Ignore unreadable external URLs gracefully
        }
    }

    // MARK: - JS Bridge Methods

    @objc func consumePendingIncomingFiles(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve(["files": []])
                return
            }
            self.drainDocumentsInbox()
            let files = self.pendingIncomingFiles
            self.pendingIncomingFiles.removeAll()
            call.resolve(["files": files])
        }
    }

    @objc func consumePendingQuickAction(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve(["action": NSNull()])
                return
            }
            self.drainPersistedQuickAction()
            let action = self.pendingQuickAction
            self.pendingQuickAction = nil
            if let action = action {
                call.resolve(["action": action])
            } else {
                call.resolve(["action": NSNull()])
            }
        }
    }
}
