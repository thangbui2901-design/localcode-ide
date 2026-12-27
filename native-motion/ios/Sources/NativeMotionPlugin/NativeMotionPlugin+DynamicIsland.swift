import Foundation
import UIKit
import QuartzCore
import Capacitor

// MARK: - Group 7 (Package 1): Native Hardware-Accelerated OLED Dynamic Island Overlay
// Runs natively in UIKit + CoreAnimation (Metal Render Server) above WKWebView at locked 60/120fps.
// Touches outside the pill/notch pass straight through to Monaco Editor / IDE chrome.

private final class NativeIslandPassthroughView: UIView {
    weak var interactiveCardView: UIView?
    weak var interactiveNotchView: UIView?
    var isExpandedCard: Bool = false
    var onTapOutsideExpanded: (() -> Void)?

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        if let notch = interactiveNotchView, !notch.isHidden, notch.alpha > 0.05 {
            let p = convert(point, to: notch)
            if notch.bounds.contains(p) {
                return notch.hitTest(p, with: event) ?? notch
            }
        }
        if let card = interactiveCardView, !card.isHidden, card.alpha > 0.05 {
            let p = convert(point, to: card)
            if card.bounds.contains(p) {
                return card.hitTest(p, with: event) ?? card
            }
            if isExpandedCard {
                return self
            }
        }
        return nil
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
        if isExpandedCard {
            onTapOutsideExpanded?()
        }
    }
}

private final class NativeCircularRingView: UIView {
    private let trackLayer = CAShapeLayer()
    private let progressLayer = CAShapeLayer()
    private var currentProgress: CGFloat = 0
    private var currentStrokeColor: UIColor = UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 1)
    private var lineWidthValue: CGFloat = 2.6

    init(lineWidth: CGFloat = 2.6) {
        self.lineWidthValue = lineWidth
        super.init(frame: .zero)
        isUserInteractionEnabled = false
        backgroundColor = .clear

        trackLayer.fillColor = UIColor.clear.cgColor
        trackLayer.strokeColor = UIColor.white.withAlphaComponent(0.14).cgColor
        trackLayer.lineWidth = lineWidth
        layer.addSublayer(trackLayer)

        progressLayer.fillColor = UIColor.clear.cgColor
        progressLayer.strokeColor = currentStrokeColor.cgColor
        progressLayer.lineWidth = lineWidth
        progressLayer.lineCap = .round
        progressLayer.strokeStart = 0
        progressLayer.strokeEnd = 0
        layer.addSublayer(progressLayer)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let radius = max(2, min(bounds.width, bounds.height) * 0.5 - lineWidthValue * 0.5)
        let center = CGPoint(x: bounds.midX, y: bounds.midY)
        let path = UIBezierPath(
            arcCenter: center,
            radius: radius,
            startAngle: -.pi * 0.5,
            endAngle: .pi * 1.5,
            clockwise: true
        )
        trackLayer.frame = bounds
        trackLayer.path = path.cgPath
        progressLayer.frame = bounds
        progressLayer.path = path.cgPath
    }

    func update(progress: CGFloat, color: UIColor, animated: Bool = true) {
        let clamped = max(0.03, min(1.0, progress))
        currentStrokeColor = color
        progressLayer.strokeColor = color.cgColor
        if animated {
            let anim = CABasicAnimation(keyPath: "strokeEnd")
            anim.fromValue = currentProgress
            anim.toValue = clamped
            anim.duration = 0.42
            anim.timingFunction = CAMediaTimingFunction(controlPoints: 0.22, 1.0, 0.36, 1.0)
            progressLayer.add(anim, forKey: "strokeEndAnim")
        }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        progressLayer.strokeEnd = clamped
        CATransaction.commit()
        currentProgress = clamped
    }
}

private struct NativeIslandShelfEntry {
    let id: String
    let name: String
    let subtitle: String
}

private struct NativeIslandRenderState {
    var mode: String = "hidden" // hidden | toast | running | ai-live | cloud-sync | drive-upload | wasm-preload | pomodoro | shelf | zen | contest-zen
    var tone: String = "info" // info | success | error | warning
    var title: String = ""
    var subtitle: String = ""
    var badge: String = ""
    var progress: Double = 0 // 0..100
    var accentHex: String = "#38BDF8"
    var provider: String = "" // github | drive | ai
    var status: String = "" // uploading | syncing | thinking | done | error | auth-required
    var linkUrl: String = ""
    var canCancel: Bool = false
    var canOpenPanel: Bool = false
    var openPanelAction: String = ""
    var canStop: Bool = false
    // Pomodoro state
    var timerSeconds: Int = 0
    var timerTargetMinutes: Int = 25
    var timerMode: String = "countdown"
    var timerRunning: Bool = false
    var timerFinished: Bool = false
    // Shelf state
    var shelfItems: [NativeIslandShelfEntry] = []
    // Drop Notch state
    var dragActive: Bool = false
    var dragLabel: String = ""
    var hoveredSlot: String? = nil
    var isEnglish: Bool = false
}

internal final class NativeDynamicIslandController: NSObject {
    private weak var plugin: NativeMotionPlugin?
    private weak var hostContainer: UIView?

    private var passthroughView: NativeIslandPassthroughView?

    // Track B: Floating OLED Pill / Expanded Card
    private let pillGlowView = UIView()
    private let pillGlowLayer = CAGradientLayer()
    private let pillCard = UIView()
    private let pillZenithLayer = CAGradientLayer()
    private let pillContentContainer = UIView()
    private var pillCenterXConstraint: NSLayoutConstraint?
    private var pillTopConstraint: NSLayoutConstraint?
    private var pillWidthConstraint: NSLayoutConstraint?
    private var pillHeightConstraint: NSLayoutConstraint?
    private var pillVisible: Bool = false
    private var isExpanded: Bool = false
    private var expandedTab: String = "timer" // timer | shelf

    // Track A: Top-Docked OLED Drop Notch
    private let notchGlowView = UIView()
    private let notchGlowLayer = CAGradientLayer()
    private let notchCard = UIView()
    private let notchLabel = UILabel()
    private let notchHandlePill = UIView()
    private var notchSlotViews: [String: UIView] = [:]
    private var notchSlotBars: [String: UIView] = [:]
    private var notchSlotIcons: [String: UIImageView] = [:]
    private var notchSlotLabels: [String: UILabel] = [:]
    private var notchVisible: Bool = false
    private var notchTopConstraint: NSLayoutConstraint?
    private var notchWidthConstraint: NSLayoutConstraint?

    // Reusable dynamic subviews inside Track B
    private let compactRing = NativeCircularRingView(lineWidth: 2.3)
    private let stadiumRing = NativeCircularRingView(lineWidth: 3.0)
    private let progressTrack = UIView()
    private let progressFill = UIView()
    private var progressFillWidthConstraint: NSLayoutConstraint?

    private var state = NativeIslandRenderState()
    private var lastRenderedSignature: String = ""

    private let obsidianColor = UIColor(red: 5/255, green: 6/255, blue: 11/255, alpha: 1.0)

    init(plugin: NativeMotionPlugin) {
        self.plugin = plugin
        super.init()
    }

    func ensureAttached() {
        guard passthroughView == nil,
              let rootView = plugin?.bridge?.viewController?.view else { return }

        hostContainer = rootView
        let overlay = NativeIslandPassthroughView(frame: rootView.bounds)
        overlay.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        overlay.backgroundColor = .clear
        overlay.onTapOutsideExpanded = { [weak self] in
            self?.setExpanded(false)
        }
        rootView.addSubview(overlay)
        passthroughView = overlay

        setupFloatingPill(in: overlay)
        setupDropNotch(in: overlay)

        overlay.interactiveCardView = pillCard
        overlay.interactiveNotchView = notchCard
    }

    func teardown() {
        passthroughView?.removeFromSuperview()
        passthroughView = nil
        pillVisible = false
        notchVisible = false
        isExpanded = false
    }

    func bringToFront() {
        if let overlay = passthroughView, let superview = overlay.superview {
            superview.bringSubviewToFront(overlay)
        }
    }

    // MARK: - Setup Track B (Floating OLED Pill)

