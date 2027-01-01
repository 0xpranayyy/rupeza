import Foundation

/// Every word on screen, in the chosen language. The English is the key, so screens stay readable. The Hindi is
/// the other app's own, copied into `hi.json` by a test, so the two can't drift apart.
public struct Phrasebook: Sendable {
    public let tongue: Tongue

    public init(_ tongue: Tongue) { self.tongue = tongue }

    static let hindi: [String: String] = {
        guard let url = Bundle.module.url(forResource: "hi", withExtension: "json"),
            let data = try? Data(contentsOf: url)
        else { return [:] }
        return (try? JSONDecoder().decode([String: String].self, from: data)) ?? [:]
    }()

    /// A phrase with no Hindi yet shows in English. A test keeps that from happening.
    public func callAsFunction(_ phrase: String, _ values: [String: String] = [:]) -> String {
        let text = tongue == .hindi ? Self.hindi[phrase] ?? phrase : phrase
        guard !values.isEmpty else { return text }
        // One pass, so a name that happens to contain "{amount}" is left alone.
        var filled = ""
        var rest = text[...]
        while let open = rest.firstIndex(of: "{"), let close = rest[open...].firstIndex(of: "}") {
            filled += rest[..<open]
            filled += values[String(rest[rest.index(after: open)..<close])] ?? String(rest[open...close])
            rest = rest[rest.index(after: close)...]
        }
        return filled + rest
    }

    // MARK: Time

    private static let months = [
        Tongue.english: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(separator: " "),
        .hindi: "जनवरी फ़रवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर".split(separator: " "),
    ]
    private static let wholeMonths = [
        Tongue.english:
            "January February March April May June July August September October November December".split(
                separator: " "),
        .hindi: months[.hindi]!,
    ]
    private static let days = [
        Tongue.english: "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(separator: " "),
        .hindi: "रविवार सोमवार मंगलवार बुधवार गुरुवार शुक्रवार शनिवार".split(separator: " "),
    ]
    private static let calendar = Calendar(identifier: .gregorian)

    /// Hindi names the part of the day before the hour, where English says am or pm after it.
    public func time(_ date: Date) -> String {
        let parts = Self.calendar.dateComponents([.hour, .minute], from: date)
        let (hour, minute) = (parts.hour!, parts.minute!)
        let clock = "\(hour % 12 == 0 ? 12 : hour % 12):\(minute < 10 ? "0" : "")\(minute)"
        guard tongue == .hindi else { return "\(clock) \(hour < 12 ? "am" : "pm")" }
        let part = hour < 4 || hour >= 20 ? "रात" : hour < 12 ? "सुबह" : hour < 16 ? "दोपहर" : "शाम"
        return "\(part) \(clock)"
    }

    private func date(_ date: Date, year: Bool) -> String {
        let parts = Self.calendar.dateComponents([.day, .month, .year], from: date)
        return "\(parts.day!) \(Self.months[tongue]![parts.month! - 1])" + (year ? " \(parts.year!)" : "")
    }

    /// "December", with its year once that could be more than one.
    public func month(_ month: Month, now: Month = Month(of: Date())) -> String {
        let name = String(Self.wholeMonths[tongue]![month.number - 1])
        let ago = (now.year - month.year) * 12 + now.number - month.number
        return (0..<12).contains(ago) ? name : "\(name) \(month.year)"
    }

    /// "14 December"
    public func day(_ day: Int, of month: Month) -> String {
        "\(day) \(Self.wholeMonths[tongue]![month.number - 1])"
    }

    public func day(_ date: Date, now: Date = Date()) -> String {
        let calendar = Self.calendar
        let ago = calendar.dateComponents(
            [.day], from: calendar.startOfDay(for: date), to: calendar.startOfDay(for: now)
        ).day!
        switch ago {
        case 0: return self("Today")
        case 1: return self("Yesterday")
        case 2..<7: return String(Self.days[tongue]![calendar.component(.weekday, from: date) - 1])
        default: return self.date(date, year: !calendar.isDate(date, equalTo: now, toGranularity: .year))
        }
    }

    /// For receipts, which are read later and by other people: a full date, never "Today".
    public func stamp(_ date: Date) -> String { "\(self.date(date, year: true)), \(time(date))" }

    /// A time still to come, rounded up so nobody comes back a moment too early.
    func later(_ date: Date, now: Date) -> String {
        let minute = Date(timeIntervalSince1970: (date.timeIntervalSince1970 / 60).rounded(.up) * 60)
        let isToday = Self.calendar.isDate(minute, inSameDayAs: now)
        return self(isToday ? "today at {time}" : "tomorrow at {time}", ["time": time(minute)])
    }
}
