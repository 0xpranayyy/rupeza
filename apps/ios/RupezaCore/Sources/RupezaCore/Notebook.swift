import Foundation

/// The app's own notes, which no bank knows about, kept for each person who signs in on this phone.
public struct Notebook<Note: Codable & Sendable>: Sendable {
    private let store: any Store

    public init(store: any Store) { self.store = store }

    private func all() -> [String: Note] {
        store.read().flatMap { try? JSONDecoder().decode([String: Note].self, from: $0) } ?? [:]
    }

    public func note(of owner: String) -> Note? { all()[owner] }

    public func save(_ note: Note, of owner: String) throws {
        var all = all()
        all[owner] = note
        try store.write(JSONEncoder().encode(all))
    }

    public func clear() throws { try store.clear() }
}
