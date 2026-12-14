import Foundation
import UIKit
import Capacitor
#if canImport(PencilKit)
import PencilKit
#endif

#if canImport(PencilKit)
@available(iOS 14.0, *)
internal final class PencilKitScratchpadViewController: UIViewController {
    private let canvasView = PKCanvasView()
    private let toolPicker = PKToolPicker()
    private let initialDrawingData: Data?
    private let isDarkTheme: Bool
    private let navTitleText: String
    private let onComplete: (_ saved: Bool, _ drawingBase64: String?, _ imageBase64: String?) -> Void
    private var didComplete = false

    init(
        title: String,
        initialDrawingData: Data?,
        isDark: Bool,
        onComplete: @escaping (_ saved: Bool, _ drawingBase64: String?, _ imageBase64: String?) -> Void
    ) {
        self.navTitleText = title
        self.initialDrawingData = initialDrawingData
        self.isDarkTheme = isDark
        self.onComplete = onComplete
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func viewDidLoad() {
        super.viewDidLoad()

        overrideUserInterfaceStyle = isDarkTheme ? .dark : .light
        let bg = isDarkTheme
            ? UIColor(red: 11/255, green: 16/255, blue: 32/255, alpha: 1)
            : UIColor(red: 250/255, green: 250/255, blue: 252/255, alpha: 1)
        view.backgroundColor = bg

        title = navTitleText

        let undoItem = UIBarButtonItem(
            image: UIImage(systemName: "arrow.uturn.backward"),
            style: .plain,
            target: self,
            action: #selector(handleUndo)
        )
        let redoItem = UIBarButtonItem(
            image: UIImage(systemName: "arrow.uturn.forward"),
            style: .plain,
            target: self,
            action: #selector(handleRedo)
        )
        let clearItem = UIBarButtonItem(
            image: UIImage(systemName: "trash"),
            style: .plain,
            target: self,
            action: #selector(handleClear)
        )
        clearItem.tintColor = UIColor.systemRed

        navigationItem.leftBarButtonItems = [undoItem, redoItem, clearItem]
        navigationItem.rightBarButtonItem = UIBarButtonItem(
            barButtonSystemItem: .done,
            target: self,
            action: #selector(handleDone)
        )

        canvasView.translatesAutoresizingMaskIntoConstraints = false
        canvasView.backgroundColor = bg
        canvasView.isOpaque = true
        canvasView.drawingPolicy = .anyInput
        canvasView.minimumZoomScale = 0.75
        canvasView.maximumZoomScale = 3.0
        canvasView.alwaysBounceVertical = true
        canvasView.alwaysBounceHorizontal = true
        canvasView.overrideUserInterfaceStyle = isDarkTheme ? .dark : .light

        if let data = initialDrawingData, let restored = try? PKDrawing(data: data) {
            canvasView.drawing = restored
        }

        view.addSubview(canvasView)
        NSLayoutConstraint.activate([
            canvasView.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            canvasView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            canvasView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            canvasView.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        toolPicker.setVisible(true, forFirstResponder: canvasView)
        toolPicker.addObserver(canvasView)
        canvasView.becomeFirstResponder()
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        toolPicker.setVisible(false, forFirstResponder: canvasView)
        toolPicker.removeObserver(canvasView)
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        // If user swiped the modal sheet down, still persist their strokes cleanly
        if isBeingDismissed && !didComplete {
            finishAndDeliver(saved: true)
        }
    }

    @objc private func handleUndo() {
        canvasView.undoManager?.undo()
    }

    @objc private func handleRedo() {
        canvasView.undoManager?.redo()
    }

    @objc private func handleClear() {
        canvasView.drawing = PKDrawing()
    }

    @objc private func handleDone() {
        finishAndDeliver(saved: true)
        dismiss(animated: true, completion: nil)
    }

    private func finishAndDeliver(saved: Bool) {
        guard !didComplete else { return }
        didComplete = true

        let drawing = canvasView.drawing
        let rawData = drawing.dataRepresentation()
        let drawingBase64 = rawData.base64EncodedString()

        var imageBase64: String? = nil
        let bounds = drawing.bounds
        if !bounds.isEmpty && bounds.width > 1 && bounds.height > 1 {
            let padded = bounds.insetBy(dx: -24, dy: -24)
            let scale = min(UIScreen.main.scale, 2.0)
            let trait = UITraitCollection(userInterfaceStyle: isDarkTheme ? .dark : .light)
            var rendered: UIImage?
            trait.performAsCurrent {
                rendered = drawing.image(from: padded, scale: scale)
            }
            if let png = rendered?.pngData() {
                imageBase64 = "data:image/png;base64,\(png.base64EncodedString())"
            }
        }

        onComplete(saved, drawingBase64, imageBase64)
    }
}
#endif

// MARK: - Group 1 (#3): Native Apple PencilKit Scratchpad Bridge

extension NativeMotionPlugin {

    @objc func openPencilKitScratchpad(_ call: CAPPluginCall) {
        #if canImport(PencilKit)
        guard #available(iOS 14.0, *) else {
            call.reject("PencilKit requires iOS 14 or newer")
            return
        }

        let title = call.getString("title") ?? "Apple Pencil Scratchpad"
        let isDark = call.getBool("isDark") ?? true
        let existingBase64 = call.getString("drawingBase64")
        let initialData = existingBase64.flatMap { Data(base64Encoded: $0) }

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                call.reject("ViewController unavailable")
                return
            }

            let scratchVC = PencilKitScratchpadViewController(
                title: title,
                initialDrawingData: initialData,
                isDark: isDark
            ) { saved, drawingBase64, imageBase64 in
                var payload: [String: Any] = ["saved": saved]
                if let d = drawingBase64 { payload["drawingBase64"] = d }
                if let img = imageBase64 { payload["imageBase64"] = img }
                call.resolve(payload)
            }

            let nav = UINavigationController(rootViewController: scratchVC)
            nav.modalPresentationStyle = .fullScreen
            nav.overrideUserInterfaceStyle = isDark ? .dark : .light
            presenter.present(nav, animated: true, completion: nil)
        }
        #else
        call.reject("PencilKit is not available on this platform")
        #endif
    }
}
