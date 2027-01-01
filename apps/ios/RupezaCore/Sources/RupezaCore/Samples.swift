import Foundation

/// Made-up people, shops, banks and codes. Kept equal to `packages/core/src/simulation/fixtures.ts` by a test.
public enum Scenario: String, Sendable {
    case success, pending, stuck, failed, declined, timeout, reversal

    struct Step {
        let status: PaymentStatus
        var reason: FailureReason?
    }

    /// What the simulated bank answers, in order. The first is the reply to approval, each later one the reply to
    /// the next status check. The last repeats.
    private var steps: [Step] {
        let waiting = [Step](repeating: Step(status: .pending), count: 3)
        return switch self {
        case .success: [Step(status: .success)]
        case .pending: waiting + [Step(status: .success)]
        case .stuck: [Step(status: .pending)]
        case .failed: [Step(status: .failed, reason: .payeeBankUnavailable)]
        case .declined: [Step(status: .declined, reason: .declinedByBank)]
        case .timeout: waiting + [Step(status: .failed, reason: .networkTimeout)]
        case .reversal: waiting + [Step(status: .reversed, reason: .payeeBankUnavailable)]
        }
    }

    func step(_ index: Int) -> Step { steps[min(index, steps.count - 1)] }
    var debits: Bool { self != .failed && self != .declined && self != .timeout }
    /// Drops the bank's first reply on the floor.
    var losesReply: Bool { self == .timeout }
}

public struct Payee: Codable, Hashable, Identifiable, Sendable {
    public let upiID: String
    /// Confirmed by the provider, not the name a code or a contact list claims.
    public let name: String
    public let category: String?
    public var isShop: Bool { category != nil }
    public var id: String { upiID }
}

public struct Bank: Hashable, Identifiable, Sendable {
    public let id: String
    public let name: String
}

public struct Account: Codable, Hashable, Identifiable, Sendable {
    public enum Kind: String, Codable, Sendable {
        case savings = "SAVINGS"
        case current = "CURRENT"
    }
    public let id: String
    public let bankID: String
    public let bankName: String
    public let last4: String
    public let kind: Kind
}

/// Test numbers start with 5. Indian mobile numbers start 6 to 9, so these cannot belong to anyone.
public struct TestPerson: Identifiable, Sendable {
    public let phone: String
    public let name: String
    public let about: String
    let idName: String
    let accounts: [(account: Account, opening: Paise)]
    var deviceCheckFailsOnce = false
    var hasHistory = false
    public var id: String { phone }
}

public struct TestCode: Identifiable, Sendable {
    public let title: String
    public let outcome: String
    public let data: String
    public var id: String { data }
}

public enum Samples {
    public static let code = "246810"

    static let directory: [(payee: Payee, scenario: Scenario, outcome: String)] = [
        entry("meghdoot.chai", "Meghdoot Chai", .success, "Payment succeeds", "Tea stall"),
        entry("ishaan", "Ishaan Verma", .success, "Payment succeeds"),
        entry("tara", "Tara Kulkarni", .success, "Payment succeeds"),
        entry("noor", "Noor Siddiqui", .success, "Payment succeeds"),
        entry("devika", "Devika Rao", .success, "Payment succeeds"),
        entry("sunday.sabzi", "Sunday Sabzi", .success, "Payment succeeds", "Vegetables"),
        entry("monsoon.books", "Monsoon Books", .pending, "Stays pending, then succeeds when you check", "Bookshop"),
        entry("nightowl.meds", "Night Owl Medicals", .stuck, "Stays pending for good", "Pharmacy"),
        entry("copper.kettle", "Copper Kettle", .failed, "Fails: receiving bank is down", "Cafe"),
        entry("paper.lantern", "Paper Lantern", .declined, "Your bank declines it", "Restaurant"),
        entry("hilltop.fuel", "Hilltop Fuel", .timeout, "Times out, then resolves as not charged", "Fuel"),
        entry("bluebird.cabs", "Bluebird Cabs", .reversal, "Money leaves, then comes back", "Transport"),
    ]

