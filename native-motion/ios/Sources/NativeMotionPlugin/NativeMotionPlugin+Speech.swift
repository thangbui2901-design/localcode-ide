import Foundation
import AVFoundation
import Capacitor
#if canImport(Speech)
import Speech
#endif

#if canImport(Speech)
internal final class NativeSpeechController {
    private let audioEngine = AVAudioEngine()
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var isRunning = false
    private var hasTap = false

    func start(
        localeIdentifier: String,
        onTranscript: @escaping (_ text: String, _ isFinal: Bool) -> Void,
        onStateChange: @escaping (_ listening: Bool, _ error: String?) -> Void
    ) {
        stop(notify: false, onStateChange: nil)

        let locale = Locale(identifier: localeIdentifier.isEmpty ? "vi-VN" : localeIdentifier)
        guard let speechRecognizer = SFSpeechRecognizer(locale: locale) ?? SFSpeechRecognizer() else {
            onStateChange(false, "Thiết bị không hỗ trợ nhận diện giọng nói cho ngôn ngữ này.")
            return
        }
        guard speechRecognizer.isAvailable else {
            onStateChange(false, "Dịch vụ nhận diện giọng nói tạm thời không khả dụng.")
            return
        }
        self.recognizer = speechRecognizer

        let audioSession = AVAudioSession.sharedInstance()
        do {
            try audioSession.setCategory(
                .playAndRecord,
                mode: .measurement,
                options: [.duckOthers, .defaultToSpeaker, .allowBluetooth]
            )
            try audioSession.setActive(true, options: .notifyOthersOnDeactivation)
        } catch {
            onStateChange(false, "Không thể bật micro: \(error.localizedDescription)")
            return
        }

        let recognitionRequest = SFSpeechAudioBufferRecognitionRequest()
        recognitionRequest.shouldReportPartialResults = true
        self.request = recognitionRequest

        let inputNode = audioEngine.inputNode
        let format = inputNode.outputFormat(forBus: 0)
        guard format.sampleRate > 0 && format.channelCount > 0 else {
            onStateChange(false, "Định dạng đầu vào micro không hợp lệ.")
            return
        }

        if hasTap {
            inputNode.removeTap(onBus: 0)
            hasTap = false
        }
        inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
            self?.request?.append(buffer)
        }
        hasTap = true

        audioEngine.prepare()
        do {
            try audioEngine.start()
        } catch {
            stop(notify: false, onStateChange: nil)
            onStateChange(false, "Không thể khởi chạy bộ thu âm: \(error.localizedDescription)")
            return
        }

        isRunning = true
        onStateChange(true, nil)

        self.task = speechRecognizer.recognitionTask(with: recognitionRequest) { [weak self] result, error in
            guard let self = self else { return }
            if let res = result {
                let text = res.bestTranscription.formattedString
                let isFinal = res.isFinal
                DispatchQueue.main.async {
                    onTranscript(text, isFinal)
                }
                if isFinal {
                    self.stop(notify: true, onStateChange: onStateChange)
                }
            }
            if let err = error {
                let wasRunning = self.isRunning
                self.stop(notify: false, onStateChange: nil)
                if wasRunning {
                    DispatchQueue.main.async {
                        onStateChange(false, err.localizedDescription)
                    }
                }
            }
        }
    }

    func stop(notify: Bool = true, onStateChange: ((_ listening: Bool, _ error: String?) -> Void)? = nil) {
        let wasRunning = isRunning
        isRunning = false

        if audioEngine.isRunning {
            audioEngine.stop()
        }
        if hasTap {
            audioEngine.inputNode.removeTap(onBus: 0)
            hasTap = false
        }

        request?.endAudio()
        request = nil
        task?.cancel()
        task = nil
        recognizer = nil

        let audioSession = AVAudioSession.sharedInstance()
        try? audioSession.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        try? audioSession.setActive(false, options: .notifyOthersOnDeactivation)

        if notify && wasRunning {
            DispatchQueue.main.async {
                onStateChange?(false, nil)
            }
        }
    }
}
#endif

// MARK: - Group 6 (#4): Native Vietnamese / English Speech-to-Text for AI Assistant

extension NativeMotionPlugin {

    internal func teardownSpeechRecognition() {
        #if canImport(Speech)
        if let ctrl = self.activeSpeechController as? NativeSpeechController {
            ctrl.stop(notify: false, onStateChange: nil)
        }
        self.activeSpeechController = nil
        #endif
    }

    @objc func startSpeechRecognition(_ call: CAPPluginCall) {
        #if canImport(Speech)
        let locale = call.getString("locale") ?? "vi-VN"

        SFSpeechRecognizer.requestAuthorization { [weak self] authStatus in
            guard let self = self else { return }
            guard authStatus == .authorized else {
                call.resolve(["started": false, "denied": true, "error": "Chưa cấp quyền nhận diện giọng nói trong Cài đặt iOS."])
                return
            }

            AVAudioSession.sharedInstance().requestRecordPermission { micGranted in
                guard micGranted else {
                    call.resolve(["started": false, "denied": true, "error": "Chưa cấp quyền Micro trong Cài đặt iOS."])
                    return
                }

                DispatchQueue.main.async {
                    let ctrl = (self.activeSpeechController as? NativeSpeechController) ?? NativeSpeechController()
                    self.activeSpeechController = ctrl

                    var resolved = false
                    ctrl.start(
                        localeIdentifier: locale,
                        onTranscript: { [weak self] text, isFinal in
                            self?.notifyListeners("speechTranscript", data: [
                                "text": text,
                                "isFinal": isFinal
                            ])
                        },
                        onStateChange: { [weak self] listening, errorMsg in
                            var data: [String: Any] = ["listening": listening]
                            if let err = errorMsg { data["error"] = err }
                            self?.notifyListeners("speechStateChanged", data: data)

                            if !resolved {
                                resolved = true
                                var res: [String: Any] = ["started": listening]
                                if let err = errorMsg { res["error"] = err }
                                call.resolve(res)
                            }
                        }
                    )
                }
            }
        }
        #else
        call.resolve(["started": false, "error": "Speech framework unavailable"])
        #endif
    }

    @objc func stopSpeechRecognition(_ call: CAPPluginCall) {
        #if canImport(Speech)
        DispatchQueue.main.async { [weak self] in
            if let ctrl = self?.activeSpeechController as? NativeSpeechController {
                ctrl.stop(notify: true) { [weak self] listening, _ in
                    self?.notifyListeners("speechStateChanged", data: ["listening": listening])
                }
            }
            call.resolve(["stopped": true])
        }
        #else
        call.resolve(["stopped": true])
        #endif
    }
}
