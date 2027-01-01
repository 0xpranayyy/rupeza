import Foundation

/// The brand's own colour follows the sun: soft at dawn, marigold by day, deep at dusk and plum at night. Only the
/// everyday light does this. What a payment's answer looks like never depends on the time.
public enum Sky: CaseIterable, Sendable {
    case dawn, day, dusk, night

    /// The hour each begins. Night runs on past midnight until dawn.
    var start: Double {
        switch self {
        case .dawn: 6
        case .day: 10
        case .dusk: 17
        case .night: 21
        }
    }

    /// One fades into the next over an hour, half of it on each side, so nobody sees it change.
    private static let fade = 1.0

    /// By the phone's own clock, which needs no location. From 0 up to 24.
    public static func hour(of date: Date, in zone: TimeZone = .current) -> Double {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        let parts = calendar.dateComponents([.hour, .minute, .second], from: date)
        return Double(parts.hour!) + Double(parts.minute!) / 60 + Double(parts.second!) / 3600
    }

    /// The everyday light at an hour.
    static func spectrum(at hour: Double, dark: Bool) -> Spectrum {
        for (index, sky) in allCases.enumerated() {
            let share = (hour - sky.start) / fade + 0.5
            if (0..<1).contains(share) {
                let before = allCases[(index + allCases.count - 1) % allCases.count]
                return before.spectrum(dark: dark).mixed(with: sky.spectrum(dark: dark), by: share)
            }
        }
        return (allCases.last { $0.start <= hour } ?? .night).spectrum(dark: dark)
    }

    private func spectrum(dark: Bool) -> Spectrum {
        switch self {
        case .dawn:
            Spectrum(
                cap: dark ? 0x3D1424 : 0xFFEDE4, band: dark ? 0xB8475F : 0xFFC4B0, side: 0xF7708A, body: 0xFF825C,
                heart: 0xFFF6EA, glow: 0xFFD3A3)
        case .day:
            Spectrum(
                cap: dark ? 0x3A0D05 : 0xFFE9B8, band: dark ? 0xC9381A : 0xFFC04A, side: 0xE8502A, body: 0xFF8B2B,
                heart: 0xFFF3D2, glow: 0xFFC93A)
        case .dusk:
            Spectrum(
                cap: dark ? 0x3A0718 : 0xFFE0D2, band: dark ? 0xB81C48 : 0xFFA488, side: 0xE84A7A, body: 0xFF6A4C,
                heart: 0xFFF0E0, glow: 0xFFA95A)
        case .night:
            Spectrum(
                cap: dark ? 0x1B0A26 : 0xF6E4F3, band: dark ? 0x5E2170 : 0xE0ACD4, side: 0xBC62B4, body: 0xE2558C,
                heart: 0xFFEEF2, glow: 0xFF9FA4)
        }
    }
}

extension Spectrum {
    func mixed(with other: Spectrum, by share: Double) -> Spectrum {
        func mix(_ part: KeyPath<Spectrum, UInt32>) -> UInt32 {
            let (from, to) = (self[keyPath: part], other[keyPath: part])
            return [UInt32(16), 8, 0].reduce(0) { color, shift in
                let (a, b) = (Double((from >> shift) & 0xFF), Double((to >> shift) & 0xFF))
                return color | UInt32((a + (b - a) * share).rounded()) << shift
            }
        }
        return Spectrum(
            cap: mix(\.cap), band: mix(\.band), side: mix(\.side), body: mix(\.body), heart: mix(\.heart),
            glow: mix(\.glow))
    }
}
