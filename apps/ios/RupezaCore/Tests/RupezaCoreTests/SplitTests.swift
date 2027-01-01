import XCTest

@testable import RupezaCore

final class SplitTests: XCTestCase {
    private let start = Date(timeIntervalSince1970: 1_800_000_000)

    private func payment(
        _ paise: Int, from upiID: String? = nil, after: TimeInterval = 0, id: String = UUID().uuidString
    ) -> Payment {
        let payee = Payee(upiID: upiID ?? "copper.kettle@rupezatest", name: "Copper Kettle", category: nil)
        var payment = Payment(
            id: id, direction: upiID == nil ? .sent : .received, payee: payee, amount: Paise(paise), note: nil,
            accountID: "a", at: start + after)
        payment.become(.success, at: start + after)
        return payment
    }

    private func split(_ paise: Int, among names: [String]) -> Split {
        var split = Split(of: payment(paise), at: start)
        for name in names { split.add(Payee(upiID: "\(name)@rupezatest", name: name, category: nil)) }
        return split
    }

    private func rupees(_ split: Split) -> [Double] { split.parts.map { Double($0.amount.value) / 100 } }

    func testOthersPayWholeRupeesAndYouKeepTheRest() {
        XCTAssertEqual(rupees(split(2400_00, among: ["tara", "kabir", "zoya"])), [600, 600, 600, 600])
        XCTAssertEqual(rupees(split(100_00, among: ["tara", "kabir"])), [34, 33, 33])
        XCTAssertEqual(rupees(split(99_99, among: ["tara"])), [50.99, 49])
    }

    /// Ten thousand random changes, always the same ones.
    func testSharesAlwaysAddUpToTheBill() {
        var seed: UInt64 = 7
        func random(_ below: Int) -> Int {
            seed = seed &* 6_364_136_223_846_793_005 &+ 1_442_695_040_888_963_407
            return Int((seed >> 33) % UInt64(below))
        }
        for bill in [2_00, 30_00, 499_00, 2400_00, 99_999_99, 1_00_000_00] {
            var split = split(bill, among: ["tara", "kabir"])
            for _ in 0..<1700 {
                let someone = split.parts[random(split.parts.count)].id
                switch random(6) {
                case 0: split.add(name: "N\(random(99))")
                case 1: split.remove(someone)
                case 2: split.slide(edge: random(split.parts.count + 1) - 1, by: Paise(random(2 * bill) - bill))
                case 3: split.nudge(someone, up: random(2) == 0)
                case 4: split.set(someone, to: Paise(random(bill)))
                default: split.shareEqually()
                }
                XCTAssertEqual(split.parts.sum, split.total)
                XCTAssertTrue(split.parts[0].amount >= .zero)
                XCTAssertTrue(split.others.allSatisfy { $0.amount >= .rupees(1) })
                XCTAssertTrue(split.parts[0].isYou && split.parts.count <= Split.mostParts)
            }
        }
    }

    func testAnEdgeMovesMoneyBetweenItsTwoNeighbours() {
        var split = split(2400_00, among: ["tara", "kabir", "zoya"])
        split.slide(edge: 1, by: .rupees(187))
        XCTAssertEqual(rupees(split), [600, 800, 400, 600], "It stops at round amounts")
        XCTAssertFalse(split.isEqual)
        split.slide(edge: 1, by: .rupees(9000))
        XCTAssertEqual(rupees(split), [600, 1199, 1, 600], "Nobody is asked for nothing")
        split.slide(edge: 0, by: .rupees(-9000))
        XCTAssertEqual(rupees(split)[0], 0, "You may have eaten nothing")
        split.slide(edge: 3, by: .rupees(50))
        XCTAssertEqual(split.parts.sum, split.total, "There is nothing under the last one")
    }

    func testAnExactAmountComesOutOfYourShare() {
        var split = split(1000_00, among: ["tara", "kabir"])
        XCTAssertTrue(split.set("tara@rupezatest", to: Paise(412_50)))
        XCTAssertEqual(rupees(split), [254.5, 412.5, 333])
        XCTAssertFalse(split.set("tara@rupezatest", to: .rupees(668)), "More than is left")
        XCTAssertFalse(split.set("tara@rupezatest", to: .zero))
        XCTAssertEqual(rupees(split), [254.5, 412.5, 333])
        split.nudge("tara@rupezatest", up: true)
        XCTAssertEqual(rupees(split)[1], 420)
        split.nudge("tara@rupezatest", up: false)
        XCTAssertEqual(rupees(split)[1], 410)
    }

    func testOnlyAPaidBillCanBeSplit() {
        XCTAssertTrue(Split.canSplit(payment(30_00)))
        XCTAssertFalse(Split.canSplit(payment(1_00)))
        XCTAssertFalse(Split.canSplit(payment(30_00, from: "tara@rupezatest")))
        var back = payment(30_00)
        back.become(.reversed, at: start)
        XCTAssertFalse(Split.canSplit(back))
        XCTAssertEqual(split(2_00, among: ["tara", "kabir"]).others.count, 1, "Two rupees are enough for two")
    }

    func testNamesAreCleaned() {
        var split = split(100_00, among: [])
        XCTAssertFalse(split.add(name: " \u{202E} "))
        XCTAssertTrue(split.add(name: " Zoya\u{202E} "))
        XCTAssertEqual(split.others.map(\.name), ["Zoya"])
    }

