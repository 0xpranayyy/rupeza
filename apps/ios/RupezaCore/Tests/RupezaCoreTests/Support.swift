import Foundation

@testable import RupezaCore

/// Holds records in memory, and can be told to stop saving.
final class MemoryStore: Store, @unchecked Sendable {
    private let lock = NSLock()
    private var data: Data?
    private var isFull = false
    var fails: Bool {
        get { lock.withLock { isFull } }
        set { lock.withLock { isFull = newValue } }
    }
    func read() -> Data? { lock.withLock { data } }
    func write(_ data: Data) throws {
        try lock.withLock {
            if isFull { throw CocoaError(.fileWriteOutOfSpace) }
            self.data = data
        }
    }
    func clear() { lock.withLock { data = nil } }
}

final class Clock: @unchecked Sendable {
    private let lock = NSLock()
    private var date = Date(timeIntervalSince1970: 1_800_000_000)
    var now: Date { lock.withLock { date } }
    func advance(_ seconds: TimeInterval) { lock.withLock { date += seconds } }
}

func signedIn(
    _ phone: String = "5550000001", at bank: Int = 0, store: MemoryStore = MemoryStore(), clock: Clock = Clock(),
    retrying: Bool = false
) async throws -> (Simulator, Account) {
    let simulator = Simulator(store: store, now: { clock.now }, latency: .zero)
    try await simulator.requestCode(phone: phone)
    _ = try await simulator.verify(phone: phone, code: Samples.code)
    if retrying { _ = await failure { try await simulator.checkDevice() } }
    try await simulator.checkDevice()
    let account = try await simulator.findAccounts(at: Samples.banks[bank])[0]
    try await simulator.link(account)
    return (simulator, account)
}

func failure(_ work: () async throws -> some Any) async -> UPIError? {
    do {
        _ = try await work()
        return nil
    } catch { return UPIError(error) }
}
