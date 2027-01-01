import Foundation

/// A bill shared with others. It is the app's own note of who owes what: no bank knows about it, and it moves no money.
/// Whatever is changed, the shares always add up to the bill.
public struct Split: Codable, Identifiable, Hashable, Sendable {
    public enum Return: Codable, Hashable, Sendable {
        /// The person using the app said so.
        case marked(Date)
        /// Seen arriving from the bank.
        case payment(Payment.ID, Date)

        public var date: Date {
            switch self {
            case .marked(let date), .payment(_, let date): date
            }
        }
    }

    public struct Part: Codable, Identifiable, Hashable, Sendable {
        public let id: String
        public let name: String
        /// Known for people paid before. Without it, money coming back can't be recognised.
        public let upiID: String?
        public internal(set) var amount: Paise
        public internal(set) var back: Return?
        public var isYou: Bool { id == Split.you }
    }

    static let you = "you"
    /// With more than this, bands are too thin to read or to hold.
    public static let mostBands = 6
    static let mostParts = 12
    static let least = Paise.rupees(1)

    /// One split for each payment.
    public let id: Payment.ID
    public let title: String
    /// Money is spent at a shop, but sent to a person.
    public let isShop: Bool
    public let total: Paise
    public let createdAt: Date
    /// You come first.
    public private(set) var parts: [Part]

    public init(of payment: Payment, at date: Date = Date()) {
        id = payment.id
        title = payment.payee.name
        isShop = payment.payee.isShop
        total = payment.amount
        createdAt = date
        parts = [Part(id: Self.you, name: "", upiID: nil, amount: payment.amount)]
    }

    public static func canSplit(_ payment: Payment) -> Bool {
        payment.direction == .sent && payment.status == .success && payment.amount >= .rupees(2)
    }

    public var others: [Part] { Array(parts.dropFirst()) }
    public var waiting: [Part] { others.filter { $0.back == nil } }
    public var asked: Paise { others.sum }
    public var returned: Paise { others.filter { $0.back != nil }.sum }
    public var isSettled: Bool { !others.isEmpty && waiting.isEmpty }
    /// Shares are fixed once someone has paid theirs.
    public var canChange: Bool { others.allSatisfy { $0.back == nil } }

    // MARK: Who

    public var hasRoom: Bool { parts.count < Self.mostParts && total.value / (parts.count + 1) >= Self.least.value }

    public mutating func add(_ payee: Payee) { add(id: payee.upiID, name: payee.name, upiID: payee.upiID) }

    /// Someone with only a name. False when there is no name in it, or no room.
    @discardableResult
    public mutating func add(name: String) -> Bool {
        guard let name = PaymentCode.clean(name, limit: 40) else { return false }
        return add(id: UUID().uuidString, name: name, upiID: nil)
    }

    @discardableResult
    private mutating func add(id: String, name: String, upiID: String?) -> Bool {
        guard canChange, hasRoom, !parts.contains(where: { $0.id == id }) else { return false }
        parts.append(Part(id: id, name: name, upiID: upiID, amount: .zero))
        shareEqually()
        return true
    }

    public mutating func remove(_ id: Part.ID) {
        guard canChange, id != Self.you else { return }
        parts.removeAll { $0.id == id }
        shareEqually()
    }

    // MARK: How much

    public var isEqual: Bool {
        var equal = self
        equal.shareEqually()
        return equal == self
    }

    /// Others are asked for whole rupees. What doesn't divide stays with you.
    public mutating func shareEqually() {
        guard canChange else { return }
        let each = Paise(total.value / parts.count / 100 * 100)
        for index in parts.indices.dropFirst() { parts[index].amount = each }
        parts[0].amount = total - others.sum
    }

    /// Round amounts to stop at, so a finger can land on one.
    public var step: Paise {
        switch total {
        case ...(.rupees(100)): .rupees(1)
        case ...(.rupees(500)): .rupees(5)
        case ...(.rupees(1000)): .rupees(10)
        case ...(.rupees(10_000)): .rupees(50)
        default: .rupees(500)
        }
    }

    /// Moves the edge under a part: what it gains, the next one loses.
    public mutating func slide(edge: Int, by change: Paise) {
        guard canChange, parts.indices.contains(edge), parts.indices.contains(edge + 1) else { return }
        let pair = parts[edge].amount + parts[edge + 1].amount
        let most = pair - least(edge + 1)
        let wanted = Self.round(parts[edge].amount + change, to: step)
        parts[edge].amount = min(max(wanted, least(edge)), most)
        parts[edge + 1].amount = pair - parts[edge].amount
    }

    /// One step up or down. The difference comes from your share, or goes to it.
    public mutating func nudge(_ id: Part.ID, up: Bool) {
        guard let part = others.first(where: { $0.id == id }) else { return }
        let size = step.value
        let next = up ? (part.amount.value / size + 1) * size : (part.amount.value - 1) / size * size
        set(id, to: min(max(Paise(next), Self.least), most(for: id)))
    }

    /// The most someone can be asked for while the others stay as they are.
    public func most(for id: Part.ID) -> Paise { parts[0].amount + (parts.first { $0.id == id }?.amount ?? .zero) }

