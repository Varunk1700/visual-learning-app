import AVFoundation
import Observation
import WebKit

/// Plays one lesson and tells the screen where playback is, about ten times a
/// second, so captions and the transcript can follow along. A lesson is either
/// a video (<id>.mp4, played by AVPlayer) or live (<id>.html, drawn by a web view
/// while <id>.m4a plays; see src/live.mjs).
@Observable
final class PlayerModel {
    enum Source {
        case video(URL)
        case live(page: URL)
    }

    let player: AVPlayer?
    let webView: WKWebView?
    private(set) var time: Double = 0
    private(set) var isPlaying = false
    @ObservationIgnored private var observer: Any?
    @ObservationIgnored private var bridge: LiveBridge?

    init(source: Source) {
        switch source {
        case .video(let url):
            let player = AVPlayer(url: url)
            self.player = player
            webView = nil
            observer = player.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 10), queue: .main) { [weak self] now in
                self?.time = now.seconds
                self?.isPlaying = player.rate != 0
            }
        case .live(let page):
            let config = WKWebViewConfiguration()
            config.allowsInlineMediaPlayback = true
            config.mediaTypesRequiringUserActionForPlayback = []
            let bridge = LiveBridge()
            config.userContentController.add(bridge, name: "live")
            let web = WKWebView(frame: .zero, configuration: config)
            web.isOpaque = false
            web.backgroundColor = .black
            web.scrollView.isScrollEnabled = false
            web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
            player = nil
            webView = web
            self.bridge = bridge
            bridge.onReport = { [weak self] t, playing in
                self?.time = t
                self?.isPlaying = playing
            }
        }
    }

    deinit {
        if let observer { player?.removeTimeObserver(observer) }
        webView?.configuration.userContentController.removeScriptMessageHandler(forName: "live")
    }

    func play() {
        player?.play()
        webView?.evaluateJavaScript("live.play(); 0")
    }

    func pause() {
        player?.pause()
        webView?.evaluateJavaScript("live.pause(); 0")
    }

    func togglePlay() { isPlaying ? pause() : play() }

    /// Jumps to a moment, for example when a transcript line is tapped.
    func seek(to seconds: Double, play: Bool = true) {
        player?.seek(to: CMTime(seconds: seconds, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
        webView?.evaluateJavaScript("live.seek(\(seconds)); 0")
        time = seconds
        if play { self.play() }
    }
}

/// Receives the live page's reports: { t, playing, ended }.
final class LiveBridge: NSObject, WKScriptMessageHandler {
    var onReport: (Double, Bool) -> Void = { _, _ in }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let t = (body["t"] as? NSNumber)?.doubleValue else { return }
        onReport(t, (body["playing"] as? NSNumber)?.boolValue ?? false)
    }
}
