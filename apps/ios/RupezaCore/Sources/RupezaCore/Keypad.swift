public enum Key: Hashable, Sendable {
    case digit(Int)
    case point, delete

    public static let all: [Key] = (1...9).map(Key.digit) + [.point, .digit(0), .delete]

    /// Applies one key to an amount being typed, refusing anything that would not be valid rupees.
    public func applied(to typed: String) -> String {
        switch self {
        case .delete: return String(typed.dropLast())
        case .point: return typed.contains(".") ? typed : (typed.isEmpty ? "0" : typed) + "."
        case .digit(let digit):
            let next = typed == "0" ? "\(digit)" : typed + "\(digit)"
            let parts = next.split(separator: ".", omittingEmptySubsequences: false)
            return parts[0].count <= 6 && (parts.count < 2 || parts[1].count <= 2) ? next : typed
        }
    }

    /// What is on the keypad as an amount. "12." is twelve rupees.
    public static func amount(_ typed: String) -> Paise {
        Paise(rupees: typed.hasSuffix(".") ? String(typed.dropLast()) : typed) ?? .zero
    }

    /// Groups the rupees while leaving a half-typed "12." or "12.5" as it was typed.
    public static func shown(_ typed: String) -> String {
        let parts = (typed.isEmpty ? "0" : typed).split(separator: ".", omittingEmptySubsequences: false)
        return "₹" + Paise.group(String(parts[0])) + (parts.count > 1 ? "." + parts[1] : "")
    }
}
