import Foundation
import UIKit
import QuartzCore
import Capacitor

// MARK: - Group 7 (Package 2): Native Hardware-Glass Bottom Sheets (Theme Studio & Pomodoro Focus Timer)
// Powered by UIVisualEffectView (.systemUltraThinMaterialDark / .systemMaterialLight) + UISheetPresentationController (iOS 15+)
// Locked 60fps on iPhone XS Max / 120fps ProMotion on iPad Pro with zero WebKit blur cost.

private struct NativeThemeOption {
    let id: String
    let name: String
    let mode: String // "dark" | "light"
    let bgHex: String
    let panelHex: String
    let accentHex: String
}

private final class NativeThemeSheetViewController: UIViewController {
    private let themes: [NativeThemeOption]
    private var activeThemeId: String
    private var uiDensity: String
    private var isFocusMode: Bool
    private let isDarkUi: Bool
    private let isEnglish: Bool
    private let hexParser: (String?, UIColor) -> UIColor
    private let onComplete: ([String: Any]) -> Void

    private var filterIndex: Int = 0 // 0=All, 1=Dark, 2=Light
    private var didResolve: Bool = false

    private let gridStack = UIStackView()
    private let densityBtn = UIButton(type: .system)
    private let zenBtn = UIButton(type: .system)

    init(
        themes: [NativeThemeOption],
        activeThemeId: String,
        uiDensity: String,
        isFocusMode: Bool,
        isDarkUi: Bool,
        isEnglish: Bool,
        hexParser: @escaping (String?, UIColor) -> UIColor,
        onComplete: @escaping ([String: Any]) -> Void
    ) {
        self.themes = themes
        self.activeThemeId = activeThemeId
        self.uiDensity = uiDensity
        self.isFocusMode = isFocusMode
        self.isDarkUi = isDarkUi
        self.isEnglish = isEnglish
        self.hexParser = hexParser
        self.onComplete = onComplete
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = isDarkUi ? .dark : .light
        view.backgroundColor = .clear

        let blurStyle: UIBlurEffect.Style = isDarkUi ? .systemUltraThinMaterialDark : .systemMaterialLight
        let blurView = UIVisualEffectView(effect: UIBlurEffect(style: blurStyle))
        blurView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(blurView)

        let tintOverlay = UIView()
        tintOverlay.translatesAutoresizingMaskIntoConstraints = false
        tintOverlay.backgroundColor = isDarkUi
            ? UIColor(red: 10/255, green: 12/255, blue: 20/255, alpha: 0.42)
            : UIColor(white: 1.0, alpha: 0.35)
        tintOverlay.isUserInteractionEnabled = false
        view.addSubview(tintOverlay)

        // Header Row
        let titleLbl = UILabel()
        titleLbl.translatesAutoresizingMaskIntoConstraints = false
        titleLbl.text = isEnglish ? "Theme Studio" : "Studio Giao diện"
        titleLbl.font = UIFont.systemFont(ofSize: 18, weight: .bold)
        titleLbl.textColor = isDarkUi ? .white : .label

        let closeBtn = UIButton(type: .system)
        closeBtn.translatesAutoresizingMaskIntoConstraints = false
        let closeCfg = UIImage.SymbolConfiguration(pointSize: 13, weight: .bold)
        closeBtn.setImage(UIImage(systemName: "xmark", withConfiguration: closeCfg), for: .normal)
        closeBtn.tintColor = isDarkUi ? UIColor.white.withAlphaComponent(0.75) : .secondaryLabel
        closeBtn.backgroundColor = isDarkUi ? UIColor.white.withAlphaComponent(0.10) : UIColor.black.withAlphaComponent(0.06)
        closeBtn.layer.cornerRadius = 15
        closeBtn.addTarget(self, action: #selector(onTapClose), for: .touchUpInside)

        // Segmented Filter
        let seg = UISegmentedControl(items: isEnglish ? ["All", "Dark", "Light"] : ["Tất cả", "Tối", "Sáng"])
        seg.translatesAutoresizingMaskIntoConstraints = false
        seg.selectedSegmentIndex = 0
        seg.addTarget(self, action: #selector(onFilterChanged(_:)), for: .valueChanged)

        // Scrollable Theme Grid
        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        scroll.showsVerticalScrollIndicator = false
        scroll.alwaysBounceVertical = true

        gridStack.translatesAutoresizingMaskIntoConstraints = false
        gridStack.axis = .vertical
        gridStack.spacing = 10
        scroll.addSubview(gridStack)

        // Bottom Controls Bar (Density / Zen / Settings)
        let bottomRow = UIStackView()
        bottomRow.translatesAutoresizingMaskIntoConstraints = false
        bottomRow.axis = .horizontal
        bottomRow.distribution = .fillEqually
        bottomRow.spacing = 8

        configureActionPill(
            densityBtn,
            title: uiDensity == "compact" ? (isEnglish ? "Compact" : "Gọn") : "Bento",
            symbol: "rectangle.grid.2x2.fill",
            active: uiDensity == "compact",
            action: #selector(onTapToggleDensity)
        )
        configureActionPill(
            zenBtn,
            title: isFocusMode ? (isEnglish ? "Exit Zen" : "Thoát Zen") : "Zen Mode",
            symbol: isFocusMode ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right",
            active: isFocusMode,
            action: #selector(onTapToggleZen)
        )
        let settingsBtn = UIButton(type: .system)
        configureActionPill(
            settingsBtn,
            title: isEnglish ? "Settings" : "Cài đặt",
            symbol: "slider.horizontal.3",
            active: false,
            action: #selector(onTapSettings)
        )

        bottomRow.addArrangedSubview(densityBtn)
        bottomRow.addArrangedSubview(zenBtn)
        bottomRow.addArrangedSubview(settingsBtn)

        view.addSubview(titleLbl)
        view.addSubview(closeBtn)
        view.addSubview(seg)
        view.addSubview(scroll)
        view.addSubview(bottomRow)

        NSLayoutConstraint.activate([
            blurView.topAnchor.constraint(equalTo: view.topAnchor),
            blurView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            blurView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            blurView.bottomAnchor.constraint(equalTo: view.bottomAnchor),

            tintOverlay.topAnchor.constraint(equalTo: view.topAnchor),
            tintOverlay.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            tintOverlay.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            tintOverlay.bottomAnchor.constraint(equalTo: view.bottomAnchor),

            titleLbl.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 18),
            titleLbl.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 20),

            closeBtn.centerYAnchor.constraint(equalTo: titleLbl.centerYAnchor),
            closeBtn.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -18),
            closeBtn.widthAnchor.constraint(equalToConstant: 30),
            closeBtn.heightAnchor.constraint(equalToConstant: 30),

            seg.topAnchor.constraint(equalTo: titleLbl.bottomAnchor, constant: 14),
            seg.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 18),
            seg.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -18),
            seg.heightAnchor.constraint(equalToConstant: 32),

