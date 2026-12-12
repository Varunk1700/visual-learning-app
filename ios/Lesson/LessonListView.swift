import SwiftUI

/// The first screen: every lesson in the app, with how far the student got.
struct LessonListView: View {
    let catalog: Catalog
    @Environment(ProgressStore.self) private var progress
    @State private var confirmReset = false

    var body: some View {
        List {
            Section {
                ForEach(catalog.lessons) { entry in
                    NavigationLink(value: entry) { row(entry) }
                }
            } footer: {
                Text("\(progress.passed.count) of \(catalog.lessons.count) quizzes passed. Progress is saved on this phone only.")
            }
        }
        .navigationTitle("Lessons")
        .navigationDestination(for: Catalog.Entry.self) { entry in
            LessonScreen(id: entry.id)
        }
        .toolbar {
            Menu {
                Button("Reset progress", role: .destructive) { confirmReset = true }
            } label: {
                Label("More", systemImage: "ellipsis.circle")
            }
        }
        .confirmationDialog("Reset progress for every lesson?", isPresented: $confirmReset, titleVisibility: .visible) {
            Button("Reset progress", role: .destructive) { progress.reset() }
        }
    }

    private func row(_ entry: Catalog.Entry) -> some View {
        HStack(alignment: .top, spacing: 12) {
            badge(progress.stage(of: entry.id))
            VStack(alignment: .leading, spacing: 4) {
                Text(entry.title).font(.headline)
                Text(entry.objective).font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
                Text(entry.length).font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private func badge(_ stage: ProgressStore.Stage) -> some View {
        switch stage {
        case .new:
            Image(systemName: "circle").foregroundStyle(.secondary).accessibilityLabel("Not started")
        case .watched:
            Image(systemName: "play.circle.fill").foregroundStyle(.orange).accessibilityLabel("Watched")
        case .passed:
            Image(systemName: "checkmark.circle.fill").foregroundStyle(.green).accessibilityLabel("Quiz passed")
        }
    }
}

/// Opens one lesson by id, or says what is missing.
struct LessonScreen: View {
    let id: String

    var body: some View {
        let lesson = Result { try Lesson.load(id: id) }
        switch (lesson, Lesson.source(id: id)) {
        case (.success(let lesson), .some(let source)):
            LessonView(lesson: lesson, source: source)
        case (.failure(let error), _):
            problem(error.localizedDescription)
        case (.success, .none):
            problem("Neither \(id).mp4 nor \(id).html is in the app.")
        }
    }
}

func problem(_ text: String) -> some View {
    ContentUnavailableView("The lesson could not be opened", systemImage: "exclamationmark.triangle", description: Text(text))
}
