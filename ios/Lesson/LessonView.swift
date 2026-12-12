import AVKit
import SwiftUI

/// The lesson screen: video, live caption, chapters, keywords, quiz and transcript.
struct LessonView: View {
    let lesson: Lesson
    @State private var model: PlayerModel
    @Environment(ProgressStore.self) private var progress

    init(lesson: Lesson, source: PlayerModel.Source) {
        self.lesson = lesson
        _model = State(initialValue: PlayerModel(source: source))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(lesson.title).font(.largeTitle.bold())
                    Text(lesson.objective).foregroundStyle(.secondary)
                }

                VStack(spacing: 12) {
                    screen
                        .aspectRatio(16 / 9, contentMode: .fit)
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                    if model.webView != nil {
                        LiveControls(model: model, duration: lesson.duration)
                    }
                    caption
                }

                chapters
                keywords
                QuizView(quiz: lesson.quiz) { correct in
                    if correct { progress.markPassed(lesson.id) }
                }
                transcript
                about
            }
            .padding()
        }
        .navigationBarTitleDisplayMode(.inline)
        // Counts as watched a few seconds before the end, so the closing silence can be skipped.
        .onChange(of: model.time) { _, now in
            if now >= lesson.duration - 3 { progress.markWatched(lesson.id) }
        }
        // Stop the narration when going back to the list.
        .onDisappear { model.pause() }
    }

    @ViewBuilder
    private var screen: some View {
        if let player = model.player {
            VideoPlayer(player: player)
        } else if let webView = model.webView {
            LiveScreen(webView: webView)
        }
    }

    // Caption under the video, with keywords in bold. Fixed height so the page doesn't jump.
    private var caption: some View {
        Text(model.time > 0 ? highlighted(lesson.line(at: model.time)?.text ?? "", terms: lesson.boldTerms) : AttributedString("Press play to start."))
            .font(.title3)
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity, minHeight: 84, alignment: .center)
            .padding(.horizontal, 8)
            .accessibilityLabel("Caption")
            .accessibilityValue(lesson.line(at: model.time)?.text ?? "")
    }

    private var chapters: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Chapters").font(.title3.bold())
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(lesson.scenes) { chapter in
                        let isNow = lesson.chapter(at: model.time)?.id == chapter.id && model.time > 0
                        Button(chapter.title) { model.seek(to: chapter.start) }
                            .buttonStyle(.bordered)
                            .tint(isNow ? Color.accentColor : Color.secondary)
                            .accessibilityHint("Plays from \(Int(chapter.start)) seconds")
                    }
                }
            }
        }
    }

    private var keywords: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Keywords").font(.title3.bold())
            ForEach(lesson.keywords) { word in
                VStack(alignment: .leading, spacing: 2) {
                    Text(word.term).bold()
                    Text(word.meaning).foregroundStyle(.secondary)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    // Every spoken sentence. Tap one to hear it again.
    private var transcript: some View {
        DisclosureGroup {
            VStack(alignment: .leading, spacing: 14) {
                ForEach(lesson.scenes) { chapter in
                    Text(chapter.title).font(.headline).padding(.top, 6)
                    ForEach(chapter.lines, id: \.self) { line in
                        let isNow = lesson.line(at: model.time) == line
                        Button { model.seek(to: line.start) } label: {
                            Text(line.text)
                                .fontWeight(isNow ? .semibold : .regular)
                                .foregroundStyle(isNow ? Color.accentColor : Color.primary)
                                .multilineTextAlignment(.leading)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .buttonStyle(.plain)
                        .accessibilityHint("Plays this sentence")
                    }
                }
            }
            .padding(.top, 8)
        } label: {
            Text("Transcript").font(.title3.bold())
        }
    }

    private var about: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("About this lesson").font(.title3.bold())
            Text("Facts from \(lesson.source).")
            Text("To keep it short, this lesson assumes:")
            ForEach(lesson.simplifications, id: \.self) { Text("•  \($0)") }
            Text("Voice: \(lesson.voice). Script and animation written with help from an AI assistant (Claude), then checked against the source.")
                .padding(.top, 4)
        }
        .font(.footnote)
        .foregroundStyle(.secondary)
    }
}