            scroll.topAnchor.constraint(equalTo: seg.bottomAnchor, constant: 14),
            scroll.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 18),
            scroll.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -18),
            scroll.bottomAnchor.constraint(equalTo: bottomRow.topAnchor, constant: -14),

            gridStack.topAnchor.constraint(equalTo: scroll.topAnchor),
            gridStack.leadingAnchor.constraint(equalTo: scroll.leadingAnchor),
            gridStack.trailingAnchor.constraint(equalTo: scroll.trailingAnchor),
            gridStack.bottomAnchor.constraint(equalTo: scroll.bottomAnchor),
            gridStack.widthAnchor.constraint(equalTo: scroll.widthAnchor),

            bottomRow.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 18),
            bottomRow.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -18),
            bottomRow.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -14),
            bottomRow.heightAnchor.constraint(equalToConstant: 42)
        ])

        rebuildThemeGrid()
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        if !didResolve {
            didResolve = true
            onComplete(["action": "cancel"])
        }
    }

    private func configureActionPill(_ btn: UIButton, title: String, symbol: String, active: Bool, action: Selector) {
        let cfg = UIImage.SymbolConfiguration(pointSize: 12.5, weight: .semibold)
        btn.setImage(UIImage(systemName: symbol, withConfiguration: cfg), for: .normal)
        btn.setTitle(" \(title)", for: .normal)
        btn.titleLabel?.font = UIFont.systemFont(ofSize: 12.5, weight: .semibold)
        btn.layer.cornerRadius = 14
        if active {
            btn.backgroundColor = UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 0.22)
            btn.tintColor = UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 1)
            btn.setTitleColor(UIColor(red: 56/255, green: 189/255, blue: 248/255, alpha: 1), for: .normal)
        } else {
            btn.backgroundColor = isDarkUi ? UIColor.white.withAlphaComponent(0.08) : UIColor.black.withAlphaComponent(0.06)
            btn.tintColor = isDarkUi ? UIColor.white.withAlphaComponent(0.88) : .label
            btn.setTitleColor(isDarkUi ? UIColor.white.withAlphaComponent(0.88) : .label, for: .normal)
        }
        btn.addTarget(self, action: action, for: .touchUpInside)
    }

    private func rebuildThemeGrid() {
        for view in gridStack.arrangedSubviews {
            gridStack.removeArrangedSubview(view)
            view.removeFromSuperview()
        }

        let filtered = themes.filter { item in
            if filterIndex == 1 { return item.mode == "dark" }
            if filterIndex == 2 { return item.mode == "light" }
            return true
        }

        var idx = 0
        while idx < filtered.count {
            let row = UIStackView()
            row.axis = .horizontal
            row.distribution = .fillEqually
            row.spacing = 10

            let leftItem = filtered[idx]
            row.addArrangedSubview(makeThemeCard(leftItem))

            if idx + 1 < filtered.count {
                row.addArrangedSubview(makeThemeCard(filtered[idx + 1]))
            } else {
                let spacer = UIView()
                spacer.isUserInteractionEnabled = false
                row.addArrangedSubview(spacer)
            }
            gridStack.addArrangedSubview(row)
            idx += 2
        }
    }

    private func makeThemeCard(_ item: NativeThemeOption) -> UIView {
        let isSelected = item.id == activeThemeId
        let bg = hexParser(item.bgHex, .black)
        let panel = hexParser(item.panelHex, .darkGray)
        let accent = hexParser(item.accentHex, .systemBlue)

        let card = UIButton(type: .custom)
        card.translatesAutoresizingMaskIntoConstraints = false
        card.backgroundColor = bg
        card.layer.cornerRadius = 18
        card.layer.borderWidth = isSelected ? 2.0 : 0.8
        card.layer.borderColor = isSelected
            ? accent.cgColor
            : (item.mode == "light" ? UIColor.black.withAlphaComponent(0.10).cgColor : UIColor.white.withAlphaComponent(0.10).cgColor)
        card.clipsToBounds = true
        card.heightAnchor.constraint(equalToConstant: 82).isActive = true
        card.accessibilityIdentifier = item.id
        card.addTarget(self, action: #selector(onTapThemeCard(_:)), for: .touchUpInside)

        // Mini IDE Preview Strip inside Card
        let strip = UIView()
        strip.translatesAutoresizingMaskIntoConstraints = false
        strip.backgroundColor = panel
        strip.layer.cornerRadius = 9
        strip.isUserInteractionEnabled = false
        card.addSubview(strip)

        let dot1 = UIView()
        dot1.translatesAutoresizingMaskIntoConstraints = false
        dot1.backgroundColor = accent
        dot1.layer.cornerRadius = 3
        strip.addSubview(dot1)

        let line1 = UIView()
        line1.translatesAutoresizingMaskIntoConstraints = false
        line1.backgroundColor = (item.mode == "light" ? UIColor.black : UIColor.white).withAlphaComponent(0.28)
        line1.layer.cornerRadius = 2
        strip.addSubview(line1)

        let line2 = UIView()
        line2.translatesAutoresizingMaskIntoConstraints = false
        line2.backgroundColor = accent.withAlphaComponent(0.65)
        line2.layer.cornerRadius = 2
        strip.addSubview(line2)

        let nameLbl = UILabel()
        nameLbl.translatesAutoresizingMaskIntoConstraints = false
        nameLbl.text = item.name
        nameLbl.font = UIFont.systemFont(ofSize: 13, weight: .bold)
        nameLbl.textColor = item.mode == "light" ? UIColor(red: 24/255, green: 24/255, blue: 32/255, alpha: 1) : .white
        nameLbl.isUserInteractionEnabled = false
        card.addSubview(nameLbl)

        let modeLbl = UILabel()
        modeLbl.translatesAutoresizingMaskIntoConstraints = false
        modeLbl.text = item.mode == "light" ? (isEnglish ? "Light" : "Sáng") : (isEnglish ? "Dark" : "Tối")
        modeLbl.font = UIFont.systemFont(ofSize: 10.5, weight: .medium)
        modeLbl.textColor = (item.mode == "light" ? UIColor.black : UIColor.white).withAlphaComponent(0.56)
        modeLbl.isUserInteractionEnabled = false
        card.addSubview(modeLbl)

        NSLayoutConstraint.activate([
            strip.topAnchor.constraint(equalTo: card.topAnchor, constant: 10),
            strip.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 10),
            strip.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -10),
            strip.heightAnchor.constraint(equalToConstant: 26),

            dot1.leadingAnchor.constraint(equalTo: strip.leadingAnchor, constant: 8),
            dot1.centerYAnchor.constraint(equalTo: strip.centerYAnchor),
            dot1.widthAnchor.constraint(equalToConstant: 6),
            dot1.heightAnchor.constraint(equalToConstant: 6),

            line1.leadingAnchor.constraint(equalTo: dot1.trailingAnchor, constant: 7),
            line1.centerYAnchor.constraint(equalTo: strip.centerYAnchor, constant: -3.5),
            line1.widthAnchor.constraint(equalToConstant: 46),
            line1.heightAnchor.constraint(equalToConstant: 3.5),

            line2.leadingAnchor.constraint(equalTo: dot1.trailingAnchor, constant: 7),
            line2.centerYAnchor.constraint(equalTo: strip.centerYAnchor, constant: 4),
            line2.widthAnchor.constraint(equalToConstant: 28),
            line2.heightAnchor.constraint(equalToConstant: 3.5),

            nameLbl.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 12),
            nameLbl.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -32),
            nameLbl.bottomAnchor.constraint(equalTo: modeLbl.topAnchor, constant: -1),

            modeLbl.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 12),
            modeLbl.bottomAnchor.constraint(equalTo: card.bottomAnchor, constant: -9)
        ])

        if isSelected {
            let checkCfg = UIImage.SymbolConfiguration(pointSize: 15, weight: .bold)
            let checkIv = UIImageView(image: UIImage(systemName: "checkmark.circle.fill", withConfiguration: checkCfg))
            checkIv.translatesAutoresizingMaskIntoConstraints = false
            checkIv.tintColor = accent
            checkIv.isUserInteractionEnabled = false
            card.addSubview(checkIv)
            NSLayoutConstraint.activate([
                checkIv.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -10),
                checkIv.bottomAnchor.constraint(equalTo: card.bottomAnchor, constant: -11)
            ])
        }

        return card
    }

    private func finishWith(_ payload: [String: Any]) {
        guard !didResolve else { return }
        didResolve = true
        let haptic = UISelectionFeedbackGenerator()
        haptic.selectionChanged()
        dismiss(animated: true) {
            self.onComplete(payload)
        }
    }

    @objc private func onFilterChanged(_ sender: UISegmentedControl) {
        let haptic = UISelectionFeedbackGenerator()
        haptic.selectionChanged()
        filterIndex = sender.selectedSegmentIndex
        rebuildThemeGrid()
    }

    @objc private func onTapThemeCard(_ sender: UIButton) {
        guard let themeId = sender.accessibilityIdentifier, !themeId.isEmpty else { return }
        finishWith(["action": "theme", "themeId": themeId])
    }

    @objc private func onTapToggleDensity() {
        let next = (uiDensity == "compact") ? "bento" : "compact"
        finishWith(["action": "density", "density": next])
    }

    @objc private func onTapToggleZen() {
        finishWith(["action": "zen"])
    }

    @objc private func onTapSettings() {
        finishWith(["action": "settings"])
    }

    @objc private func onTapClose() {
        finishWith(["action": "cancel"])
    }
}

