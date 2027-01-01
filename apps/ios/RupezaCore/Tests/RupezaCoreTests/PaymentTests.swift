import XCTest

@testable import RupezaCore

final class PaymentTests: XCTestCase {
    private func request(
        _ account: Account, to payee: String = "tara", _ rupees: Int = 100, key: UUID = UUID()
    ) -> PaymentRequest {
        PaymentRequest(key: key, payee: "\(payee)@rupezatest", amount: .rupees(rupees), accountID: account.id)
    }

    func testTheSamePaymentIsOnlyMadeOnce() async throws {
        let (simulator, account) = try await signedIn()
        let before = try await simulator.balance(of: account)
        let request = request(account)
        // Ten taps at once, each approving whatever it was given.
        let ids = try await withThrowingTaskGroup(of: String.self) { group in
            for _ in 0..<10 {
                group.addTask {
                    let payment = try await simulator.start(request)
                    return try await simulator.approve(payment.id).id
                }
            }
            return try await group.reduce(into: Set()) { $0.insert($1) }
        }
        XCTAssertEqual(ids.count, 1)
        let after = try await simulator.balance(of: account)
        XCTAssertEqual(before - after, .rupees(100))
    }

    func testAKeyCantBeReusedForSomethingElse() async throws {
        let (simulator, account) = try await signedIn()
        let key = UUID()
        _ = try await simulator.start(request(account, key: key))
        let changed = request(account, 200, key: key)
        let error = await failure { try await simulator.start(changed) }
        XCTAssertEqual(error, .idempotencyConflict)
    }

    func testPayingTheSameAgainIsAskedAboutFirst() async throws {
        let clock = Clock()
        let (simulator, account) = try await signedIn(clock: clock)
        _ = try await simulator.approve(simulator.start(request(account)).id)
        var again = request(account)
        let asked = await failure { [again] in try await simulator.start(again) }
        XCTAssertEqual(asked, .duplicateSuspected)
        again.allowDuplicate = true
        _ = try await simulator.start(again)
        clock.advance(121)
        _ = try await simulator.start(request(account))
    }

    func testWhatCantBeWrittenDownIsNeverSent() async throws {
        let store = MemoryStore()
        let (simulator, account) = try await signedIn(store: store)
        let before = try await simulator.balance(of: account)
        let payment = try await simulator.start(request(account))
        store.fails = true
        let unstarted = await failure { try await simulator.start(self.request(account, 200)) }
        XCTAssertEqual(unstarted, .unknown)
        let unsent = await failure { try await simulator.approve(payment.id) }
        XCTAssertEqual(unsent, .unknown)
        store.fails = false
        let after = try await simulator.balance(of: account)
        XCTAssertEqual(after, before)
        let latest = try await simulator.payment(payment.id)
        XCTAssertEqual(latest.status, .created, "nothing was sent, so it can be tried again")
        let sent = try await simulator.approve(payment.id)
        XCTAssertEqual(sent.status, .success)
    }

    func testRecordsSurviveTheAppBeingClosed() async throws {
        let store = MemoryStore()
        let (simulator, account) = try await signedIn(store: store)
        let payment = try await simulator.approve(simulator.start(request(account, to: "nightowl.meds")).id)
        let reopened = Simulator(store: store, latency: .zero)
        let profile = await reopened.restore()
        XCTAssertEqual(profile?.hasAccount, true)
        let found = try await reopened.payment(payment.id)
        XCTAssertEqual(found.status, .pending)
    }

    func testNotEnoughMoney() async throws {
        let (simulator, account) = try await signedIn("5550000002", at: 1)
        let payment = try await simulator.approve(simulator.start(request(account, 41)).id)
        XCTAssertEqual(payment.status, .failed)
        XCTAssertEqual(payment.reason, .insufficientFunds)
        let balance = try await simulator.balance(of: account)
        XCTAssertEqual(balance, .rupees(40))
    }

    func testDailyAmount() async throws {
        let clock = Clock()
        let (simulator, account) = try await signedIn("5550000004", at: 2, clock: clock, retrying: true)
        _ = try await simulator.approve(simulator.start(request(account, 12_000)).id)
        let over = await failure { try await simulator.start(self.request(account, 88_001)) }
        XCTAssertEqual(over, .dailyLimit)
        // Two that fit alone but not together: the second is stopped when it is approved.
        let first = try await simulator.start(request(account, to: "nightowl.meds", 400))
        let second = try await simulator.start(request(account, to: "ishaan", 88_000))
        _ = try await simulator.approve(first.id)
        let stopped = await failure { try await simulator.approve(second.id) }
        XCTAssertEqual(stopped, .dailyLimit)
        clock.advance(24 * 3600)
        let allowance = try await simulator.allowance()
        XCTAssertEqual(allowance.left, .mostPayment)
    }

