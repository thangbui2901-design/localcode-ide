import Foundation
import UIKit
import AVFoundation
import Capacitor

// MARK: - Zero-Latency Ambient Mechanical Key Sound Synth (Never Interrupts Spotify / Apple Music!)

internal final class NativeAmbientKeyAudioEngine {
    private let engine = AVAudioEngine()
    private let playerNodes: [AVAudioPlayerNode]
    private var nextNodeIndex = 0
    private let sampleRate: Double = 44100.0
    private let audioFormat: AVAudioFormat
    private var bufferCache: [String: AVAudioPCMBuffer] = [:]
    private var isStarted = false
    private let lock = NSLock()

    init() {
        self.audioFormat = AVAudioFormat(standardFormatWithSampleRate: 44100.0, channels: 1)!
        var nodes: [AVAudioPlayerNode] = []
        for _ in 0..<4 {
            let node = AVAudioPlayerNode()
            engine.attach(node)
            engine.connect(node, to: engine.mainMixerNode, format: audioFormat)
            nodes.append(node)
        }
        self.playerNodes = nodes
    }

    private func ensureStarted() -> Bool {
        if isStarted && engine.isRunning { return true }
        do {
            let session = AVAudioSession.sharedInstance()
            // `.ambient` + `.mixWithOthers` ensures Spotify / Apple Music / YouTube keep playing smoothly!
            try session.setCategory(.ambient, options: [.mixWithOthers])
            try session.setActive(true, options: [])
            if !engine.isRunning {
                engine.prepare()
                try engine.start()
            }
            isStarted = true
            return true
        } catch {
            return false
        }
    }

    private func getOrSynthesizeBuffer(profile: String, kind: String) -> AVAudioPCMBuffer? {
        let key = "\(profile)::\(kind)"
        if let cached = bufferCache[key] {
            return cached
        }

        let durationSec: Double
        let baseFreq: Double
        let endFreq: Double
        let noiseAmt: Float

        switch profile {
        case "crystal":
            durationSec = kind == "enter" ? 0.048 : 0.032
            baseFreq = kind == "space" ? 680 : (kind == "enter" ? 960 : (kind == "backspace" ? 560 : 880))
            endFreq = baseFreq * 0.45
            noiseAmt = 0.14
        case "typewriter":
            durationSec = kind == "enter" ? 0.058 : 0.036
            baseFreq = kind == "space" ? 420 : (kind == "enter" ? 620 : (kind == "backspace" ? 360 : 540))
            endFreq = baseFreq * 0.35
            noiseAmt = 0.42
        default: // "thock" / soft tactile
            durationSec = kind == "enter" ? 0.055 : 0.038
            baseFreq = kind == "space" ? 210 : (kind == "enter" ? 260 : (kind == "backspace" ? 195 : 290))
            endFreq = 72
            noiseAmt = 0.24
        }

        let frameCount = AVAudioFrameCount(max(64, Int(sampleRate * durationSec)))
        guard let buffer = AVAudioPCMBuffer(pcmFormat: audioFormat, frameCapacity: frameCount),
              let channel = buffer.floatChannelData?[0] else {
            return nil
        }
        buffer.frameLength = frameCount

        var phase: Double = 0
        var seed: UInt32 = UInt32(abs(key.hashValue) & 0x7FFFFFFF) | 1
        for i in 0..<Int(frameCount) {
            let t = Double(i) / Double(frameCount)
            let env = Float(exp(-t * 9.5) * min(1.0, Double(i) / 28.0))
            let freq = baseFreq + (endFreq - baseFreq) * t
            phase += (2.0 * Double.pi * freq) / sampleRate
            let tone = Float(sin(phase))

            // Fast deterministic LCG noise for tactile switch transient
            seed = seed &* 1664525 &+ 1013904223
            let rand = Float(Int32(bitPattern: seed)) / Float(Int32.max)
            let clickEnv = Float(exp(-t * 28.0))
            let sample = (tone * 0.72 + rand * noiseAmt * clickEnv) * env * 0.45
            channel[i] = max(-0.95, min(0.95, sample))
        }

        bufferCache[key] = buffer
        return buffer
    }