    func testAShareIsSettledByTheRightPaymentOnly() {
        let split = split(900_00, among: ["tara", "kabir"])
        let wrong = [
            payment(300_00, from: "tara@rupezatest", after: -60), payment(299_00, from: "tara@rupezatest", after: 60),
            payment(300_00, from: "noor@rupezatest", after: 60), payment(300_00, after: 60),
        ]
        XCTAssertEqual(Split.settle([split], with: wrong)[0].returned, .zero)

        let right = payment(300_00, from: "tara@rupezatest", after: 90, id: "p1")
        let settled = Split.settle([split], with: wrong + [right])
        XCTAssertEqual(settled[0].parts[1].back, .payment("p1", start + 90))
        XCTAssertEqual(settled[0].waiting.map(\.name), ["kabir"])
        XCTAssertEqual(Split.settle(settled, with: [right]), settled, "Looking again changes nothing")
        XCTAssertEqual(Split.settle(settled, with: []), settled, "A short history takes nothing back")
    }

    func testOnePaymentNeverSettlesTwoShares() {
        let (first, second) = (split(600_00, among: ["tara"]), split(600_00, among: ["tara"]))
        let one = [payment(300_00, from: "tara@rupezatest", after: 5)]
        var settled = Split.settle([second, first], with: one)
        XCTAssertEqual(settled.filter(\.isSettled).count, 1)
        settled = Split.settle(settled, with: one)
        XCTAssertEqual(settled.filter(\.isSettled).count, 1)
    }

    func testMoneyTakenBackIsOwedAgain() {
        var arrived = payment(300_00, from: "tara@rupezatest", after: 5)
        let settled = Split.settle([split(600_00, among: ["tara"])], with: [arrived])
        XCTAssertTrue(settled[0].isSettled)
        arrived.become(.reversed, at: start + 9)
        XCTAssertFalse(Split.settle(settled, with: [arrived])[0].isSettled)
    }

    func testMarkingByHand() {
        var split = split(900_00, among: ["tara", "kabir"])
        split.mark("tara@rupezatest", paid: true, at: start)
        XCTAssertEqual(split.returned, .rupees(300))
        let before = split
        split.slide(edge: 1, by: .rupees(50))
        split.shareEqually()
        split.remove("kabir@rupezatest")
        split.add(name: "Zoya")
        XCTAssertEqual(split, before, "Shares are fixed once someone has paid")
        split.mark("tara@rupezatest", paid: false)
        XCTAssertTrue(split.canChange)

        var seen = Split.settle([split], with: [payment(300_00, from: "tara@rupezatest", after: 5)])[0]
        seen.mark("tara@rupezatest", paid: false)
        XCTAssertEqual(seen.returned, .rupees(300), "What the bank reported isn't undone by hand")
    }

    func testBandsAreTrueToTheAmounts() {
        let heights = Split.heights(of: [.rupees(600), .rupees(800), .rupees(600), .rupees(400)], in: 480, least: 48)
        XCTAssertEqual(heights, [120, 160, 120, 80])
        let thin = Split.heights(of: [.zero, .rupees(1), .rupees(999)], in: 480, least: 48)
        XCTAssertEqual(thin, [48, 48, 384])
        XCTAssertEqual(Split.heights(of: [.zero, .zero], in: 50, least: 48), [25, 25])
    }

    func testSplitsAreKeptApartForEachPerson() throws {
        let store = MemoryStore()
        let split = split(900_00, among: ["tara"])
        try Notebook<[Split]>(store: store).save([split], of: "aarohi@rupezatest")
        XCTAssertEqual(Notebook<[Split]>(store: store).note(of: "aarohi@rupezatest"), [split])
        XCTAssertNil(Notebook<[Split]>(store: store).note(of: "kabir@rupezatest"))
    }

    func testTheSimulatorCanPayYouBack() async throws {
        let clock = Clock()
        let (simulator, account) = try await signedIn(clock: clock)
        let before = try await simulator.balance(of: account)
        let split = split(600_00, among: ["tara"])
        clock.advance(60)
        try await simulator.receive(.rupees(300), from: "tara@rupezatest")
        let after = try await simulator.balance(of: account)
        XCTAssertEqual(after - before, .rupees(300))
        let settled = Split.settle([split], with: try await simulator.history())
        XCTAssertTrue(settled[0].isSettled)
    }

    func testTheMessageSaysItIsATestFirst() {
        let split = split(900_00, among: ["Tara", "Kabir"])
        for words in [Phrasebook(.english), Phrasebook(.hindi)] {
            let all = words.ask(split.others, for: split, upiID: "aarohi@rupezatest")
            XCTAssertTrue(all.hasPrefix(words("TEST from the Rupeza app. You don’t owe anything.")))
            for part in ["Tara ₹300", "Kabir ₹300", "₹900", "aarohi@rupezatest"] { XCTAssertTrue(all.contains(part)) }
            let one = words.ask([split.others[0]], for: split, upiID: "aarohi@rupezatest")
            XCTAssertTrue(one.contains("Tara") && one.contains("₹300") && !one.contains("Kabir"))
        }
    }
}
