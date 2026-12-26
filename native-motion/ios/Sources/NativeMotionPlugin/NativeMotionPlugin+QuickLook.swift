import Foundation
import UIKit
import Capacitor
#if canImport(QuickLook)
import QuickLook
#endif

#if canImport(QuickLook)
private final class NativeQuickLookPreviewItem: NSObject, QLPreviewItem {
    let previewItemURL: URL?
    let previewItemTitle: String?

    init(url: URL, title: String?) {
        self.previewItemURL = url
        self.previewItemTitle = title
        super.init()
    }
}

internal final class NativeQuickLookCoordinator: NSObject, QLPreviewControllerDataSource, QLPreviewControllerDelegate {
    private let item: NativeQuickLookPreviewItem
    private let tempUrl: URL
    private let onDismiss: () -> Void
    private var finished = false

    init(tempUrl: URL, title: String?, onDismiss: @escaping () -> Void) {
        self.tempUrl = tempUrl
        self.item = NativeQuickLookPreviewItem(url: tempUrl, title: title)
        self.onDismiss = onDismiss
        super.init()
    }

    deinit {
        cleanupTempFile()
    }

    private func cleanupTempFile() {
        try? FileManager.default.removeItem(at: tempUrl)
    }

    func numberOfPreviewItems(in controller: QLPreviewController) -> Int {
        return 1
    }

    func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
        return item
    }

    func previewControllerDidDismiss(_ controller: QLPreviewController) {
        guard !finished else { return }
        finished = true
        cleanupTempFile()
        onDismiss()
    }
}
#endif

// MARK: - Group 6 (#1): Native Apple QuickLook (PPTX, DOCX, XLSX, PDF, Video, Images + Markup)

extension NativeMotionPlugin {

    @objc func openNativeQuickLook(_ call: CAPPluginCall) {
        #if canImport(QuickLook)
        guard let rawBase64 = call.getString("fileBase64"), !rawBase64.isEmpty else {
            call.reject("Missing fileBase64 payload")
            return
        }

        let cleanedBase64: String
        if let commaIdx = rawBase64.firstIndex(of: ",") {
            cleanedBase64 = String(rawBase64[rawBase64.index(after: commaIdx)...])
        } else {
            cleanedBase64 = rawBase64
        }

        guard let fileData = Data(base64Encoded: cleanedBase64, options: .ignoreUnknownCharacters) else {
            call.reject("Invalid base64 binary data")
            return
        }

        let rawTitle = (call.getString("title") ?? "Document").trimmingCharacters(in: .whitespacesAndNewlines)
        let safeName = (rawTitle.isEmpty ? "Document" : rawTitle)
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: ":", with: "_")

        let tempUrl = FileManager.default.temporaryDirectory
            .appendingPathComponent("cwy_ql_\(UUID().uuidString)_\(safeName)")

        do {
            try fileData.write(to: tempUrl, options: .atomic)
        } catch {
            call.reject("Failed to write temporary QuickLook file: \(error.localizedDescription)")
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                try? FileManager.default.removeItem(at: tempUrl)
                call.reject("ViewController unavailable")
                return
            }

            let coordinator = NativeQuickLookCoordinator(tempUrl: tempUrl, title: rawTitle) { [weak self] in
                self?.activeQuickLookCoordinator = nil
                call.resolve(["closed": true])
            }
            self.activeQuickLookCoordinator = coordinator

            let ql = QLPreviewController()
            ql.dataSource = coordinator
            ql.delegate = coordinator
            ql.currentPreviewItemIndex = 0
            presenter.present(ql, animated: true, completion: nil)
        }
        #else
        call.reject("QuickLook is unavailable on this platform")
        #endif
    }
}
