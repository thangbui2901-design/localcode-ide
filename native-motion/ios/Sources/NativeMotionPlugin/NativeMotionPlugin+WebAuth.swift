import Foundation
import UIKit
import Capacitor
#if canImport(AuthenticationServices)
import AuthenticationServices
#endif

#if canImport(AuthenticationServices)
@available(iOS 13.0, *)
private final class NativeWebAuthBox: NSObject, ASWebAuthenticationPresentationContextProviding {
    var session: ASWebAuthenticationSession?
    weak var anchorWindow: UIWindow?

    init(window: UIWindow?) {
        self.anchorWindow = window
        super.init()
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        if let w = anchorWindow {
            return w
        }
        if let scene = UIApplication.shared.connectedScenes
            .compactMap({ $0 as? UIWindowScene })
            .first(where: { $0.activationState == .foregroundActive }),
           let key = scene.windows.first(where: { $0.isKeyWindow }) ?? scene.windows.first {
            return key
        }
        return ASPresentationAnchor()
    }
}
#endif

// MARK: - Group 5 (#3): Native ASWebAuthenticationSession for Google Drive OAuth2

extension NativeMotionPlugin {

    @objc func startWebAuthSession(_ call: CAPPluginCall) {
        #if canImport(AuthenticationServices)
        guard let rawUrl = call.getString("url"),
              let authUrl = URL(string: rawUrl) else {
            call.reject("Invalid OAuth URL")
            return
        }

        let callbackScheme = (call.getString("callbackScheme") ?? "com.localcode.ide")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let preferEphemeral = call.getBool("preferEphemeral") ?? false

        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.reject("Plugin deallocated")
                return
            }

            let box = NativeWebAuthBox(window: self.bridge?.viewController?.view.window)
            let session = ASWebAuthenticationSession(
                url: authUrl,
                callbackURLScheme: callbackScheme.isEmpty ? nil : callbackScheme
            ) { [weak self] callbackURL, error in
                DispatchQueue.main.async {
                    self?.activeWebAuthSession = nil
                    if let url = callbackURL {
                        call.resolve([
                            "cancelled": false,
                            "callbackUrl": url.absoluteString
                        ])
                        return
                    }

                    if let nsErr = error as NSError?,
                       nsErr.domain == ASWebAuthenticationSessionErrorDomain,
                       nsErr.code == ASWebAuthenticationSessionError.canceledLogin.rawValue {
                        call.resolve(["cancelled": true])
                        return
                    }

                    call.reject(error?.localizedDescription ?? "Web authentication failed")
                }
            }

            session.presentationContextProvider = box
            session.prefersEphemeralWebBrowserSession = preferEphemeral
            box.session = session
            self.activeWebAuthSession = box

            if !session.start() {
                self.activeWebAuthSession = nil
                call.reject("Failed to launch ASWebAuthenticationSession")
            }
        }
        #else
        call.reject("AuthenticationServices is unavailable on this platform")
        #endif
    }
}
