import Foundation
import UIKit
import Capacitor
#if canImport(PDFKit)
import PDFKit
#endif

#if canImport(PDFKit)
internal final class NativePdfViewerViewController: UIViewController {
    private let pdfView = PDFView()
    private let thumbnailView = PDFThumbnailView()
    private let readingTintOverlay = UIView()
    private let pageBadgeLabel = UILabel()
    private let searchToolbar = UIVisualEffectView(effect: UIBlurEffect(style: .systemChromeMaterial))
    private let searchField = UITextField()
    private let searchStatusLabel = UILabel()

    private let document: PDFDocument
    private let tempFileUrl: URL
    private let docTitle: String
    private let initialPage1Based: Int
    private var readingTheme: String // "light" | "sepia" | "dark"
    private let isDarkUi: Bool
    private let onDismissComplete: (_ lastPage: Int, _ pageCount: Int, _ readingTheme: String) -> Void

    private var searchMatches: [PDFSelection] = []
    private var currentMatchIndex: Int = -1
    private var isSearchVisible = false
    private var didFinish = false
    private var searchBarTopConstraint: NSLayoutConstraint?

    init(
        document: PDFDocument,
        tempFileUrl: URL,
        title: String,
        initialPage: Int,
        readingTheme: String,
        isDarkUi: Bool,
        onDismissComplete: @escaping (_ lastPage: Int, _ pageCount: Int, _ readingTheme: String) -> Void
    ) {
        self.document = document
        self.tempFileUrl = tempFileUrl
        self.docTitle = title
        self.initialPage1Based = max(1, initialPage)
        self.readingTheme = (readingTheme == "sepia" || readingTheme == "dark") ? readingTheme : "light"
        self.isDarkUi = isDarkUi
        self.onDismissComplete = onDismissComplete
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        try? FileManager.default.removeItem(at: tempFileUrl)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        title = docTitle
        configureNavigationBar()
        configurePdfView()
        configureSearchBar()
        configureThumbnailBar()
        configurePageBadge()
        applyReadingTheme()

        // Jump to saved initial page
        let targetIdx = min(max(0, initialPage1Based - 1), max(0, document.pageCount - 1))
        if let page = document.page(at: targetIdx) {
            pdfView.go(to: page)
        }
        updatePageBadge()

        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handlePageChanged),
            name: Notification.Name.PDFViewPageChanged,
            object: pdfView
        )
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        if isBeingDismissed && !didFinish {
            deliverResult()
        }
    }

    private func configureNavigationBar() {
        let doneItem = UIBarButtonItem(
            barButtonSystemItem: .done,
            target: self,
            action: #selector(handleDone)
        )
        let searchItem = UIBarButtonItem(
            image: UIImage(systemName: "magnifyingglass"),
            style: .plain,
            target: self,
            action: #selector(handleToggleSearch)
        )
        let themeItem = UIBarButtonItem(
            image: UIImage(systemName: themeIconName()),
            style: .plain,
            target: self,
            action: #selector(handleCycleTheme)
        )
        let shareItem = UIBarButtonItem(
            barButtonSystemItem: .action,
            target: self,
            action: #selector(handleShare)
        )

        var leftItems: [UIBarButtonItem] = [doneItem]
        if let root = document.outlineRoot, root.numberOfChildren > 0 {
            let outlineItem = UIBarButtonItem(
                image: UIImage(systemName: "list.bullet.indent"),
                style: .plain,
                target: self,
                action: #selector(handleShowOutline)
            )
            leftItems.append(outlineItem)
        }

        navigationItem.leftBarButtonItems = leftItems
        navigationItem.rightBarButtonItems = [shareItem, themeItem, searchItem]
    }

    private func themeIconName() -> String {
        switch readingTheme {
        case "dark": return "moon.fill"
        case "sepia": return "sun.haze.fill"
        default: return "sun.max"
        }
    }

    private func configurePdfView() {
        pdfView.translatesAutoresizingMaskIntoConstraints = false
        pdfView.document = document
        pdfView.autoScales = true
        pdfView.displayMode = .singlePageContinuous
        pdfView.displayDirection = .vertical
        pdfView.displaysPageBreaks = true
        pdfView.pageShadowsEnabled = true
        pdfView.minScaleFactor = pdfView.scaleFactorForSizeToFit * 0.7
        pdfView.maxScaleFactor = 5.0
        view.addSubview(pdfView)

        readingTintOverlay.translatesAutoresizingMaskIntoConstraints = false
        readingTintOverlay.isUserInteractionEnabled = false
        view.addSubview(readingTintOverlay)

        NSLayoutConstraint.activate([
            pdfView.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            pdfView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            pdfView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            pdfView.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -52),

            readingTintOverlay.topAnchor.constraint(equalTo: pdfView.topAnchor),
            readingTintOverlay.leadingAnchor.constraint(equalTo: pdfView.leadingAnchor),
            readingTintOverlay.trailingAnchor.constraint(equalTo: pdfView.trailingAnchor),
            readingTintOverlay.bottomAnchor.constraint(equalTo: pdfView.bottomAnchor)
        ])
    }

    private func configureSearchBar() {
        searchToolbar.translatesAutoresizingMaskIntoConstraints = false
        searchToolbar.layer.cornerRadius = 14
        searchToolbar.clipsToBounds = true
        searchToolbar.isHidden = true
        searchToolbar.alpha = 0

        searchField.translatesAutoresizingMaskIntoConstraints = false
        searchField.placeholder = "Tìm kiếm trong PDF..."
        searchField.font = UIFont.systemFont(ofSize: 14, weight: .regular)
        searchField.clearButtonMode = .whileEditing
        searchField.returnKeyType = .search
        searchField.addTarget(self, action: #selector(handleSearchEditingChanged), for: .editingChanged)
        searchField.addTarget(self, action: #selector(handleSearchNext), for: .editingDidEndOnExit)

        searchStatusLabel.translatesAutoresizingMaskIntoConstraints = false
        searchStatusLabel.font = UIFont.monospacedDigitSystemFont(ofSize: 11, weight: .semibold)
        searchStatusLabel.textColor = .secondaryLabel
        searchStatusLabel.text = ""
        searchStatusLabel.setContentCompressionResistancePriority(.required, for: .horizontal)

        let prevBtn = UIButton(type: .system)
        prevBtn.translatesAutoresizingMaskIntoConstraints = false
        prevBtn.setImage(UIImage(systemName: "chevron.up"), for: .normal)
        prevBtn.addTarget(self, action: #selector(handleSearchPrev), for: .touchUpInside)

        let nextBtn = UIButton(type: .system)
        nextBtn.translatesAutoresizingMaskIntoConstraints = false
        nextBtn.setImage(UIImage(systemName: "chevron.down"), for: .normal)
        nextBtn.addTarget(self, action: #selector(handleSearchNext), for: .touchUpInside)

        let closeBtn = UIButton(type: .system)
        closeBtn.translatesAutoresizingMaskIntoConstraints = false
        closeBtn.setImage(UIImage(systemName: "xmark.circle.fill"), for: .normal)
        closeBtn.tintColor = .secondaryLabel
        closeBtn.addTarget(self, action: #selector(handleToggleSearch), for: .touchUpInside)

        let stack = UIStackView(arrangedSubviews: [searchField, searchStatusLabel, prevBtn, nextBtn, closeBtn])
        stack.translatesAutoresizingMaskIntoConstraints = false
        stack.axis = .horizontal
        stack.alignment = .center
        stack.spacing = 8

        searchToolbar.contentView.addSubview(stack)
        view.addSubview(searchToolbar)

        let topConstraint = searchToolbar.topAnchor.constraint(
            equalTo: view.safeAreaLayoutGuide.topAnchor,
            constant: 8
        )
        searchBarTopConstraint = topConstraint

        NSLayoutConstraint.activate([
            topConstraint,
            searchToolbar.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 12),
            searchToolbar.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -12),
            searchToolbar.heightAnchor.constraint(equalToConstant: 44),

            stack.leadingAnchor.constraint(equalTo: searchToolbar.contentView.leadingAnchor, constant: 12),
            stack.trailingAnchor.constraint(equalTo: searchToolbar.contentView.trailingAnchor, constant: -10),
            stack.topAnchor.constraint(equalTo: searchToolbar.contentView.topAnchor),
            stack.bottomAnchor.constraint(equalTo: searchToolbar.contentView.bottomAnchor),

            prevBtn.widthAnchor.constraint(equalToConstant: 28),
            nextBtn.widthAnchor.constraint(equalToConstant: 28),
            closeBtn.widthAnchor.constraint(equalToConstant: 26)
        ])
    }

    private func configureThumbnailBar() {
        thumbnailView.translatesAutoresizingMaskIntoConstraints = false
        thumbnailView.pdfView = pdfView
        thumbnailView.layoutMode = .horizontal
        thumbnailView.thumbnailSize = CGSize(width: 28, height: 38)
        thumbnailView.contentInset = UIEdgeInsets(top: 6, left: 12, bottom: 6, right: 12)
        view.addSubview(thumbnailView)

        NSLayoutConstraint.activate([
            thumbnailView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            thumbnailView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            thumbnailView.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            thumbnailView.heightAnchor.constraint(equalToConstant: 52)
        ])
    }

    private func configurePageBadge() {
        pageBadgeLabel.translatesAutoresizingMaskIntoConstraints = false
        pageBadgeLabel.font = UIFont.monospacedDigitSystemFont(ofSize: 11.5, weight: .semibold)
        pageBadgeLabel.textAlignment = .center
        pageBadgeLabel.textColor = .white
        pageBadgeLabel.backgroundColor = UIColor.black.withAlphaComponent(0.62)
        pageBadgeLabel.layer.cornerRadius = 11
        pageBadgeLabel.clipsToBounds = true
        view.addSubview(pageBadgeLabel)

        NSLayoutConstraint.activate([
            pageBadgeLabel.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -14),
            pageBadgeLabel.bottomAnchor.constraint(equalTo: thumbnailView.topAnchor, constant: -10),
            pageBadgeLabel.heightAnchor.constraint(equalToConstant: 22),
            pageBadgeLabel.widthAnchor.constraint(greaterThanOrEqualToConstant: 58)
        ])
    }

    private func applyReadingTheme() {
        switch readingTheme {
        case "dark":
            overrideUserInterfaceStyle = .dark
            navigationController?.overrideUserInterfaceStyle = .dark
            let bg = UIColor(red: 11/255, green: 15/255, blue: 26/255, alpha: 1)
            view.backgroundColor = bg
            pdfView.backgroundColor = bg
            thumbnailView.backgroundColor = UIColor(red: 15/255, green: 21/255, blue: 38/255, alpha: 1)
            readingTintOverlay.backgroundColor = UIColor(red: 6/255, green: 9/255, blue: 18/255, alpha: 0.28)
        case "sepia":
            overrideUserInterfaceStyle = .light
            navigationController?.overrideUserInterfaceStyle = .light
            let bg = UIColor(red: 243/255, green: 235/255, blue: 216/255, alpha: 1)
            view.backgroundColor = bg
            pdfView.backgroundColor = bg
            thumbnailView.backgroundColor = UIColor(red: 235/255, green: 225/255, blue: 202/255, alpha: 1)
            readingTintOverlay.backgroundColor = UIColor(red: 245/255, green: 224/255, blue: 176/255, alpha: 0.22)
        default:
            overrideUserInterfaceStyle = isDarkUi ? .dark : .light
            navigationController?.overrideUserInterfaceStyle = isDarkUi ? .dark : .light
            let bg = isDarkUi
                ? UIColor(red: 18/255, green: 22/255, blue: 34/255, alpha: 1)
                : UIColor(red: 238/255, green: 241/255, blue: 247/255, alpha: 1)
            view.backgroundColor = bg
            pdfView.backgroundColor = bg
            thumbnailView.backgroundColor = isDarkUi
                ? UIColor(red: 14/255, green: 18/255, blue: 29/255, alpha: 1)
                : UIColor(red: 246/255, green: 248/255, blue: 252/255, alpha: 1)
            readingTintOverlay.backgroundColor = .clear
        }

        if let items = navigationItem.rightBarButtonItems, items.count >= 2 {
            items[1].image = UIImage(systemName: themeIconName())
        }
    }

    private func currentPage1Based() -> Int {
        guard let page = pdfView.currentPage else { return 1 }
        return document.index(for: page) + 1
    }

    private func updatePageBadge() {
        let cur = currentPage1Based()
        let total = max(1, document.pageCount)
        pageBadgeLabel.text = "  \(cur) / \(total)  "
    }

    @objc private func handlePageChanged() {
        updatePageBadge()
    }

    @objc private func handleCycleTheme() {
        switch readingTheme {
        case "light": readingTheme = "sepia"
        case "sepia": readingTheme = "dark"
        default: readingTheme = "light"
        }
        applyReadingTheme()
    }

    @objc private func handleToggleSearch() {
        isSearchVisible.toggle()
        if isSearchVisible {
            searchToolbar.isHidden = false
            UIView.animate(withDuration: 0.22) {
                self.searchToolbar.alpha = 1
            }
            searchField.becomeFirstResponder()
        } else {
            searchField.resignFirstResponder()
            pdfView.highlightedSelections = nil
            searchMatches.removeAll()
            currentMatchIndex = -1
            searchStatusLabel.text = ""
            UIView.animate(withDuration: 0.18, animations: {
                self.searchToolbar.alpha = 0
            }) { _ in
                self.searchToolbar.isHidden = true
            }
        }
    }

    @objc private func handleSearchEditingChanged() {
        let query = (searchField.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if query.isEmpty {
            searchMatches.removeAll()
            currentMatchIndex = -1
            pdfView.highlightedSelections = nil
            searchStatusLabel.text = ""
            return
        }

        let found = document.findString(query, withOptions: [.caseInsensitive, .diacriticInsensitive])
        searchMatches = found
        if found.isEmpty {
            currentMatchIndex = -1
            pdfView.highlightedSelections = nil
            searchStatusLabel.text = "0/0"
            return
        }

        for sel in found {
            sel.color = UIColor.systemYellow.withAlphaComponent(0.45)
        }
        pdfView.highlightedSelections = found
        currentMatchIndex = 0
        focusMatch(at: 0)
    }

    @objc private func handleSearchNext() {
        guard !searchMatches.isEmpty else { return }
        currentMatchIndex = (currentMatchIndex + 1) % searchMatches.count
        focusMatch(at: currentMatchIndex)
    }

    @objc private func handleSearchPrev() {
        guard !searchMatches.isEmpty else { return }
        currentMatchIndex = (currentMatchIndex - 1 + searchMatches.count) % searchMatches.count
        focusMatch(at: currentMatchIndex)
    }

    private func focusMatch(at index: Int) {
        guard index >= 0 && index < searchMatches.count else { return }
        let selection = searchMatches[index]
        pdfView.setCurrentSelection(selection, animate: true)
        pdfView.go(to: selection)
        searchStatusLabel.text = "\(index + 1)/\(searchMatches.count)"
    }

    @objc private func handleShowOutline() {
        guard let root = document.outlineRoot else { return }
        var entries: [(title: String, page: PDFPage)] = []

        func collect(_ node: PDFOutline, depth: Int) {
            for i in 0..<node.numberOfChildren {
                guard let child = node.child(at: i) else { continue }
                if let label = child.label?.trimmingCharacters(in: .whitespacesAndNewlines),
                   !label.isEmpty,
                   let page = child.destination?.page {
                    let prefix = depth > 0 ? String(repeating: "  ", count: min(depth, 3)) + "• " : ""
                    entries.append(("\(prefix)\(label)", page))
                    if entries.count >= 40 { return }
                }
                collect(child, depth: depth + 1)
                if entries.count >= 40 { return }
            }
        }
        collect(root, depth: 0)
        guard !entries.isEmpty else { return }

        let sheet = UIAlertController(title: "Mục lục PDF", message: nil, preferredStyle: .actionSheet)
        for entry in entries {
            let pageNum = document.index(for: entry.page) + 1
            sheet.addAction(UIAlertAction(title: "\(entry.title) (tr. \(pageNum))", style: .default) { [weak self] _ in
                self?.pdfView.go(to: entry.page)
                self?.updatePageBadge()
            })
        }
        sheet.addAction(UIAlertAction(title: "Đóng", style: .cancel, handler: nil))

        if let pop = sheet.popoverPresentationController {
            pop.barButtonItem = navigationItem.leftBarButtonItems?.last
        }
        present(sheet, animated: true, completion: nil)
    }

    @objc private func handleShare() {
        let activity = UIActivityViewController(activityItems: [tempFileUrl], applicationActivities: nil)
        if let pop = activity.popoverPresentationController {
            pop.barButtonItem = navigationItem.rightBarButtonItems?.first
        }
        present(activity, animated: true, completion: nil)
    }

    @objc private func handleDone() {
        deliverResult()
        dismiss(animated: true, completion: nil)
    }

    private func deliverResult() {
        guard !didFinish else { return }
        didFinish = true
        onDismissComplete(currentPage1Based(), document.pageCount, readingTheme)
    }
}
#endif

// MARK: - Group 5 (#1): Native Apple PDFKit Reader Bridge

extension NativeMotionPlugin {

    @objc func openNativePdfViewer(_ call: CAPPluginCall) {
        #if canImport(PDFKit)
        guard let rawBase64 = call.getString("pdfBase64"), !rawBase64.isEmpty else {
            call.reject("Missing pdfBase64 payload")
            return
        }

        let cleanedBase64: String
        if let commaIdx = rawBase64.firstIndex(of: ",") {
            cleanedBase64 = String(rawBase64[rawBase64.index(after: commaIdx)...])
        } else {
            cleanedBase64 = rawBase64
        }

        guard let pdfData = Data(base64Encoded: cleanedBase64, options: .ignoreUnknownCharacters),
              let pdfDoc = PDFDocument(data: pdfData) else {
            call.reject("Invalid PDF binary data")
            return
        }

        let rawTitle = (call.getString("title") ?? "Document.pdf").trimmingCharacters(in: .whitespacesAndNewlines)
        let safeFileName = (rawTitle.isEmpty ? "Document.pdf" : rawTitle)
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: ":", with: "_")
        let finalFileName = safeFileName.lowercased().hasSuffix(".pdf") ? safeFileName : "\(safeFileName).pdf"
        let tempUrl = FileManager.default.temporaryDirectory
            .appendingPathComponent("cwy_pdf_\(UUID().uuidString)_\(finalFileName)")

        do {
            try pdfData.write(to: tempUrl, options: .atomic)
        } catch {
            // Non-fatal: share button might still work if file exists
        }

        let initialPage = call.getInt("initialPage") ?? 1
        let readingTheme = call.getString("readingTheme") ?? "light"
        let isDarkUi = call.getBool("isDarkUi") ?? true

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                try? FileManager.default.removeItem(at: tempUrl)
                call.reject("ViewController unavailable")
                return
            }

            let viewerVC = NativePdfViewerViewController(
                document: pdfDoc,
                tempFileUrl: tempUrl,
                title: rawTitle.isEmpty ? "PDF" : rawTitle,
                initialPage: initialPage,
                readingTheme: readingTheme,
                isDarkUi: isDarkUi
            ) { lastPage, pageCount, finalTheme in
                call.resolve([
                    "closed": true,
                    "lastPage": lastPage,
                    "pageCount": pageCount,
                    "readingTheme": finalTheme
                ])
            }

            let nav = UINavigationController(rootViewController: viewerVC)
            nav.modalPresentationStyle = .fullScreen
            presenter.present(nav, animated: true, completion: nil)
        }
        #else
        call.reject("PDFKit is unavailable on this platform")
        #endif
    }
}
