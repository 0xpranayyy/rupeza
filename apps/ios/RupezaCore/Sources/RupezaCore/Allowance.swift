import Foundation

/// What can still be sent. Limits look back over 24 hours and do not start again at midnight.
/// The figures are reported ones, and the sponsor bank must confirm them: docs/COMPLIANCE.md.
public struct Allowance: Sendable {
    public struct Spend: Sendable {
        public let amount: Paise
        public let at: Date
        public init(amount: Paise, at: Date) {
            self.amount = amount
            self.at = at
        }
    }

    public static let window: TimeInterval = 24 * 3600
    public static let balanceChecks = 50
    public static let accountLookups = 25

    /// The clock of whoever answered. The phone's own may be wrong.
    public var asOf: Date
    public var most: Paise = .mostPayment
    public var payments = 20
    public var recent: [Spend]

    public init(asOf: Date, recent: [Spend]) {
        self.asOf = asOf
        self.recent = recent
    }

    private func counted(at moment: Date) -> [Spend] {
        recent.filter { $0.at > moment.addingTimeInterval(-Self.window) }
    }

    private func left(at moment: Date) -> Paise {
        let counted = counted(at: moment)
        guard counted.count < payments else { return .zero }
        return max(.zero, counted.reduce(most) { $0 - $1.amount })
    }

    public var left: Paise { left(at: asOf) }
    public var isOutOfPayments: Bool { counted(at: asOf).count >= payments }

    /// The first moment this amount would be allowed: `asOf` if now, nil if it never would be.
    public func whenAllowed(_ amount: Paise) -> Date? {
        // Room only ever appears when an earlier payment leaves the window.
        let moments = ([asOf] + recent.map { $0.at.addingTimeInterval(Self.window) }).filter { $0 >= asOf }.sorted()
        return moments.first { left(at: $0) >= max(amount, .leastPayment) }
    }

    /// The reason a payment does not fit, or nil when it does.
    public func refuses(_ amount: Paise) -> UPIError? {
        if isOutOfPayments { return .dailyCount }
        return amount > left ? .dailyLimit : nil
    }
}