// MARK: - Native Pomodoro & Focus Timer Sheet Controller

private final class NativeTimerSheetViewController: UIViewController {
    private weak var plugin: NativeMotionPlugin?
    private var mode: String
    private var targetMinutes: Int
    private var seconds: Int
    private var running: Bool
    private var finished: Bool
    private var soundEnabled: Bool
    private let isDarkUi: Bool
    private let isEnglish: Bool
    private let accentColor: UIColor
    private let onDismissComplete: () -> Void

    private var tickTimer: Timer?
    private var didDismiss = false

    private let modeSegment = UISegmentedControl()
    private let dialContainer = UIView()
    private let dialTrack = CAShapeLayer()
    private let dialProgress = CAShapeLayer()
    private let timeLabel = UILabel()
    private let statusLabel = UILabel()
    private let presetRow = UIStackView()
    private let primaryBtn = UIButton(type: .system)
    private let resetBtn = UIButton(type: .system)
    private let soundBtn = UIButton(type: .system)
    private let lapBtn = UIButton(type: .system)
    private var presetButtons: [(mins: Int, btn: UIButton)] = []

    init(
        plugin: NativeMotionPlugin,
        mode: String,
        targetMinutes: Int,
        seconds: Int,
        running: Bool,
        finished: Bool,
        soundEnabled: Bool,
        isDarkUi: Bool,
        isEnglish: Bool,
        accentColor: UIColor,
        onDismissComplete: @escaping () -> Void
    ) {
        self.plugin = plugin
        self.mode = mode
        self.targetMinutes = max(1, targetMinutes)
        self.seconds = max(0, seconds)
        self.running = running
        self.finished = finished
        self.soundEnabled = soundEnabled
        self.isDarkUi = isDarkUi
        self.isEnglish = isEnglish
        self.accentColor = accentColor
        self.onDismissComplete = onDismissComplete
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    deinit {
        tickTimer?.invalidate()
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = isDarkUi ? .dark : .light
        view.backgroundColor = .clear

        let blurStyle: UIBlurEffect.Style = isDarkUi ? .systemUltraThinMaterialDark : .systemMaterialLight
        let blurView = UIVisualEffectView(effect: UIBlurEffect(style: blurStyle))
        blurView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(blurView)

        let titleLbl = UILabel()
        titleLbl.translatesAutoresizingMaskIntoConstraints = false
        titleLbl.text = isEnglish ? "Focus Timer" : "Đồng hồ Tập trung"
        titleLbl.font = UIFont.systemFont(ofSize: 18, weight: .bold)
        titleLbl.textColor = isDarkUi ? .white : .label

        let closeBtn = UIButton(type: .system)
        closeBtn.translatesAutoresizingMaskIntoConstraints = false
        let closeCfg = UIImage.SymbolConfiguration(pointSize: 13, weight: .bold)
        closeBtn.setImage(UIImage(systemName: "xmark", withConfiguration: closeCfg), for: .normal)
        closeBtn.tintColor = isDarkUi ? UIColor.white.withAlphaComponent(0.75) : .secondaryLabel
        closeBtn.backgroundColor = isDarkUi ? UIColor.white.withAlphaComponent(0.10) : UIColor.black.withAlphaComponent(0.06)
        closeBtn.layer.cornerRadius = 15
        closeBtn.addTarget(self, action: #selector(onTapClose), for: .touchUpInside)

        modeSegment.translatesAutoresizingMaskIntoConstraints = false
        modeSegment.insertSegment(withTitle: isEnglish ? "Countdown" : "Đếm ngược", at: 0, animated: false)
        modeSegment.insertSegment(withTitle: isEnglish ? "Stopwatch" : "Bấm giờ", at: 1, animated: false)
        modeSegment.selectedSegmentIndex = (mode == "stopwatch") ? 1 : 0
        modeSegment.addTarget(self, action: #selector(onModeChanged), for: .valueChanged)

        // Concentric Circular Progress Dial
        dialContainer.translatesAutoresizingMaskIntoConstraints = false
        dialContainer.backgroundColor = .clear
        dialTrack.fillColor = UIColor.clear.cgColor
        dialTrack.strokeColor = (isDarkUi ? UIColor.white : UIColor.black).withAlphaComponent(0.10).cgColor
        dialTrack.lineWidth = 7.0
        dialContainer.layer.addSublayer(dialTrack)

        dialProgress.fillColor = UIColor.clear.cgColor
        dialProgress.strokeColor = accentColor.cgColor
        dialProgress.lineWidth = 7.0
        dialProgress.lineCap = .round
        dialContainer.layer.addSublayer(dialProgress)

        timeLabel.translatesAutoresizingMaskIntoConstraints = false
        timeLabel.font = UIFont.monospacedDigitSystemFont(ofSize: 38, weight: .bold)
        timeLabel.textColor = isDarkUi ? .white : .label
        timeLabel.textAlignment = .center
        dialContainer.addSubview(timeLabel)

        statusLabel.translatesAutoresizingMaskIntoConstraints = false
        statusLabel.font = UIFont.systemFont(ofSize: 12, weight: .semibold)
        statusLabel.textColor = accentColor
        statusLabel.textAlignment = .center
        dialContainer.addSubview(statusLabel)

        // Preset Row (15 / 25 / 45 / 60 mins)
        presetRow.translatesAutoresizingMaskIntoConstraints = false
        presetRow.axis = .horizontal
        presetRow.distribution = .fillEqually
        presetRow.spacing = 8
        let presets: [(Int, String)] = [(15, "15p"), (25, "25p"), (45, "45p"), (60, "60p")]
        for (mins, title) in presets {
            let btn = UIButton(type: .system)
            btn.setTitle(title, for: .normal)
            btn.titleLabel?.font = UIFont.systemFont(ofSize: 13, weight: .bold)
            btn.layer.cornerRadius = 13
            btn.tag = mins
            btn.addTarget(self, action: #selector(onTapPreset(_:)), for: .touchUpInside)
            presetButtons.append((mins, btn))
            presetRow.addArrangedSubview(btn)
        }

        // Control Row
        let controls = UIStackView()
        controls.translatesAutoresizingMaskIntoConstraints = false
        controls.axis = .horizontal
        controls.spacing = 10
        controls.alignment = .fill

        primaryBtn.translatesAutoresizingMaskIntoConstraints = false
        primaryBtn.layer.cornerRadius = 16
        primaryBtn.titleLabel?.font = UIFont.systemFont(ofSize: 15, weight: .bold)
        primaryBtn.addTarget(self, action: #selector(onTapToggleRun), for: .touchUpInside)

        resetBtn.translatesAutoresizingMaskIntoConstraints = false
        resetBtn.layer.cornerRadius = 16
        resetBtn.backgroundColor = isDarkUi ? UIColor.white.withAlphaComponent(0.10) : UIColor.black.withAlphaComponent(0.06)
        resetBtn.tintColor = isDarkUi ? .white : .label
        let resetCfg = UIImage.SymbolConfiguration(pointSize: 16, weight: .semibold)
        resetBtn.setImage(UIImage(systemName: "arrow.counterclockwise", withConfiguration: resetCfg), for: .normal)
        resetBtn.widthAnchor.constraint(equalToConstant: 48).isActive = true
        resetBtn.addTarget(self, action: #selector(onTapReset), for: .touchUpInside)

        soundBtn.translatesAutoresizingMaskIntoConstraints = false
        soundBtn.layer.cornerRadius = 16
        soundBtn.backgroundColor = isDarkUi ? UIColor.white.withAlphaComponent(0.10) : UIColor.black.withAlphaComponent(0.06)
        soundBtn.widthAnchor.constraint(equalToConstant: 48).isActive = true
        soundBtn.addTarget(self, action: #selector(onTapToggleSound), for: .touchUpInside)

        lapBtn.translatesAutoresizingMaskIntoConstraints = false
        lapBtn.layer.cornerRadius = 16
        lapBtn.backgroundColor = isDarkUi ? UIColor.white.withAlphaComponent(0.10) : UIColor.black.withAlphaComponent(0.06)
        lapBtn.tintColor = accentColor
        let lapCfg = UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)
        lapBtn.setImage(UIImage(systemName: "flag.fill", withConfiguration: lapCfg), for: .normal)
        lapBtn.widthAnchor.constraint(equalToConstant: 48).isActive = true
        lapBtn.addTarget(self, action: #selector(onTapLap), for: .touchUpInside)

        controls.addArrangedSubview(primaryBtn)
        controls.addArrangedSubview(lapBtn)
        controls.addArrangedSubview(resetBtn)
        controls.addArrangedSubview(soundBtn)

        view.addSubview(titleLbl)
        view.addSubview(closeBtn)
        view.addSubview(modeSegment)
        view.addSubview(dialContainer)
        view.addSubview(presetRow)
        view.addSubview(controls)

        NSLayoutConstraint.activate([
            blurView.topAnchor.constraint(equalTo: view.topAnchor),
            blurView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            blurView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            blurView.bottomAnchor.constraint(equalTo: view.bottomAnchor),

            titleLbl.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 18),
            titleLbl.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 20),

            closeBtn.centerYAnchor.constraint(equalTo: titleLbl.centerYAnchor),
            closeBtn.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -18),
            closeBtn.widthAnchor.constraint(equalToConstant: 30),
            closeBtn.heightAnchor.constraint(equalToConstant: 30),

            modeSegment.topAnchor.constraint(equalTo: titleLbl.bottomAnchor, constant: 14),
            modeSegment.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 18),
            modeSegment.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -18),
            modeSegment.heightAnchor.constraint(equalToConstant: 32),

            dialContainer.topAnchor.constraint(equalTo: modeSegment.bottomAnchor, constant: 18),
            dialContainer.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            dialContainer.widthAnchor.constraint(equalToConstant: 162),
            dialContainer.heightAnchor.constraint(equalToConstant: 162),

            timeLabel.centerXAnchor.constraint(equalTo: dialContainer.centerXAnchor),
            timeLabel.centerYAnchor.constraint(equalTo: dialContainer.centerYAnchor, constant: -7),

            statusLabel.topAnchor.constraint(equalTo: timeLabel.bottomAnchor, constant: 2),
            statusLabel.centerXAnchor.constraint(equalTo: dialContainer.centerXAnchor),

            presetRow.topAnchor.constraint(equalTo: dialContainer.bottomAnchor, constant: 18),
            presetRow.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 20),
            presetRow.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -20),
            presetRow.heightAnchor.constraint(equalToConstant: 36),

            controls.topAnchor.constraint(equalTo: presetRow.bottomAnchor, constant: 16),
            controls.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 20),
            controls.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -20),
            controls.heightAnchor.constraint(equalToConstant: 48)
        ])

        refreshUi(animated: false)
        startLocalTickLoop()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let b = dialContainer.bounds
        let radius = max(10, min(b.width, b.height) * 0.5 - 5)
        let path = UIBezierPath(
            arcCenter: CGPoint(x: b.midX, y: b.midY),
            radius: radius,
            startAngle: -.pi * 0.5,
            endAngle: .pi * 1.5,
            clockwise: true
        )
        dialTrack.frame = b
        dialTrack.path = path.cgPath
        dialProgress.frame = b
        dialProgress.path = path.cgPath
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        tickTimer?.invalidate()
        tickTimer = nil
        if !didDismiss {
            didDismiss = true
            onDismissComplete()
        }
    }

    private func startLocalTickLoop() {
        tickTimer?.invalidate()
        tickTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
            guard let self = self, self.running else { return }
            if self.mode == "countdown" {
                if self.seconds > 1 {
                    self.seconds -= 1
                } else {
                    self.seconds = 0
                    self.running = false
                    self.finished = true
                }
            } else {
                self.seconds += 1
            }
            self.refreshUi(animated: true)
        }
    }

    private func emit(_ action: String, extra: [String: Any] = [:]) {
        let haptic = UIImpactFeedbackGenerator(style: .light)
        haptic.impactOccurred()
        var data: [String: Any] = ["action": action]
        for (k, v) in extra { data[k] = v }
        plugin?.notifyListeners("nativeTimerAction", data: data)
    }

    private func refreshUi(animated: Bool) {
        let mins = seconds / 60
        let secs = seconds % 60
        timeLabel.text = String(format: "%02d:%02d", mins, secs)

        let total = max(1, targetMinutes * 60)
        let frac: CGFloat = (mode == "countdown")
            ? CGFloat(seconds) / CGFloat(total)
            : CGFloat(seconds % 60) / 60.0

        let ringColor: UIColor = finished
            ? UIColor(red: 16/255, green: 185/255, blue: 129/255, alpha: 1)
            : accentColor
        dialProgress.strokeColor = ringColor.cgColor

        if animated {
            let anim = CABasicAnimation(keyPath: "strokeEnd")
            anim.fromValue = dialProgress.strokeEnd
            anim.toValue = max(0.02, min(1.0, frac))
            anim.duration = 0.45
            dialProgress.add(anim, forKey: "dialProgressAnim")
        }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        dialProgress.strokeEnd = max(0.02, min(1.0, frac))
        CATransaction.commit()

        if finished {
            statusLabel.text = isEnglish ? "Complete!" : "Hoàn thành!"
            statusLabel.textColor = UIColor(red: 16/255, green: 185/255, blue: 129/255, alpha: 1)
        } else if running {
            statusLabel.text = mode == "countdown" ? (isEnglish ? "Focusing..." : "Đang tập trung...") : (isEnglish ? "Running..." : "Đang bấm giờ...")
            statusLabel.textColor = accentColor
        } else {
            statusLabel.text = mode == "countdown" ? "\(targetMinutes) " + (isEnglish ? "min" : "phút") : (isEnglish ? "Ready" : "Sẵn sàng")
            statusLabel.textColor = isDarkUi ? UIColor.white.withAlphaComponent(0.55) : .secondaryLabel
        }

        presetRow.isHidden = (mode != "countdown")
        lapBtn.isHidden = (mode != "stopwatch")

        for (m, btn) in presetButtons {
            let active = (m == targetMinutes)
            btn.backgroundColor = active
                ? accentColor.withAlphaComponent(0.22)
                : (isDarkUi ? UIColor.white.withAlphaComponent(0.08) : UIColor.black.withAlphaComponent(0.05))
            btn.setTitleColor(active ? accentColor : (isDarkUi ? UIColor.white.withAlphaComponent(0.84) : .label), for: .normal)
        }

        let playSym = running ? "pause.fill" : (finished ? "arrow.counterclockwise" : "play.fill")
        let playTitle = running
            ? (isEnglish ? " Pause" : " Tạm dừng")
            : (finished ? (isEnglish ? " Restart" : " Chạy lại") : (isEnglish ? " Start" : " Bắt đầu"))
        let playCfg = UIImage.SymbolConfiguration(pointSize: 14, weight: .bold)
        primaryBtn.setImage(UIImage(systemName: playSym, withConfiguration: playCfg), for: .normal)
        primaryBtn.setTitle(playTitle, for: .normal)
        primaryBtn.backgroundColor = running ? accentColor.withAlphaComponent(0.24) : accentColor
        primaryBtn.tintColor = running ? accentColor : .white
        primaryBtn.setTitleColor(running ? accentColor : .white, for: .normal)

        let bellCfg = UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)
        soundBtn.setImage(UIImage(systemName: soundEnabled ? "bell.fill" : "bell.slash.fill", withConfiguration: bellCfg), for: .normal)
        soundBtn.tintColor = soundEnabled ? accentColor : (isDarkUi ? UIColor.white.withAlphaComponent(0.45) : .tertiaryLabel)
    }

    @objc private func onModeChanged() {
        let nextMode = modeSegment.selectedSegmentIndex == 1 ? "stopwatch" : "countdown"
        mode = nextMode
        running = false
        finished = false
        seconds = (nextMode == "countdown") ? targetMinutes * 60 : 0
        emit("set-mode", extra: ["mode": nextMode])
        refreshUi(animated: true)
    }

    @objc private func onTapPreset(_ sender: UIButton) {
        targetMinutes = max(1, sender.tag)
        running = false
        finished = false
        seconds = targetMinutes * 60
        emit("set-minutes", extra: ["minutes": targetMinutes])
        refreshUi(animated: true)
    }

    @objc private func onTapToggleRun() {
        if finished && mode == "countdown" {
            finished = false
            seconds = targetMinutes * 60
            running = true
        } else {
            running = !running
        }
        emit("toggle-run")
        refreshUi(animated: true)
    }

    @objc private func onTapReset() {
        running = false
        finished = false
        seconds = (mode == "countdown") ? targetMinutes * 60 : 0
        emit("reset")
        refreshUi(animated: true)
    }

    @objc private func onTapLap() {
        emit("lap")
    }

    @objc private func onTapToggleSound() {
        soundEnabled = !soundEnabled
        emit("toggle-sound")
        refreshUi(animated: false)
    }

    @objc private func onTapClose() {
        dismiss(animated: true)
    }
}

