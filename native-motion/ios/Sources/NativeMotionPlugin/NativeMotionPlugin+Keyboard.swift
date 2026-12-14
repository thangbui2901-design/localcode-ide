import Foundation
import UIKit
import Capacitor

// MARK: - Responder-Chain Bridge for Authentic iPadOS Magic Keyboard UIKeyCommands

internal extension Notification.Name {
    static let lciNativeKeyCommandTriggered = Notification.Name("com.localcode.ide.nativeKeyCommandTriggered")
}

internal extension UIViewController {
    @objc func lci_handleNativeKeyCommand(_ sender: UIKeyCommand) {
        NotificationCenter.default.post(name: .lciNativeKeyCommandTriggered, object: sender)
    }
}

// MARK: - Group 1 (#4): Native iPadOS Keyboard Coding Bar & System UIKeyCommands

extension NativeMotionPlugin {

    private struct CodingKeySpec {
        let label: String
        let payload: String
        let action: String // "insert" | "undo" | "dismiss"
        let isAccent: Bool
    }

    private static let defaultCodingKeys: [CodingKeySpec] = [
        CodingKeySpec(label: "⇥", payload: "  ", action: "insert", isAccent: true),
        CodingKeySpec(label: "{", payload: "{", action: "insert", isAccent: false),
        CodingKeySpec(label: "}", payload: "}", action: "insert", isAccent: false),
        CodingKeySpec(label: "(", payload: "(", action: "insert", isAccent: false),
        CodingKeySpec(label: ")", payload: ")", action: "insert", isAccent: false),
        CodingKeySpec(label: "[", payload: "[", action: "insert", isAccent: false),
        CodingKeySpec(label: "]", payload: "]", action: "insert", isAccent: false),
        CodingKeySpec(label: ";", payload: ";", action: "insert", isAccent: false),
        CodingKeySpec(label: ":", payload: ":", action: "insert", isAccent: false),
        CodingKeySpec(label: "\"", payload: "\"", action: "insert", isAccent: false),
        CodingKeySpec(label: "'", payload: "'", action: "insert", isAccent: false),
        CodingKeySpec(label: "=", payload: "=", action: "insert", isAccent: false),
        CodingKeySpec(label: "->", payload: "->", action: "insert", isAccent: false),
        CodingKeySpec(label: "//", payload: "// ", action: "insert", isAccent: false),
        CodingKeySpec(label: "<", payload: "<", action: "insert", isAccent: false),
        CodingKeySpec(label: ">", payload: ">", action: "insert", isAccent: false),
        CodingKeySpec(label: "!", payload: "!", action: "insert", isAccent: false),
        CodingKeySpec(label: "&", payload: "&", action: "insert", isAccent: false),
        CodingKeySpec(label: "|", payload: "|", action: "insert", isAccent: false),
        CodingKeySpec(label: "↩", payload: "", action: "undo", isAccent: false),
        CodingKeySpec(label: "⌄", payload: "", action: "dismiss", isAccent: false)
    ]

    internal func setupNativeKeyboardObservers() {
        let nc = NotificationCenter.default

        let willChange = nc.addObserver(
            forName: UIResponder.keyboardWillChangeFrameNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            self?.handleKeyboardFrameNotification(note, hiding: false)
        }

        let willHide = nc.addObserver(
            forName: UIResponder.keyboardWillHideNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            self?.handleKeyboardFrameNotification(note, hiding: true)
        }

        let keyCmdObs = nc.addObserver(
            forName: .lciNativeKeyCommandTriggered,
            object: nil,
            queue: .main
        ) { [weak self] note in
            guard let self = self,
                  let cmd = note.object as? UIKeyCommand,
                  let cmdId = cmd.propertyList as? String else { return }
            self.notifyListeners("nativeKeyCommand", data: ["id": cmdId])
        }

        keyboardObservers = [willChange, willHide]
        keyCommandObserver = keyCmdObs
    }

    internal func teardownNativeKeyboardAndCommands() {
        let nc = NotificationCenter.default
        for obs in keyboardObservers {
            nc.removeObserver(obs)
        }
        keyboardObservers.removeAll()

        if let cmdObs = keyCommandObserver {
            nc.removeObserver(cmdObs)
            keyCommandObserver = nil
        }

        DispatchQueue.main.async { [weak self] in
            self?.nativeKeyboardBarView?.removeFromSuperview()
            self?.nativeKeyboardBarView = nil
            if let vc = self?.bridge?.viewController {
                for cmd in self?.registeredKeyCommands ?? [] {
                    vc.removeKeyCommand(cmd)
                }
            }
            self?.registeredKeyCommands.removeAll()
        }
    }

