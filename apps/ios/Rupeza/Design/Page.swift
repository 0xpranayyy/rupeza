import RupezaCore
import SwiftUI

/// The colours of whatever a screen is printed on: plain paper, or the note an amount belongs to.
struct Page: Equatable {
    var ground, surface, ink, muted, rule, positive, negative, verified: Color
    /// Printed on a note, so the engraving shows and one ink does everything.
    var isNote = false
    /// Light words on a dark ground, whatever the phone is set to.
    var hasLightInk: Bool

    static func paper(dark: Bool) -> Page {
        dark
            ? Page(
                ground: Color(hex: 0x101110), surface: Color(hex: 0x1B1D1B), ink: Color(hex: 0xF6F4EC),
                muted: Color(hex: 0xA6A89F), rule: Color(hex: 0x2A2D2A), positive: Color(hex: 0x5FD890),
                negative: Color(hex: 0xFF7A66), verified: Color(hex: 0x8EC5FF), hasLightInk: true)
            : Page(
                ground: Color(hex: 0xF4F2EC), surface: Color(hex: 0xFFFFFF), ink: Color(hex: 0x191A17),
                muted: Color(hex: 0x64655D), rule: Color(hex: 0xE8E5DC), positive: Color(hex: 0x0B7A45),
                negative: Color(hex: 0xC22A1C), verified: Color(hex: 0x1D63C9), hasLightInk: false)
    }

    /// Green and red would be lost on a colour, so a result there is told by words, an icon and the engraving.
    static func on(_ note: Note?, dark: Bool) -> Page {
        guard let note else { return paper(dark: dark) }
        let ground = dark ? note.deep : note.tone
        let ink = dark ? note.glow : note.ink
        let lightInk = dark || note.hasLightInk
        let color = Color(hex: ink)
        return Page(
            ground: Color(hex: ground),
            // Away from the ink, so words on it are easier to read than on the page, never harder.
            surface: Color(hex: mix(ground, lightInk ? 0x000000 : 0xFFFFFF, 0.22)),
            ink: color, muted: color, rule: Color(hex: mix(ground, ink, 0.32)), positive: color, negative: color,
            verified: color, isNote: true, hasLightInk: lightInk)
    }

    private static func mix(_ from: UInt32, _ to: UInt32, _ share: Double) -> UInt32 {
        [16, 8, 0].reduce(0) { mixed, shift in
            let (a, b) = (Double((from >> shift) & 0xFF), Double((to >> shift) & 0xFF))
            return mixed | UInt32((a + (b - a) * share).rounded()) << shift
        }
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(
            .sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255)
    }
}

private struct PageKey: EnvironmentKey { static let defaultValue = Page.paper(dark: false) }
private struct WordsKey: EnvironmentKey { static let defaultValue = Phrasebook(.english) }

extension EnvironmentValues {
    var page: Page {
        get { self[PageKey.self] }
        set { self[PageKey.self] = newValue }
    }
    /// Every word on screen: `t("Pay")`.
    var words: Phrasebook {
        get { self[WordsKey.self] }
        set { self[WordsKey.self] = newValue }
    }
}

enum Metrics {
    static let gutter: CGFloat = 20
    static let control: CGFloat = 20
    static let tile: CGFloat = 12
    static let group: CGFloat = 26
}

/// One set of movements, so everything in the app settles the same way.
extension Animation {
    static let settle = Animation.spring(response: 0.42, dampingFraction: 0.86)
    static let bloom = Animation.spring(response: 0.55, dampingFraction: 0.62)
}

/// Prints a screen on the note its amount belongs to. The colour turns over smoothly as the amount changes.
private struct Printed: ViewModifier {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var still
    let amount: Paise

    func body(content: Content) -> some View {
        let note = Note.on(amount)
        let page = Page.on(note, dark: scheme == .dark)
        content
            .background { Ground() }
            .environment(\.page, page)
            .foregroundStyle(page.ink)
            .tint(page.ink)
            .animation(still ? nil : .easeOut(duration: 0.24), value: note)
    }
}

/// What a screen is printed on.
private struct Ground: View {
    @Environment(\.page) private var page

    var body: some View {
        page.ground
            .overlay {
                Image(.waves)
                    .resizable()
                    .scaledToFill()
                    .foregroundStyle(page.ink)
                    .opacity(page.isNote ? 0.17 : 0)
            }
            .clipped()
            .ignoresSafeArea()
            .accessibilityHidden(true)
    }
}

extension View {
    func printed(on amount: Paise = .zero) -> some View { modifier(Printed(amount: amount)) }
}
