import Foundation
import UIKit
import Capacitor

// MARK: - Group 7 (Package 3): Native Hardware-Glass Spotlight Command Palette
// Instant 60/120fps open/close spring animation, live fuzzy filtering, and hardware keyboard navigation.

private struct NativeSpotlightRow {
    let kind: String // "file" | "command"
    let id: String   // path for file, command id for command
    let title: String
    let subtitle: String
    let badge: String
    let symbol: String
    let tintHex: String
}

private final class NativeSpotlightCell: UITableViewCell {
    static let reuseId = "NativeSpotlightCell"

    private let bgCard = UIView()
    private let iconWrap = UIView()
    private let iconView = UIImageView()
    private let titleLbl = UILabel()
    private let subLbl = UILabel()
    private let badgeLbl = UILabel()

    override init(style: UITableViewCell.CellStyle, reuseIdentifier: String?) {
        super.init(style: style, reuseIdentifier: reuseIdentifier)
        backgroundColor = .clear
        contentView.backgroundColor = .clear
        selectionStyle = .none

        bgCard.translatesAutoresizingMaskIntoConstraints = false
        bgCard.layer.cornerRadius = 12
        contentView.addSubview(bgCard)

        iconWrap.translatesAutoresizingMaskIntoConstraints = false
        iconWrap.layer.cornerRadius = 9
        bgCard.addSubview(iconWrap)

        iconView.translatesAutoresizingMaskIntoConstraints = false
        iconView.contentMode = .scaleAspectFit
        iconWrap.addSubview(iconView)

        let textStack = UIStackView(arrangedSubviews: [titleLbl, subLbl])
        textStack.translatesAutoresizingMaskIntoConstraints = false
        textStack.axis = .vertical
        textStack.spacing = 1.5
        bgCard.addSubview(textStack)

        titleLbl.font = UIFont.systemFont(ofSize: 14, weight: .semibold)
        titleLbl.lineBreakMode = .byTruncatingTail
        subLbl.font = UIFont.systemFont(ofSize: 11.5, weight: .regular)
        subLbl.lineBreakMode = .byTruncatingMiddle

        badgeLbl.translatesAutoresizingMaskIntoConstraints = false
        badgeLbl.font = UIFont.monospacedSystemFont(ofSize: 10.5, weight: .semibold)
        badgeLbl.textAlignment = .center
        badgeLbl.layer.cornerRadius = 6
        badgeLbl.clipsToBounds = true
        badgeLbl.setContentHuggingPriority(.required, for: .horizontal)
        badgeLbl.setContentCompressionResistancePriority(.required, for: .horizontal)
        bgCard.addSubview(badgeLbl)

        NSLayoutConstraint.activate([
            bgCard.topAnchor.constraint(equalTo: contentView.topAnchor, constant: 2),
            bgCard.bottomAnchor.constraint(equalTo: contentView.bottomAnchor, constant: -2),
            bgCard.leadingAnchor.constraint(equalTo: contentView.leadingAnchor, constant: 8),
            bgCard.trailingAnchor.constraint(equalTo: contentView.trailingAnchor, constant: -8),

            iconWrap.leadingAnchor.constraint(equalTo: bgCard.leadingAnchor, constant: 10),
            iconWrap.centerYAnchor.constraint(equalTo: bgCard.centerYAnchor),
            iconWrap.widthAnchor.constraint(equalToConstant: 30),
            iconWrap.heightAnchor.constraint(equalToConstant: 30),

            iconView.centerXAnchor.constraint(equalTo: iconWrap.centerXAnchor),
            iconView.centerYAnchor.constraint(equalTo: iconWrap.centerYAnchor),
            iconView.widthAnchor.constraint(equalToConstant: 16),
            iconView.heightAnchor.constraint(equalToConstant: 16),

            textStack.leadingAnchor.constraint(equalTo: iconWrap.trailingAnchor, constant: 10),
            textStack.centerYAnchor.constraint(equalTo: bgCard.centerYAnchor),
            textStack.trailingAnchor.constraint(lessThanOrEqualTo: badgeLbl.leadingAnchor, constant: -8),

            badgeLbl.trailingAnchor.constraint(equalTo: bgCard.trailingAnchor, constant: -10),
            badgeLbl.centerYAnchor.constraint(equalTo: bgCard.centerYAnchor),
            badgeLbl.heightAnchor.constraint(equalToConstant: 21)
        ])
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func configure(row: NativeSpotlightRow, selectedRow: Bool, isDark: Bool, accent: UIColor, tintColor: UIColor) {
        bgCard.backgroundColor = selectedRow
            ? accent.withAlphaComponent(isDark ? 0.22 : 0.14)
            : .clear

        iconWrap.backgroundColor = tintColor.withAlphaComponent(isDark ? 0.18 : 0.12)
        let cfg = UIImage.SymbolConfiguration(pointSize: 13.5, weight: .semibold)
        iconView.image = UIImage(systemName: row.symbol, withConfiguration: cfg)
        iconView.tintColor = tintColor

        titleLbl.text = row.title
        titleLbl.textColor = isDark ? .white : .label

        subLbl.text = row.subtitle
        subLbl.isHidden = row.subtitle.isEmpty
        subLbl.textColor = isDark ? UIColor.white.withAlphaComponent(0.55) : .secondaryLabel

        if row.badge.isEmpty {
            badgeLbl.isHidden = true
            badgeLbl.text = nil
        } else {
            badgeLbl.isHidden = false
            badgeLbl.text = "  \(row.badge)  "
            badgeLbl.backgroundColor = isDark ? UIColor.white.withAlphaComponent(0.09) : UIColor.black.withAlphaComponent(0.06)
            badgeLbl.textColor = isDark ? UIColor.white.withAlphaComponent(0.75) : .secondaryLabel
        }
    }
}

private final class NativeSpotlightViewController: UIViewController, UITableViewDataSource, UITableViewDelegate, UITextFieldDelegate {
    private let allFiles: [NativeSpotlightRow]
    private let allCommands: [NativeSpotlightRow]
    private let isDarkUi: Bool
    private let isEnglish: Bool
    private let accentColor: UIColor
    private let hexParser: (String?, UIColor) -> UIColor
    private let onComplete: ([String: Any]) -> Void