    private static func entry(
        _ local: String, _ name: String, _ scenario: Scenario, _ outcome: String, _ category: String? = nil
    ) -> (payee: Payee, scenario: Scenario, outcome: String) {
        (Payee(upiID: "\(local)@\(UPIID.testHandle)", name: name, category: category), scenario, outcome)
    }

    static func find(_ upiID: String) -> (payee: Payee, scenario: Scenario, outcome: String)? {
        directory.first { $0.payee.upiID == upiID }
    }

    /// Fictional banks. Real names would imply a partnership that does not exist.
    public static let banks = [
        Bank(id: "saffron", name: "Saffron Test Bank"),
        Bank(id: "neem", name: "Neem Test Bank"),
        Bank(id: "deccan", name: "Deccan Demo Bank"),
        Bank(id: "harbour", name: "Harbour Sample Bank"),
    ]

    private static func account(
        _ bankID: String, _ last4: String, _ rupees: Int, _ kind: Account.Kind = .savings
    ) -> (account: Account, opening: Paise) {
        let bank = banks.first { $0.id == bankID }!
        return (
            Account(id: "acc-\(bankID)-\(last4)", bankID: bankID, bankName: bank.name, last4: last4, kind: kind),
            .rupees(rupees)
        )
    }

    public static let people = [
        TestPerson(
            phone: "5550000001", name: "Aarohi Mehta", about: "Two banks, payment history", idName: "aarohi",
            accounts: [
                account("saffron", "4821", 48_250), account("neem", "0937", 6_400),
                account("saffron", "7710", 1_82_000, .current),
            ], hasHistory: true),
        TestPerson(
            phone: "5550000002", name: "Kabir Nair", about: "New user with only ₹40 at Neem", idName: "kabir",
            accounts: [account("neem", "2214", 40)]),
        TestPerson(
            phone: "5550000003", name: "Zoya Fernandes", about: "No bank account on this number", idName: "zoya",
            accounts: []),
        TestPerson(
            phone: "5550000004", name: "Rohan Das", about: "Device check fails once", idName: "rohan",
            accounts: [account("deccan", "5602", 12_500)], deviceCheckFailsOnce: true),
    ]

    public static let codes: [TestCode] = {
        let asking: [(String, Int?, String?)] = [
            ("meghdoot.chai", 30, "Two cutting chai"),
            ("sunday.sabzi", nil, nil),
            ("monsoon.books", 499, nil),
            ("nightowl.meds", 180, nil),
            ("copper.kettle", 220, nil),
            ("paper.lantern", 1450, nil),
            ("hilltop.fuel", 500, nil),
            ("bluebird.cabs", 340, nil),
        ]
        return asking.map { local, rupees, note in
            let entry = find("\(local)@\(UPIID.testHandle)")!
            let data = PaymentCode(
                payee: entry.payee.upiID, claimedName: entry.payee.name, amount: rupees.map(Paise.rupees), note: note
            ).link
            return TestCode(title: entry.payee.name, outcome: entry.outcome, data: data)
        } + [
            TestCode(
                title: "Unknown shop", outcome: "Address does not exist",
                data: "upi://pay?pa=nobody.here@rupezatest&pn=Unknown%20shop&cu=INR"),
            TestCode(
                title: "Code from outside the test directory", outcome: "Refused in simulation",
                data: "upi://pay?pa=someone@examplebank&pn=Someone&cu=INR"),
            TestCode(
                title: "Tampered code", outcome: "Refused: two payees in one code",
                data: "upi://pay?pa=meghdoot.chai@rupezatest&pn=Meghdoot%20Chai&pa=copper.kettle@rupezatest"),
            TestCode(
                title: "Website link", outcome: "Refused: not a UPI code",
                data: "https://example.com/menu"),
        ]
    }()

