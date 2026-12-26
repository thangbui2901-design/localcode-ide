import Foundation
import UIKit
import Network
import Capacitor
#if canImport(GameController)
import GameController
#endif

private final class NativeNetworkStateHolder {
    let monitor = NWPathMonitor()
    let queue = DispatchQueue(label: "com.localcode.ide.nwpathmonitor")
    private let lock = NSLock()
    private var latest: [String: Any] = [
        "connected": true,
        "interfaceType": "wifi",
        "isExpensive": false,
        "isConstrained": false
    ]

    func update(from path: NWPath) -> [String: Any] {
        let connected = path.status == .satisfied
        let iface: String
        if !connected {
            iface = "none"
        } else if path.usesInterfaceType(.wifi) {
            iface = "wifi"
        } else if path.usesInterfaceType(.cellular) {
            iface = "cellular"
        } else if path.usesInterfaceType(.wiredEthernet) {
            iface = "wired"
        } else {
            iface = "other"
        }

        let snapshot: [String: Any] = [
            "connected": connected,
            "interfaceType": iface,
            "isExpensive": path.isExpensive,
            "isConstrained": path.isConstrained
        ]
        lock.lock()
        latest = snapshot
        lock.unlock()
        return snapshot
    }

    func currentSnapshot() -> [String: Any] {
        lock.lock()
        let copy = latest
        lock.unlock()
        return copy
    }
}

@available(iOS 13.4, *)
private final class NativePencilHoverTarget: NSObject {
    weak var plugin: NativeMotionPlugin?
    var recognizer: UIHoverGestureRecognizer?
    private var lastEmitTs: CFAbsoluteTime = 0

    init(plugin: NativeMotionPlugin) {
        self.plugin = plugin
        super.init()
    }

    @objc func handleHover(_ gesture: UIHoverGestureRecognizer) {
        guard let view = gesture.view else { return }
        let now = CFAbsoluteTimeGetCurrent()
        let phase: String
        switch gesture.state {
        case .began:
            phase = "began"
        case .changed:
            if now - lastEmitTs < 0.016 { return }
            phase = "moved"
        case .ended, .cancelled:
            phase = "ended"
        default:
            return
        }
        lastEmitTs = now

        let pt = gesture.location(in: view)
        var zOffset: Double = 0.0
        if #available(iOS 16.1, *) {
            zOffset = Double(gesture.zOffset)
        }

        plugin?.notifyListeners("pencilHover", data: [
            "x": Double(pt.x),
            "y": Double(pt.y),
            "phase": phase,
            "zOffset": zOffset
        ])
    }
}

// MARK: - Group 6 (#2, #5, #6): GCKeyboard Auto-Detect, NWPathMonitor, Apple Pencil Hover & External Display

extension NativeMotionPlugin {

    internal func setupHardwareAndNetworkMonitors() {
        // 1. Hardware Network Monitor (NWPathMonitor)
        let netHolder = NativeNetworkStateHolder()
        netHolder.monitor.pathUpdateHandler = { [weak self] path in
            let snapshot = netHolder.update(from: path)
            DispatchQueue.main.async {
                self?.notifyListeners("networkStatusChanged", data: snapshot)
            }
        }
        netHolder.monitor.start(queue: netHolder.queue)
        self.networkMonitorHolder = netHolder

        let nc = NotificationCenter.default
        var observers: [NSObjectProtocol] = []

        // 2. Physical / Magic Keyboard Detection (GCKeyboard)
        #if canImport(GameController)
        if #available(iOS 14.0, *) {
            let kbConnect = nc.addObserver(
                forName: .GCKeyboardDidConnect,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                self?.notifyListeners("hardwareKeyboardChanged", data: [
                    "connected": true,
                    "supported": true
                ])
            }
            let kbDisconnect = nc.addObserver(
                forName: .GCKeyboardDidDisconnect,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                self?.notifyListeners("hardwareKeyboardChanged", data: [
                    "connected": GCKeyboard.coalesced != nil,
                    "supported": true
                ])
            }
            observers.append(contentsOf: [kbConnect, kbDisconnect])
        }
        #endif

        // 3. External Display / Stage Manager Monitor
        let screenConnect = nc.addObserver(
            forName: UIScreen.didConnectNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            let count = UIScreen.screens.count
            self?.notifyListeners("externalDisplayChanged", data: [
                "connected": count > 1,
                "screenCount": count
            ])
        }
        let screenDisconnect = nc.addObserver(
            forName: UIScreen.didDisconnectNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            let count = UIScreen.screens.count
            self?.notifyListeners("externalDisplayChanged", data: [
                "connected": count > 1,
                "screenCount": count
            ])
        }
        observers.append(contentsOf: [screenConnect, screenDisconnect])
        self.hardwareAndDisplayObservers = observers

        // 4. Apple Pencil Hover Recognizer (iPadOS 13.4+ / Apple Pencil Hover on M2/Pro)
        if #available(iOS 13.4, *) {
            DispatchQueue.main.async { [weak self] in
                guard let self = self, let webView = self.bridge?.webView else { return }
                if self.activePencilHoverTarget != nil { return }
                let target = NativePencilHoverTarget(plugin: self)
                let hoverGesture = UIHoverGestureRecognizer(
                    target: target,
                    action: #selector(NativePencilHoverTarget.handleHover(_:))
                )
                hoverGesture.cancelsTouchesInView = false
                target.recognizer = hoverGesture
                webView.addGestureRecognizer(hoverGesture)
                self.activePencilHoverTarget = target
            }
        }
    }

    internal func teardownHardwareAndNetworkMonitors() {
        if let netHolder = self.networkMonitorHolder as? NativeNetworkStateHolder {
            netHolder.monitor.cancel()
        }
        self.networkMonitorHolder = nil

        let nc = NotificationCenter.default
        for obs in hardwareAndDisplayObservers {
            nc.removeObserver(obs)
        }
        hardwareAndDisplayObservers.removeAll()

        if #available(iOS 13.4, *) {
            DispatchQueue.main.async { [weak self] in
                if let target = self?.activePencilHoverTarget as? NativePencilHoverTarget,
                   let gesture = target.recognizer,
                   let webView = self?.bridge?.webView {
                    webView.removeGestureRecognizer(gesture)
                }
                self?.activePencilHoverTarget = nil
            }
        }
    }

    @objc func getHardwareKeyboardStatus(_ call: CAPPluginCall) {
        #if canImport(GameController)
        if #available(iOS 14.0, *) {
            call.resolve([
                "connected": GCKeyboard.coalesced != nil,
                "supported": true
            ])
            return
        }
        #endif
        call.resolve([
            "connected": false,
            "supported": false
        ])
    }

    @objc func getNetworkStatus(_ call: CAPPluginCall) {
        if let netHolder = self.networkMonitorHolder as? NativeNetworkStateHolder {
            call.resolve(netHolder.currentSnapshot())
            return
        }
        call.resolve([
            "connected": true,
            "interfaceType": "other",
            "isExpensive": false,
            "isConstrained": false
        ])
    }

    @objc func getDisplayEnvironment(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let count = UIScreen.screens.count
            call.resolve([
                "externalDisplayConnected": count > 1,
                "screenCount": count,
                "isPad": UIDevice.current.userInterfaceIdiom == .pad
            ])
        }
    }
}
