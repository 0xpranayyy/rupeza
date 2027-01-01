import RupezaCore
import SwiftUI

/// The colours around words, wherever they are: on the plain page, or on the light.
struct Page: Equatable {
    var ground, surface, ink, muted, rule, positive, negative: Color

    static func paper(dark: Bool) -> Page {
        let ink = dark ? Color(hex: 0xF7F3EA) : Color(hex: 0x1B1611)
        return Page(
            ground: Color(hex: Spectrum.page(dark: dark)),
            surface: dark ? Color(hex: 0x1B1917) : Color(hex: 0xFFFFFF),
            ink: ink,
            muted: dark ? Color(hex: 0xB4ADA2) : Color(hex: 0x5F574D),
            rule: ink.opacity(dark ? 0.14 : 0.1),
            positive: dark ? Color(hex: 0x5FD890) : Color(hex: 0x0B7A45),
            negative: dark ? Color(hex: 0xFF7A66) : Color(hex: 0xC22A1C))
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

/// A screen with no light: a sheet, or a page that is only words.
private struct Plain: ViewModifier {
    @Environment(\.colorScheme) private var scheme

    func body(content: Content) -> some View {
        let page = Page.paper(dark: scheme == .dark)
        content
            .background { page.ground.ignoresSafeArea() }
            .environment(\.page, page)
            .foregroundStyle(page.ink)
            .tint(page.ink)
    }
}

extension View {
    func plain() -> some View { modifier(Plain()) }

    /// Lets a list slip away under the light above it instead of being cut off.
    func fadingAtTop() -> some View {
        mask {
            VStack(spacing: 0) {
                LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom).frame(height: 18)
                Color.black
            }
            .ignoresSafeArea(edges: .bottom)
        }
    }
}
