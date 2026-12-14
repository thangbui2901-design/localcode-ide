import Foundation
import UIKit
import Capacitor
#if canImport(CoreSpotlight)
import CoreSpotlight
#endif
#if canImport(MobileCoreServices)
import MobileCoreServices
#endif
#if canImport(UniformTypeIdentifiers)
import UniformTypeIdentifiers
#endif
#if canImport(LocalAuthentication)
import LocalAuthentication
#endif

/// Apple CoreSpotlight (tìm thẳng file code từ màn hình chính iPad)
/// + LocalAuthentication (Touch ID / Face ID / Mật mã thiết bị)
extension NativeMotionPlugin {

    internal static let spotlightDomainIdentifier = "com.localcode.ide.workspace.files"
    internal static let spotlightNotificationName = Notification.Name("CodeWithYouSpotlightOpen")
    internal static let spotlightDefaultsKey = "com.localcode.ide.pendingSpotlightIdentifier"

    // MARK: - Spotlight Observers

    internal func setupSpotlightObservers() {
        let nc = NotificationCenter.default

        let openObs = nc.addObserver(
            forName: Self.spotlightNotificationName,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            guard let self = self,
                  let identifier = notification.userInfo?["identifier"] as? String,
                  !identifier.isEmpty else {
                return
            }
            self.recordAndEmitSpotlightIdentifier(identifier)
        }

        let activeObs = nc.addObserver(
            forName: UIApplication.didBecomeActiveNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.drainPersistedSpotlightIdentifier()
        }

        self.spotlightObservers = [openObs, activeObs]

        DispatchQueue.main.async { [weak self] in
            self?.drainPersistedSpotlightIdentifier()
        }
    }

    internal func teardownSpotlightObservers() {
        let nc = NotificationCenter.default
        for obs in spotlightObservers {
            nc.removeObserver(obs)
        }
        spotlightObservers.removeAll()
    }

    private func drainPersistedSpotlightIdentifier() {
        if let pending = UserDefaults.standard.string(forKey: Self.spotlightDefaultsKey), !pending.isEmpty {
            UserDefaults.standard.removeObject(forKey: Self.spotlightDefaultsKey)
            recordAndEmitSpotlightIdentifier(pending)
        }
    }

    private func parseSpotlightIdentifier(_ identifier: String) -> (workspaceId: String, path: String)? {
        let prefix = "lci-file::"
        guard identifier.hasPrefix(prefix) else { return nil }
        let rest = String(identifier.dropFirst(prefix.count))
        guard let sepRange = rest.range(of: "::") else { return nil }
        let workspaceId = String(rest[..<sepRange.lowerBound])
        let path = String(rest[sepRange.upperBound...])
        guard !path.isEmpty else { return nil }
        return (workspaceId, path)
    }

    private func recordAndEmitSpotlightIdentifier(_ identifier: String) {
        self.pendingSpotlightIdentifier = identifier
        if let parsed = parseSpotlightIdentifier(identifier) {
            self.notifyListeners("spotlightItemOpened", data: [
                "identifier": identifier,
                "workspaceId": parsed.workspaceId,
                "path": parsed.path,
                "timestamp": Date().timeIntervalSince1970
            ])
        }
    }

    // MARK: - 1. CoreSpotlight Indexing

