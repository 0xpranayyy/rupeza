import Foundation

/// `awaitingPin` is written before the bank's PIN screen opens. From then on only the bank can say how a payment ended.
public enum PaymentStatus: String, Codable, CaseIterable, Sendable {
    case created = "CREATED"
    case awaitingPin = "AWAITING_PIN"
    case pending = "PENDING"
    case success = "SUCCESS"
    case failed = "FAILED"
    case declined = "DECLINED"
    case reversed = "REVERSED"

    /// The only legal moves. A late or repeated answer can never turn a failure into a success.
    private var next: [PaymentStatus] {
        switch self {
        case .created: [.awaitingPin, .pending, .success, .failed, .declined]
        case .awaitingPin: [.pending, .success, .failed, .declined, .reversed]
        case .pending: [.success, .failed, .declined, .reversed]
        case .success: [.reversed]
        case .failed, .declined, .reversed: []
        }
    }

    public func canBecome(_ status: PaymentStatus) -> Bool { next.contains(status) }

    /// Money may have moved, and the outcome is not known yet.
    public var isInFlight: Bool { self == .awaitingPin || self == .pending }

    /// The app may stop asking. A success can still be reversed later by the bank.
    public var isSettled: Bool { self != .created && !isInFlight }

    /// Takes up the day's limit. Failed and returned payments give their room back.
    var countsTowardsLimit: Bool { isInFlight || self == .success }
}

public enum FailureReason: String, Codable, CaseIterable, Sendable {
    case insufficientFunds = "INSUFFICIENT_FUNDS"
    case payeeBankUnavailable = "PAYEE_BANK_UNAVAILABLE"
    case declinedByBank = "DECLINED_BY_BANK"
    case networkTimeout = "NETWORK_TIMEOUT"
    case notAuthorized = "NOT_AUTHORIZED"
    case expired = "EXPIRED"
}

public struct Payment: Codable, Identifiable, Hashable, Sendable {
    public enum Direction: String, Codable, Sendable {
        case sent = "SENT"
        case received = "RECEIVED"
    }
    public struct Event: Codable, Hashable, Sendable {
        public let status: PaymentStatus
        public let at: Date
    }

    public let id: String
    public let direction: Direction
    public let payee: Payee
    public let amount: Paise
    public let note: String?
    public let accountID: String
    public let createdAt: Date
    public private(set) var status: PaymentStatus
    public private(set) var reason: FailureReason?
    public private(set) var updatedAt: Date
    public private(set) var timeline: [Event]
    /// Simulated references always begin with SIM.
    public internal(set) var bankReference: String?

    init(
        id: String, direction: Direction = .sent, payee: Payee, amount: Paise, note: String?, accountID: String,
        at: Date
    ) {
        self.id = id
        self.direction = direction
        self.payee = payee
        self.amount = amount
        self.note = note
        self.accountID = accountID
        createdAt = at
        updatedAt = at
        status = .created
        timeline = [Event(status: .created, at: at)]
    }

    /// Applies a status. Returns false, changing nothing, when the move is illegal or a repeat.
    @discardableResult
    mutating func become(_ status: PaymentStatus, at: Date, reason: FailureReason? = nil) -> Bool {
        guard self.status.canBecome(status) else { return false }
        self.status = status
        self.reason = reason
        updatedAt = at
        timeline.append(Event(status: status, at: at))
        return true
    }
}

extension [Payment] {
    /// What has gone out since a moment. Only payments that went through count.
    public func sent(since start: Date) -> Paise {
        filter { $0.direction == .sent && $0.status == .success && $0.createdAt >= start }
            .reduce(.zero) { $0 + $1.amount }
    }
}
