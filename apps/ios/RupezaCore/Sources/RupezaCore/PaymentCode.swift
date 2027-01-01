import Foundation

/// What a UPI QR code asks for.
public struct PaymentCode: Equatable, Sendable {
    public var payee: String
    /// Whatever the code claims. Never shown as the payee: the bank-verified name is.
    public var claimedName: String?
    public var amount: Paise?
    public var note: String?

    public init(payee: String, claimedName: String? = nil, amount: Paise? = nil, note: String? = nil) {
        self.payee = payee
        self.claimedName = claimedName
        self.amount = amount
        self.note = note
    }

    public enum Problem: String, Error, CaseIterable, Sendable {
        case empty = "EMPTY"
        case tooLong = "TOO_LONG"
        case notUPI = "NOT_UPI"
        case malformed = "MALFORMED"
        case duplicateField = "DUPLICATE_FIELD"
        case missingPayee = "MISSING_PAYEE"
        case invalidPayee = "INVALID_PAYEE"
        case invalidAmount = "INVALID_AMOUNT"
        case unsupportedCurrency = "UNSUPPORTED_CURRENCY"
    }

    public static func read(_ raw: String) -> Result<PaymentCode, Problem> {
        let input = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if input.isEmpty { return .failure(.empty) }
        if input.utf16.count > 2048 { return .failure(.tooLong) }
        guard let start = input.range(of: "^upi://pay/?\\?", options: [.regularExpression, .caseInsensitive]),
            start.upperBound < input.endIndex
        else { return .failure(.notUPI) }

        var fields: [String: String] = [:]
        for pair in input[start.upperBound...].split(separator: "&") {
            let parts = pair.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false)
            guard let key = decode(parts[0])?.lowercased(), !key.isEmpty,
                let value = decode(parts.count == 2 ? parts[1] : "")
            else { return .failure(.malformed) }
            // Two values for one field is how a tampered code hides a second payee.
            if fields[key] != nil { return .failure(.duplicateField) }
            fields[key] = value
        }

        guard let payee = fields["pa"], !payee.isEmpty else { return .failure(.missingPayee) }
        guard UPIID.isValid(payee) else { return .failure(.invalidPayee) }
        if let currency = fields["cu"], !currency.isEmpty, currency.uppercased() != "INR" {
            return .failure(.unsupportedCurrency)
        }
        var amount: Paise?
        if let text = fields["am"], !text.isEmpty {
            guard let parsed = Paise(rupees: text), parsed <= .mostPayment else { return .failure(.invalidAmount) }
            // Many printed codes carry am=0 to mean "let the payer choose".
            if parsed > .zero { amount = parsed }
        }
        return .success(
            PaymentCode(
                payee: UPIID.normalize(payee), claimedName: clean(fields["pn"], limit: 80), amount: amount,
                note: clean(fields["tn"], limit: 80)))
    }

    /// The same link, for showing as a code.
    public var link: String {
        var allowed = CharacterSet.alphanumerics.intersection(CharacterSet(charactersIn: "\u{0}"..."\u{7F}"))
        allowed.insert(charactersIn: "-_.!~*'()")
        let fields = [("pa", payee), ("pn", claimedName), ("am", amount?.upiAmount), ("cu", "INR"), ("tn", note)]
        let query = fields.compactMap { key, value in
            value?.addingPercentEncoding(withAllowedCharacters: allowed).map { "\(key)=\($0)" }
        }
        return "upi://pay?" + query.joined(separator: "&")
    }

    private static func decode(_ text: Substring) -> String? {
        text.replacingOccurrences(of: "+", with: " ").removingPercentEncoding
    }

    /// Removes control and text-direction characters, which could disguise a name or a note.
    public static func clean(_ text: String?, limit: Int) -> String? {
        guard let text else { return nil }
        let unsafe: [ClosedRange<UInt32>] = [
            0x00...0x1F, 0x7F...0x9F, 0x200B...0x200F, 0x202A...0x202E, 0x2066...0x2069,
        ]
        var kept = String.UnicodeScalarView()
        kept.append(contentsOf: text.unicodeScalars.filter { scalar in !unsafe.contains { $0.contains(scalar.value) } })
        let cleaned = String(String(kept).trimmingCharacters(in: .whitespacesAndNewlines).prefix(limit))
        return cleaned.isEmpty ? nil : cleaned
    }
}
