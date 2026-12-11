import Foundation

/// The list of lessons in the app, read from catalog.json. Made by
/// scripts/app-assets.mjs, in the order the lessons should be shown.
struct Catalog: Decodable {
    let lessons: [Entry]

    struct Entry: Decodable, Identifiable, Hashable {
        let id: String
        let title: String
        let objective: String
        let level: String
        let duration: Double

        /// "2 min 28 s", for the list.
        var length: String {
            let s = Int(duration.rounded())
            return s < 60 ? "\(s) s" : "\(s / 60) min \(s % 60) s"
        }
    }

    static func load(from bundle: Bundle = .main) throws -> Catalog {
        guard let url = bundle.url(forResource: "catalog", withExtension: "json") else {
            throw Lesson.LoadError.missing("catalog.json")
        }
        return try JSONDecoder().decode(Catalog.self, from: Data(contentsOf: url))
    }
}