    @objc func configureNativeKeyboardBar(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? true
        let isDark = call.getBool("isDark") ?? true
        let accentHex = call.getString("accentHex") ?? "#3B82F6"

        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve()
                return
            }
            let styleChanged = (self.nativeKeyboardBarDark != isDark) || (self.nativeKeyboardBarAccentHex != accentHex)
            self.nativeKeyboardBarEnabled = enabled
            self.nativeKeyboardBarDark = isDark
            self.nativeKeyboardBarAccentHex = accentHex

            if !enabled {
                self.nativeKeyboardBarView?.isHidden = true
            } else if styleChanged, self.nativeKeyboardBarView != nil {
                // Rebuild bar lazily on next keyboard appearance with refreshed theme colors
                self.nativeKeyboardBarView?.removeFromSuperview()
                self.nativeKeyboardBarView = nil
            }
            call.resolve(["configured": true])
        }
    }

    private func ensureNativeKeyboardBar(in hostView: UIView) -> UIVisualEffectView {
        if let existing = nativeKeyboardBarView {
            if existing.superview !== hostView {
                hostView.addSubview(existing)
            }
            return existing
        }

        let blurStyle: UIBlurEffect.Style = nativeKeyboardBarDark ? .systemChromeMaterialDark : .systemChromeMaterialLight
        let bar = UIVisualEffectView(effect: UIBlurEffect(style: blurStyle))
        bar.clipsToBounds = true
        bar.isHidden = true

        let hairline = UIView()
        hairline.backgroundColor = nativeKeyboardBarDark
            ? UIColor.white.withAlphaComponent(0.10)
            : UIColor.black.withAlphaComponent(0.08)
        hairline.translatesAutoresizingMaskIntoConstraints = false
        bar.contentView.addSubview(hairline)

        let scroll = UIScrollView()
        scroll.showsHorizontalScrollIndicator = false
        scroll.alwaysBounceHorizontal = true
        scroll.translatesAutoresizingMaskIntoConstraints = false
        bar.contentView.addSubview(scroll)

        let stack = UIStackView()
        stack.axis = .horizontal
        stack.alignment = .center
        stack.spacing = 6
        stack.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(stack)

        let keyBg = nativeKeyboardBarDark
            ? UIColor.white.withAlphaComponent(0.10)
            : UIColor.black.withAlphaComponent(0.06)
        let keyFg = nativeKeyboardBarDark ? UIColor.white : UIColor(red: 15/255, green: 23/255, blue: 42/255, alpha: 1)

        for (index, spec) in Self.defaultCodingKeys.enumerated() {
            let btn = UIButton(type: .system)
            btn.tag = index
            btn.setTitle(spec.label, for: .normal)
            btn.titleLabel?.font = UIFont.monospacedSystemFont(ofSize: 14, weight: .semibold)
            btn.backgroundColor = spec.isAccent ? UIColor.systemBlue.withAlphaComponent(0.22) : keyBg
            btn.setTitleColor(spec.isAccent ? UIColor.systemBlue : keyFg, for: .normal)
            btn.layer.cornerRadius = 9
            btn.contentEdgeInsets = UIEdgeInsets(top: 6, left: 11, bottom: 6, right: 11)
            btn.translatesAutoresizingMaskIntoConstraints = false
            btn.heightAnchor.constraint(equalToConstant: 32).isActive = true
            btn.addTarget(self, action: #selector(handleNativeCodingKeyTap(_:)), for: .touchUpInside)
            stack.addArrangedSubview(btn)
        }

        NSLayoutConstraint.activate([
            hairline.topAnchor.constraint(equalTo: bar.contentView.topAnchor),
            hairline.leadingAnchor.constraint(equalTo: bar.contentView.leadingAnchor),
            hairline.trailingAnchor.constraint(equalTo: bar.contentView.trailingAnchor),
            hairline.heightAnchor.constraint(equalToConstant: 0.5),

            scroll.topAnchor.constraint(equalTo: bar.contentView.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: bar.contentView.bottomAnchor),
            scroll.leadingAnchor.constraint(equalTo: bar.contentView.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: bar.contentView.trailingAnchor),

            stack.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            stack.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor, constant: 10),
            stack.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor, constant: -10),
            stack.heightAnchor.constraint(equalTo: scroll.frameLayoutGuide.heightAnchor)
        ])

        hostView.addSubview(bar)
        self.nativeKeyboardBarView = bar
        return bar
    }

    @objc private func handleNativeCodingKeyTap(_ sender: UIButton) {
        guard sender.tag >= 0, sender.tag < Self.defaultCodingKeys.count else { return }
        let spec = Self.defaultCodingKeys[sender.tag]

        let haptic = UIImpactFeedbackGenerator(style: .light)
        haptic.impactOccurred()

        if spec.action == "dismiss" {
            bridge?.webView?.endEditing(true)
            bridge?.viewController?.view.endEditing(true)
            return
        }

        notifyListeners("nativeKeyInsert", data: [
            "action": spec.action,
            "text": spec.payload
        ])
    }

    private func handleKeyboardFrameNotification(_ notification: Notification, hiding: Bool) {
        guard let hostView = bridge?.viewController?.view else { return }

        guard nativeKeyboardBarEnabled else {
            nativeKeyboardBarView?.isHidden = true
            return
        }

        guard let userInfo = notification.userInfo,
              let endFrameScreen = (userInfo[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue else {
            return
        }

        let duration = (userInfo[UIResponder.keyboardAnimationDurationUserInfoKey] as? NSNumber)?.doubleValue ?? 0.25
        let curveRaw = (userInfo[UIResponder.keyboardAnimationCurveUserInfoKey] as? NSNumber)?.uintValue ?? 7
        let options = UIView.AnimationOptions(rawValue: curveRaw << 16).union(.beginFromCurrentState)

        let endFrame = hostView.convert(endFrameScreen, from: nil)
        let overlapHeight = max(0, hostView.bounds.maxY - endFrame.minY)
        // If overlap < 100pt (e.g. external Magic Keyboard connected or keyboard hidden), keep software bar hidden
        let shouldShow = !hiding && overlapHeight >= 100

        let bar = ensureNativeKeyboardBar(in: hostView)
        let barH = nativeKeyboardBarHeight
        let targetY = shouldShow ? max(hostView.safeAreaInsets.top, endFrame.minY - barH) : hostView.bounds.maxY
        let targetFrame = CGRect(x: 0, y: targetY, width: hostView.bounds.width, height: barH)

        if shouldShow && bar.isHidden {
            bar.frame = CGRect(x: 0, y: hostView.bounds.maxY, width: hostView.bounds.width, height: barH)
            bar.alpha = 0
            bar.isHidden = false
        }

        UIView.animate(withDuration: duration, delay: 0, options: options, animations: {
            bar.frame = targetFrame
            bar.alpha = shouldShow ? 1 : 0
        }, completion: { _ in
            if !shouldShow {
                bar.isHidden = true
            }
        })
    }

    // MARK: - Native Magic Keyboard UIKeyCommand Registration (iPadOS Hold-⌘ Shortcuts HUD)

    @objc func registerKeyCommands(_ call: CAPPluginCall) {
        let items = call.getArray("commands") as? [[String: Any]] ?? []

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let vc = self.bridge?.viewController else {
                call.resolve(["registered": 0])
                return
            }

            // Clear previous commands cleanly
            for old in self.registeredKeyCommands {
                vc.removeKeyCommand(old)
            }
            self.registeredKeyCommands.removeAll()

            for entry in items {
                guard let id = entry["id"] as? String,
                      let input = entry["input"] as? String,
                      let title = entry["title"] as? String else { continue }

                var flags: UIKeyModifierFlags = []
                let modList = entry["modifiers"] as? [String] ?? ["command"]
                for m in modList {
                    switch m.lowercased() {
                    case "command", "cmd", "meta": flags.insert(.command)
                    case "shift": flags.insert(.shift)
                    case "alternate", "alt", "option": flags.insert(.alternate)
                    case "control", "ctrl": flags.insert(.control)
                    default: break
                    }
                }

                let cmd = UIKeyCommand(
                    title: title,
                    image: nil,
                    action: #selector(UIViewController.lci_handleNativeKeyCommand(_:)),
                    input: input,
                    modifierFlags: flags,
                    propertyList: id
                )
                if #available(iOS 15.0, *) {
                    cmd.wantsPriorityOverSystemBehavior = true
                }
                vc.addKeyCommand(cmd)
                self.registeredKeyCommands.append(cmd)
            }

            call.resolve(["registered": self.registeredKeyCommands.count])
        }
    }
}