    private var filteredRows: [NativeSpotlightRow] = []
    private var selectedIndex: Int = 0
    private var scopeIndex: Int = 0 // 0=All, 1=Files, 2=Commands
    private var didFinish: Bool = false

    private let backdropView = UIView()
    private let cardShadowWrap = UIView()
    private let glassCard = UIVisualEffectView()
    private let searchField = UITextField()
    private let scopeControl = UISegmentedControl()
    private let tableView = UITableView(frame: .zero, style: .plain)
    private let emptyLabel = UILabel()
    private let countLabel = UILabel()
    private var cardBottomConstraint: NSLayoutConstraint?

    init(
        files: [NativeSpotlightRow],
        commands: [NativeSpotlightRow],
        isDarkUi: Bool,
        isEnglish: Bool,
        accentColor: UIColor,
        hexParser: @escaping (String?, UIColor) -> UIColor,
        onComplete: @escaping ([String: Any]) -> Void
    ) {
        self.allFiles = files
        self.allCommands = commands
        self.isDarkUi = isDarkUi
        self.isEnglish = isEnglish
        self.accentColor = accentColor
        self.hexParser = hexParser
        self.onComplete = onComplete
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    override var keyCommands: [UIKeyCommand]? {
        return [
            UIKeyCommand(input: "\u{1B}", modifierFlags: [], action: #selector(onTapCancel)),
            UIKeyCommand(input: UIKeyCommand.inputDownArrow, modifierFlags: [], action: #selector(onMoveSelectionDown)),
            UIKeyCommand(input: UIKeyCommand.inputUpArrow, modifierFlags: [], action: #selector(onMoveSelectionUp)),
            UIKeyCommand(input: "\r", modifierFlags: [], action: #selector(onActivateSelected))
        ]
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = isDarkUi ? .dark : .light
        view.backgroundColor = .clear

        backdropView.translatesAutoresizingMaskIntoConstraints = false
        backdropView.backgroundColor = UIColor.black.withAlphaComponent(isDarkUi ? 0.50 : 0.28)
        backdropView.alpha = 0
        let tapOut = UITapGestureRecognizer(target: self, action: #selector(onTapCancel))
        backdropView.addGestureRecognizer(tapOut)
        view.addSubview(backdropView)

        cardShadowWrap.translatesAutoresizingMaskIntoConstraints = false
        cardShadowWrap.layer.shadowColor = UIColor.black.cgColor
        cardShadowWrap.layer.shadowOpacity = isDarkUi ? 0.62 : 0.24
        cardShadowWrap.layer.shadowRadius = 28
        cardShadowWrap.layer.shadowOffset = CGSize(width: 0, height: 14)
        cardShadowWrap.alpha = 0
        cardShadowWrap.transform = CGAffineTransform(translationX: 0, y: -12).scaledBy(x: 0.94, y: 0.94)
        view.addSubview(cardShadowWrap)

        glassCard.effect = UIBlurEffect(style: isDarkUi ? .systemUltraThinMaterialDark : .systemMaterialLight)
        glassCard.translatesAutoresizingMaskIntoConstraints = false
        glassCard.layer.cornerRadius = 24
        glassCard.layer.borderWidth = 0.8
        glassCard.layer.borderColor = (isDarkUi ? UIColor.white : UIColor.black).withAlphaComponent(0.11).cgColor
        glassCard.clipsToBounds = true
        cardShadowWrap.addSubview(glassCard)

        let content = glassCard.contentView

        // Top Search Row
        let searchRow = UIView()
        searchRow.translatesAutoresizingMaskIntoConstraints = false
        content.addSubview(searchRow)

        let magCfg = UIImage.SymbolConfiguration(pointSize: 16, weight: .semibold)
        let magIv = UIImageView(image: UIImage(systemName: "magnifyingglass", withConfiguration: magCfg))
        magIv.translatesAutoresizingMaskIntoConstraints = false
        magIv.tintColor = accentColor
        searchRow.addSubview(magIv)

        searchField.translatesAutoresizingMaskIntoConstraints = false
        searchField.delegate = self
        searchField.placeholder = isEnglish ? "Search files or type > for commands..." : "Tìm tệp hoặc gõ > để tìm lệnh..."
        searchField.font = UIFont.systemFont(ofSize: 16, weight: .medium)
        searchField.textColor = isDarkUi ? .white : .label
        searchField.autocorrectionType = .no
        searchField.autocapitalizationType = .none
        searchField.returnKeyType = .go
        searchField.clearButtonMode = .whileEditing
        searchField.addTarget(self, action: #selector(onQueryChanged), for: .editingChanged)
        searchRow.addSubview(searchField)

        let cancelBtn = UIButton(type: .system)
        cancelBtn.translatesAutoresizingMaskIntoConstraints = false
        cancelBtn.setTitle(isEnglish ? "Cancel" : "Hủy", for: .normal)
        cancelBtn.titleLabel?.font = UIFont.systemFont(ofSize: 13, weight: .semibold)
        cancelBtn.setTitleColor(isDarkUi ? UIColor.white.withAlphaComponent(0.75) : .secondaryLabel, for: .normal)
        cancelBtn.addTarget(self, action: #selector(onTapCancel), for: .touchUpInside)
        cancelBtn.setContentHuggingPriority(.required, for: .horizontal)
        searchRow.addSubview(cancelBtn)

        let divider = UIView()
        divider.translatesAutoresizingMaskIntoConstraints = false
        divider.backgroundColor = (isDarkUi ? UIColor.white : UIColor.black).withAlphaComponent(0.09)
        content.addSubview(divider)

        // Scope Bar
        scopeControl.translatesAutoresizingMaskIntoConstraints = false
        scopeControl.insertSegment(withTitle: isEnglish ? "All" : "Tất cả", at: 0, animated: false)
        scopeControl.insertSegment(withTitle: isEnglish ? "Files" : "Tệp", at: 1, animated: false)
        scopeControl.insertSegment(withTitle: isEnglish ? "Commands" : "Lệnh", at: 2, animated: false)
        scopeControl.selectedSegmentIndex = 0
        scopeControl.addTarget(self, action: #selector(onScopeChanged), for: .valueChanged)
        content.addSubview(scopeControl)

        // Results Table
        tableView.translatesAutoresizingMaskIntoConstraints = false
        tableView.backgroundColor = .clear
        tableView.separatorStyle = .none
        tableView.rowHeight = 52
        tableView.keyboardDismissMode = .onDrag
        tableView.dataSource = self
        tableView.delegate = self
        tableView.register(NativeSpotlightCell.self, forCellReuseIdentifier: NativeSpotlightCell.reuseId)
        content.addSubview(tableView)

        emptyLabel.translatesAutoresizingMaskIntoConstraints = false
        emptyLabel.text = isEnglish ? "No matching files or commands" : "Không tìm thấy tệp hoặc lệnh phù hợp"
        emptyLabel.font = UIFont.systemFont(ofSize: 13.5, weight: .medium)
        emptyLabel.textColor = isDarkUi ? UIColor.white.withAlphaComponent(0.48) : .secondaryLabel
        emptyLabel.textAlignment = .center
        emptyLabel.isHidden = true
        content.addSubview(emptyLabel)

        // Footer status bar
        countLabel.translatesAutoresizingMaskIntoConstraints = false
        countLabel.font = UIFont.systemFont(ofSize: 11, weight: .medium)
        countLabel.textColor = isDarkUi ? UIColor.white.withAlphaComponent(0.5) : .secondaryLabel
        content.addSubview(countLabel)

        let maxW = min(560.0, UIScreen.main.bounds.width - 24.0)
        let bottomC = cardShadowWrap.bottomAnchor.constraint(lessThanOrEqualTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -16)
        cardBottomConstraint = bottomC

        let heightPref = cardShadowWrap.heightAnchor.constraint(equalToConstant: min(500.0, UIScreen.main.bounds.height * 0.64))
        heightPref.priority = UILayoutPriority(750)

        NSLayoutConstraint.activate([
            backdropView.topAnchor.constraint(equalTo: view.topAnchor),
            backdropView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            backdropView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            backdropView.bottomAnchor.constraint(equalTo: view.bottomAnchor),

            cardShadowWrap.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 18),
            cardShadowWrap.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            cardShadowWrap.widthAnchor.constraint(equalToConstant: maxW),
            heightPref,
            bottomC,

            glassCard.topAnchor.constraint(equalTo: cardShadowWrap.topAnchor),
            glassCard.leadingAnchor.constraint(equalTo: cardShadowWrap.leadingAnchor),
            glassCard.trailingAnchor.constraint(equalTo: cardShadowWrap.trailingAnchor),
            glassCard.bottomAnchor.constraint(equalTo: cardShadowWrap.bottomAnchor),

            searchRow.topAnchor.constraint(equalTo: content.topAnchor, constant: 8),
            searchRow.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 14),
            searchRow.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -14),
            searchRow.heightAnchor.constraint(equalToConstant: 44),

            magIv.leadingAnchor.constraint(equalTo: searchRow.leadingAnchor),
            magIv.centerYAnchor.constraint(equalTo: searchRow.centerYAnchor),
            magIv.widthAnchor.constraint(equalToConstant: 20),

            searchField.leadingAnchor.constraint(equalTo: magIv.trailingAnchor, constant: 10),
            searchField.trailingAnchor.constraint(equalTo: cancelBtn.leadingAnchor, constant: -8),
            searchField.topAnchor.constraint(equalTo: searchRow.topAnchor),
            searchField.bottomAnchor.constraint(equalTo: searchRow.bottomAnchor),

            cancelBtn.trailingAnchor.constraint(equalTo: searchRow.trailingAnchor),
            cancelBtn.centerYAnchor.constraint(equalTo: searchRow.centerYAnchor),

            divider.topAnchor.constraint(equalTo: searchRow.bottomAnchor, constant: 4),
            divider.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            divider.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            divider.heightAnchor.constraint(equalToConstant: 0.6),

            scopeControl.topAnchor.constraint(equalTo: divider.bottomAnchor, constant: 10),
            scopeControl.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 12),
            scopeControl.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -12),
            scopeControl.heightAnchor.constraint(equalToConstant: 30),

            tableView.topAnchor.constraint(equalTo: scopeControl.bottomAnchor, constant: 8),
            tableView.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            tableView.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            tableView.bottomAnchor.constraint(equalTo: countLabel.topAnchor, constant: -6),

            emptyLabel.centerXAnchor.constraint(equalTo: tableView.centerXAnchor),
            emptyLabel.centerYAnchor.constraint(equalTo: tableView.centerYAnchor),

            countLabel.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 16),
            countLabel.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -16),
            countLabel.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: -10),
            countLabel.heightAnchor.constraint(equalToConstant: 16)
        ])

        NotificationCenter.default.addObserver(
            self,
            selector: #selector(onKeyboardFrameChange(_:)),
            name: UIResponder.keyboardWillChangeFrameNotification,
            object: nil
        )

        applyFilter()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        UIView.animate(
            withDuration: 0.34,
            delay: 0,
            usingSpringWithDamping: 0.84,
            initialSpringVelocity: 0.55,
            options: [.allowUserInteraction]
        ) {
            self.backdropView.alpha = 1
            self.cardShadowWrap.alpha = 1
            self.cardShadowWrap.transform = .identity
        }
        searchField.becomeFirstResponder()
    }

    @objc private func onKeyboardFrameChange(_ note: Notification) {
        guard let info = note.userInfo,
              let endFrame = (info[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue else { return }
        let converted = view.convert(endFrame, from: nil)
        let overlap = max(0, view.bounds.maxY - converted.minY - view.safeAreaInsets.bottom)
        cardBottomConstraint?.constant = -(overlap + 12)
        UIView.animate(withDuration: 0.22) {
            self.view.layoutIfNeeded()
        }
    }

    private func applyFilter() {
        let raw = (searchField.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let forceCommand = raw.hasPrefix(">")
        let needle = (forceCommand ? String(raw.dropFirst()) : raw)
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()

        let effectiveScope = forceCommand ? 2 : scopeIndex
        var next: [NativeSpotlightRow] = []

        if effectiveScope == 0 || effectiveScope == 1 {
            for f in allFiles {
                if needle.isEmpty || f.title.lowercased().contains(needle) || f.subtitle.lowercased().contains(needle) {
                    next.append(f)
                }
            }
        }
        if effectiveScope == 0 || effectiveScope == 2 {
            for c in allCommands {
                if needle.isEmpty || c.title.lowercased().contains(needle) || c.subtitle.lowercased().contains(needle) {
                    next.append(c)
                }
            }
        }

        filteredRows = next
        selectedIndex = 0
        emptyLabel.isHidden = !filteredRows.isEmpty
        countLabel.text = isEnglish
            ? "\(filteredRows.count) results · Spotlight Native"
            : "\(filteredRows.count) kết quả · Spotlight Native"
        tableView.reloadData()
    }

    private func closeWith(_ payload: [String: Any]) {
        guard !didFinish else { return }
        didFinish = true
        searchField.resignFirstResponder()
        UIView.animate(
            withDuration: 0.18,
            delay: 0,
            options: [.curveEaseIn],
            animations: {
                self.backdropView.alpha = 0
                self.cardShadowWrap.alpha = 0
                self.cardShadowWrap.transform = CGAffineTransform(translationX: 0, y: -10).scaledBy(x: 0.95, y: 0.95)
            },
            completion: { _ in
                self.dismiss(animated: false) {
                    self.onComplete(payload)
                }
            }
        )
    }

    // MARK: - Actions

    @objc private func onQueryChanged() {
        applyFilter()
    }

    @objc private func onScopeChanged() {
        let haptic = UISelectionFeedbackGenerator()
        haptic.selectionChanged()
        scopeIndex = scopeControl.selectedSegmentIndex
        applyFilter()
    }

    @objc private func onTapCancel() {
        closeWith(["kind": "cancel"])
    }

    @objc private func onMoveSelectionDown() {
        guard !filteredRows.isEmpty else { return }
        selectedIndex = (selectedIndex + 1) % filteredRows.count
        tableView.reloadData()
        tableView.scrollToRow(at: IndexPath(row: selectedIndex, section: 0), at: .none, animated: true)
    }

    @objc private func onMoveSelectionUp() {
        guard !filteredRows.isEmpty else { return }
        selectedIndex = (selectedIndex - 1 + filteredRows.count) % filteredRows.count
        tableView.reloadData()
        tableView.scrollToRow(at: IndexPath(row: selectedIndex, section: 0), at: .none, animated: true)
    }

    @objc private func onActivateSelected() {
        guard selectedIndex >= 0 && selectedIndex < filteredRows.count else { return }
        let row = filteredRows[selectedIndex]
        let haptic = UIImpactFeedbackGenerator(style: .light)
        haptic.impactOccurred()
        if row.kind == "file" {
            closeWith(["kind": "file", "path": row.id])
        } else {
            closeWith(["kind": "command", "id": row.id])
        }
    }

    func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        onActivateSelected()
        return true
    }

    // MARK: - UITableViewDataSource / Delegate

    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        return filteredRows.count
    }

    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = tableView.dequeueReusableCell(withIdentifier: NativeSpotlightCell.reuseId, for: indexPath) as! NativeSpotlightCell
        let row = filteredRows[indexPath.row]
        let tint = hexParser(row.tintHex, accentColor)
        cell.configure(
            row: row,
            selectedRow: indexPath.row == selectedIndex,
            isDark: isDarkUi,
            accent: accentColor,
            tintColor: tint
        )
        return cell
    }

    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        selectedIndex = indexPath.row
        onActivateSelected()
    }
}

extension NativeMotionPlugin {

