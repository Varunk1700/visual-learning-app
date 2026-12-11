import AVFoundation
import Observation

/// Owns the video player and tells the screen where playback is, ten times a
/// second, so captions and the transcript can follow along.
@Observable
final class PlayerModel {
    let player: AVPlayer
    private(set) var time: Double = 0
    @ObservationIgnored private var observer: Any?

    init(url: URL) {
        player = AVPlayer(url: url)
        observer = player.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 10), queue: .main) { [weak self] now in
            self?.time = now.seconds
        }
    }

    deinit {
        if let observer { player.removeTimeObserver(observer) }
    }

    /// Jumps to a moment, for example when a transcript line is tapped.
    func seek(to seconds: Double) {
        player.seek(to: CMTime(seconds: seconds, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
        time = seconds
        player.play()
    }
}
