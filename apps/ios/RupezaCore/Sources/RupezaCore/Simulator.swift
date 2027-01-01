import Foundation

/// Everything the screens may ask of a payment provider. A licensed one can replace the simulator without a
/// screen changing. Nothing here accepts a UPI PIN: a live `approve` opens the bank's own secure screen.
public protocol PaymentProvider: Actor {
    func restore() async -> Profile?
    func requestCode(phone: String) async throws
    func verify(phone: String, code: String) async throws -> Profile
    func checkDevice() async throws
    func findAccounts(at bank: Bank) async throws -> [Account]
    func link(_ account: Account) async throws
    func accounts() async throws -> [Account]
    func makeDefault(_ account: Account) async throws
    func balance(of account: Account) async throws -> Paise
    func payee(_ upiID: String) async throws -> Payee
    func people() async throws -> [Payee]
    func allowance() async throws -> Allowance
    func history() async throws -> [Payment]
    /// Records a payment before anything is sent. The same key never makes a second one.
    func start(_ request: PaymentRequest) async throws -> Payment
    /// Throws only when nothing can have been sent, or `networkTimeout` when that is unknown.
    func approve(_ id: Payment.ID) async throws -> Payment
    /// Asks the bank. Never answers from what the app last believed.
    func refresh(_ id: Payment.ID) async throws -> Payment
    func payment(_ id: Payment.ID) async throws -> Payment
    func signOut() async throws
}

public struct Profile: Codable, Hashable, Sendable {
    public let name: String
    public let phone: String
    public let upiID: String
    public internal(set) var isDeviceChecked = false
    public internal(set) var hasAccount = false
}

public struct PaymentRequest: Sendable {
    /// Made once for each thing someone means to pay, and the same through every retry of it.
    public var key: UUID
    public var payee: String
    public var amount: Paise
    public var accountID: Account.ID
    public var note: String?
    /// Only after the person has said they mean to pay the same again.
    public var allowDuplicate = false

    public init(key: UUID, payee: String, amount: Paise, accountID: Account.ID, note: String? = nil) {
        self.key = key
        self.payee = payee
        self.amount = amount
        self.accountID = accountID
        self.note = note
    }

    /// Whether another request is for the very same thing, so that it can carry the same key.
    public func means(_ other: PaymentRequest) -> Bool {
        payee == other.payee && amount == other.amount && accountID == other.accountID && note == other.note
    }

    func isSame(as other: Payment) -> Bool {
        other.payee.upiID == UPIID.normalize(payee) && other.amount == amount && other.accountID == accountID
            && other.note == PaymentCode.clean(note, limit: 80)
    }
}

/// Where the simulator keeps its made-up records.
public protocol Store: Sendable {
    func read() -> Data?
    func write(_ data: Data) throws
    func clear() throws
}