    @objc func presentNativeSpotlight(_ call: CAPPluginCall) {
        let isDark = call.getBool("isDark") ?? true
        let isEnglish = call.getBool("isEnglish") ?? false
        let accentHex = call.getString("accentHex") ?? "#38BDF8"
        let rawFiles = (call.getArray("files") as? [[String: Any]]) ?? []
        let rawCommands = (call.getArray("commands") as? [[String: Any]]) ?? []

        let parsedFiles: [NativeSpotlightRow] = rawFiles.compactMap { item in
            guard let path = item["path"] as? String, let title = item["title"] as? String else { return nil }
            return NativeSpotlightRow(
                kind: "file",
                id: path,
                title: title,
                subtitle: (item["subtitle"] as? String) ?? "",
                badge: (item["badge"] as? String) ?? "",
                symbol: (item["symbol"] as? String) ?? "doc.text.fill",
                tintHex: (item["tintHex"] as? String) ?? "#38BDF8"
            )
        }

        let parsedCommands: [NativeSpotlightRow] = rawCommands.compactMap { item in
            guard let id = item["id"] as? String, let title = item["title"] as? String else { return nil }
            return NativeSpotlightRow(
                kind: "command",
                id: id,
                title: title,
                subtitle: (item["subtitle"] as? String) ?? "",
                badge: (item["shortcut"] as? String) ?? "",
                symbol: (item["symbol"] as? String) ?? "bolt.fill",
                tintHex: (item["tintHex"] as? String) ?? accentHex
            )
        }

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                call.resolve(["kind": "cancel"])
                return
            }
            let accent = self.colorFromHex(accentHex, fallback: .systemBlue)
            let vc = NativeSpotlightViewController(
                files: parsedFiles,
                commands: parsedCommands,
                isDarkUi: isDark,
                isEnglish: isEnglish,
                accentColor: accent,
                hexParser: { [weak self] hex, fallback in
                    self?.colorFromHex(hex, fallback: fallback) ?? fallback
                },
                onComplete: { result in
                    call.resolve(result)
                }
            )
            vc.modalPresentationStyle = .overFullScreen
            vc.modalTransitionStyle = .crossDissolve
            presenter.present(vc, animated: false, completion: nil)
        }
    }
}