    func testAllowanceSaysWhen() {
        let now = Date(timeIntervalSince1970: 1_800_000_000)
        let hour = { now.addingTimeInterval($0 * 3600) }
        let spent = Allowance(
            asOf: now,
            recent: [.init(amount: .rupees(60_000), at: hour(-20)), .init(amount: .rupees(30_000), at: hour(-2))])
        XCTAssertEqual(spent.left, .rupees(10_000))
        XCTAssertEqual(spent.whenAllowed(.rupees(10_000)), now)
        XCTAssertEqual(spent.whenAllowed(.rupees(70_000)), hour(4))
        XCTAssertEqual(spent.whenAllowed(.rupees(1_00_000)), hour(22))
        XCTAssertNil(spent.whenAllowed(.rupees(1_00_001)))
        let many = Allowance(asOf: now, recent: (0..<20).map { .init(amount: .rupees(1), at: hour(-Double($0))) })
        XCTAssertEqual(many.refuses(.rupees(1)), .dailyCount)
        XCTAssertEqual(many.whenAllowed(.rupees(1)), hour(5))
    }

    func testUsesAreLimited() async throws {
        let (simulator, account) = try await signedIn()
        for _ in 0..<50 { _ = try await simulator.balance(of: account) }
        let error = await failure { try await simulator.balance(of: account) }
        XCTAssertEqual(error, .balanceCheckLimit)
    }

    func testSigningIn() async throws {
        let simulator = Simulator(store: MemoryStore(), latency: .zero)
        let stranger = await failure { try await simulator.requestCode(phone: "9876543210") }
        XCTAssertEqual(stranger, .invalidPhone)
        try await simulator.requestCode(phone: "5550000004")
        for _ in 0..<5 {
            let wrong = await failure { try await simulator.verify(phone: "5550000004", code: "000000") }
            XCTAssertEqual(wrong, .invalidCode)
        }
        let locked = await failure { try await simulator.verify(phone: "5550000004", code: Samples.code) }
        XCTAssertEqual(locked, .tooManyAttempts)
        try await simulator.requestCode(phone: "5550000004")
        _ = try await simulator.verify(phone: "5550000004", code: Samples.code)
        let early = await failure { try await simulator.findAccounts(at: Samples.banks[2]) }
        XCTAssertEqual(early, .deviceNotBound)
        let first = await failure { try await simulator.checkDevice() }
        XCTAssertEqual(first, .bindingFailed)
        try await simulator.checkDevice()
    }
}

@MainActor
final class PaymentRunTests: XCTestCase {
    private func run(_ payee: String, _ meanwhile: (Simulator) async throws -> Void = { _ in }) async throws
        -> (PaymentRun, Simulator, Payment.ID)
    {
        let (simulator, account) = try await signedIn()
        let payment = try await simulator.start(
            PaymentRequest(
                key: UUID(), payee: "\(payee)@rupezatest", amount: .rupees(100), accountID: account.id))
        try await meanwhile(simulator)
        let run = PaymentRun(provider: simulator, id: payment.id, pause: .zero)
        await run.send()
        return (run, simulator, payment.id)
    }

    private func status(_ run: PaymentRun) -> PaymentStatus? {
        guard case .known(let payment, isChecking: false) = run.stage else { return nil }
        return payment.status
    }

    func testPaid() async throws {
        let (run, _, _) = try await run("tara")
        XCTAssertEqual(status(run), .success)
    }

    func testALostReplyIsPendingAndNeverAFailure() async throws {
        let (run, _, _) = try await run("hilltop.fuel")
        XCTAssertEqual(status(run), .pending)
        await run.check()
        XCTAssertEqual(status(run), .failed, "only once the bank says so")
    }

    func testOfflineIsNotSentAndCanBeTriedAgain() async throws {
        let (run, simulator, _) = try await run("tara") { await $0.setOffline(true) }
        XCTAssertEqual(run.stage, .unsent(nil))
        await simulator.setOffline(false)
        await run.send()
        XCTAssertEqual(status(run), .success)
    }

    func testACheckThatGetsNoAnswerChangesNothing() async throws {
        let (run, simulator, _) = try await run("nightowl.meds")
        await simulator.setOffline(true)
        await run.check()
        XCTAssertTrue(run.checkFailed)
        XCTAssertEqual(status(run), .pending)
    }

    func testRefunded() async throws {
        let (run, _, _) = try await run("bluebird.cabs")
        await run.check()
        XCTAssertEqual(status(run), .reversed)
    }
}
