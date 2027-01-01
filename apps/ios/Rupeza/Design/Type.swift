import RupezaCore
import SwiftUI

/// The sizes of words. Medium by default, semibold at most, and all of them grow with the phone's text size.
enum Face {
    case hero, title, heading, strong, body, small

    private var size: CGFloat {
        switch self {
        case .hero: 46
        case .title: 32
        case .heading: 23
        case .strong, .body: 17
        case .small: 14.5
        }
    }

    private var style: Font.TextStyle {
        switch self {
        case .hero, .title: .largeTitle
        case .heading: .title2
        case .strong, .body: .body
        case .small: .subheadline
        }
    }

    var tracking: CGFloat {
        switch self {
        case .hero: -1.8
        case .title: -1
        case .heading: -0.4
        default: 0
        }
    }

    func font(_ tongue: Tongue) -> Font {
        let weight = self == .body || self == .small ? "Medium" : "SemiBold"
        let family = tongue == .hindi ? "AnekDevanagari" : "HostGrotesk"
        return .custom("\(family)-\(weight)", size: size, relativeTo: style)
    }
}

private struct Faced: ViewModifier {
    @Environment(\.words) private var words
    let face: Face

    func body(content: Content) -> some View {
        // Hindi is never letterspaced: its letters are joined along the top.
        content.font(face.font(words.tongue)).tracking(words.tongue == .hindi ? 0 : face.tracking)
    }
}

extension View {
    func face(_ face: Face) -> some View { modifier(Faced(face: face)) }
}

/// An amount as large as it can be. It shrinks to fit and is never cut off, and its digits roll when it changes.
struct AmountText: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.words) private var words
    let amount: Paise
    /// What the keypad holds, when it is still being typed: "₹12."
    var typed: String?
    let size: CGFloat

    var body: some View {
        Text(typed ?? amount.formatted)
            .font(.custom("HostGrotesk-Medium", fixedSize: size))
            .tracking(-size * 0.045)
            .lineLimit(1)
            .minimumScaleFactor(0.15)
            .contentTransition(still ? .identity : .numericText(value: Double(amount.value)))
            .accessibilityLabel(amount.spoken(words.tongue))
    }
}