    @objc func indexWorkspaceSpotlight(_ call: CAPPluginCall) {
        #if canImport(CoreSpotlight)
        guard CSSearchableIndex.isIndexingAvailable() else {
            call.resolve(["indexed": 0, "supported": false])
            return
        }

        let workspaceId = call.getString("workspaceId") ?? "default"
        let workspaceName = call.getString("workspaceName") ?? "Code With You"
        let rawItems = call.getArray("items", JSObject.self) ?? []

        // Giới hạn tối đa 250 tệp để giữ Spotlight phản hồi tức thì và tiết kiệm pin iPad
        let cappedItems = Array(rawItems.prefix(250))

        DispatchQueue.global(qos: .utility).async {
            var searchableItems: [CSSearchableItem] = []

            for item in cappedItems {
                guard let path = item["path"] as? String, !path.isEmpty else { continue }
                let name = (item["name"] as? String) ?? (path as NSString).lastPathComponent
                let language = (item["language"] as? String) ?? "text"
                let snippet = ((item["snippet"] as? String) ?? "")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                let updatedAtMs = (item["updatedAt"] as? Double) ?? (Date().timeIntervalSince1970 * 1000.0)

                let attributes: CSSearchableItemAttributeSet
                #if canImport(UniformTypeIdentifiers)
                if #available(iOS 14.0, *) {
                    attributes = CSSearchableItemAttributeSet(contentType: UTType.sourceCode)
                } else {
                    attributes = CSSearchableItemAttributeSet(itemContentType: "public.source-code")
                }
                #else
                attributes = CSSearchableItemAttributeSet(itemContentType: "public.source-code")
                #endif

                attributes.title = name
                attributes.displayName = name
                let langBadge = language.uppercased()
                if snippet.isEmpty {
                    attributes.contentDescription = "\(workspaceName) · \(langBadge) · \(path)"
                } else {
                    let preview = String(snippet.prefix(240))
                    attributes.contentDescription = "\(workspaceName) · \(langBadge)\n\(preview)"
                }
                attributes.contentModificationDate = Date(timeIntervalSince1970: updatedAtMs / 1000.0)

                var kw: [String] = [name, path, language, workspaceName, "Code With You", "code", "ide"]
                let stem = (name as NSString).deletingPathExtension
                if !stem.isEmpty && stem != name {
                    kw.append(stem)
                }
                attributes.keywords = kw

                let uniqueId = "lci-file::\(workspaceId)::\(path)"
                let domainId = "\(Self.spotlightDomainIdentifier).\(workspaceId)"
                let csItem = CSSearchableItem(
                    uniqueIdentifier: uniqueId,
                    domainIdentifier: domainId,
                    attributeSet: attributes
                )
                csItem.expirationDate = Date.distantFuture
                searchableItems.append(csItem)
            }

            let domainId = "\(Self.spotlightDomainIdentifier).\(workspaceId)"
            let index = CSSearchableIndex.default()
            index.deleteSearchableItems(withDomainIdentifiers: [domainId]) { _ in
                if searchableItems.isEmpty {
                    call.resolve(["indexed": 0, "supported": true])
                    return
                }
                index.indexSearchableItems(searchableItems) { error in
                    if let error = error {
                        call.resolve([
                            "indexed": 0,
                            "supported": true,
                            "error": error.localizedDescription
                        ])
                    } else {
                        call.resolve([
                            "indexed": searchableItems.count,
                            "supported": true
                        ])
                    }
                }
            }
        }
        #else
        call.resolve(["indexed": 0, "supported": false])
        #endif
    }

    @objc func clearSpotlightIndex(_ call: CAPPluginCall) {
        #if canImport(CoreSpotlight)
        CSSearchableIndex.default().deleteAllSearchableItems { error in
            call.resolve(["cleared": error == nil])
        }
        #else
        call.resolve(["cleared": false])
        #endif
    }

    @objc func consumePendingSpotlightItem(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve(["item": NSNull()])
                return
            }
            self.drainPersistedSpotlightIdentifier()
            guard let identifier = self.pendingSpotlightIdentifier,
                  let parsed = self.parseSpotlightIdentifier(identifier) else {
                self.pendingSpotlightIdentifier = nil
                call.resolve(["item": NSNull()])
                return
            }
            self.pendingSpotlightIdentifier = nil
            call.resolve([
                "item": [
                    "identifier": identifier,
                    "workspaceId": parsed.workspaceId,
                    "path": parsed.path
                ]
            ])
        }
    }

    // MARK: - 2. Touch ID / Face ID (LocalAuthentication)

    @objc func getBiometricStatus(_ call: CAPPluginCall) {
        #if canImport(LocalAuthentication)
        let context = LAContext()
        var bioError: NSError?
        let canBio = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &bioError)

        var ownerError: NSError?
        let canOwner = context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &ownerError)

        let typeStr: String
        let labelStr: String
        if canBio {
            switch context.biometryType {
            case .faceID:
                typeStr = "faceID"
                labelStr = "Face ID"
            case .touchID:
                typeStr = "touchID"
                labelStr = "Touch ID"
            default:
                typeStr = "biometrics"
                labelStr = "Touch ID / Face ID"
            }
        } else if canOwner {
            typeStr = "passcode"
            labelStr = "Mật mã thiết bị"
        } else {
            typeStr = "none"
            labelStr = "Không khả dụng"
        }

        call.resolve([
            "available": canBio || canOwner,
            "biometricsEnrolled": canBio,
            "biometryType": typeStr,
            "label": labelStr
        ])
        #else
        call.resolve([
            "available": false,
            "biometricsEnrolled": false,
            "biometryType": "none",
            "label": "Không khả dụng"
        ])
        #endif
    }

    @objc func authenticateBiometric(_ call: CAPPluginCall) {
        #if canImport(LocalAuthentication)
        let reason = call.getString("reason")
            ?? "Xác thực bằng Touch ID / Face ID để mở khóa bảo mật trên Code With You"

        let context = LAContext()
        context.localizedFallbackTitle = call.getString("fallbackTitle") ?? "Dùng mật mã"

        var authError: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &authError) else {
            call.resolve([
                "authenticated": false,
                "error": authError?.localizedDescription ?? "Thiết bị chưa bật Touch ID / Face ID hoặc Mật mã."
            ])
            return
        }

        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { success, error in
            DispatchQueue.main.async {
                if success {
                    call.resolve(["authenticated": true])
                } else {
                    let nsErr = error as NSError?
                    let code = nsErr?.code
                    let isCancelled =
                        code == LAError.userCancel.rawValue ||
                        code == LAError.systemCancel.rawValue ||
                        code == LAError.appCancel.rawValue
                    call.resolve([
                        "authenticated": false,
                        "cancelled": isCancelled,
                        "error": nsErr?.localizedDescription ?? "Xác thực không thành công"
                    ])
                }
            }
        }
        #else
        call.resolve([
            "authenticated": false,
            "error": "LocalAuthentication is not available on this platform."
        ])
        #endif
    }
}