    /// An exact amount. False, changing nothing, when it doesn't fit in the bill.
    @discardableResult
    public mutating func set(_ id: Part.ID, to amount: Paise) -> Bool {
        guard canChange, id != Self.you, let index = parts.firstIndex(where: { $0.id == id }),
            amount >= Self.least, amount <= most(for: id)
        else { return false }
        parts[0].amount = most(for: id) - amount
        parts[index].amount = amount
        return true
    }

    private func least(_ index: Int) -> Paise { index == 0 ? .zero : Self.least }

    private static func round(_ amount: Paise, to step: Paise) -> Paise {
        Paise(Int((Double(amount.value) / Double(step.value)).rounded()) * step.value)
    }

    // MARK: Coming back

    public mutating func mark(_ id: Part.ID, paid: Bool, at date: Date = Date()) {
        guard id != Self.you, let index = parts.firstIndex(where: { $0.id == id }) else { return }
        switch parts[index].back {
        case nil where paid: parts[index].back = .marked(date)
        // What the bank reported isn't undone by hand.
        case .marked where !paid: parts[index].back = nil
        default: break
        }
    }

    /// Recognises shares that have arrived: the same person, the exact amount, after the split was made. One payment
    /// settles one share, and a payment that was taken back settles none.
    public static func settle(_ splits: [Split], with history: [Payment]) -> [Split] {
        var splits = splits
        var used: Set<Payment.ID> = []
        for split in splits.indices {
            for part in splits[split].parts.indices {
                guard case .payment(let id, _) = splits[split].parts[part].back else { continue }
                if let payment = history.first(where: { $0.id == id }), payment.status != .success {
                    splits[split].parts[part].back = nil
                } else {
                    used.insert(id)
                }
            }
        }
        let arrived = history.filter { $0.direction == .received && $0.status == .success }
            .sorted { $0.createdAt < $1.createdAt }
        for split in splits.indices.sorted(by: { splits[$0].createdAt < splits[$1].createdAt }) {
            for part in splits[split].parts.indices where splits[split].parts[part].back == nil {
                let wanted = splits[split].parts[part]
                guard let upiID = wanted.upiID,
                    let payment = arrived.first(where: {
                        !used.contains($0.id) && $0.payee.upiID == upiID && $0.amount == wanted.amount
                            && $0.createdAt >= splits[split].createdAt
                    })
                else { continue }
                used.insert(payment.id)
                splits[split].parts[part].back = .payment(payment.id, payment.createdAt)
            }
        }
        return splits
    }

    // MARK: Drawing

    /// How tall each band is. True to the amounts, except that none gets too thin to read.
    public static func heights(of amounts: [Paise], in room: Double, least: Double) -> [Double] {
        guard Double(amounts.count) * least < room else {
            return amounts.map { _ in room / Double(max(1, amounts.count)) }
        }
        var thin: Set<Int> = []
        while true {
            let left = room - Double(thin.count) * least
            let whole = Double(amounts.indices.filter { !thin.contains($0) }.reduce(0) { $0 + amounts[$1].value })
            let heights = amounts.indices.map { index in
                thin.contains(index) || whole == 0 ? least : left * Double(amounts[index].value) / whole
            }
            let more = heights.indices.filter { heights[$0] < least && !thin.contains($0) }
            if more.isEmpty { return heights }
            thin.formUnion(more)
        }
    }
}

extension Sequence<Split.Part> {
    public var sum: Paise { reduce(.zero) { $0 + $1.amount } }
}

/// Keeps splits on this phone, apart for each person who signs in.
public struct SplitBook: Sendable {
    private let store: any Store

    public init(store: any Store) { self.store = store }

    private func all() -> [String: [Split]] {
        store.read().flatMap { try? JSONDecoder().decode([String: [Split]].self, from: $0) } ?? [:]
    }

    public func splits(of owner: String) -> [Split] { all()[owner] ?? [] }

    public func save(_ splits: [Split], of owner: String) throws {
        var all = all()
        all[owner] = splits
        try store.write(JSONEncoder().encode(all))
    }

    public func clear() throws { try store.clear() }
}

// MARK: Asking

extension Phrasebook {
    /// "₹2,400 at Copper Kettle"
    public func bill(_ split: Split) -> String {
        self(
            split.isShop ? "{amount} at {name}" : "{amount} to {name}",
            ["amount": split.total.formatted, "name": split.title])
    }

    /// A message to send, not a UPI request: those ended between people in October 2025. It says first that it is a
    /// test, because it can reach someone who has never seen this app.
    public func ask(_ parts: [Split.Part], for split: Split, upiID: String) -> String {
        var lines = [self("TEST from the Rupeza app. You don’t owe anything."), ""]
        if parts.count == 1 {
            lines.append(
                self(
                    "Hi {name}, your share of {bill} is {share}.",
                    ["name": parts[0].name, "bill": bill(split), "share": parts[0].amount.formatted]))
        } else {
            lines.append(self("{bill}, split:", ["bill": bill(split)]))
            lines += parts.map { "\($0.name) \($0.amount.formatted)" }
        }
        return (lines + ["", self("Pay me at {vpa}", ["vpa": upiID])]).joined(separator: "\n")
    }
}