    /// Hours ago, who, rupees, direction, how it ended, note.
    static let history: [(Int, String, Int, Payment.Direction, PaymentStatus, String?)] = [
        (2, "meghdoot.chai", 40, .sent, .success, nil),
        (5, "ishaan", 1200, .received, .success, "Concert tickets"),
        (21, "sunday.sabzi", 312, .sent, .success, nil),
        (27, "copper.kettle", 260, .sent, .failed, nil),
        (30, "tara", 850, .sent, .success, "Dinner on Saturday"),
        (52, "bluebird.cabs", 418, .sent, .reversed, nil),
        (75, "noor", 2400, .received, .success, "Electricity share"),
        (98, "monsoon.books", 699, .sent, .success, nil),
        (146, "devika", 5000, .sent, .success, "Rent, my half"),
        (170, "paper.lantern", 1890, .sent, .declined, nil),
        (214, "meghdoot.chai", 60, .sent, .success, nil),
        (290, "ishaan", 350, .sent, .success, "Badminton court"),
        (410, "noor", 780, .sent, .success, nil),
        (505, "sunday.sabzi", 274, .sent, .success, nil),
        (640, "tara", 1600, .received, .success, "Trip settle up"),
        (668, "copper.kettle", 540, .sent, .success, nil),
        (702, "nightowl.meds", 386, .sent, .success, nil),
        (741, "sunday.sabzi", 428, .sent, .success, nil),
        (790, "hilltop.fuel", 500, .sent, .success, nil),
        (833, "meghdoot.chai", 80, .sent, .success, nil),
        (868, "paper.lantern", 1260, .sent, .success, nil),
        (905, "devika", 5000, .sent, .success, "Rent, my half"),
        (946, "bluebird.cabs", 264, .sent, .success, nil),
        (989, "sunday.sabzi", 356, .sent, .success, nil),
        (1034, "monsoon.books", 450, .sent, .success, nil),
        (1078, "meghdoot.chai", 60, .sent, .success, nil),
        (1115, "copper.kettle", 380, .sent, .success, nil),
        (1162, "nightowl.meds", 215, .sent, .success, nil),
        (1204, "sunday.sabzi", 512, .sent, .success, nil),
        (1249, "tara", 640, .sent, .success, "Movie night"),
        (1290, "hilltop.fuel", 700, .sent, .success, nil),
        (1336, "paper.lantern", 980, .sent, .success, nil),
        (1377, "meghdoot.chai", 40, .sent, .success, nil),
        (1422, "sunday.sabzi", 298, .sent, .success, nil),
        (1468, "bluebird.cabs", 310, .sent, .success, nil),
        (1511, "monsoon.books", 799, .sent, .success, nil),
        (1559, "copper.kettle", 460, .sent, .success, nil),
        (1604, "sunday.sabzi", 445, .sent, .success, nil),
        (1630, "devika", 5000, .sent, .success, "Rent, my half"),
        (1684, "meghdoot.chai", 90, .sent, .success, nil),
        (1727, "hilltop.fuel", 500, .sent, .success, nil),
        (1775, "nightowl.meds", 164, .sent, .success, nil),
        (1818, "paper.lantern", 1540, .sent, .success, nil),
        (1863, "sunday.sabzi", 376, .sent, .success, nil),
        (1910, "bluebird.cabs", 228, .sent, .success, nil),
        (1957, "copper.kettle", 320, .sent, .success, nil),
        (2003, "meghdoot.chai", 50, .sent, .success, nil),
        (2051, "sunday.sabzi", 410, .sent, .success, nil),
        (2098, "monsoon.books", 350, .sent, .success, nil),
        (2144, "hilltop.fuel", 600, .sent, .success, nil),
        (2190, "sunday.sabzi", 334, .sent, .success, nil),
        (2239, "copper.kettle", 290, .sent, .success, nil),
        (2350, "devika", 5000, .sent, .success, "Rent, my half"),
        (2402, "sunday.sabzi", 387, .sent, .success, nil),
    ]
}
