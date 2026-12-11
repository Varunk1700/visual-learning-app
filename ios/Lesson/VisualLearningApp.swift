import AVFoundation
import SwiftUI

@main
struct VisualLearningApp: App {
    init() {
        // Play the narration even when the phone's silent switch is on.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
    }

    @State private var progress = ProgressStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(progress)
        }
    }
}

/// Loads the list of lessons that ship inside the app. Everything works offline.
struct RootView: View {
    private let catalog = Result { try Catalog.load() }

    var body: some View {
        NavigationStack {
            switch catalog {
            case .success(let catalog):
                LessonListView(catalog: catalog)
            case .failure(let error):
                problem(error.localizedDescription)
            }
        }
    }
}
