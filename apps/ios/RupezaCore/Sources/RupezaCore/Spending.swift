import Foundation

/// A month of the calendar, in the phone's own time.
public struct Month: Hashable, Comparable, Sendable {
    public let year: Int
    /// From 1 to 12.
    public let number: Int

    public init(year: Int, number: Int) {
        self.year = year
        self.number = number
    }

    public init(of date: Date, in calendar: Calendar = .spending) {
        let parts = calendar.dateComponents([.year, .month], from: date)
        self.init(year: parts.year!, number: parts.month!)
    }

    public static func < (a: Month, b: Month) -> Bool { (a.year, a.number) < (b.year, b.number) }

    public var previous: Month {
        number == 1 ? Month(year: year - 1, number: 12) : Month(year: year, number: number - 1)
    }
    public var next: Month { number == 12 ? Month(year: year + 1, number: 1) : Month(year: year, number: number + 1) }

    public func start(in calendar: Calendar = .spending) -> Date {
        calendar.date(from: DateComponents(year: year, month: number, day: 1))!
    }

    public func days(in calendar: Calendar = .spending) -> Int {
        calendar.range(of: .day, in: .month, for: start(in: calendar))!.count
    }
}

extension Calendar {
    public static var spending: Calendar { Calendar(identifier: .gregorian) }
}

/// What money was spent on. A guess from the kind of shop, until someone moves the shop themselves.
public enum SpendingKind: String, Codable, CaseIterable, Hashable, Sendable {
    case groceries, eatingOut, travel, shopping, medicine, other
    /// Sent to someone, which isn't spending: it may be rent, a loan or a gift, and the app can't know.
    case people

    init(of payee: Payee) {
        self =
            switch payee.category {
            case nil: .people
            case "Vegetables": .groceries
            case "Tea stall", "Cafe", "Restaurant": .eatingOut
            case "Fuel", "Transport": .travel
            case "Bookshop": .shopping
            case "Pharmacy": .medicine
            default: .other
            }
    }
}

/// One month of spending. Only money that left and stayed gone counts: not what is still being checked, failed or came
/// back, and not the part of a split bill that friends have paid back.
public struct Spending: Sendable {
    /// Where shops were moved to, by UPI ID.
    public typealias Moves = [String: SpendingKind]

    public struct Shop: Identifiable, Hashable, Sendable {
        public let payee: Payee
        public let amount: Paise
        public let payments: Int
        public var id: String { payee.upiID }
    }

    private struct Entry: Sendable {
        let day: Int
        let kind: SpendingKind
        let payee: Payee
        let amount: Paise
    }

    public let month: Month
    /// How many days the month has.
    public let days: Int
    /// The last day there is anything to show for: today, or the end of a month that is over.
    public let lastDay: Int
    public var isOver: Bool { lastDay == days && !isCurrent }
    public let isCurrent: Bool
    private let entries: [Entry]
    /// What had been spent by the end of each day, from the first to the last one there is.
    public let running: [Paise]

    public init(
        in month: Month, history: [Payment], splits: [Split] = [], moves: Moves = [:], now: Date = Date(),
        calendar: Calendar = .spending
    ) {
        let back = Dictionary(splits.map { ($0.id, $0.returned) }, uniquingKeysWith: { first, _ in first })
        let entries = history.compactMap { payment -> Entry? in
            guard payment.direction == .sent, payment.status == .success,
                Month(of: payment.createdAt, in: calendar) == month
            else { return nil }
            let amount = payment.amount - (back[payment.id] ?? .zero)
            return Entry(
                day: calendar.component(.day, from: payment.createdAt),
                kind: moves[payment.payee.upiID] ?? SpendingKind(of: payment.payee), payee: payment.payee,
                amount: amount)
        }
        self.month = month
        self.entries = entries
        days = month.days(in: calendar)
        isCurrent = Month(of: now, in: calendar) == month
        // A phone whose clock was ahead may have paid "tomorrow". It still counts.
        let latest = entries.map(\.day).max() ?? 1
        lastDay = isCurrent ? max(calendar.component(.day, from: now), latest) : days
        var byDay = [Int](repeating: 0, count: days + 1)
        for entry in entries where entry.kind != .people { byDay[entry.day] += entry.amount.value }
        var sum = 0
        running = byDay[1...lastDay].map { paid in
            sum += paid
            return Paise(sum)
        }
    }

    /// Spent by the end of a day, or in the whole month.
    public func total(by day: Int? = nil) -> Paise { running[min(max(day ?? lastDay, 1), lastDay) - 1] }

    public func total(of kind: SpendingKind, by day: Int? = nil) -> Paise {
        entries.filter { $0.kind == kind && $0.day <= day ?? lastDay }.map(\.amount).sum
    }

    /// What it went on, the most first. Kinds with nothing in them are left out.
    public func kinds(by day: Int? = nil) -> [(kind: SpendingKind, amount: Paise)] {
        SpendingKind.allCases.filter { $0 != .people }.map { (kind: $0, amount: total(of: $0, by: day)) }
            .filter { $0.amount > .zero }
            .sorted { $0.amount > $1.amount }
    }

    /// Everyone paid under one kind, the most first.
    public func shops(in kind: SpendingKind) -> [Shop] {
        Dictionary(grouping: entries.filter { $0.kind == kind }, by: \.payee.upiID).values
            .map { Shop(payee: $0[0].payee, amount: $0.map(\.amount).sum, payments: $0.count) }
            .sorted { ($1.amount, $0.payee.name) < ($0.amount, $1.payee.name) }
    }

    /// The day of the month before to compare with: the same one, or its end once this month is over.
    public func matching(_ day: Int?, in before: Spending) -> Int {
        guard let day else { return isCurrent ? min(lastDay, before.days) : before.days }
        return day == days ? before.days : min(day, before.days)
    }

    /// Whether the month before can be compared with. Only when the history reaches back past its start: a month that
    /// was joined halfway would make the next one look dear.
    public static func canCompare(_ month: Month, history: [Payment], calendar: Calendar = .spending) -> Bool {
        let start = month.previous.start(in: calendar)
        return history.contains { $0.createdAt < start }
    }
}

extension Phrasebook {
    public func name(of kind: SpendingKind) -> String {
        switch kind {
        case .groceries: self("Groceries")
        case .eatingOut: self("Eating out")
        case .travel: self("Travel")
        case .shopping: self("Shopping")
        case .medicine: self("Medicine")
        case .other: self("Everything else")
        case .people: self("Sent to people")
        }
    }

    /// "₹3,240 less than November". While a month is still going, or with a day in hand, the other one only counts up to
    /// its own same day: "₹590 less than by 14 November".
    public func compare(_ now: Paise, with before: Paise, in month: Month, by day: Int? = nil) -> String {
        let change = Paise(abs(now.value - before.value)).formatted
        if let day {
            let values = ["amount": change, "date": self.day(day, of: month)]
            if now == before { return self("Same as by {date}", values) }
            return now < before
                ? self("{amount} less than by {date}", values) : self("{amount} more than by {date}", values)
        }
        let values = ["amount": change, "month": self.month(month)]
        if now == before { return self("Same as {month}", values) }
        return now < before
            ? self("{amount} less than {month}", values) : self("{amount} more than {month}", values)
    }
}