    private func setupFloatingPill(in overlay: UIView) {
        // Soft ambient underglow behind the pitch-black OLED body (zero borders!)
        pillGlowView.translatesAutoresizingMaskIntoConstraints = false
        pillGlowView.isUserInteractionEnabled = false
        pillGlowView.alpha = 0
        pillGlowView.layer.masksToBounds = false
        pillGlowLayer.type = .radial
        pillGlowLayer.startPoint = CGPoint(x: 0.5, y: 0.5)
        pillGlowLayer.endPoint = CGPoint(x: 1.0, y: 1.0)
        pillGlowView.layer.addSublayer(pillGlowLayer)
        overlay.addSubview(pillGlowView)

        pillCard.translatesAutoresizingMaskIntoConstraints = false
        pillCard.backgroundColor = obsidianColor
        pillCard.layer.cornerRadius = 20
        pillCard.layer.masksToBounds = false
        pillCard.layer.shadowColor = UIColor.black.cgColor
        pillCard.layer.shadowOpacity = 0.72
        pillCard.layer.shadowRadius = 20
        pillCard.layer.shadowOffset = CGSize(width: 0, height: 10)
        pillCard.alpha = 0
        pillCard.isHidden = true
        overlay.addSubview(pillCard)

        pillContentContainer.translatesAutoresizingMaskIntoConstraints = false
        pillContentContainer.backgroundColor = .clear
        pillContentContainer.layer.cornerRadius = 20
        pillContentContainer.clipsToBounds = true
        pillCard.addSubview(pillContentContainer)

        pillZenithLayer.colors = [
            UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 0.16).cgColor,
            UIColor.clear.cgColor
        ]
        pillZenithLayer.startPoint = CGPoint(x: 0.5, y: 0.0)
        pillZenithLayer.endPoint = CGPoint(x: 0.5, y: 0.72)
        pillContentContainer.layer.addSublayer(pillZenithLayer)

        let topInset = overlay.safeAreaLayoutGuide.topAnchor
        let topC = pillCard.topAnchor.constraint(equalTo: topInset, constant: 6)
        let centerC = pillCard.centerXAnchor.constraint(equalTo: overlay.centerXAnchor)
        let widthC = pillCard.widthAnchor.constraint(equalToConstant: 210)
        let heightC = pillCard.heightAnchor.constraint(equalToConstant: 38)

        pillTopConstraint = topC
        pillCenterXConstraint = centerC
        pillWidthConstraint = widthC
        pillHeightConstraint = heightC

