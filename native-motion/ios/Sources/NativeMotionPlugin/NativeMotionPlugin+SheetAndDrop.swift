import Foundation
import UIKit
import Capacitor

private final class NativeWebViewDropCoordinator: NSObject, UIDropInteractionDelegate {
    private static let textExtensions: Set<String> = [
        "c", "cpp", "cc", "cxx", "h", "hpp", "hh",
        "py", "java", "cs", "sql",
        "html", "htm", "css", "js", "mjs", "jsx", "ts", "tsx",
        "json", "md", "markdown", "txt", "in", "inp", "out", "csv", "dat", "log", "xml", "svg"
    ]

    private static let binaryExtensions: Set<String> = [
        "pdf", "sqlite", "db", "sqlite3", "png", "jpg", "jpeg", "gif", "webp"
    ]

    private static let maxBinaryBytes = 25 * 1024 * 1024
    private static let maxTextBytes = 4 * 1024 * 1024

    weak var plugin: NativeMotionPlugin?
    var interaction: UIDropInteraction?
    private var lastHoverEmitTs: CFAbsoluteTime = 0

    init(plugin: NativeMotionPlugin) {
        self.plugin = plugin
        super.init()
    }

    private func resolveIslandSlot(location: CGPoint, view: UIView) -> String? {
        let safeTop = view.safeAreaInsets.top
        let maxDropY = max(168.0, safeTop + 132.0)
        guard location.y <= maxDropY else { return nil }
        let width = max(1, view.bounds.width)
        let islandHalfW = min(240, width * 0.48)
        let leftEdge = (width * 0.5) - islandHalfW
        let rightEdge = (width * 0.5) + islandHalfW
        guard location.x >= leftEdge - 24 && location.x <= rightEdge + 24 else {
            return nil
        }
        let rel = (location.x - leftEdge) / max(1, rightEdge - leftEdge)
        if rel < 0.34 { return "drive" }
        if rel < 0.67 { return "ai" }
        return "shelf"
    }

    func dropInteraction(_ interaction: UIDropInteraction, canHandle session: UIDropSession) -> Bool {
        // Only handle external drags (e.g. from iPadOS Files / Safari in Split View)
        guard session.localDragSession == nil else { return false }
        return session.items.contains { item in
            let p = item.itemProvider
            return p.hasItemConformingToTypeIdentifier("public.item") ||
                p.hasItemConformingToTypeIdentifier("public.data") ||
                p.hasItemConformingToTypeIdentifier("public.plain-text") ||
                p.hasItemConformingToTypeIdentifier("com.adobe.pdf")
        }
    }

    func dropInteraction(_ interaction: UIDropInteraction, sessionDidEnter session: UIDropSession) {
        guard let view = interaction.view else { return }
        let loc = session.location(in: view)
        let slot = resolveIslandSlot(location: loc, view: view)
        plugin?.updateNativeDynamicIslandDrag(active: true, slot: slot)
        var data: [String: Any] = ["active": true, "x": Double(loc.x), "y": Double(loc.y)]
        if let s = slot { data["slot"] = s }
        plugin?.notifyListeners("nativeDropHover", data: data)
    }

    func dropInteraction(_ interaction: UIDropInteraction, sessionDidUpdate session: UIDropSession) -> UIDropProposal {
        if let view = interaction.view {
            let now = CFAbsoluteTimeGetCurrent()
            if now - lastHoverEmitTs >= 0.032 {
                lastHoverEmitTs = now
                let loc = session.location(in: view)
                let slot = resolveIslandSlot(location: loc, view: view)
                plugin?.updateNativeDynamicIslandDrag(active: true, slot: slot)
                var data: [String: Any] = ["active": true, "x": Double(loc.x), "y": Double(loc.y)]
                if let s = slot { data["slot"] = s }
                plugin?.notifyListeners("nativeDropHover", data: data)
            }
        }
        return UIDropProposal(operation: .copy)
    }

    func dropInteraction(_ interaction: UIDropInteraction, sessionDidExit session: UIDropSession) {
        plugin?.updateNativeDynamicIslandDrag(active: false, slot: nil)
        plugin?.notifyListeners("nativeDropHover", data: ["active": false])
    }

    func dropInteraction(_ interaction: UIDropInteraction, sessionDidEnd session: UIDropSession) {
        plugin?.updateNativeDynamicIslandDrag(active: false, slot: nil)
        plugin?.notifyListeners("nativeDropHover", data: ["active": false])
    }