    func play(profile: String, kind: String, volume: Float) {
        lock.lock()
        defer { lock.unlock() }

        guard ensureStarted(), let buffer = getOrSynthesizeBuffer(profile: profile, kind: kind) else {
            return
        }

        let node = playerNodes[nextNodeIndex]
        nextNodeIndex = (nextNodeIndex + 1) % playerNodes.count

        node.volume = max(0.0, min(1.0, volume))
        if node.isPlaying {
            node.stop()
        }
        node.scheduleBuffer(buffer, at: nil, options: [], completionHandler: nil)
        node.play()
    }

    func stopAll() {
        lock.lock()
        defer { lock.unlock() }
        for node in playerNodes {
            node.stop()
        }
        if engine.isRunning {
            engine.stop()
        }
        isStarted = false
    }
}

// MARK: - Group 2 (#5, #6, #7): Ambient Typing Audio, Native Share Sheet & Keep-Awake

extension NativeMotionPlugin {

    internal func teardownAmbientAudioAndServer() {
        if let audio = ambientAudioEngine as? NativeAmbientKeyAudioEngine {
            audio.stopAll()
        }
        ambientAudioEngine = nil
        stopLocalWebServerInternal()
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = false
        }
    }

    @objc func playNativeKeyClick(_ call: CAPPluginCall) {
        let profile = call.getString("profile") ?? "thock"
        let kind = call.getString("kind") ?? "normal"
        let volume = Float(call.getDouble("volume") ?? 0.5)

        DispatchQueue.global(qos: .userInteractive).async { [weak self] in
            guard let self = self else { return }
            let engine: NativeAmbientKeyAudioEngine
            if let existing = self.ambientAudioEngine as? NativeAmbientKeyAudioEngine {
                engine = existing
            } else {
                let created = NativeAmbientKeyAudioEngine()
                self.ambientAudioEngine = created
                engine = created
            }
            engine.play(profile: profile, kind: kind, volume: volume)
        }

        call.resolve(["played": true])
    }

    @objc func shareFileNative(_ call: CAPPluginCall) {
        guard let rawName = call.getString("fileName")?.trimmingCharacters(in: .whitespacesAndNewlines),
              !rawName.isEmpty,
              let contentBase64 = call.getString("contentBase64") else {
            call.reject("Missing fileName or contentBase64")
            return
        }

        let safeName = (rawName as NSString).lastPathComponent
        guard let fileData = Data(base64Encoded: contentBase64) else {
            call.reject("Invalid base64 payload")
            return
        }

        let tempUrl = FileManager.default.temporaryDirectory
            .appendingPathComponent("code-with-you-share", isDirectory: true)
            .appendingPathComponent(safeName)

        do {
            try FileManager.default.createDirectory(
                at: tempUrl.deletingLastPathComponent(),
                withIntermediateDirectories: true,
                attributes: nil
            )
            try fileData.write(to: tempUrl, options: .atomic)
        } catch {
            call.reject("Failed writing share temp file: \(error.localizedDescription)")
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let presenter = self.bridge?.viewController else {
                call.reject("ViewController unavailable")
                return
            }

            let activityVC = UIActivityViewController(activityItems: [tempUrl], applicationActivities: nil)
            // Required on iPadOS to prevent popover crash
            if let popover = activityVC.popoverPresentationController {
                popover.sourceView = presenter.view
                popover.sourceRect = CGRect(
                    x: presenter.view.bounds.midX,
                    y: presenter.view.bounds.midY,
                    width: 1,
                    height: 1
                )
                popover.permittedArrowDirections = []
            }
            activityVC.completionWithItemsHandler = { _, completed, _, _ in
                call.resolve(["shared": completed])
            }
            presenter.present(activityVC, animated: true, completion: nil)
        }
    }

    @objc func setKeepAwake(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = enabled
            call.resolve(["keepAwake": enabled])
        }
    }
}