extension NativeMotionPlugin {

    @objc func presentNativeThemeSheet(_ call: CAPPluginCall) {
        let activeThemeId = call.getString("activeThemeId") ?? "midnight-indigo"
        let uiDensity = call.getString("uiDensity") ?? "bento"
        let isFocusMode = call.getBool("isFocusMode") ?? false
        let isDark = call.getBool("isDark") ?? true
        let isEnglish = call.getBool("isEnglish") ?? false
        let rawThemes = (call.getArray("themes") as? [[String: Any]]) ?? []

        let parsedThemes: [NativeThemeOption] = rawThemes.compactMap { item in
            guard let id = item["id"] as? String, let name = item["name"] as? String else { return nil }
            return NativeThemeOption(
                id: id,
                name: name,
                mode: (item["mode"] as? String) ?? "dark",
                bgHex: (item["bgSwatch"] as? String) ?? "#0F172A",
                panelHex: (item["panelSwatch"] as? String) ?? "#1E293B",
                accentHex: (item["accentSwatch"] as? String) ?? "#38BDF8"
            )
        }

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                call.resolve(["action": "cancel"])
                return
            }

            let vc = NativeThemeSheetViewController(
                themes: parsedThemes,
                activeThemeId: activeThemeId,
                uiDensity: uiDensity,
                isFocusMode: isFocusMode,
                isDarkUi: isDark,
                isEnglish: isEnglish,
                hexParser: { [weak self] hex, fallback in
                    self?.colorFromHex(hex, fallback: fallback) ?? fallback
                },
                onComplete: { result in
                    call.resolve(result)
                }
            )

