import SwiftUI
import WebKit

/// Shows a live lesson's web view, owned by PlayerModel.
struct LiveScreen: UIViewRepresentable {
    let webView: WKWebView

    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

/// Play/pause and a scrubber, for live lessons (videos have the system controls).
struct LiveControls: View {
    let model: PlayerModel
    let duration: Double

    var body: some View {
        HStack(spacing: 12) {
            Button { model.togglePlay() } label: {
                Image(systemName: model.isPlaying ? "pause.fill" : "play.fill")
                    .font(.title3)
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel(model.isPlaying ? "Pause" : "Play")
            Slider(value: Binding(get: { min(model.time, duration) }, set: { model.seek(to: $0, play: false) }), in: 0...max(duration, 1))
                .accessibilityLabel("Position")
            Text(clock(model.time) + " / " + clock(duration))
                .font(.caption.monospacedDigit())
                .foregroundStyle(.secondary)
        }
    }

    private func clock(_ s: Double) -> String {
        let n = max(0, Int(s.rounded(.down)))
        return String(format: "%d:%02d", n / 60, n % 60)
    }
}
