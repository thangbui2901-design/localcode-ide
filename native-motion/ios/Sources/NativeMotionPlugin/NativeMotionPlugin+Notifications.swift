import Foundation
import Capacitor
#if canImport(UserNotifications)
import UserNotifications
#endif

#if canImport(UserNotifications)
internal final class NativeNotificationDelegate: NSObject, UNUserNotificationCenterDelegate {
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        if #available(iOS 14.0, *) {
            completionHandler([.banner, .sound])
        } else {
            completionHandler([.alert, .sound])
        }
    }
}
#endif

// MARK: - Group 5 (#4): Native Local UserNotifications (Focus Timer & Contest Alerts)

extension NativeMotionPlugin {

    internal func setupNativeNotifications() {
        #if canImport(UserNotifications)
        let center = UNUserNotificationCenter.current()
        if center.delegate == nil {
            let delegate = NativeNotificationDelegate()
            self.activeNotificationDelegate = delegate
            center.delegate = delegate
        }
        #endif
    }

    @objc func requestNotificationPermission(_ call: CAPPluginCall) {
        #if canImport(UserNotifications)
        let center = UNUserNotificationCenter.current()
        center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            call.resolve(["granted": granted])
        }
        #else
        call.resolve(["granted": false])
        #endif
    }

    @objc func scheduleLocalNotification(_ call: CAPPluginCall) {
        #if canImport(UserNotifications)
        let id = (call.getString("id") ?? UUID().uuidString).trimmingCharacters(in: .whitespacesAndNewlines)
        let title = call.getString("title") ?? "Code With You"
        let body = call.getString("body") ?? ""
        let delaySeconds = max(1.0, call.getDouble("delaySeconds") ?? 1.0)
        let playSound = call.getBool("sound") ?? true

        let center = UNUserNotificationCenter.current()

        let enqueue = {
            center.removePendingNotificationRequests(withIdentifiers: [id])
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            if playSound {
                content.sound = .default
            }
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: delaySeconds, repeats: false)
            let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
            center.add(request) { error in
                if let err = error {
                    call.reject("Notification scheduling failed: \(err.localizedDescription)")
                } else {
                    call.resolve(["scheduled": true, "id": id])
                }
            }
        }

        center.getNotificationSettings { settings in
            let status = settings.authorizationStatus
            if status == .authorized || status == .provisional {
                enqueue()
            } else if status == .notDetermined {
                center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
                    if granted {
                        enqueue()
                    } else {
                        call.resolve(["scheduled": false, "denied": true])
                    }
                }
            } else if #available(iOS 14.0, *), status == .ephemeral {
                enqueue()
            } else {
                call.resolve(["scheduled": false, "denied": true])
            }
        }
        #else
        call.resolve(["scheduled": false])
        #endif
    }

    @objc func cancelLocalNotifications(_ call: CAPPluginCall) {
        #if canImport(UserNotifications)
        let ids = (call.getArray("ids") as? [String]) ?? []
        let center = UNUserNotificationCenter.current()
        if ids.isEmpty {
            center.removeAllPendingNotificationRequests()
        } else {
            center.removePendingNotificationRequests(withIdentifiers: ids)
            center.removeDeliveredNotifications(withIdentifiers: ids)
        }
        call.resolve(["cancelled": true])
        #else
        call.resolve(["cancelled": false])
        #endif
    }
}