            if #available(iOS 15.0, *) {
                vc.modalPresentationStyle = .pageSheet
                if let sheet = vc.sheetPresentationController {
                    sheet.detents = [.medium(), .large()]
                    sheet.prefersGrabberVisible = true
                    sheet.preferredCornerRadius = 28
                    sheet.prefersScrollingExpandsWhenScrolledToEdge = true
                }
            } else {
                vc.modalPresentationStyle = .pageSheet
            }

            presenter.present(vc, animated: true, completion: nil)
        }
    }

    @objc func presentNativeTimerSheet(_ call: CAPPluginCall) {
        let mode = call.getString("mode") ?? "countdown"
        let targetMinutes = call.getInt("targetMinutes") ?? 25
        let seconds = call.getInt("seconds") ?? 1500
        let running = call.getBool("running") ?? false
        let finished = call.getBool("finished") ?? false
        let soundEnabled = call.getBool("soundEnabled") ?? true
        let isDark = call.getBool("isDark") ?? true
        let isEnglish = call.getBool("isEnglish") ?? false
        let accentHex = call.getString("accentHex") ?? "#38BDF8"

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                call.resolve(["closed": true])
                return
            }

            let accent = self.colorFromHex(accentHex, fallback: .systemBlue)
            let vc = NativeTimerSheetViewController(
                plugin: self,
                mode: mode,
                targetMinutes: targetMinutes,
                seconds: seconds,
                running: running,
                finished: finished,
                soundEnabled: soundEnabled,
                isDarkUi: isDark,
                isEnglish: isEnglish,
                accentColor: accent,
                onDismissComplete: {
                    call.resolve(["closed": true])
                }
            )

            if #available(iOS 15.0, *) {
                vc.modalPresentationStyle = .pageSheet
                if let sheet = vc.sheetPresentationController {
                    sheet.detents = [.medium()]
                    sheet.prefersGrabberVisible = true
                    sheet.preferredCornerRadius = 28
                }
            } else {
                vc.modalPresentationStyle = .pageSheet
            }

            presenter.present(vc, animated: true, completion: nil)
        }
    }
}
