import Foundation
import UIKit
import Capacitor
#if canImport(VisionKit)
import VisionKit
#endif
#if canImport(Vision)
import Vision
#endif
#if canImport(CoreHaptics)
import CoreHaptics
#endif

// MARK: - CoreHaptics Tactile Engine (Custom Apple Taptic Patterns + UIFeedbackGenerator Fallback)

internal final class NativeCoreHapticsPlayer {
    #if canImport(CoreHaptics)
    private var engine: CHHapticEngine?
    private let supportsCoreHaptics: Bool
    #endif

    init() {
        #if canImport(CoreHaptics)
        self.supportsCoreHaptics = CHHapticEngine.capabilitiesForHardware().supportsHaptics
        #endif
    }

    func play(pattern: String) {
        #if canImport(CoreHaptics)
        if supportsCoreHaptics {
            if playCoreHapticPattern(pattern) {
                return
            }
        }
        #endif
        playLegacyFeedback(pattern)
    }

    func stop() {
        #if canImport(CoreHaptics)
        engine?.stop(completionHandler: nil)
        engine = nil
        #endif
    }

    private func playLegacyFeedback(_ pattern: String) {
        DispatchQueue.main.async {
            switch pattern {
            case "selection":
                let gen = UISelectionFeedbackGenerator()
                gen.prepare()
                gen.selectionChanged()
            case "medium":
                let gen = UIImpactFeedbackGenerator(style: .medium)
                gen.prepare()
                gen.impactOccurred()
            case "success", "celebration":
                let gen = UINotificationFeedbackGenerator()
                gen.prepare()
                gen.notificationOccurred(.success)
            case "warning":
                let gen = UINotificationFeedbackGenerator()
                gen.prepare()
                gen.notificationOccurred(.warning)
            case "error":
                let gen = UINotificationFeedbackGenerator()
                gen.prepare()
                gen.notificationOccurred(.error)
            default:
                let gen = UIImpactFeedbackGenerator(style: .light)
                gen.prepare()
                gen.impactOccurred()
            }
        }
    }

    #if canImport(CoreHaptics)
    private func ensureEngine() -> CHHapticEngine? {
        if let existing = engine {
            try? existing.start()
            return existing
        }
        guard let created = try? CHHapticEngine() else { return nil }
        created.playsHapticsOnly = true
        created.isAutoShutdownEnabled = true
        created.resetHandler = { [weak self] in
            try? self?.engine?.start()
        }
        created.stoppedHandler = { [weak self] _ in
            self?.engine = nil
        }
        do {
            try created.start()
            engine = created
            return created
        } catch {
            return nil
        }
    }

    private func transient(at time: TimeInterval, intensity: Float, sharpness: Float) -> CHHapticEvent {
        return CHHapticEvent(
            eventType: .hapticTransient,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: intensity),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: sharpness)
            ],
            relativeTime: time
        )
    }

    private func playCoreHapticPattern(_ pattern: String) -> Bool {
        guard let engine = ensureEngine() else { return false }

        let events: [CHHapticEvent]
        switch pattern {
        case "selection":
            events = [transient(at: 0.0, intensity: 0.36, sharpness: 0.92)]
        case "medium":
            events = [transient(at: 0.0, intensity: 0.68, sharpness: 0.56)]
        case "success":
            events = [
                transient(at: 0.0, intensity: 0.55, sharpness: 0.62),
                transient(at: 0.09, intensity: 0.88, sharpness: 0.86)
            ]
        case "warning":
            events = [
                transient(at: 0.0, intensity: 0.72, sharpness: 0.44),
                transient(at: 0.12, intensity: 0.62, sharpness: 0.42)
            ]
        case "error":
            events = [
                transient(at: 0.0, intensity: 0.85, sharpness: 0.30),
                transient(at: 0.09, intensity: 0.92, sharpness: 0.24),
                transient(at: 0.18, intensity: 0.72, sharpness: 0.20)
            ]
        case "celebration":
            events = [
                transient(at: 0.00, intensity: 0.50, sharpness: 0.60),
                transient(at: 0.07, intensity: 0.68, sharpness: 0.75),
                transient(at: 0.14, intensity: 0.85, sharpness: 0.88),
                transient(at: 0.23, intensity: 1.00, sharpness: 0.95)
            ]
        default: // "tap" / "light"
            events = [transient(at: 0.0, intensity: 0.44, sharpness: 0.82)]
        }

        do {
            let hapticPattern = try CHHapticPattern(events: events, parameters: [])
            let player = try engine.makePlayer(with: hapticPattern)
            try player.start(atTime: CHHapticTimeImmediate)
            return true
        } catch {
            return false
        }
    }
    #endif
}

// MARK: - VisionKit Document Scanner + On-Device Vision OCR Coordinator

#if canImport(VisionKit) && canImport(Vision)
internal final class DocumentOcrCoordinator: NSObject, VNDocumentCameraViewControllerDelegate {
    private let onComplete: ([String: Any]) -> Void
    private var finished = false

    init(onComplete: @escaping ([String: Any]) -> Void) {
        self.onComplete = onComplete
        super.init()
    }

