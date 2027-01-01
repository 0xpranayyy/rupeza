import XCTest

@testable import RupezaCore

final class SpendingTests: XCTestCase {
    private let india: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Asia/Kolkata")!
        return calendar
    }()
    private let november = Month(year: 2026, number: 11)
    private let december = Month(year: 2026, number: 12)

    private func at(_ month: Int, _ day: Int, _ hour: Int = 12, _ minute: Int = 0, year: Int = 2026) -> Date {
        india.date(from: DateComponents(year: year, month: month, day: day, hour: hour, minute: minute))!
    }

    private func paid(
        _ rupees: Int, to local: String = "sunday.sabzi", on date: Date, _ status: PaymentStatus = .success,
        _ direction: Payment.Direction = .sent
    ) -> Payment {
        var payment = Payment(
            id: UUID().uuidString, direction: direction, payee: Samples.find("\(local)@rupezatest")!.payee,
            amount: .rupees(rupees), note: nil, accountID: "a", at: date)
        if status == .reversed { payment.become(.success, at: date) }
        payment.become(status, at: date)
        return payment
    }

    private func spending(
        _ month: Month, _ history: [Payment], splits: [Split] = [], moves: Spending.Moves = [:], now: Date
    ) -> Spending {
        Spending(in: month, history: history, splits: splits, moves: moves, now: now, calendar: india)
    }

    func testOnlyMoneyThatLeftAndStayedGoneCounts() {
        let day = at(12, 5)
        let history =
            [paid(100, on: day), paid(999, on: day, .success, .received), paid(5000, to: "tara", on: day)]
            + [.pending, .awaitingPin, .failed, .declined, .reversed].map { paid(7, on: day, $0) }
        let spent = spending(december, history, now: at(12, 20))
        XCTAssertEqual(spent.total(), .rupees(100))
        XCTAssertEqual(spent.total(of: .people), .rupees(5000), "Shown apart, never added in")
        XCTAssertEqual(spent.kinds().map(\.kind), [.groceries])
    }

    func testAMonthBeginsAndEndsInThePhonesOwnTime() {
        let history = [
            paid(1, on: at(11, 30, 23, 59)), paid(10, on: at(12, 1, 0, 0)), paid(100, on: at(12, 31, 23, 59)),
            paid(1000, on: at(1, 1, 0, 0, year: 2027)),
        ]
        let now = at(1, 1, 9, year: 2027)
        XCTAssertEqual(spending(december, history, now: now).total(), .rupees(110))
        XCTAssertEqual(spending(december, history, now: now).running.first, .rupees(10))
        XCTAssertEqual(spending(november, history, now: now).total(), .rupees(1))
        XCTAssertEqual(spending(december.next, history, now: now).total(), .rupees(1000))
        XCTAssertEqual(december.next, Month(year: 2027, number: 1))
        XCTAssertEqual(december.next.previous, december)
        XCTAssertEqual(Month(year: 2028, number: 2).days(in: india), 29)
    }

    func testTheWaveOnlyRisesAndEndsAtTheTotal() {
        let history = (1...31).flatMap { day in
            [paid(day * 3, on: at(12, day)), paid(day, to: "copper.kettle", on: at(12, day))]
        }
        let whole = spending(december, history, now: at(1, 9, year: 2027))
        XCTAssertEqual(whole.running.count, 31)
        for (a, b) in zip(whole.running, whole.running.dropFirst()) { XCTAssertLessThan(a, b) }
        for day in 1...31 {
            XCTAssertEqual(whole.kinds(by: day).map(\.amount).sum, whole.total(by: day), "Kinds add up on day \(day)")
        }
        XCTAssertEqual(whole.shops(in: .groceries).map(\.amount).sum, whole.total(of: .groceries))
        let soFar = spending(december, history.filter { $0.createdAt < at(12, 14, 13) }, now: at(12, 14, 13))
        XCTAssertEqual(soFar.running.count, 14, "Nothing is drawn for days to come")
        XCTAssertEqual(soFar.total(), whole.total(by: 14))
    }

    func testTheSameDayIsCompared() {
        let now = at(12, 14)
        let current = spending(december, [], now: now)
        let before = spending(november, [], now: now)
        XCTAssertEqual(current.matching(nil, in: before), 14)
        XCTAssertEqual(current.matching(3, in: before), 3)
        let later = at(1, 5, year: 2027)
        let over = spending(december, [], now: later)
        XCTAssertEqual(over.matching(nil, in: spending(november, [], now: later)), 30)
        XCTAssertEqual(over.matching(31, in: spending(november, [], now: later)), 30)
        XCTAssertEqual(
            spending(november, [], now: later).matching(30, in: spending(november.previous, [], now: later)), 31,
            "The last day of a short month is the whole of it")
    }

    func testAMonthJoinedHalfwayIsNotComparedWith() {
        let joined = [paid(10, on: at(11, 20)), paid(10, on: at(12, 2))]
        XCTAssertFalse(Spending.canCompare(december, history: joined, calendar: india))
        XCTAssertTrue(Spending.canCompare(december, history: joined + [paid(1, on: at(10, 31))], calendar: india))
    }

    func testAMovedShopStaysMoved() throws {
        let history = [paid(100, on: at(11, 3)), paid(200, on: at(12, 3)), paid(50, to: "tara", on: at(12, 4))]
        let store = MemoryStore()
        try Notebook<Spending.Moves>(store: store).save(
            ["sunday.sabzi@rupezatest": .eatingOut, "tara@rupezatest": .shopping], of: "aarohi@rupezatest")
        let moves = Notebook<Spending.Moves>(store: store).note(of: "aarohi@rupezatest")!
        for (month, amount) in [(november, 100), (december, 200)] {
            let spent = spending(month, history, moves: moves, now: at(12, 20))
            XCTAssertEqual(spent.total(of: .eatingOut), .rupees(amount))
            XCTAssertEqual(spent.total(of: .groceries), .zero)
        }
        XCTAssertEqual(
            spending(december, history, moves: moves, now: at(12, 20)).total(), .rupees(250),
            "A shop that takes money as a person counts once it is moved")
    }

    func testWhatFriendsPaidBackIsNotSpending() {
        let dinner = paid(900, to: "copper.kettle", on: at(12, 5))
        var split = Split(of: dinner, at: at(12, 5))
        split.add(Samples.find("tara@rupezatest")!.payee)
        split.add(Samples.find("noor@rupezatest")!.payee)
        XCTAssertEqual(spending(december, [dinner], splits: [split], now: at(12, 9)).total(), .rupees(900))
        split.mark("tara@rupezatest", paid: true, at: at(12, 6))
        XCTAssertEqual(spending(december, [dinner], splits: [split], now: at(12, 9)).total(), .rupees(600))
    }

    func testWords() {
        let english = Phrasebook(.english)
        let now = Month(year: 2027, number: 1)
        XCTAssertEqual(english.month(december, now: now), "December")
        XCTAssertEqual(english.month(Month(year: 2026, number: 1), now: now), "January 2026")
        XCTAssertEqual(english.day(14, of: december), "14 December")
        func compare(_ now: Int, _ before: Int, _ day: Int? = nil, _ tongue: Tongue = .english) -> String {
            Phrasebook(tongue).compare(.rupees(now), with: .rupees(before), in: november, by: day)
        }
        // By name alone for a year, then with the year, whatever day this runs on.
        let name = english.month(november)
        XCTAssertEqual(compare(18_460, 21_700), "₹3,240 less than \(name)")
        XCTAssertEqual(compare(5, 0, 14), "₹5 more than by 14 November")
        XCTAssertEqual(compare(0, 0), "Same as \(name)")
        XCTAssertEqual(compare(1, 3, 14, .hindi), "14 नवंबर तक के मुकाबले ₹2 कम")
    }

    func testEveryTestShopHasItsPlace() async throws {
        let (simulator, _) = try await signedIn()
        let history = try await simulator.history()
        XCTAssertFalse(
            history.contains { $0.payee.isShop && SpendingKind(of: $0.payee) == .other }, "Each shop has a kind")
        XCTAssertTrue(history.allSatisfy { ($0.payee.isShop) != (SpendingKind(of: $0.payee) == .people) })
    }

    /// Activity's total: money in, failed payments and anything older are left out.
    func testWhatWentOutSinceAMoment() async throws {
        let (simulator, _) = try await signedIn()
        let history = try await simulator.history()
        let start = history[history.count / 2].createdAt
        var expected = 0
        for payment in history where payment.createdAt >= start {
            if payment.direction == .sent, payment.status == .success { expected += payment.amount.value }
        }
        XCTAssertGreaterThan(expected, 0)
        XCTAssertEqual(history.sent(since: start).value, expected)
        XCTAssertEqual(history.sent(since: .distantFuture), .zero)
        XCTAssertTrue(history.contains { $0.direction == .received || $0.status != .success })
    }
}
