import AVFoundation
import SwiftUI

@main
struct VisualLearningApp: App {
    init() {
        // Play the narration even when the phone's silent switch is on.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
        }
    }
}

/// Loads the lesson that ships inside the app. Everything works offline.
struct RootView: View {
    private let lesson = Result { try Lesson.load() }
    private let video = Bundle.main.url(forResource: "lesson", withExtension: "mp4")

    var body: some View {
        NavigationStack {
            switch (lesson, video) {
            case (.success(let lesson), .some(let video)):
                LessonView(lesson: lesson, videoURL: video)
            case (.failure(let error), _):
                problem(error.localizedDescription)
            case (.success, .none):
                problem("lesson.mp4 is missing from the app.")
            }
        }
    }

    private func problem(_ text: String) -> some View {
        ContentUnavailableView("The lesson could not be opened", systemImage: "exclamationmark.triangle", description: Text(text))
    }
}
