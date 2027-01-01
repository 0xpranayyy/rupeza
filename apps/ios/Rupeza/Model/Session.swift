import Foundation
import Observation
import RupezaCore

/// Everything the screens share: who is signed in, and the latest answers from the provider.
@MainActor @Observable
final class Session {
    let provider: any PaymentProvider
    #if SIMULATION
        let simulator: Simulator
        private(set) var isPretendingOffline = false
    #endif

    private(set) var hasStarted = false
    private(set) var profile: Profile?
    private(set) var accounts: [Account] = []
    private(set) var people: [Payee] = []
    /// Newest first. Nil until it has loaded, so nothing is claimed on a guess.
    private(set) var history: [Payment]?
    private(set) var allowance: Allowance?
    /// Newest first. Kept on this phone only.
    private(set) var splits: [Split] = []
    private let book = Notebook<[Split]>(store: FileStore(name: "splits.json"))
    /// Shops someone put under another kind of spending. Kept on this phone only.
    private(set) var moves: Spending.Moves = [:]
    private let moved = Notebook<Spending.Moves>(store: FileStore(name: "kinds.json"))
    /// Why the last load failed. What was loaded before it stays on screen.
    private(set) var problem: UPIError?

    var isReady: Bool { profile?.isDeviceChecked == true && profile?.hasAccount == true }

    #if SIMULATION
        init() {
            simulator = Simulator(store: FileStore(name: "simulation.json"))
            provider = simulator
        }

        func pretendOffline(_ offline: Bool) async {
            isPretendingOffline = offline
            await simulator.setOffline(offline)
            await load()
        }

        func startOver() async {
            await pretendOffline(false)
            try? await simulator.reset()
            try? book.clear()
            try? moved.clear()
            forget()
        }
    #else
        init(provider: any PaymentProvider) { self.provider = provider }
    #endif

    func start() async {
        profile = await provider.restore()
        hasStarted = true
        await load()
    }

    func signedIn(_ profile: Profile) { self.profile = profile }

    func refreshProfile() async {
        profile = await provider.restore()
        await load()
    }

    func load() async {
        guard isReady else { return }
        do {
            async let accounts = provider.accounts()
            async let people = provider.people()
            async let history = provider.history()
            async let allowance = provider.allowance()
            (self.accounts, self.people, self.history, self.allowance) = try await (
                accounts, people, history, allowance
            )
            problem = nil
        } catch is CancellationError {
            // The screen went away. Nothing is wrong.
        } catch {
            problem = UPIError(error)
        }
        settleSplits()
        if let profile { moves = moved.note(of: profile.upiID) ?? [:] }
    }

    // MARK: Spending

    /// Nil until the history has loaded.
    func spending(in month: Month) -> Spending? {
        history.map { Spending(in: month, history: $0, splits: splits, moves: moves) }
    }

    /// Throws when the phone couldn't save it, and then nothing has changed.
    func move(_ payee: Payee, to kind: SpendingKind) throws {
        guard let profile else { return }
        var new = moves
        new[payee.upiID] = kind
        try moved.save(new, of: profile.upiID)
        moves = new
    }

    // MARK: Splits

    func split(of payment: Payment) -> Split? { splits.first { $0.id == payment.id } }

    /// Throws when the phone couldn't save it, and then nothing has changed.
    func save(_ split: Split) throws { try keep([split] + splits.filter { $0.id != split.id }) }

    func remove(_ split: Split) throws { try keep(splits.filter { $0.id != split.id }) }

    private func keep(_ new: [Split]) throws {
        guard let profile else { return }
        let new = new.sorted { $0.createdAt > $1.createdAt }
        try book.save(new, of: profile.upiID)
        splits = new
    }

    /// Finds shares that have arrived since. Worked out again each time, so failing to save it loses nothing.
    private func settleSplits() {
        guard let profile else { return }
        let saved = book.note(of: profile.upiID) ?? []
        splits = Split.settle(saved, with: history ?? [])
        if splits != saved { try? book.save(splits, of: profile.upiID) }
    }

    func signOut() async throws {
        try await provider.signOut()
        forget()
    }

    private func forget() {
        profile = nil
        accounts = []
        people = []
        history = nil
        allowance = nil
        splits = []
        moves = [:]
        problem = nil
    }

    /// Settled payments made to one person, newest first. Nil until the history has loaded.
    func past(to payee: Payee) -> [Payment]? {
        history?.filter { $0.payee.upiID == payee.upiID && $0.direction == .sent && $0.status == .success }
    }

    /// People and shops in the order they were last paid, then everyone else.
    var peopleByLastPaid: [Payee] {
        let order = (history ?? []).map(\.payee.upiID)
        return people.enumerated().sorted { a, b in
            let (first, second) = (order.firstIndex(of: a.element.upiID), order.firstIndex(of: b.element.upiID))
            return (first ?? .max, a.offset) < (second ?? .max, b.offset)
        }.map(\.element)
    }
}

/// Kept on this phone: out of backups, and unreadable until it is first unlocked.
private struct FileStore: Store {
    let name: String
    private var url: URL { URL.applicationSupportDirectory.appending(path: name) }

    func read() -> Data? { try? Data(contentsOf: url) }

    func write(_ data: Data) throws {
        try FileManager.default.createDirectory(at: .applicationSupportDirectory, withIntermediateDirectories: true)
        try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        var file = url
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? file.setResourceValues(values)
    }

    func clear() throws {
        if FileManager.default.fileExists(atPath: url.path()) { try FileManager.default.removeItem(at: url) }
    }
}
