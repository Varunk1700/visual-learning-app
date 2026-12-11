import Foundation
import Observation

/// What the student has done, saved on the phone only (UserDefaults): which
/// lessons they watched to the end and which quizzes they answered correctly.
/// Nothing is sent anywhere.
@Observable
final class ProgressStore {
    private(set) var watched: Set<String>
    private(set) var passed: Set<String>
    @ObservationIgnored private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        watched = Set(defaults.stringArray(forKey: Keys.watched) ?? [])
        passed = Set(defaults.stringArray(forKey: Keys.passed) ?? [])
    }

    func markWatched(_ id: String) {
        guard !watched.contains(id) else { return }
        watched.insert(id)
        defaults.set(watched.sorted(), forKey: Keys.watched)
    }

    func markPassed(_ id: String) {
        guard !passed.contains(id) else { return }
        passed.insert(id)
        defaults.set(passed.sorted(), forKey: Keys.passed)
    }

    /// Clears everything, for the "Reset progress" button.
    func reset() {
        watched = []
        passed = []
        defaults.removeObject(forKey: Keys.watched)
        defaults.removeObject(forKey: Keys.passed)
    }

    enum Stage { case new, watched, passed }

    func stage(of id: String) -> Stage {
        passed.contains(id) ? .passed : watched.contains(id) ? .watched : .new
    }

    private enum Keys {
        static let watched = "progress.watched"
        static let passed = "progress.passed"
    }
}