    private func finish(_ payload: [String: Any]) {
        guard !finished else { return }
        finished = true
        onComplete(payload)
    }

    func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
        controller.dismiss(animated: true) { [weak self] in
            self?.finish(["scanned": false, "cancelled": true])
        }
    }

    func documentCameraViewController(
        _ controller: VNDocumentCameraViewController,
        didFailWithError error: Error
    ) {
        controller.dismiss(animated: true) { [weak self] in
            self?.finish([
                "scanned": false,
                "error": error.localizedDescription
            ])
        }
    }

    func documentCameraViewController(
        _ controller: VNDocumentCameraViewController,
        didFinishWith scan: VNDocumentCameraScan
    ) {
        let totalPages = min(scan.pageCount, 5)
        var images: [UIImage] = []
        for idx in 0..<totalPages {
            images.append(scan.imageOfPage(at: idx))
        }

        controller.dismiss(animated: true) { [weak self] in
            guard let self = self else { return }
            if images.isEmpty {
                self.finish(["scanned": false, "cancelled": true])
                return
            }

            DispatchQueue.global(qos: .userInitiated).async {
                var pageTexts: [String] = []

                for image in images {
                    guard let cgImage = image.cgImage else { continue }
                    let text = Self.recognizeText(in: cgImage)
                    if !text.isEmpty {
                        pageTexts.append(text)
                    }
                }

                let mergedText = pageTexts.joined(separator: "\n\n---\n\n")
                let firstPreviewBase64 = Self.encodeCompressedJpegBase64(images[0], maxDimension: 1280, quality: 0.82)

                var payload: [String: Any] = [
                    "scanned": true,
                    "text": mergedText,
                    "pageCount": images.count,
                    "mimeType": "image/jpeg"
                ]
                if let b64 = firstPreviewBase64 {
                    payload["imageBase64"] = b64
                }

                DispatchQueue.main.async {
                    self.finish(payload)
                }
            }
        }
    }

    private static func recognizeText(in cgImage: CGImage) -> String {
        var lines: [String] = []
        let request = VNRecognizeTextRequest { req, _ in
            guard let observations = req.results as? [VNRecognizedTextObservation] else { return }
            for obs in observations {
                if let top = obs.topCandidates(1).first {
                    lines.append(top.string)
                }
            }
        }
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = true
        if #available(iOS 16.0, *) {
            request.automaticallyDetectsLanguage = true
        } else {
            request.recognitionLanguages = ["vi-VN", "en-US"]
        }

        let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
        try? handler.perform([request])
        return lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func encodeCompressedJpegBase64(
        _ image: UIImage,
        maxDimension: CGFloat,
        quality: CGFloat
    ) -> String? {
        let size = image.size
        let longest = max(size.width, size.height)
        let scale = longest > maxDimension ? (maxDimension / longest) : 1.0
        let targetSize = CGSize(
            width: max(1, floor(size.width * scale)),
            height: max(1, floor(size.height * scale))
        )

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        let renderer = UIGraphicsImageRenderer(size: targetSize, format: format)
        let resized = renderer.image { _ in
            image.draw(in: CGRect(origin: .zero, size: targetSize))
        }
        return resized.jpegData(compressionQuality: quality)?.base64EncodedString()
    }
}
#endif

// MARK: - NativeMotionPlugin Extension (VisionKit OCR + CoreHaptics)

extension NativeMotionPlugin {

    private func getOrCreateHapticsPlayer() -> NativeCoreHapticsPlayer {
        if let existing = self.coreHapticsPlayer as? NativeCoreHapticsPlayer {
            return existing
        }
        let created = NativeCoreHapticsPlayer()
        self.coreHapticsPlayer = created
        return created
    }

    @objc func playHapticPattern(_ call: CAPPluginCall) {
        let pattern = call.getString("pattern") ?? "tap"
        let player = getOrCreateHapticsPlayer()
        player.play(pattern: pattern)
        call.resolve(["played": true, "pattern": pattern])
    }

    @objc func scanDocumentText(_ call: CAPPluginCall) {
        #if canImport(VisionKit) && canImport(Vision)
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                call.reject("ViewController is not ready")
                return
            }

            guard VNDocumentCameraViewController.isSupported else {
                call.resolve([
                    "scanned": false,
                    "supported": false,
                    "error": "Thiết bị hiện tại không hỗ trợ máy quét tài liệu VisionKit."
                ])
                return
            }

            let scanner = VNDocumentCameraViewController()
            let coordinator = DocumentOcrCoordinator { [weak self] result in
                self?.activeDocumentScannerCoordinator = nil
                call.resolve(result)
            }
            self.activeDocumentScannerCoordinator = coordinator
            scanner.delegate = coordinator
            presenter.present(scanner, animated: true)
        }
        #else
        call.resolve([
            "scanned": false,
            "supported": false,
            "error": "VisionKit is not available on this platform."
        ])
        #endif
    }

    internal func teardownVisionAndHaptics() {
        (self.coreHapticsPlayer as? NativeCoreHapticsPlayer)?.stop()
        self.coreHapticsPlayer = nil
        self.activeDocumentScannerCoordinator = nil
    }
}
