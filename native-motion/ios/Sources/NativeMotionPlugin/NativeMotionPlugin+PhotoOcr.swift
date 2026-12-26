import Foundation
import UIKit
import ImageIO
import Capacitor
#if canImport(PhotosUI)
import PhotosUI
#endif
#if canImport(Vision)
import Vision
#endif

private func cgImageOrientation(from orientation: UIImage.Orientation) -> CGImagePropertyOrientation {
    switch orientation {
    case .up: return .up
    case .down: return .down
    case .left: return .left
    case .right: return .right
    case .upMirrored: return .upMirrored
    case .downMirrored: return .downMirrored
    case .leftMirrored: return .leftMirrored
    case .rightMirrored: return .rightMirrored
    @unknown default: return .up
    }
}

private func recognizeTextAndEncodeImage(
    _ image: UIImage,
    completion: @escaping (_ text: String, _ imageBase64: String?) -> Void
) {
    DispatchQueue.global(qos: .userInitiated).async {
        var recognizedLines: [String] = []

        #if canImport(Vision)
        if let cgImage = image.cgImage {
            let request = VNRecognizeTextRequest { req, _ in
                guard let observations = req.results as? [VNRecognizedTextObservation] else { return }
                for obs in observations {
                    if let top = obs.topCandidates(1).first?.string {
                        let clean = top.trimmingCharacters(in: .whitespacesAndNewlines)
                        if !clean.isEmpty {
                            recognizedLines.append(clean)
                        }
                    }
                }
            }
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = true
            request.recognitionLanguages = ["vi-VN", "en-US"]
            if #available(iOS 16.0, *) {
                request.automaticallyDetectsLanguage = true
            }

            let handler = VNImageRequestHandler(
                cgImage: cgImage,
                orientation: cgImageOrientation(from: image.imageOrientation),
                options: [:]
            )
            try? handler.perform([request])
        }
        #endif

        // Downscale preview image to <= 1400px for light RAM & fast AI upload
        let maxSide: CGFloat = 1400
        let size = image.size
        let scale = min(1.0, maxSide / max(1.0, max(size.width, size.height)))
        let targetSize = CGSize(
            width: max(1, round(size.width * scale)),
            height: max(1, round(size.height * scale))
        )

        let renderer = UIGraphicsImageRenderer(size: targetSize)
        let resized = renderer.image { _ in
            image.draw(in: CGRect(origin: .zero, size: targetSize))
        }
        let b64 = resized.jpegData(compressionQuality: 0.82)?.base64EncodedString()
        let fullText = recognizedLines.joined(separator: "\n")

        DispatchQueue.main.async {
            completion(fullText, b64)
        }
    }
}

#if canImport(PhotosUI)
@available(iOS 14.0, *)
private final class NativePhotoOcrPickerCoordinator: NSObject, PHPickerViewControllerDelegate {
    private let onComplete: (_ picked: Bool, _ cancelled: Bool, _ text: String, _ imageBase64: String?) -> Void
    private var finished = false

    init(onComplete: @escaping (_ picked: Bool, _ cancelled: Bool, _ text: String, _ imageBase64: String?) -> Void) {
        self.onComplete = onComplete
        super.init()
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true) { [weak self] in
            guard let self = self, !self.finished else { return }
            self.finished = true

            guard let first = results.first else {
                self.onComplete(false, true, "", nil)
                return
            }

            let provider = first.itemProvider
            if provider.canLoadObject(ofClass: UIImage.self) {
                provider.loadObject(ofClass: UIImage.self) { obj, _ in
                    guard let image = obj as? UIImage else {
                        DispatchQueue.main.async {
                            self.onComplete(false, false, "", nil)
                        }
                        return
                    }
                    recognizeTextAndEncodeImage(image) { text, b64 in
                        self.onComplete(true, false, text, b64)
                    }
                }
            } else {
                self.onComplete(false, false, "", nil)
            }
        }
    }
}
#endif

private final class LegacyPhotoOcrPickerCoordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    private let onComplete: (_ picked: Bool, _ cancelled: Bool, _ text: String, _ imageBase64: String?) -> Void
    private var finished = false

    init(onComplete: @escaping (_ picked: Bool, _ cancelled: Bool, _ text: String, _ imageBase64: String?) -> Void) {
        self.onComplete = onComplete
        super.init()
    }

    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true) { [weak self] in
            guard let self = self, !self.finished else { return }
            self.finished = true
            self.onComplete(false, true, "", nil)
        }
    }

    func imagePickerController(
        _ picker: UIImagePickerController,
        didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) {
        let image = (info[.editedImage] as? UIImage) ?? (info[.originalImage] as? UIImage)
        picker.dismiss(animated: true) { [weak self] in
            guard let self = self, !self.finished else { return }
            self.finished = true
            guard let img = image else {
                self.onComplete(false, false, "", nil)
                return
            }
            recognizeTextAndEncodeImage(img) { text, b64 in
                self.onComplete(true, false, text, b64)
            }
        }
    }
}

// MARK: - Group 6 (#3): Offline Album Image OCR (PHPicker + Vision VNRecognizeTextRequest)

extension NativeMotionPlugin {

    @objc func pickImageAndRecognizeText(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                call.reject("ViewController unavailable")
                return
            }

            let deliver: (_ picked: Bool, _ cancelled: Bool, _ text: String, _ imageBase64: String?) -> Void = {
                [weak self] picked, cancelled, text, imageBase64 in
                self?.activePhotoOcrCoordinator = nil
                var payload: [String: Any] = [
                    "picked": picked,
                    "cancelled": cancelled,
                    "text": text,
                    "mimeType": "image/jpeg"
                ]
                if let b64 = imageBase64 {
                    payload["imageBase64"] = b64
                }
                call.resolve(payload)
            }

            #if canImport(PhotosUI)
            if #available(iOS 14.0, *) {
                var config = PHPickerConfiguration()
                config.selectionLimit = 1
                config.filter = .images
                let picker = PHPickerViewController(configuration: config)
                let coordinator = NativePhotoOcrPickerCoordinator(onComplete: deliver)
                picker.delegate = coordinator
                self.activePhotoOcrCoordinator = coordinator
                presenter.present(picker, animated: true, completion: nil)
                return
            }
            #endif

            let picker = UIImagePickerController()
            picker.sourceType = .photoLibrary
            let coordinator = LegacyPhotoOcrPickerCoordinator(onComplete: deliver)
            picker.delegate = coordinator
            self.activePhotoOcrCoordinator = coordinator
            presenter.present(picker, animated: true, completion: nil)
        }
    }
}
