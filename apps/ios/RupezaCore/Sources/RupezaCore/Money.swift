import Foundation

/// Money is always a whole number of paise. Rupee text exists only at the edges: the keypad, QR codes and labels.
public struct Paise: Hashable, Comparable, Codable, Sendable {
    public let value: Int

    public init(_ value: Int) { self.value = value }
    public static func rupees(_ rupees: Int) -> Paise { Paise(rupees * 100) }

    public static let zero = Paise(0)
    public static let leastPayment = Paise(1_00)
    public static let mostPayment = Paise(1_00_000_00)

    public init(from decoder: Decoder) throws { value = try decoder.singleValueContainer().decode(Int.self) }
    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(value)
    }

    public static func < (a: Paise, b: Paise) -> Bool { a.value < b.value }
    public static func + (a: Paise, b: Paise) -> Paise { Paise(a.value + b.value) }
    public static func - (a: Paise, b: Paise) -> Paise { Paise(a.value - b.value) }
}

public enum Tongue: String, Sendable {
    case english = "en"
    case hindi = "hi"
}

extension Paise {
    /// "1250", "1250.5" and "1250.50" parse. Signs, exponents, commas and a third decimal do not.
    public init?(rupees text: String) {
        let parts = text.trimmingCharacters(in: .whitespacesAndNewlines)
            .split(separator: ".", maxSplits: 1, omittingEmptySubsequences: false)
        let isDigits = { (part: Substring) in !part.isEmpty && part.utf8.allSatisfy { (48...57).contains($0) } }
        guard let whole = parts.first, isDigits(whole), whole.utf8.count <= 9, let rupees = Int(whole) else {
            return nil
        }
        guard parts.count == 2 else {
            self.init(rupees * 100)
            return
        }
        guard isDigits(parts[1]), parts[1].utf8.count <= 2, let fraction = Int(parts[1]) else { return nil }
        self.init(rupees * 100 + (parts[1].utf8.count == 1 ? fraction * 10 : fraction))
    }

    /// Indian grouping: 1234567 becomes 12,34,567.
    public static func group(_ digits: String) -> String {
        guard digits.count > 3 else { return digits }
        var head = digits.dropLast(3)
        var pairs: [Substring] = []
        while !head.isEmpty {
            pairs.insert(head.suffix(2), at: 0)
            head = head.dropLast(2)
        }
        return pairs.joined(separator: ",") + "," + digits.suffix(3)
    }

    private var fraction: Int { abs(value) % 100 }
    private var whole: Int { abs(value) / 100 }
    private static func two(_ number: Int) -> String { number < 10 ? "0\(number)" : "\(number)" }

    /// The one place money becomes text: ₹1,23,456.50.
    public var formatted: String {
        (value < 0 ? "−" : "") + "₹" + Self.group(String(whole)) + (fraction == 0 ? "" : "." + Self.two(fraction))
    }

    /// The form UPI links carry: rupees, two decimals, no grouping.
    public var upiAmount: String { "\(whole).\(Self.two(fraction))" }

    /// What the keypad would hold if this had been typed.
    public var typed: String { fraction == 0 ? "\(whole)" : upiAmount }

    /// What a screen reader should say.
    public func spoken(_ tongue: Tongue) -> String {
        let rupees = Self.group(String(whole))
        switch tongue {
        case .hindi:
            return "\(rupees) \(rupees == "1" ? "रुपया" : "रुपये")" + (fraction == 0 ? "" : " \(fraction) पैसे")
        case .english:
            return "\(rupees) rupees" + (fraction == 0 ? "" : " and \(fraction) paise")
        }
    }

    /// The amount in words, as it is said in India, so a slipped zero is easy to notice.
    public func spelled(_ tongue: Tongue) -> String {
        let said = Words.say(whole, tongue)
        switch tongue {
        case .hindi:
            let tail = fraction == 0 ? "" : " \(Words.say(fraction, tongue)) \(fraction == 1 ? "पैसा" : "पैसे")"
            return "\(said) \(whole == 1 ? "रुपया" : "रुपये")\(tail)"
        case .english:
            let tail = fraction == 0 ? "" : " \(Words.say(fraction, tongue)) paise"
            let text = "\(said) \(whole == 1 ? "rupee" : "rupees")\(tail)"
            return text.prefix(1).uppercased() + text.dropFirst()
        }
    }
}

private enum Words {
    static let ones = """
        zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen \
        seventeen eighteen nineteen
        """.split(separator: " ")
    static let tens = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split(separator: " ")
    /// Hindi has its own word for every number below a hundred. Ten to a line.
    static let hindi = """
        शून्य एक दो तीन चार पाँच छह सात आठ नौ
        दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस
        बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस
        तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस
        चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास
        पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ
        साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर
        सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी
        अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी
        नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे
        """.split(whereSeparator: \.isWhitespace)
    static let scales = [
        (1_00_00_000, "crore", "करोड़"), (1_00_000, "lakh", "लाख"), (1_000, "thousand", "हज़ार"), (100, "hundred", "सौ"),
    ]

    static func say(_ value: Int, _ tongue: Tongue) -> String {
        guard value >= 100, let (size, english, hindiName) = scales.first(where: { value >= $0.0 }) else {
            if tongue == .hindi { return String(hindi[value]) }
            if value < 20 { return String(ones[value]) }
            return String(tens[value / 10]) + (value % 10 == 0 ? "" : "-\(ones[value % 10])")
        }
        let rest = value % size
        let name = tongue == .hindi ? hindiName : english
        return "\(say(value / size, tongue)) \(name)" + (rest == 0 ? "" : " \(say(rest, tongue))")
    }
}
