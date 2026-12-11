import SwiftUI

/// One question with instant feedback. Wrong answers explain why and can be retried.
struct QuizView: View {
    let quiz: Lesson.Quiz
    /// Told whether each chosen answer was right, so progress can be saved.
    var onAnswer: (Bool) -> Void = { _ in }
    @State private var chosen: Lesson.Option?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Check yourself").font(.title3.bold())
            Text(quiz.question)

            ForEach(quiz.options) { option in
                Button { chosen = option; onAnswer(option.correct) } label: {
                    HStack(alignment: .firstTextBaseline) {
                        Text(option.text).multilineTextAlignment(.leading)
                        Spacer()
                        if chosen == option {
                            Image(systemName: option.correct ? "checkmark.circle.fill" : "xmark.circle.fill")
                                .foregroundStyle(option.correct ? Color.green : Color.red)
                        }
                    }
                    .padding()
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(chosen == option ? Color.accentColor.opacity(0.15) : Color.secondary.opacity(0.1),
                                in: RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)
                .disabled(chosen?.correct == true)
                .accessibilityAddTraits(chosen == option ? .isSelected : [])
            }

            if let chosen {
                Text(chosen.feedback)
                    .fontWeight(.medium)
                    .foregroundStyle(chosen.correct ? Color.green : Color.primary)
                if !chosen.correct {
                    Button("Try again") { self.chosen = nil }
                }
            }
        }
    }
}