        NSLayoutConstraint.activate([
            topC,
            centerC,
            widthC,
            heightC,
            pillContentContainer.leadingAnchor.constraint(equalTo: pillCard.leadingAnchor),
            pillContentContainer.trailingAnchor.constraint(equalTo: pillCard.trailingAnchor),
            pillContentContainer.topAnchor.constraint(equalTo: pillCard.topAnchor),
            pillContentContainer.bottomAnchor.constraint(equalTo: pillCard.bottomAnchor),

            pillGlowView.centerXAnchor.constraint(equalTo: pillCard.centerXAnchor),
            pillGlowView.centerYAnchor.constraint(equalTo: pillCard.centerYAnchor, constant: 4),
            pillGlowView.widthAnchor.constraint(equalTo: pillCard.widthAnchor, constant: 72),
            pillGlowView.heightAnchor.constraint(equalTo: pillCard.heightAnchor, constant: 54)
        ])
    }

    // MARK: - Setup Track A (Top-Docked OLED Drop Notch)

    private func setupDropNotch(in overlay: UIView) {
        notchGlowView.translatesAutoresizingMaskIntoConstraints = false
        notchGlowView.isUserInteractionEnabled = false
        notchGlowView.alpha = 0
        notchGlowLayer.type = .radial
        notchGlowLayer.startPoint = CGPoint(x: 0.5, y: 0.45)
        notchGlowLayer.endPoint = CGPoint(x: 1.0, y: 1.0)
        notchGlowView.layer.addSublayer(notchGlowLayer)
        overlay.addSubview(notchGlowView)

        notchCard.translatesAutoresizingMaskIntoConstraints = false
        notchCard.backgroundColor = obsidianColor
        notchCard.layer.cornerRadius = 30
        notchCard.layer.maskedCorners = [.layerMinXMaxYCorner, .layerMaxXMaxYCorner]
        notchCard.layer.shadowColor = UIColor.black.cgColor
        notchCard.layer.shadowOpacity = 0.88
        notchCard.layer.shadowRadius = 28
        notchCard.layer.shadowOffset = CGSize(width: 0, height: 14)
        notchCard.alpha = 0
        notchCard.isHidden = true
        overlay.addSubview(notchCard)

        notchHandlePill.translatesAutoresizingMaskIntoConstraints = false
        notchHandlePill.backgroundColor = UIColor.white.withAlphaComponent(0.20)
        notchHandlePill.layer.cornerRadius = 2
        notchCard.addSubview(notchHandlePill)

        notchLabel.translatesAutoresizingMaskIntoConstraints = false
        notchLabel.font = UIFont.systemFont(ofSize: 11.5, weight: .semibold)
        notchLabel.textColor = UIColor.white.withAlphaComponent(0.82)
        notchLabel.textAlignment = .center
        notchLabel.lineBreakMode = .byTruncatingMiddle
        notchCard.addSubview(notchLabel)

        let slotsStack = UIStackView()
        slotsStack.translatesAutoresizingMaskIntoConstraints = false
        slotsStack.axis = .horizontal
        slotsStack.distribution = .fillEqually
        slotsStack.spacing = 8
        notchCard.addSubview(slotsStack)

        let specs: [(id: String, title: String, symbol: String, color: UIColor)] = [
            ("drive", "Drive", "icloud.and.arrow.up.fill", UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 1)),
            ("ai", "Hỏi AI", "sparkles", UIColor(red: 192/255, green: 132/255, blue: 252/255, alpha: 1)),
            ("shelf", "Kệ tạm", "tray.full.fill", UIColor(red: 251/255, green: 191/255, blue: 36/255, alpha: 1))
        ]

        for spec in specs {
            let pad = UIView()
            pad.translatesAutoresizingMaskIntoConstraints = false
            pad.backgroundColor = UIColor.white.withAlphaComponent(0.055)
            pad.layer.cornerRadius = 18
            pad.clipsToBounds = true

            let iconCfg = UIImage.SymbolConfiguration(pointSize: 19, weight: .semibold)
            let iv = UIImageView(image: UIImage(systemName: spec.symbol, withConfiguration: iconCfg))
            iv.translatesAutoresizingMaskIntoConstraints = false
            iv.tintColor = spec.color
            iv.contentMode = .scaleAspectFit
            pad.addSubview(iv)

            let lbl = UILabel()
            lbl.translatesAutoresizingMaskIntoConstraints = false
            lbl.text = spec.title
            lbl.font = UIFont.systemFont(ofSize: 11.5, weight: .semibold)
            lbl.textColor = UIColor.white.withAlphaComponent(0.84)
            lbl.textAlignment = .center
            pad.addSubview(lbl)

            let bar = UIView()
            bar.translatesAutoresizingMaskIntoConstraints = false
            bar.backgroundColor = spec.color
            bar.layer.cornerRadius = 1.5
            bar.alpha = 0
            bar.transform = CGAffineTransform(scaleX: 0.3, y: 1.0)
            pad.addSubview(bar)

            NSLayoutConstraint.activate([
                iv.topAnchor.constraint(equalTo: pad.topAnchor, constant: 12),
                iv.centerXAnchor.constraint(equalTo: pad.centerXAnchor),
                iv.heightAnchor.constraint(equalToConstant: 22),

                lbl.topAnchor.constraint(equalTo: iv.bottomAnchor, constant: 6),
                lbl.leadingAnchor.constraint(equalTo: pad.leadingAnchor, constant: 4),
                lbl.trailingAnchor.constraint(equalTo: pad.trailingAnchor, constant: -4),

                bar.bottomAnchor.constraint(equalTo: pad.bottomAnchor, constant: -6),
                bar.centerXAnchor.constraint(equalTo: pad.centerXAnchor),
                bar.widthAnchor.constraint(equalToConstant: 24),
                bar.heightAnchor.constraint(equalToConstant: 2.6)
            ])

            notchSlotViews[spec.id] = pad
            notchSlotBars[spec.id] = bar
            notchSlotIcons[spec.id] = iv
            notchSlotLabels[spec.id] = lbl
            slotsStack.addArrangedSubview(pad)
        }

        let safeTop = overlay.safeAreaLayoutGuide.topAnchor
        let topC = notchCard.topAnchor.constraint(equalTo: safeTop, constant: 0)
        let widthC = notchCard.widthAnchor.constraint(equalToConstant: min(336, max(288, UIScreen.main.bounds.width - 24)))
        notchTopConstraint = topC
        notchWidthConstraint = widthC

        NSLayoutConstraint.activate([
            topC,
            notchCard.centerXAnchor.constraint(equalTo: overlay.centerXAnchor),
            widthC,
            notchCard.heightAnchor.constraint(equalToConstant: 112),

            notchHandlePill.topAnchor.constraint(equalTo: notchCard.topAnchor, constant: 8),
            notchHandlePill.centerXAnchor.constraint(equalTo: notchCard.centerXAnchor),
            notchHandlePill.widthAnchor.constraint(equalToConstant: 36),
            notchHandlePill.heightAnchor.constraint(equalToConstant: 3.5),

            notchLabel.topAnchor.constraint(equalTo: notchCard.topAnchor, constant: 6),
            notchLabel.leadingAnchor.constraint(equalTo: notchCard.leadingAnchor, constant: 16),
            notchLabel.trailingAnchor.constraint(equalTo: notchCard.trailingAnchor, constant: -16),

            slotsStack.topAnchor.constraint(equalTo: notchCard.topAnchor, constant: 26),
            slotsStack.leadingAnchor.constraint(equalTo: notchCard.leadingAnchor, constant: 12),
            slotsStack.trailingAnchor.constraint(equalTo: notchCard.trailingAnchor, constant: -12),
            slotsStack.bottomAnchor.constraint(equalTo: notchCard.bottomAnchor, constant: -12),

            notchGlowView.centerXAnchor.constraint(equalTo: notchCard.centerXAnchor),
            notchGlowView.centerYAnchor.constraint(equalTo: notchCard.centerYAnchor, constant: 14),
            notchGlowView.widthAnchor.constraint(equalTo: notchCard.widthAnchor, constant: 84),
            notchGlowView.heightAnchor.constraint(equalTo: notchCard.heightAnchor, constant: 64)
        ])
    }

    // MARK: - External Updates

    func updateNativeDrag(active: Bool, slot: String?) {
        ensureAttached()
        bringToFront()
        state.dragActive = active
        state.hoveredSlot = active ? slot : nil
        renderNotch()
        renderPill()
    }

    func applyPayload(_ raw: [String: Any]) {
        ensureAttached()
        bringToFront()

        var next = state
        next.mode = (raw["mode"] as? String) ?? "hidden"
        next.tone = (raw["tone"] as? String) ?? "info"
        next.title = (raw["title"] as? String) ?? ""
        next.subtitle = (raw["subtitle"] as? String) ?? ""
        next.badge = (raw["badge"] as? String) ?? ""
        next.progress = (raw["progress"] as? Double) ?? 0
        next.accentHex = (raw["accentHex"] as? String) ?? "#38BDF8"
        next.provider = (raw["provider"] as? String) ?? ""
        next.status = (raw["status"] as? String) ?? ""
        next.linkUrl = (raw["linkUrl"] as? String) ?? ""
        next.canCancel = (raw["canCancel"] as? Bool) ?? false
        next.canOpenPanel = (raw["canOpenPanel"] as? Bool) ?? false
        next.openPanelAction = (raw["openPanelAction"] as? String) ?? ""
        next.canStop = (raw["canStop"] as? Bool) ?? false

        next.timerSeconds = (raw["timerSeconds"] as? Int) ?? 0
        next.timerTargetMinutes = max(1, (raw["timerTargetMinutes"] as? Int) ?? 25)
        next.timerMode = (raw["timerMode"] as? String) ?? "countdown"
        next.timerRunning = (raw["timerRunning"] as? Bool) ?? false
        next.timerFinished = (raw["timerFinished"] as? Bool) ?? false
        next.isEnglish = (raw["isEnglish"] as? Bool) ?? false

        if let rawDragActive = raw["dragActive"] as? Bool {
            next.dragActive = rawDragActive
        }
        if let rawDragLabel = raw["dragLabel"] as? String {
            next.dragLabel = rawDragLabel
        } else if !next.dragActive {
            next.dragLabel = ""
        }
        if raw.keys.contains("hoveredSlot") {
            next.hoveredSlot = raw["hoveredSlot"] as? String
        }

        if let rawShelf = raw["shelfItems"] as? [[String: Any]] {
            next.shelfItems = rawShelf.compactMap { item in
                guard let id = item["id"] as? String, let name = item["name"] as? String else { return nil }
                let sub = (item["subtitle"] as? String) ?? ""
                return NativeIslandShelfEntry(id: id, name: name, subtitle: sub)
            }
        } else {
            next.shelfItems = []
        }

        let canExpandNext = (next.mode == "pomodoro" || next.mode == "shelf")
        if !canExpandNext {
            isExpanded = false
        } else if next.mode == "shelf" && next.shelfItems.isEmpty {
            isExpanded = false
        } else if next.mode == "pomodoro" && expandedTab == "shelf" && next.shelfItems.isEmpty {
            expandedTab = "timer"
        }

        state = next
        renderNotch()
        renderPill()
    }

    // MARK: - Render Track A (Notch)

    private func renderNotch() {
        guard let overlay = passthroughView else { return }
        notchWidthConstraint?.constant = min(336, max(288, overlay.bounds.width - 24))

        let hasLabel = !state.dragLabel.isEmpty
        notchLabel.text = state.dragLabel
        notchLabel.isHidden = !hasLabel
        notchHandlePill.isHidden = hasLabel

        if state.isEnglish {
            notchSlotLabels["ai"]?.text = "Ask AI"
            notchSlotLabels["shelf"]?.text = "Shelf"
        } else {
            notchSlotLabels["ai"]?.text = "Hỏi AI"
            notchSlotLabels["shelf"]?.text = "Kệ tạm"
        }

        let slotColors: [String: UIColor] = [
            "drive": UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 1),
            "ai": UIColor(red: 192/255, green: 132/255, blue: 252/255, alpha: 1),
            "shelf": UIColor(red: 251/255, green: 191/255, blue: 36/255, alpha: 1)
        ]

        let glowColor: UIColor = state.hoveredSlot.flatMap { slotColors[$0] }
            ?? UIColor(red: 99/255, green: 102/255, blue: 241/255, alpha: 1)

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        notchGlowLayer.frame = notchGlowView.bounds
        notchGlowLayer.colors = [
            glowColor.withAlphaComponent(state.hoveredSlot != nil ? 0.56 : 0.34).cgColor,
            glowColor.withAlphaComponent(0.14).cgColor,
            UIColor.clear.cgColor
        ]
        notchGlowLayer.locations = [0.0, 0.55, 1.0]
        CATransaction.commit()

        UIView.animate(
            withDuration: 0.28,
            delay: 0,
            usingSpringWithDamping: 0.78,
            initialSpringVelocity: 0.4,
            options: [.allowUserInteraction, .beginFromCurrentState]
        ) {
            for (slotId, pad) in self.notchSlotViews {
                let isActive = self.state.hoveredSlot == slotId
                let anotherActive = self.state.hoveredSlot != nil && !isActive
                let color = slotColors[slotId] ?? .systemBlue
                pad.backgroundColor = isActive
                    ? color.withAlphaComponent(0.22)
                    : UIColor.white.withAlphaComponent(0.055)
                pad.alpha = anotherActive ? 0.42 : 1.0
                pad.transform = isActive
                    ? CGAffineTransform(translationX: 0, y: -2).scaledBy(x: 1.04, y: 1.04)
                    : (anotherActive ? CGAffineTransform(scaleX: 0.96, y: 0.96) : .identity)

                self.notchSlotIcons[slotId]?.transform = isActive
                    ? CGAffineTransform(scaleX: 1.15, y: 1.15)
                    : .identity
                self.notchSlotLabels[slotId]?.textColor = isActive
                    ? .white
                    : UIColor.white.withAlphaComponent(0.8)
                self.notchSlotBars[slotId]?.alpha = isActive ? 0.96 : 0.0
                self.notchSlotBars[slotId]?.transform = isActive
                    ? .identity
                    : CGAffineTransform(scaleX: 0.25, y: 1.0)
            }
        }

        if state.dragActive && !notchVisible {
            notchVisible = true
            notchCard.isHidden = false
            notchCard.transform = CGAffineTransform(translationX: 0, y: -120).scaledBy(x: 0.93, y: 0.93)
            notchCard.alpha = 0
            notchGlowView.alpha = 0
            overlay.layoutIfNeeded()
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            notchGlowLayer.frame = notchGlowView.bounds
            CATransaction.commit()

            let haptic = UIImpactFeedbackGenerator(style: .light)
            haptic.impactOccurred()

            UIView.animate(
                withDuration: 0.42,
                delay: 0,
                usingSpringWithDamping: 0.80,
                initialSpringVelocity: 0.55,
                options: [.allowUserInteraction, .beginFromCurrentState]
            ) {
                self.notchCard.transform = .identity
                self.notchCard.alpha = 1
                self.notchGlowView.alpha = 1
            }
        } else if !state.dragActive && notchVisible {
            notchVisible = false
            UIView.animate(
                withDuration: 0.24,
                delay: 0,
                options: [.curveEaseIn, .beginFromCurrentState],
                animations: {
                    self.notchCard.transform = CGAffineTransform(translationX: 0, y: -116).scaledBy(x: 0.93, y: 0.93)
                    self.notchCard.alpha = 0
                    self.notchGlowView.alpha = 0
                },
                completion: { _ in
                    if !self.notchVisible {
                        self.notchCard.isHidden = true
                    }
                }
            )
        }
    }

    // MARK: - Render Track B (Floating OLED Pill / Expanded Stadium / Shelf)

    private func setExpanded(_ next: Bool, tab: String? = nil) {
        let haptic = UISelectionFeedbackGenerator()
        haptic.selectionChanged()
        if let t = tab {
            if isExpanded && expandedTab != t {
                expandedTab = t
                renderPill(forceRebuild: true)
                return
            }
            expandedTab = t
        }
        isExpanded = next
        passthroughView?.isExpandedCard = next
        renderPill(forceRebuild: true)
    }

    private func resolveAmbientColor() -> UIColor {
        switch state.mode {
        case "toast":
            if state.tone == "success" { return UIColor(red: 16/255, green: 185/255, blue: 129/255, alpha: 1) }
            if state.tone == "error" { return UIColor(red: 244/255, green: 63/255, blue: 94/255, alpha: 1) }
            return UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 1)
        case "ai-live":
            if state.status == "error" { return UIColor(red: 244/255, green: 63/255, blue: 94/255, alpha: 1) }
            if state.status == "done" { return UIColor(red: 52/255, green: 211/255, blue: 153/255, alpha: 1) }
            return UIColor(red: 192/255, green: 132/255, blue: 252/255, alpha: 1)
        case "cloud-sync":
            if state.status == "done" { return UIColor(red: 16/255, green: 185/255, blue: 129/255, alpha: 1) }
            if state.status == "error" { return UIColor(red: 244/255, green: 63/255, blue: 94/255, alpha: 1) }
            return state.provider == "github"
                ? UIColor(red: 167/255, green: 139/255, blue: 250/255, alpha: 1)
                : UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 1)
        case "drive-upload":
            if state.status == "done" { return UIColor(red: 16/255, green: 185/255, blue: 129/255, alpha: 1) }
            if state.status == "error" { return UIColor(red: 244/255, green: 63/255, blue: 94/255, alpha: 1) }
            if state.status == "auth-required" { return UIColor(red: 245/255, green: 158/255, blue: 11/255, alpha: 1) }
            return UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 1)
        case "shelf":
            return UIColor(red: 251/255, green: 191/255, blue: 36/255, alpha: 1)
        case "pomodoro":
            if isExpanded && expandedTab == "shelf" {
                return UIColor(red: 251/255, green: 191/255, blue: 36/255, alpha: 1)
            }
            return state.timerFinished
                ? UIColor(red: 16/255, green: 185/255, blue: 129/255, alpha: 1)
                : UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 1)
        default:
            return UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 1)
        }
    }

    private func formatDuration(_ totalSec: Int) -> String {
        let safe = max(0, totalSec)
        let mins = safe / 60
        let secs = safe % 60
        return String(format: "%02d:%02d", mins, secs)
    }

    private func renderPill(forceRebuild: Bool = false) {
        guard let overlay = passthroughView else { return }
        let shouldShow = !state.dragActive && state.mode != "hidden"

        if !shouldShow {
            isExpanded = false
            passthroughView?.isExpandedCard = false
            if pillVisible {
                pillVisible = false
                lastRenderedSignature = ""
                UIView.animate(
                    withDuration: 0.24,
                    delay: 0,
                    options: [.curveEaseIn, .beginFromCurrentState],
                    animations: {
                        self.pillCard.transform = CGAffineTransform(translationX: 0, y: -14).scaledBy(x: 0.86, y: 0.86)
                        self.pillCard.alpha = 0
                        self.pillGlowView.alpha = 0
                    },
                    completion: { _ in
                        if !self.pillVisible {
                            self.pillCard.isHidden = true
                        }
                    }
                )
            }
            return
        }

        let maxCardW = min(348, max(284, overlay.bounds.width - 24))
        let ambient = resolveAmbientColor()
        var targetW: CGFloat = 216
        var targetH: CGFloat = 38
        var targetRadius: CGFloat = 19

        let isSoloPomodoroStadium = (state.mode == "pomodoro" && isExpanded && state.shelfItems.isEmpty)

        if state.mode == "pomodoro" && isExpanded {
            targetW = maxCardW
            if isSoloPomodoroStadium {
                targetH = 78
                targetRadius = 38
            } else if expandedTab == "shelf" && !state.shelfItems.isEmpty {
                targetH = CGFloat(132 + min(3, state.shelfItems.count) * 44)
                targetRadius = 26
            } else {
                targetH = 114
                targetRadius = 28
            }
        } else if state.mode == "shelf" && isExpanded && !state.shelfItems.isEmpty {
            targetW = maxCardW
            targetH = CGFloat(132 + min(3, state.shelfItems.count) * 44)
            targetRadius = 26
        } else {
            switch state.mode {
            case "toast":
                let textW = (state.title as NSString).size(withAttributes: [.font: UIFont.systemFont(ofSize: 12.5, weight: .semibold)]).width
                targetW = min(maxCardW, max(168, textW + 64))
                targetH = 38
                targetRadius = 19
            case "running":
                targetW = min(maxCardW, 248)
                targetH = 38
                targetRadius = 19
            case "ai-live", "cloud-sync", "drive-upload", "wasm-preload":
                targetW = min(maxCardW, 286)
                targetH = (state.progress > 0 && state.status != "done" && state.status != "error") ? 46 : 40
                targetRadius = targetH * 0.5
            case "pomodoro":
                targetW = state.shelfItems.isEmpty ? 148 : 196
                targetH = 38
                targetRadius = 19
            case "shelf":
                targetW = 204
                targetH = 38
                targetRadius = 19
            case "zen", "contest-zen":
                targetW = 214
                targetH = 38
                targetRadius = 19
            default:
                targetW = 200
                targetH = 38
                targetRadius = 19
            }
        }

        let sig = "\(state.mode)|\(state.tone)|\(state.title)|\(state.subtitle)|\(state.badge)|\(Int(state.progress))|\(state.status)|\(state.provider)|\(state.timerSeconds)|\(state.timerRunning)|\(state.timerFinished)|\(state.shelfItems.count)|\(isExpanded)|\(expandedTab)"
        if forceRebuild || sig != lastRenderedSignature {
            lastRenderedSignature = sig
            rebuildPillContent(targetWidth: targetW, ambient: ambient, isSoloStadium: isSoloPomodoroStadium)
        }

        pillWidthConstraint?.constant = targetW
        pillHeightConstraint?.constant = targetH
        passthroughView?.isExpandedCard = isExpanded

        let updateGlowLayers = {
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            self.pillZenithLayer.frame = CGRect(x: 0, y: 0, width: targetW, height: targetH)
            self.pillZenithLayer.colors = [
                ambient.withAlphaComponent(0.20).cgColor,
                UIColor.clear.cgColor
            ]
            self.pillGlowLayer.frame = CGRect(x: 0, y: 0, width: targetW + 72, height: targetH + 54)
            self.pillGlowLayer.colors = [
                ambient.withAlphaComponent(self.isExpanded ? 0.52 : 0.38).cgColor,
                ambient.withAlphaComponent(0.14).cgColor,
                UIColor.clear.cgColor
            ]
            self.pillGlowLayer.locations = [0.0, 0.55, 1.0]
            CATransaction.commit()
        }

        if !pillVisible {
            pillVisible = true
            pillCard.isHidden = false
            pillCard.layer.cornerRadius = targetRadius
            pillContentContainer.layer.cornerRadius = targetRadius
            overlay.layoutIfNeeded()
            updateGlowLayers()

            pillCard.transform = CGAffineTransform(translationX: 0, y: -14).scaledBy(x: 0.86, y: 0.86)
            pillCard.alpha = 0
            pillGlowView.alpha = 0

            UIView.animate(
                withDuration: 0.44,
                delay: 0,
                usingSpringWithDamping: 0.78,
                initialSpringVelocity: 0.6,
                options: [.allowUserInteraction, .beginFromCurrentState]
            ) {
                self.pillCard.transform = .identity
                self.pillCard.alpha = 1
                self.pillGlowView.alpha = 1
            }
        } else {
            UIView.animate(
                withDuration: 0.40,
                delay: 0,
                usingSpringWithDamping: 0.80,
                initialSpringVelocity: 0.45,
                options: [.allowUserInteraction, .beginFromCurrentState]
            ) {
                self.pillCard.layer.cornerRadius = targetRadius
                self.pillContentContainer.layer.cornerRadius = targetRadius
                self.pillGlowView.alpha = 1
                overlay.layoutIfNeeded()
                updateGlowLayers()
            }
        }
    }

    private func rebuildPillContent(targetWidth: CGFloat, ambient: UIColor, isSoloStadium: Bool) {
        for sub in pillContentContainer.subviews {
            sub.removeFromSuperview()
        }

        if state.mode == "pomodoro" && isExpanded {
            if isSoloStadium {
                buildPomodoroStadiumContent(ambient: ambient)
            } else {
                buildTabbedPomodoroOrShelfContent(ambient: ambient)
            }
            return
        }

        if state.mode == "shelf" && isExpanded && !state.shelfItems.isEmpty {
            buildExpandedShelfContent(includeTabSwitcher: false, ambient: ambient)
            return
        }

        // Compact single-row pill modes
        let row = UIStackView()
        row.translatesAutoresizingMaskIntoConstraints = false
        row.axis = .horizontal
        row.alignment = .center
        row.spacing = 8
        pillContentContainer.addSubview(row)

        let hasBottomBar = (state.mode == "ai-live" || state.mode == "cloud-sync" || state.mode == "drive-upload" || state.mode == "wasm-preload")
            && state.progress > 0 && state.status != "done" && state.status != "error"

        NSLayoutConstraint.activate([
            row.leadingAnchor.constraint(equalTo: pillContentContainer.leadingAnchor, constant: 12),
            row.trailingAnchor.constraint(equalTo: pillContentContainer.trailingAnchor, constant: -10),
            row.topAnchor.constraint(equalTo: pillContentContainer.topAnchor, constant: hasBottomBar ? 5 : 4),
            row.bottomAnchor.constraint(equalTo: pillContentContainer.bottomAnchor, constant: hasBottomBar ? -10 : -4)
        ])

        switch state.mode {
        case "toast":
            let symbol = state.tone == "success" ? "checkmark.circle.fill"
                : (state.tone == "error" ? "exclamationmark.triangle.fill" : "info.circle.fill")
            let icon = makeSymbolIcon(symbol, size: 14, color: ambient)
            let lbl = makeLabel(state.title, size: 12.5, weight: .semibold, color: .white)
            lbl.lineBreakMode = .byTruncatingTail
            row.addArrangedSubview(icon)
            row.addArrangedSubview(lbl)

        case "running":
            let spinner = UIActivityIndicatorView(style: .medium)
            spinner.color = ambient
            spinner.transform = CGAffineTransform(scaleX: 0.72, y: 0.72)
            spinner.startAnimating()
            let lbl = makeLabel(state.title.isEmpty ? "Đang chạy..." : state.title, size: 12, weight: .semibold, color: .white)
            lbl.lineBreakMode = .byTruncatingTail
            row.addArrangedSubview(spinner)
            row.addArrangedSubview(lbl)
            if state.canStop {
                let stopBtn = makeCircleButton(symbol: "stop.fill", size: 24, iconSize: 10, bg: UIColor(red: 244/255, green: 63/255, blue: 94/255, alpha: 0.24), tint: UIColor(red: 251/255, green: 113/255, blue: 133/255, alpha: 1), action: #selector(onTapKill))
                row.addArrangedSubview(stopBtn)
            }

        case "pomodoro":
            let totalSec = max(1, state.timerTargetMinutes * 60)
            let remainFrac: CGFloat = state.timerMode == "countdown"
                ? CGFloat(state.timerSeconds) / CGFloat(totalSec)
                : CGFloat(state.timerSeconds % 60) / 60.0
            compactRing.translatesAutoresizingMaskIntoConstraints = false
            NSLayoutConstraint.activate([
                compactRing.widthAnchor.constraint(equalToConstant: 19),
                compactRing.heightAnchor.constraint(equalToConstant: 19)
            ])
            compactRing.update(progress: remainFrac, color: ambient, animated: false)

            let clockBtn = UIButton(type: .system)
            clockBtn.setTitle(formatDuration(state.timerSeconds), for: .normal)
            clockBtn.setTitleColor(.white, for: .normal)
            clockBtn.titleLabel?.font = UIFont.monospacedDigitSystemFont(ofSize: 13.5, weight: .bold)
            clockBtn.addTarget(self, action: #selector(onTapExpandTimer), for: .touchUpInside)

            row.addArrangedSubview(compactRing)
            row.addArrangedSubview(clockBtn)

            let spacer = UIView()
            spacer.setContentHuggingPriority(.defaultLow, for: .horizontal)
            row.addArrangedSubview(spacer)

            if !state.shelfItems.isEmpty {
                let shelfBtn = makePillButton(
                    title: "\(state.shelfItems.count)",
                    symbol: "tray.full.fill",
                    bg: UIColor(red: 251/255, green: 191/255, blue: 36/255, alpha: 0.22),
                    tint: UIColor(red: 253/255, green: 230/255, blue: 138/255, alpha: 1),
                    action: #selector(onTapExpandShelf)
                )
                row.addArrangedSubview(shelfBtn)
            }

            let playPauseBtn = makeCircleButton(
                symbol: state.timerRunning ? "pause.fill" : (state.timerFinished ? "arrow.counterclockwise" : "play.fill"),
                size: 24,
                iconSize: 10.5,
                bg: UIColor.white.withAlphaComponent(0.14),
                tint: .white,
                action: #selector(onTapToggleTimer)
            )
            row.addArrangedSubview(playPauseBtn)

        case "shelf":
            let openBtn = UIButton(type: .system)
            openBtn.contentHorizontalAlignment = .left
            let title = state.isEnglish ? "Shelf · \(state.shelfItems.count)" : "Kệ tạm · \(state.shelfItems.count)"
            openBtn.setTitle(title, for: .normal)
            openBtn.setTitleColor(.white, for: .normal)
            openBtn.titleLabel?.font = UIFont.systemFont(ofSize: 12.5, weight: .semibold)
            openBtn.addTarget(self, action: #selector(onTapExpandShelf), for: .touchUpInside)

            let icon = makeSymbolIcon("tray.full.fill", size: 14.5, color: ambient)
            row.addArrangedSubview(icon)
            row.addArrangedSubview(openBtn)

            let driveBtn = makePillButton(
                title: "Drive",
                symbol: "arrow.up.circle.fill",
                bg: UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 0.22),
                tint: UIColor(red: 186/255, green: 230/255, blue: 253/255, alpha: 1),
                action: #selector(onTapShelfDrive)
            )
            row.addArrangedSubview(driveBtn)

        case "zen", "contest-zen":
            let icon = makeSymbolIcon("sparkles", size: 13.5, color: ambient)
            let lbl = makeLabel(state.title.isEmpty ? "Zen Mode" : state.title, size: 12, weight: .semibold, color: .white)
            let runBtn = makeCircleButton(symbol: "play.fill", size: 24, iconSize: 10, bg: UIColor(red: 16/255, green: 185/255, blue: 129/255, alpha: 0.24), tint: UIColor(red: 52/255, green: 211/255, blue: 153/255, alpha: 1), action: #selector(onTapRun))
            let exitBtn = makePillButton(title: state.isEnglish ? "Exit" : "Thoát", symbol: nil, bg: UIColor.white.withAlphaComponent(0.12), tint: .white, action: #selector(onTapExitZen))
            row.addArrangedSubview(icon)
            row.addArrangedSubview(lbl)
            row.addArrangedSubview(runBtn)
            row.addArrangedSubview(exitBtn)

        default:
            // ai-live | cloud-sync | drive-upload | wasm-preload
            let symbolName: String
            if state.mode == "ai-live" {
                symbolName = state.status == "done" ? "checkmark.circle.fill" : "sparkles"
            } else if state.provider == "github" {
                symbolName = "arrow.triangle.branch"
            } else if state.mode == "wasm-preload" {
                symbolName = "cpu.fill"
            } else {
                symbolName = state.status == "done" ? "checkmark.icloud.fill" : "icloud.and.arrow.up.fill"
            }
            let icon = makeSymbolIcon(symbolName, size: 14.5, color: ambient)
            row.addArrangedSubview(icon)

            let tapLabelBtn = UIButton(type: .system)
            tapLabelBtn.contentHorizontalAlignment = .left
            tapLabelBtn.setTitle(state.title, for: .normal)
            tapLabelBtn.setTitleColor(.white, for: .normal)
            tapLabelBtn.titleLabel?.font = UIFont.systemFont(ofSize: 12, weight: .semibold)
            tapLabelBtn.titleLabel?.lineBreakMode = .byTruncatingTail
            tapLabelBtn.addTarget(self, action: #selector(onTapPrimaryOpen), for: .touchUpInside)
            row.addArrangedSubview(tapLabelBtn)

            if !state.badge.isEmpty {
                let badgeLbl = makeLabel(state.badge, size: 11, weight: .bold, color: ambient)
                badgeLbl.font = UIFont.monospacedDigitSystemFont(ofSize: 11, weight: .bold)
                badgeLbl.setContentHuggingPriority(.required, for: .horizontal)
                row.addArrangedSubview(badgeLbl)
            }

            if !state.linkUrl.isEmpty && state.status == "done" {
                let copyBtn = makeCircleButton(symbol: "link", size: 24, iconSize: 11, bg: UIColor.white.withAlphaComponent(0.14), tint: .white, action: #selector(onTapCopyLink))
                row.addArrangedSubview(copyBtn)
            }

            if state.canCancel {
                let cancelBtn = makeCircleButton(symbol: "xmark", size: 22, iconSize: 10, bg: UIColor.white.withAlphaComponent(0.12), tint: UIColor.white.withAlphaComponent(0.85), action: #selector(onTapCancelOrDismiss))
                row.addArrangedSubview(cancelBtn)
            }
        }

        if hasBottomBar {
            progressTrack.translatesAutoresizingMaskIntoConstraints = false
            progressTrack.backgroundColor = UIColor.white.withAlphaComponent(0.12)
            progressTrack.layer.cornerRadius = 1.5
            progressTrack.clipsToBounds = true
            pillContentContainer.addSubview(progressTrack)

            progressFill.translatesAutoresizingMaskIntoConstraints = false
            progressFill.backgroundColor = ambient
            progressFill.layer.cornerRadius = 1.5
            progressTrack.addSubview(progressFill)

            let pct = max(0.05, min(1.0, CGFloat(state.progress / 100.0)))
            let barTotalW = max(60, targetWidth - 28)
            let fillW = progressFill.widthAnchor.constraint(equalToConstant: barTotalW * pct)
            progressFillWidthConstraint = fillW

            NSLayoutConstraint.activate([
                progressTrack.leadingAnchor.constraint(equalTo: pillContentContainer.leadingAnchor, constant: 14),
                progressTrack.trailingAnchor.constraint(equalTo: pillContentContainer.trailingAnchor, constant: -14),
                progressTrack.bottomAnchor.constraint(equalTo: pillContentContainer.bottomAnchor, constant: -5),
                progressTrack.heightAnchor.constraint(equalToConstant: 3),

                progressFill.leadingAnchor.constraint(equalTo: progressTrack.leadingAnchor),
                progressFill.topAnchor.constraint(equalTo: progressTrack.topAnchor),
                progressFill.bottomAnchor.constraint(equalTo: progressTrack.bottomAnchor),
                fillW
            ])
        }
    }

    private func buildPomodoroStadiumContent(ambient: UIColor) {
        // Apple Dynamic Island single-row Stadium card: [52x52 concentric ring + 38x38 orb] [38x38 Reset]   [Focus · 25p / 24:56]
        let ringHolder = UIView()
        ringHolder.translatesAutoresizingMaskIntoConstraints = false
        pillContentContainer.addSubview(ringHolder)

        let totalSec = max(1, state.timerTargetMinutes * 60)
        let remainFrac: CGFloat = state.timerMode == "countdown"
            ? CGFloat(state.timerSeconds) / CGFloat(totalSec)
            : CGFloat(state.timerSeconds % 60) / 60.0

        stadiumRing.translatesAutoresizingMaskIntoConstraints = false
        ringHolder.addSubview(stadiumRing)
        stadiumRing.update(progress: remainFrac, color: ambient, animated: false)

        let toggleOrb = makeCircleButton(
            symbol: state.timerRunning ? "pause.fill" : (state.timerFinished ? "arrow.counterclockwise" : "play.fill"),
            size: 38,
            iconSize: 15,
            bg: state.timerRunning ? ambient.withAlphaComponent(0.28) : ambient,
            tint: .white,
            action: #selector(onTapToggleTimer)
        )
        ringHolder.addSubview(toggleOrb)

        let resetBtn = makeCircleButton(
            symbol: "arrow.counterclockwise",
            size: 38,
            iconSize: 15,
            bg: UIColor.white.withAlphaComponent(0.11),
            tint: UIColor.white.withAlphaComponent(0.86),
            action: #selector(onTapResetTimer)
        )
        pillContentContainer.addSubview(resetBtn)

        let rightStack = UIStackView()
        rightStack.translatesAutoresizingMaskIntoConstraints = false
        rightStack.axis = .vertical
        rightStack.alignment = .trailing
        rightStack.spacing = 2
        pillContentContainer.addSubview(rightStack)

        let captionText: String
        if state.timerFinished {
            captionText = state.isEnglish ? "Complete" : "Hoàn thành"
        } else if state.timerMode == "countdown" {
            captionText = state.isEnglish ? "Focus · \(state.timerTargetMinutes)m" : "Tập trung · \(state.timerTargetMinutes)p"
        } else {
            captionText = state.isEnglish ? "Stopwatch" : "Bấm giờ"
        }
        let capLbl = makeLabel(captionText, size: 11, weight: .semibold, color: ambient.withAlphaComponent(0.86))
        let clockLbl = makeLabel(formatDuration(state.timerSeconds), size: 31, weight: .bold, color: state.timerFinished ? ambient : .white)
        clockLbl.font = UIFont.monospacedDigitSystemFont(ofSize: 31, weight: .bold)

        rightStack.addArrangedSubview(capLbl)
        rightStack.addArrangedSubview(clockLbl)

        let collapseTap = UITapGestureRecognizer(target: self, action: #selector(onTapCollapse))
        rightStack.isUserInteractionEnabled = true
        rightStack.addGestureRecognizer(collapseTap)

        NSLayoutConstraint.activate([
            ringHolder.leadingAnchor.constraint(equalTo: pillContentContainer.leadingAnchor, constant: 13),
            ringHolder.centerYAnchor.constraint(equalTo: pillContentContainer.centerYAnchor),
            ringHolder.widthAnchor.constraint(equalToConstant: 52),
            ringHolder.heightAnchor.constraint(equalToConstant: 52),

            stadiumRing.leadingAnchor.constraint(equalTo: ringHolder.leadingAnchor),
            stadiumRing.trailingAnchor.constraint(equalTo: ringHolder.trailingAnchor),
            stadiumRing.topAnchor.constraint(equalTo: ringHolder.topAnchor),
            stadiumRing.bottomAnchor.constraint(equalTo: ringHolder.bottomAnchor),

            toggleOrb.centerXAnchor.constraint(equalTo: ringHolder.centerXAnchor),
            toggleOrb.centerYAnchor.constraint(equalTo: ringHolder.centerYAnchor),

            resetBtn.leadingAnchor.constraint(equalTo: ringHolder.trailingAnchor, constant: 8),
            resetBtn.centerYAnchor.constraint(equalTo: pillContentContainer.centerYAnchor),

            rightStack.trailingAnchor.constraint(equalTo: pillContentContainer.trailingAnchor, constant: -18),
            rightStack.centerYAnchor.constraint(equalTo: pillContentContainer.centerYAnchor),
            rightStack.leadingAnchor.constraint(greaterThanOrEqualTo: resetBtn.trailingAnchor, constant: 10)
        ])
    }

    private func buildTabbedPomodoroOrShelfContent(ambient: UIColor) {
        if expandedTab == "shelf" && !state.shelfItems.isEmpty {
            buildExpandedShelfContent(includeTabSwitcher: true, ambient: ambient)
            return
        }

        // Top tab bar + Pomodoro Stadium row below
        let header = makeExpandedTabHeader(activeTab: "timer")
        pillContentContainer.addSubview(header)

        let body = UIView()
        body.translatesAutoresizingMaskIntoConstraints = false
        pillContentContainer.addSubview(body)

        NSLayoutConstraint.activate([
            header.topAnchor.constraint(equalTo: pillContentContainer.topAnchor, constant: 10),
            header.leadingAnchor.constraint(equalTo: pillContentContainer.leadingAnchor, constant: 14),
            header.trailingAnchor.constraint(equalTo: pillContentContainer.trailingAnchor, constant: -12),
            header.heightAnchor.constraint(equalToConstant: 26),

            body.topAnchor.constraint(equalTo: header.bottomAnchor, constant: 4),
            body.leadingAnchor.constraint(equalTo: pillContentContainer.leadingAnchor),
            body.trailingAnchor.constraint(equalTo: pillContentContainer.trailingAnchor),
            body.bottomAnchor.constraint(equalTo: pillContentContainer.bottomAnchor)
        ])

        // Reuse stadium controls inside body
        let toggleOrb = makeCircleButton(
            symbol: state.timerRunning ? "pause.fill" : "play.fill",
            size: 38,
            iconSize: 15,
            bg: ambient.withAlphaComponent(0.28),
            tint: .white,
            action: #selector(onTapToggleTimer)
        )
        let resetBtn = makeCircleButton(
            symbol: "arrow.counterclockwise",
            size: 38,
            iconSize: 15,
            bg: UIColor.white.withAlphaComponent(0.11),
            tint: .white,
            action: #selector(onTapResetTimer)
        )
        let clockLbl = makeLabel(formatDuration(state.timerSeconds), size: 30, weight: .bold, color: .white)
        clockLbl.font = UIFont.monospacedDigitSystemFont(ofSize: 30, weight: .bold)

        body.addSubview(toggleOrb)
        body.addSubview(resetBtn)
        body.addSubview(clockLbl)

        NSLayoutConstraint.activate([
            toggleOrb.leadingAnchor.constraint(equalTo: body.leadingAnchor, constant: 16),
            toggleOrb.centerYAnchor.constraint(equalTo: body.centerYAnchor),
            resetBtn.leadingAnchor.constraint(equalTo: toggleOrb.trailingAnchor, constant: 10),
            resetBtn.centerYAnchor.constraint(equalTo: body.centerYAnchor),
            clockLbl.trailingAnchor.constraint(equalTo: body.trailingAnchor, constant: -18),
            clockLbl.centerYAnchor.constraint(equalTo: body.centerYAnchor)
        ])
    }

    private func buildExpandedShelfContent(includeTabSwitcher: Bool, ambient: UIColor) {
        let rootStack = UIStackView()
        rootStack.translatesAutoresizingMaskIntoConstraints = false
        rootStack.axis = .vertical
        rootStack.spacing = 8
        pillContentContainer.addSubview(rootStack)

        NSLayoutConstraint.activate([
            rootStack.topAnchor.constraint(equalTo: pillContentContainer.topAnchor, constant: 12),
            rootStack.leadingAnchor.constraint(equalTo: pillContentContainer.leadingAnchor, constant: 14),
            rootStack.trailingAnchor.constraint(equalTo: pillContentContainer.trailingAnchor, constant: -14),
            rootStack.bottomAnchor.constraint(equalTo: pillContentContainer.bottomAnchor, constant: -12)
        ])

        if includeTabSwitcher {
            rootStack.addArrangedSubview(makeExpandedTabHeader(activeTab: "shelf"))
        } else {
            let headRow = UIStackView()
            headRow.axis = .horizontal
            headRow.alignment = .center
            headRow.spacing = 6

            let icon = makeSymbolIcon("tray.full.fill", size: 15, color: ambient)
            let title = makeLabel(
                state.isEnglish ? "Shelf · \(state.shelfItems.count)" : "Kệ tạm · \(state.shelfItems.count)",
                size: 13,
                weight: .bold,
                color: .white
            )
            let spacer = UIView()
            spacer.setContentHuggingPriority(.defaultLow, for: .horizontal)
            let clearBtn = makePillButton(
                title: state.isEnglish ? "Clear" : "Xóa hết",
                symbol: "trash",
                bg: UIColor(red: 244/255, green: 63/255, blue: 94/255, alpha: 0.18),
                tint: UIColor(red: 253/255, green: 164/255, blue: 175/255, alpha: 1),
                action: #selector(onTapShelfClear)
            )
            let collapseBtn = makeCircleButton(symbol: "chevron.up", size: 24, iconSize: 11, bg: UIColor.white.withAlphaComponent(0.10), tint: .white, action: #selector(onTapCollapse))

            headRow.addArrangedSubview(icon)
            headRow.addArrangedSubview(title)
            headRow.addArrangedSubview(spacer)
            headRow.addArrangedSubview(clearBtn)
            headRow.addArrangedSubview(collapseBtn)
            rootStack.addArrangedSubview(headRow)
        }

        // Up to 3 file rows
        for (idx, item) in state.shelfItems.prefix(3).enumerated() {
            let fileCard = UIView()
            fileCard.backgroundColor = UIColor.white.withAlphaComponent(0.06)
            fileCard.layer.cornerRadius = 12
            fileCard.heightAnchor.constraint(equalToConstant: 36).isActive = true

            let nameLbl = makeLabel(item.name, size: 12.5, weight: .semibold, color: .white)
            nameLbl.lineBreakMode = .byTruncatingMiddle
            let rmBtn = makeCircleButton(symbol: "xmark", size: 22, iconSize: 10, bg: UIColor.white.withAlphaComponent(0.08), tint: UIColor.white.withAlphaComponent(0.72), action: #selector(onTapRemoveShelfItem(_:)))
            rmBtn.tag = idx

            fileCard.addSubview(nameLbl)
            fileCard.addSubview(rmBtn)
            NSLayoutConstraint.activate([
                nameLbl.leadingAnchor.constraint(equalTo: fileCard.leadingAnchor, constant: 12),
                nameLbl.centerYAnchor.constraint(equalTo: fileCard.centerYAnchor),
                nameLbl.trailingAnchor.constraint(equalTo: rmBtn.leadingAnchor, constant: -8),
                rmBtn.trailingAnchor.constraint(equalTo: fileCard.trailingAnchor, constant: -8),
                rmBtn.centerYAnchor.constraint(equalTo: fileCard.centerYAnchor)
            ])
            rootStack.addArrangedSubview(fileCard)
        }

        // 4 Sleek smoked-glass action tiles
        let actionRow = UIStackView()
        actionRow.axis = .horizontal
        actionRow.distribution = .fillEqually
        actionRow.spacing = 6

        let tiles: [(title: String, symbol: String, color: UIColor, sel: Selector)] = [
            ("Drive", "icloud.and.arrow.up.fill", UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 1), #selector(onTapShelfDrive)),
            ("Workspace", "folder.fill.badge.plus", UIColor(red: 52/255, green: 211/255, blue: 153/255, alpha: 1), #selector(onTapShelfWorkspace)),
            (state.isEnglish ? "Ask AI" : "Hỏi AI", "sparkles", UIColor(red: 192/255, green: 132/255, blue: 252/255, alpha: 1), #selector(onTapShelfAi)),
            (".ZIP", "archivebox.fill", UIColor(red: 251/255, green: 191/255, blue: 36/255, alpha: 1), #selector(onTapShelfZip))
        ]

        for tile in tiles {
            let btn = UIButton(type: .system)
            btn.backgroundColor = tile.color.withAlphaComponent(0.14)
            btn.layer.cornerRadius = 14
            btn.heightAnchor.constraint(equalToConstant: 46).isActive = true
            btn.addTarget(self, action: tile.sel, for: .touchUpInside)

            let stack = UIStackView()
            stack.translatesAutoresizingMaskIntoConstraints = false
            stack.axis = .vertical
            stack.alignment = .center
            stack.spacing = 3
            stack.isUserInteractionEnabled = false
            stack.addArrangedSubview(makeSymbolIcon(tile.symbol, size: 15, color: tile.color))
            stack.addArrangedSubview(makeLabel(tile.title, size: 10, weight: .semibold, color: UIColor.white.withAlphaComponent(0.9)))
            btn.addSubview(stack)

            NSLayoutConstraint.activate([
                stack.centerXAnchor.constraint(equalTo: btn.centerXAnchor),
                stack.centerYAnchor.constraint(equalTo: btn.centerYAnchor)
            ])
            actionRow.addArrangedSubview(btn)
        }
        rootStack.addArrangedSubview(actionRow)
    }

    private func makeExpandedTabHeader(activeTab: String) -> UIStackView {
        let header = UIStackView()
        header.translatesAutoresizingMaskIntoConstraints = false
        header.axis = .horizontal
        header.alignment = .center
        header.spacing = 6

        let timerTab = makePillButton(
            title: formatDuration(state.timerSeconds),
            symbol: "timer",
            bg: activeTab == "timer" ? UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 0.22) : UIColor.white.withAlphaComponent(0.06),
            tint: activeTab == "timer" ? UIColor(red: 186/255, green: 230/255, blue: 253/255, alpha: 1) : UIColor.white.withAlphaComponent(0.65),
            action: #selector(onTapExpandTimer)
        )
        let shelfTab = makePillButton(
            title: state.isEnglish ? "Shelf \(state.shelfItems.count)" : "Kệ tạm \(state.shelfItems.count)",
            symbol: "tray.full.fill",
            bg: activeTab == "shelf" ? UIColor(red: 251/255, green: 191/255, blue: 36/255, alpha: 0.22) : UIColor.white.withAlphaComponent(0.06),
            tint: activeTab == "shelf" ? UIColor(red: 253/255, green: 230/255, blue: 138/255, alpha: 1) : UIColor.white.withAlphaComponent(0.65),
            action: #selector(onTapExpandShelf)
        )
        let spacer = UIView()
        spacer.setContentHuggingPriority(.defaultLow, for: .horizontal)
        let collapseBtn = makeCircleButton(symbol: "chevron.up", size: 24, iconSize: 11, bg: UIColor.white.withAlphaComponent(0.10), tint: .white, action: #selector(onTapCollapse))

        header.addArrangedSubview(timerTab)
        header.addArrangedSubview(shelfTab)
        header.addArrangedSubview(spacer)
        header.addArrangedSubview(collapseBtn)
        return header
    }

    // MARK: - UIKit Micro-Builders

    private func makeSymbolIcon(_ name: String, size: CGFloat, color: UIColor) -> UIImageView {
        let cfg = UIImage.SymbolConfiguration(pointSize: size, weight: .semibold)
        let iv = UIImageView(image: UIImage(systemName: name, withConfiguration: cfg))
        iv.translatesAutoresizingMaskIntoConstraints = false
        iv.tintColor = color
        iv.contentMode = .scaleAspectFit
        iv.setContentHuggingPriority(.required, for: .horizontal)
        iv.setContentCompressionResistancePriority(.required, for: .horizontal)
        return iv
    }

    private func makeLabel(_ text: String, size: CGFloat, weight: UIFont.Weight, color: UIColor) -> UILabel {
        let lbl = UILabel()
        lbl.translatesAutoresizingMaskIntoConstraints = false
        lbl.text = text
        lbl.font = UIFont.systemFont(ofSize: size, weight: weight)
        lbl.textColor = color
        return lbl
    }

    private func makeCircleButton(symbol: String, size: CGFloat, iconSize: CGFloat, bg: UIColor, tint: UIColor, action: Selector) -> UIButton {
        let btn = UIButton(type: .system)
        btn.translatesAutoresizingMaskIntoConstraints = false
        btn.backgroundColor = bg
        btn.tintColor = tint
        btn.layer.cornerRadius = size * 0.5
        let cfg = UIImage.SymbolConfiguration(pointSize: iconSize, weight: .bold)
        btn.setImage(UIImage(systemName: symbol, withConfiguration: cfg), for: .normal)
        btn.widthAnchor.constraint(equalToConstant: size).isActive = true
        btn.heightAnchor.constraint(equalToConstant: size).isActive = true
        btn.addTarget(self, action: action, for: .touchUpInside)
        return btn
    }

    private func makePillButton(title: String, symbol: String?, bg: UIColor, tint: UIColor, action: Selector) -> UIButton {
        let btn = UIButton(type: .system)
        btn.translatesAutoresizingMaskIntoConstraints = false
        btn.backgroundColor = bg
        btn.tintColor = tint
        btn.setTitleColor(tint, for: .normal)
        btn.titleLabel?.font = UIFont.systemFont(ofSize: 11, weight: .bold)
        btn.layer.cornerRadius = 12
        btn.contentEdgeInsets = UIEdgeInsets(top: 4, left: 9, bottom: 4, right: 9)
        if let sym = symbol {
            let cfg = UIImage.SymbolConfiguration(pointSize: 10.5, weight: .bold)
            btn.setImage(UIImage(systemName: sym, withConfiguration: cfg), for: .normal)
            btn.setTitle(" \(title)", for: .normal)
        } else {
            btn.setTitle(title, for: .normal)
        }
        btn.setContentHuggingPriority(.required, for: .horizontal)
        btn.setContentCompressionResistancePriority(.required, for: .horizontal)
        btn.addTarget(self, action: action, for: .touchUpInside)
        return btn
    }

    // MARK: - Actions back to JS

    private func emitAction(_ action: String, extra: [String: Any] = [:]) {
        let haptic = UIImpactFeedbackGenerator(style: .light)
        haptic.impactOccurred()
        var payload: [String: Any] = ["action": action]
        for (k, v) in extra { payload[k] = v }
        plugin?.notifyListeners("nativeIslandAction", data: payload)
    }

    @objc private func onTapCollapse() { setExpanded(false) }
    @objc private func onTapExpandTimer() { setExpanded(!isExpanded || expandedTab != "timer", tab: "timer") }
    @objc private func onTapExpandShelf() { setExpanded(!isExpanded || expandedTab != "shelf", tab: "shelf") }
    @objc private func onTapToggleTimer() { emitAction("toggle-timer") }
    @objc private func onTapResetTimer() { setExpanded(false); emitAction("reset-timer") }
    @objc private func onTapKill() { emitAction("kill") }
    @objc private func onTapRun() { emitAction("run") }
    @objc private func onTapExitZen() { emitAction("exit-zen") }
    @objc private func onTapShelfDrive() { setExpanded(false); emitAction("shelf-drive") }
    @objc private func onTapShelfWorkspace() { setExpanded(false); emitAction("shelf-workspace") }
    @objc private func onTapShelfAi() { setExpanded(false); emitAction("shelf-ai") }
    @objc private func onTapShelfZip() { setExpanded(false); emitAction("shelf-zip") }
    @objc private func onTapShelfClear() { setExpanded(false); emitAction("shelf-clear") }
    @objc private func onTapCopyLink() { emitAction("copy-drive-link", extra: ["url": state.linkUrl]) }
    @objc private func onTapPrimaryOpen() {
        if !state.openPanelAction.isEmpty {
            emitAction(state.openPanelAction)
        }
    }
    @objc private func onTapCancelOrDismiss() {
        switch state.mode {
        case "drive-upload":
            emitAction(state.status == "uploading" ? "cancel-drive-upload" : "dismiss-drive-upload")
        case "cloud-sync":
            emitAction("dismiss-sync")
        case "ai-live":
            emitAction("dismiss-ai")
        default:
            break
        }
    }
    @objc private func onTapRemoveShelfItem(_ sender: UIButton) {
        let idx = sender.tag
        guard idx >= 0 && idx < state.shelfItems.count else { return }
        emitAction("shelf-remove", extra: ["id": state.shelfItems[idx].id])
    }
}

extension NativeMotionPlugin {

    internal func setupNativeDynamicIsland() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if self.nativeDynamicIslandController == nil {
                self.nativeDynamicIslandController = NativeDynamicIslandController(plugin: self)
            }
        }
    }

    internal func teardownNativeDynamicIsland() {
        DispatchQueue.main.async { [weak self] in
            (self?.nativeDynamicIslandController as? NativeDynamicIslandController)?.teardown()
            self?.nativeDynamicIslandController = nil
        }
    }

    internal func updateNativeDynamicIslandDrag(active: Bool, slot: String?) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if self.nativeDynamicIslandController == nil {
                self.nativeDynamicIslandController = NativeDynamicIslandController(plugin: self)
            }
            (self.nativeDynamicIslandController as? NativeDynamicIslandController)?
                .updateNativeDrag(active: active, slot: slot)
        }
    }

    @objc func syncNativeDynamicIsland(_ call: CAPPluginCall) {
        var raw: [String: Any] = [
            "mode": call.getString("mode") ?? "hidden",
            "tone": call.getString("tone") ?? "info",
            "title": call.getString("title") ?? "",
            "subtitle": call.getString("subtitle") ?? "",
            "badge": call.getString("badge") ?? "",
            "progress": call.getDouble("progress") ?? 0,
            "accentHex": call.getString("accentHex") ?? "#38BDF8",
            "provider": call.getString("provider") ?? "",
            "status": call.getString("status") ?? "",
            "linkUrl": call.getString("linkUrl") ?? "",
            "canCancel": call.getBool("canCancel") ?? false,
            "canOpenPanel": call.getBool("canOpenPanel") ?? false,
            "openPanelAction": call.getString("openPanelAction") ?? "",
            "canStop": call.getBool("canStop") ?? false,
            "timerSeconds": call.getInt("timerSeconds") ?? 0,
            "timerTargetMinutes": call.getInt("timerTargetMinutes") ?? 25,
            "timerMode": call.getString("timerMode") ?? "countdown",
            "timerRunning": call.getBool("timerRunning") ?? false,
            "timerFinished": call.getBool("timerFinished") ?? false,
            "isEnglish": call.getBool("isEnglish") ?? false
        ]
        if let dragActive = call.getBool("dragActive") {
            raw["dragActive"] = dragActive
        }
        if let dragLabel = call.getString("dragLabel") {
            raw["dragLabel"] = dragLabel
        }
        if let hovered = call.getString("hoveredSlot") {
            raw["hoveredSlot"] = hovered
        }
        if let shelf = call.getArray("shelfItems") as? [[String: Any]] {
            raw["shelfItems"] = shelf
        }

        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve(["synced": false])
                return
            }
            if self.nativeDynamicIslandController == nil {
                self.nativeDynamicIslandController = NativeDynamicIslandController(plugin: self)
            }
            (self.nativeDynamicIslandController as? NativeDynamicIslandController)?.applyPayload(raw)
            call.resolve(["synced": true])
        }
    }
}
