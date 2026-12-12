import Foundation

/// One lesson, read from lesson.json inside the app. The file is made by
/// scripts/app-assets.mjs from the same script and timings as the video.
struct Lesson: Decodable {
    let id: String
    let title: String
    let objective: String
    let source: String
    let voice: String
    let duration: Double
    let simplifications: [String]
    let keywords: [Keyword]
    let scenes: [Chapter]
    let quiz: Quiz

    struct Keyword: Decodable, Identifiable {
        let term: String
        let meaning: String
        var id: String { term }
    }

    /// A part of the video, such as "TLB miss". Called Chapter so it is not
    /// confused with SwiftUI's own Scene type.
    struct Chapter: Decodable, Identifiable {
        let id: String
        let title: String
        let start: Double
        let end: Double
        let lines: [Line]
    }

    /// One spoken sentence and when it is heard, in seconds.
    struct Line: Decodable, Hashable {
        let text: String
        let start: Double
        let end: Double
    }

    struct Quiz: Decodable {
        let question: String
        let options: [Option]
    }

    struct Option: Decodable, Identifiable, Hashable {
        let text: String
        let correct: Bool
        let feedback: String
        var id: String { text }
    }

    var lines: [Line] { scenes.flatMap(\.lines) }

    /// The sentence being spoken at a moment of the video, if any.
    func line(at seconds: Double) -> Line? {
        lines.first { seconds >= $0.start - 0.05 && seconds < $0.end }
    }

    func chapter(at seconds: Double) -> Chapter? {
        scenes.last { seconds >= $0.start }
    }

    /// Words shown in bold in captions. "page" and "frame" on their own come up
    /// too often to stand out, the same rule the video uses.
    var boldTerms: [String] {
        keywords.map(\.term).filter { !["page", "frame"].contains($0) } + ["pages", "frames"]
    }

    /// Reads <id>.json from the app. scripts/app-assets.mjs puts it there.
    static func load(id: String, from bundle: Bundle = .main) throws -> Lesson {
        guard let url = bundle.url(forResource: id, withExtension: "json") else {
            throw LoadError.missing("\(id).json")
        }
        return try JSONDecoder().decode(Lesson.self, from: Data(contentsOf: url))
    }

    /// How the lesson plays: its video <id>.mp4, or live from <id>.html, whichever is in the app.
    static func source(id: String, in bundle: Bundle = .main) -> PlayerModel.Source? {
        if let video = bundle.url(forResource: id, withExtension: "mp4") { return .video(video) }
        if let page = bundle.url(forResource: id, withExtension: "html") { return .live(page: page) }
        return nil
    }

    enum LoadError: LocalizedError {
        case missing(String)
        var errorDescription: String? {
            switch self {
            case .missing(let name): "\(name) is missing from the app."
            }
        }
    }
}

/// Makes every keyword in a sentence bold.
func highlighted(_ text: String, terms: [String]) -> AttributedString {
    var result = AttributedString(text)
    for term in terms.sorted(by: { $0.count > $1.count }) where !term.isEmpty {
        var from = result.startIndex
        while from < result.endIndex, let range = result[from...].range(of: term, options: .caseInsensitive) {
            result[range].inlinePresentationIntent = .stronglyEmphasized
            from = range.upperBound
        }
    }
    return result
}