    func dropInteraction(_ interaction: UIDropInteraction, performDrop session: UIDropSession) {
        let dropView = interaction.view
        let dropLoc = dropView.map { session.location(in: $0) } ?? .zero
        let resolvedSlot = dropView.flatMap { resolveIslandSlot(location: dropLoc, view: $0) }
        let dropZone = resolvedSlot ?? "workspace"
        let acceptAnyBinary = (resolvedSlot != nil)
        plugin?.updateNativeDynamicIslandDrag(active: false, slot: nil)
        plugin?.notifyListeners("nativeDropHover", data: ["active": false])

        let group = DispatchGroup()
        let lock = NSLock()
        var collected: [[String: Any]] = []

        for dragItem in session.items {
            let provider = dragItem.itemProvider
            let typeId: String
            if provider.hasItemConformingToTypeIdentifier("com.adobe.pdf") {
                typeId = "com.adobe.pdf"
            } else if provider.hasItemConformingToTypeIdentifier("public.item") {
                typeId = "public.item"
            } else if provider.hasItemConformingToTypeIdentifier("public.data") {
                typeId = "public.data"
            } else {
                typeId = "public.plain-text"
            }

            group.enter()
            provider.loadFileRepresentation(forTypeIdentifier: typeId) { url, _ in
                defer { group.leave() }
                guard let fileUrl = url else { return }

                let suggested = provider.suggestedName?.trimmingCharacters(in: .whitespacesAndNewlines)
                let rawName = fileUrl.lastPathComponent.trimmingCharacters(in: .whitespacesAndNewlines)
                var fileName = rawName.isEmpty ? (suggested ?? "dropped.txt") : rawName
                fileName = fileName.replacingOccurrences(of: "/", with: "_")
                let ext = (fileName as NSString).pathExtension.lowercased()

                let isTextExt = Self.textExtensions.contains(ext) || (ext.isEmpty && typeId == "public.plain-text")
                let isKnownBinary = Self.binaryExtensions.contains(ext) || typeId == "com.adobe.pdf"
                let isBinary = isKnownBinary || (acceptAnyBinary && !isTextExt)
                if isBinary && ext.isEmpty && typeId == "com.adobe.pdf" {
                    fileName += ".pdf"
                }
                let finalExt = (fileName as NSString).pathExtension.lowercased()
                let isText = !isBinary && (Self.textExtensions.contains(finalExt) || finalExt.isEmpty)

                guard isBinary || isText else { return }
                guard let data = try? Data(contentsOf: fileUrl) else { return }

                let limit = isBinary ? Self.maxBinaryBytes : Self.maxTextBytes
                guard data.count > 0 && data.count <= limit else { return }

                var entry: [String: Any] = [
                    "fileName": fileName,
                    "ext": finalExt,
                    "size": data.count,
                    "isBinary": isBinary
                ]

                if isBinary {
                    entry["base64"] = data.base64EncodedString()
                } else if let utf8 = String(data: data, encoding: .utf8) {
                    entry["content"] = utf8
                } else if let latin = String(data: data, encoding: .isoLatin1) {
                    entry["content"] = latin
                } else {
                    return
                }

                lock.lock()
                collected.append(entry)
                lock.unlock()
            }
        }

        group.notify(queue: .main) { [weak self] in
            guard let self = self, !collected.isEmpty else { return }
            self.plugin?.notifyListeners("nativeFilesDropped", data: [
                "files": collected,
                "dropZone": dropZone
            ])
        }
    }
}

// MARK: - Group 5 (#5): Native Hardware-Glass Action Sheet & iPadOS Split-View Drag & Drop

extension NativeMotionPlugin {

    internal func setupNativeWebViewDropInteraction() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let webView = self.bridge?.webView else { return }
            if self.activeDropCoordinator != nil { return }
            let coordinator = NativeWebViewDropCoordinator(plugin: self)
            let dropInteraction = UIDropInteraction(delegate: coordinator)
            coordinator.interaction = dropInteraction
            webView.addInteraction(dropInteraction)
            self.activeDropCoordinator = coordinator
        }
    }

    internal func teardownNativeWebViewDropInteraction() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if let coordinator = self.activeDropCoordinator as? NativeWebViewDropCoordinator,
               let interaction = coordinator.interaction,
               let webView = self.bridge?.webView {
                webView.removeInteraction(interaction)
            }
            self.activeDropCoordinator = nil
        }
    }

    @objc func presentNativeActionSheet(_ call: CAPPluginCall) {
        let title = call.getString("title")
        let message = call.getString("message")
        let cancelTitle = call.getString("cancelTitle") ?? "Hủy"
        let rawActions = (call.getArray("actions") as? [[String: Any]]) ?? []
        let anchorX = call.getDouble("anchorX")
        let anchorY = call.getDouble("anchorY")

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                call.reject("ViewController unavailable")
                return
            }

            let sheet = UIAlertController(
                title: title?.isEmpty == false ? title : nil,
                message: message?.isEmpty == false ? message : nil,
                preferredStyle: .actionSheet
            )

            for item in rawActions {
                guard let id = item["id"] as? String,
                      let actionTitle = item["title"] as? String,
                      !id.isEmpty, !actionTitle.isEmpty else { continue }
                let styleStr = (item["style"] as? String) ?? "default"
                let style: UIAlertAction.Style = styleStr == "destructive"
                    ? .destructive
                    : styleStr == "cancel"
                        ? .cancel
                        : .default
                sheet.addAction(UIAlertAction(title: actionTitle, style: style) { _ in
                    call.resolve([
                        "actionId": id,
                        "cancelled": style == .cancel
                    ])
                })
            }

            if !rawActions.contains(where: { ($0["style"] as? String) == "cancel" }) {
                sheet.addAction(UIAlertAction(title: cancelTitle, style: .cancel) { _ in
                    call.resolve([
                        "actionId": "",
                        "cancelled": true
                    ])
                })
            }

            if let pop = sheet.popoverPresentationController {
                pop.sourceView = presenter.view
                if let ax = anchorX, let ay = anchorY {
                    pop.sourceRect = CGRect(x: CGFloat(ax), y: CGFloat(ay), width: 1, height: 1)
                    pop.permittedArrowDirections = [.up, .down, .left, .right]
                } else {
                    let bounds = presenter.view.bounds
                    pop.sourceRect = CGRect(x: bounds.midX, y: bounds.midY, width: 1, height: 1)
                    pop.permittedArrowDirections = []
                }
            }

            presenter.present(sheet, animated: true, completion: nil)
        }
    }
}