/// A payment provider that moves no money. The payee's address decides what happens, so every outcome can be
/// shown on purpose.
public actor Simulator: PaymentProvider {
    private struct Record: Codable {
        var payment: Payment
        /// Missing from the sample history, which nobody can retry.
        var key: UUID?
        var replies = 0
        var debited = false
    }

    private struct Ledger: Codable {
        var profile: Profile?
        var phone: String?
        var deviceTries = 0
        var linked: [Account.ID] = []
        var balances: [Account.ID: Paise] = [:]
        var records: [Record] = []
        var balanceChecks: [Date] = []
        var lookups: [Date] = []
        var sequence = 0
    }

    private var ledger = Ledger()
    private var isLoaded = false
    private var isOffline = false
    private var codeSent: (phone: String, at: Date, tries: Int)?
    private let store: any Store
    private let now: @Sendable () -> Date
    private let latency: Duration

    public init(
        store: any Store, now: @escaping @Sendable () -> Date = { Date() }, latency: Duration = .milliseconds(220)
    ) {
        self.store = store
        self.now = now
        self.latency = latency
    }

    /// For trying the offline screens without turning the phone's network off.
    public func setOffline(_ offline: Bool) { isOffline = offline }

    // MARK: Signing in

    public func restore() -> Profile? {
        load()
        return ledger.profile
    }

    public func requestCode(phone: String) async throws {
        try await network()
        guard Samples.people.contains(where: { $0.phone == phone }) else { throw UPIError.invalidPhone }
        codeSent = (phone, now(), 0)
    }

    public func verify(phone: String, code: String) async throws -> Profile {
        try await network()
        guard let sent = codeSent, sent.phone == phone, now().timeIntervalSince(sent.at) <= 300 else {
            throw UPIError.codeExpired
        }
        codeSent?.tries += 1
        guard sent.tries < 5 else { throw UPIError.tooManyAttempts }
        guard code == Samples.code else { throw UPIError.invalidCode }
        codeSent = nil

        // The same number keeps its records. Another starts clean.
        if ledger.phone != phone {
            ledger = Ledger(phone: phone, sequence: ledger.sequence)
            for entry in try person.accounts { ledger.balances[entry.account.id] = entry.opening }
        }
        let person = try person
        var profile = Profile(name: person.name, phone: phone, upiID: "\(person.idName)@\(UPIID.testHandle)")
        profile.hasAccount = !ledger.linked.isEmpty
        ledger.profile = profile
        try save()
        return profile
    }

    public func checkDevice() async throws {
        try await network(6)
        if try person.deviceCheckFailsOnce, ledger.deviceTries == 0 {
            ledger.deviceTries += 1
            try save()
            throw UPIError.bindingFailed
        }
        ledger.profile?.isDeviceChecked = true
        try save()
    }

    public func signOut() throws {
        load()
        ledger.profile = nil
        try save()
    }

    /// Back to first launch.
    public func reset() throws {
        try store.clear()
        ledger = Ledger()
        codeSent = nil
    }

    // MARK: Accounts

    public func findAccounts(at bank: Bank) async throws -> [Account] {
        try await network(3)
        try requireDevice()
        try use(\.lookups, most: Allowance.accountLookups, or: .accountLookupLimit)
        let found = try person.accounts.map(\.account).filter { $0.bankID == bank.id }
        if found.isEmpty { throw UPIError.noAccounts }
        return found
    }

    public func link(_ account: Account) async throws {
        try await network()
        try requireDevice()
        guard try person.accounts.contains(where: { $0.account.id == account.id }) else {
            throw UPIError.accountNotFound
        }
        if !ledger.linked.contains(account.id) { ledger.linked.append(account.id) }
        ledger.profile?.hasAccount = true
        try addSampleHistory(to: account)
        try save()
    }

    /// The default comes first.
    public func accounts() async throws -> [Account] {
        try await network()
        return try ledger.linked.map(linked)
    }

    public func makeDefault(_ account: Account) async throws {
        try await network()
        _ = try linked(account.id)
        ledger.linked = [account.id] + ledger.linked.filter { $0 != account.id }
        try save()
    }

    public func balance(of account: Account) async throws -> Paise {
        try await network(3)
        try requireDevice()
        _ = try linked(account.id)
        try use(\.balanceChecks, most: Allowance.balanceChecks, or: .balanceCheckLimit)
        return ledger.balances[account.id] ?? .zero
    }

    // MARK: People

    public func payee(_ upiID: String) async throws -> Payee {
        try await network()
        return try resolve(upiID).payee
    }

    public func people() async throws -> [Payee] {
        try await network()
        return Samples.directory.map(\.payee)
    }

    // MARK: Payments

    public func allowance() async throws -> Allowance {
        try await network()
        return currentAllowance
    }

    /// A payment that was never approved is not history.
    public func history() async throws -> [Payment] {
        try await network()
        return ledger.records.map(\.payment).filter { $0.status != .created }.sorted { $0.createdAt > $1.createdAt }
    }

    public func start(_ request: PaymentRequest) async throws -> Payment {
        try await network()
        // Nothing waits from here on, so two taps can never both get past the checks.
        try requireDevice()
        if let earlier = ledger.records.first(where: { $0.key == request.key }) {
            guard request.isSame(as: earlier.payment) else { throw UPIError.idempotencyConflict }
            return earlier.payment
        }
        guard request.amount >= .leastPayment else { throw UPIError.invalidAmount }
        guard request.amount <= .mostPayment else { throw UPIError.limitExceeded }
        _ = try linked(request.accountID)
        let payee = try resolve(request.payee).payee

        let at = now()
        let isTwin = ledger.records.contains {
            $0.key != nil && $0.payment.payee == payee && $0.payment.amount == request.amount
                && at.timeIntervalSince($0.payment.createdAt) < 120 && $0.payment.status.countsTowardsLimit
        }
        if isTwin, !request.allowDuplicate { throw UPIError.duplicateSuspected }
        if let refused = currentAllowance.refuses(request.amount) { throw refused }

        let payment = Payment(
            id: nextID(), payee: payee, amount: request.amount, note: PaymentCode.clean(request.note, limit: 80),
            accountID: request.accountID, at: at)
        ledger.records.insert(Record(payment: payment, key: request.key), at: 0)
        do { try save() } catch {
            // What isn't written down can't be approved.
            ledger.records.removeFirst()
            throw error
        }
        return payment
    }

    public func approve(_ id: Payment.ID) async throws -> Payment {
        load()
        if isOffline { throw UPIError.offline }
        try requireDevice()
        var record = try self.record(id)
        // A second tap, or a retry after a lost reply, must never take money again.
        guard record.payment.status == .created else { return record.payment }
        // Again, because others may have been approved since this one was made.
        if let refused = currentAllowance.refuses(record.payment.amount) { throw refused }

        let scenario = Samples.find(record.payment.payee.upiID)?.scenario ?? .failed
        // Written down before the bank hears of it, so a crash here is found as "checking", never as "not sent".
        record.payment.become(.awaitingPin, at: now())
        try write(record)
        if ledger.balances[record.payment.accountID] ?? .zero < record.payment.amount {
            record.payment.become(.failed, at: now(), reason: .insufficientFunds)
        } else {
            answer(&record)
        }
        // From here a failure to save is not a failure to pay, so it is never reported as one.
        keep(record)
        try? await Task.sleep(for: latency * 4)
        if scenario.losesReply, !record.payment.status.isSettled { throw UPIError.networkTimeout }
        return try self.record(id).payment
    }

    public func refresh(_ id: Payment.ID) async throws -> Payment {
        try await network(2)
        var record = try self.record(id)
        if record.key != nil, record.payment.status.isInFlight {
            answer(&record)
            keep(record)
        }
        return record.payment
    }

    public func payment(_ id: Payment.ID) throws -> Payment {
        load()
        return try record(id).payment
    }

    /// Pretends someone has paid you, so that money coming in can be tried too.
    public func receive(_ amount: Paise, from upiID: String, note: String? = nil) async throws {
        try await network()
        try requireDevice()
        guard let account = ledger.linked.first else { throw UPIError.accountNotFound }
        var payment = Payment(
            id: nextID(), direction: .received, payee: try resolve(upiID).payee, amount: amount,
            note: PaymentCode.clean(note, limit: 80), accountID: account, at: now())
        payment.become(.success, at: now())
        payment.bankReference = nextReference()
        let before = ledger
        ledger.records.insert(Record(payment: payment), at: 0)
        ledger.balances[account] = ledger.balances[account, default: .zero] + amount
        do { try save() } catch {
            ledger = before
            throw error
        }
    }

    // MARK: Inside

    private func answer(_ record: inout Record) {
        let scenario = Samples.find(record.payment.payee.upiID)?.scenario ?? .failed
        let account = record.payment.accountID
        if record.replies == 0, scenario.debits {
            ledger.balances[account] = ledger.balances[account, default: .zero] - record.payment.amount
            record.debited = true
        }
        let step = scenario.step(record.replies)
        record.replies += 1
        guard record.payment.become(step.status, at: now(), reason: step.reason) else { return }
        if record.payment.bankReference == nil { record.payment.bankReference = nextReference() }
        if step.status == .reversed, record.debited {
            ledger.balances[account] = ledger.balances[account, default: .zero] + record.payment.amount
            record.debited = false
        }
    }

    private func load() {
        guard !isLoaded else { return }
        isLoaded = true
        // Made-up records only: unreadable ones start the simulation again.
        if let saved = store.read(), let read = try? JSONDecoder().decode(Ledger.self, from: saved) { ledger = read }
    }

    private func save() throws { try store.write(JSONEncoder().encode(ledger)) }

    private func write(_ record: Record) throws {
        guard let index = ledger.records.firstIndex(where: { $0.payment.id == record.payment.id }) else {
            throw UPIError.paymentNotFound
        }
        let before = ledger.records[index]
        ledger.records[index] = record
        do { try save() } catch {
            ledger.records[index] = before
            throw error
        }
    }

    /// Remembers what the bank said, even on a phone that can't save it just now.
    private func keep(_ record: Record) {
        guard let index = ledger.records.firstIndex(where: { $0.payment.id == record.payment.id }) else { return }
        ledger.records[index] = record
        try? save()
    }

    private func network(_ weight: Int = 1) async throws {
        load()
        if isOffline { throw UPIError.offline }
        try await Task.sleep(for: latency * weight)
    }

    private var person: TestPerson {
        get throws {
            guard let found = Samples.people.first(where: { $0.phone == ledger.phone }) else {
                throw UPIError.sessionExpired
            }
            return found
        }
    }

    private func requireDevice() throws {
        guard let profile = ledger.profile else { throw UPIError.sessionExpired }
        guard profile.isDeviceChecked else { throw UPIError.deviceNotBound }
    }

    private func linked(_ id: Account.ID) throws -> Account {
        guard ledger.linked.contains(id), let found = try person.accounts.first(where: { $0.account.id == id }) else {
            throw UPIError.accountNotFound
        }
        return found.account
    }

    private func resolve(_ text: String) throws -> (payee: Payee, scenario: Scenario, outcome: String) {
        let upiID = UPIID.normalize(text)
        guard UPIID.isValid(upiID) else { throw UPIError.invalidVpa }
        guard UPIID.isTest(upiID) else { throw UPIError.vpaNotSimulated }
        guard upiID != ledger.profile?.upiID else { throw UPIError.selfPayment }
        guard let found = Samples.find(upiID) else { throw UPIError.vpaNotFound }
        return found
    }

    private func record(_ id: Payment.ID) throws -> Record {
        guard let found = ledger.records.first(where: { $0.payment.id == id }) else { throw UPIError.paymentNotFound }
        return found
    }

    private var currentAllowance: Allowance {
        let recent = ledger.records.map(\.payment)
            .filter { $0.direction == .sent && $0.status.countsTowardsLimit }
            .map { Allowance.Spend(amount: $0.amount, at: $0.createdAt) }
        return Allowance(asOf: now(), recent: recent)
    }

    private func use(_ uses: WritableKeyPath<Ledger, [Date]>, most: Int, or error: UPIError) throws {
        let at = now()
        let recent = ledger[keyPath: uses].filter { $0 > at.addingTimeInterval(-Allowance.window) }
        guard recent.count < most else { throw error }
        ledger[keyPath: uses] = recent + [at]
        try save()
    }

    private func nextID() -> String {
        ledger.sequence += 1
        return "sim_" + String(format: "%06d", ledger.sequence)
    }

    private func nextReference() -> String {
        ledger.sequence += 1
        return "SIM" + String(format: "%09d", ledger.sequence)
    }

    private func addSampleHistory(to account: Account) throws {
        guard try person.hasHistory, ledger.records.isEmpty else { return }
        ledger.records = Samples.history.map { hours, local, rupees, direction, status, note in
            let at = now().addingTimeInterval(-Double(hours) * 3600)
            var payment = Payment(
                id: nextID(), direction: direction, payee: Samples.find("\(local)@\(UPIID.testHandle)")!.payee,
                amount: .rupees(rupees), note: note, accountID: account.id, at: at)
            if status == .reversed { payment.become(.pending, at: at.addingTimeInterval(1)) }
            let reason: FailureReason? =
                switch status {
                case .declined: .declinedByBank
                case .failed, .reversed: .payeeBankUnavailable
                default: nil
                }
            payment.become(status, at: at.addingTimeInterval(2), reason: reason)
            payment.bankReference = nextReference()
            return Record(payment: payment)
        }
    }
}
