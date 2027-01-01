import Observation
import RupezaCore
import SwiftUI

/// The one light behind a payment, from scanning to the receipt. Screens tell it where to go; it never jumps.
@MainActor @Observable
final class Sea {
    private(set) var tide = Tide()
    /// Drawn at full speed only while something moves. At rest it breathes a few times a second, to spare the battery.
    private(set) var isLively = false
    @ObservationIgnored private let start = Date.now
    @ObservationIgnored private var calming: Task<Void, Never>?

    func time(_ date: Date = .now) -> Double { max(0, date.timeIntervalSince(start)) }

    func turn(to light: Light) { change { $0.turn(to: light, at: $1) } }
    func carry(_ light: Light, and other: Light) { change { $0.carry(light, and: other, at: $1) } }
    func wait(toward light: Light, height: Double = Tide.waiting) {
        change { $0.wait(toward: light, height: height, at: $1) }
    }
    func pull(_ share: Double) { change { tide, _ in tide.pull(share) } }
    func letGo() { change { $0.letGo(at: $1) } }

    private func change(_ move: (inout Tide, Double) -> Void) {
        move(&tide, time())
        if !isLively { isLively = true }
        calming?.cancel()
        calming = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(2.5))
                guard let self, !Task.isCancelled else { return }
                // Let go of long ago counts as still.
                if !tide.isMoving(at: time()) {
                    isLively = false
                    return
                }
            }
        }
    }
}

private struct SeaView: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.scenePhase) private var phase
    let sea: Sea

    var body: some View {
        GeometryReader { box in
            if still {
                let light = sea.tide.destination
                paint(Tide.Frame(from: light, to: light, progress: 1), at: 0, hour: Sky.hour(of: .now), in: box.size)
                    .id("\(light)")
                    .transition(.opacity)
                    .animation(.easeOut(duration: 0.2), value: light)
            } else {
                TimelineView(.animation(minimumInterval: sea.isLively ? nil : 1 / 15, paused: phase != .active)) {
                    timeline in
                    let time = sea.time(timeline.date)
                    paint(sea.tide.frame(at: time), at: time, hour: Sky.hour(of: timeline.date), in: box.size)
                }
            }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }

    private func paint(_ frame: Tide.Frame, at time: Double, hour: Double, in size: CGSize) -> some View {
        let isDark = scheme == .dark
        let page = Spectrum.page(dark: isDark)
        let colors =
            Spectrum.of(frame.from.mood, dark: isDark, hour: hour).values
            + Spectrum.of(frame.to.mood, dark: isDark, hour: hour).values
            + [16, 8, 0].map { Float((page >> UInt32($0)) & 0xFF) / 255 }
        return Rectangle().fill(Color(hex: page)).colorEffect(
            ShaderLibrary.tide(
                .float2(size), .float(time), .float(frame.progress), .float2(frame.from.level, frame.to.level),
                .float2(frame.from.strength, frame.to.strength), .floatArray(colors)))
    }
}

extension Page {
    /// Around the light, where it has faded into the page.
    static func tide(dark: Bool) -> Page {
        var page = paper(dark: dark)
        page.ground = Color(hex: Spectrum.page(dark: dark))
        page.ink = dark ? Color(hex: 0xF7F3EA) : Color(hex: 0x1B1611)
        page.muted = dark ? Color(hex: 0xB4ADA2) : Color(hex: 0x5F574D)
        page.rule = page.ink.opacity(dark ? 0.14 : 0.1)
        return page
    }

    /// In the bar at the top of the light.
    static func bar(dark: Bool) -> Page {
        var page = tide(dark: dark)
        page.ink = Color(hex: Spectrum.barInk(dark: dark))
        page.muted = page.ink
        return page
    }

    /// On the pale heart of it. The same by day and by night.
    static let heart: Page = {
        var page = paper(dark: false)
        let ink = Color(hex: Spectrum.ink)
        page.ink = ink
        page.muted = ink
        page.verified = ink
        page.positive = ink
        page.negative = Color(hex: 0x8F1509)
        return page
    }()
}

private struct Afloat: ViewModifier {
    @Environment(\.colorScheme) private var scheme
    let sea: Sea

    func body(content: Content) -> some View {
        let page = Page.tide(dark: scheme == .dark)
        content
            .background { SeaView(sea: sea) }
            .environment(sea)
            .environment(\.page, page)
            .foregroundStyle(page.ink)
            .tint(page.ink)
    }
}

private struct Inked: ViewModifier {
    let page: Page
    func body(content: Content) -> some View { content.environment(\.page, page).foregroundStyle(page.ink) }
}

extension View {
    func afloat(on sea: Sea) -> some View { modifier(Afloat(sea: sea)) }
    func inked(_ page: Page) -> some View { modifier(Inked(page: page)) }
}

/// A screen with something to read in the heart of the light, and the rest under it. The heart stays put: only what
/// is under it may scroll, so its words never leave the light they are written for.
struct Lit<Bar: View, Heart: View, Rest: View>: View {
    @Environment(\.colorScheme) private var scheme
    let light: Light
    /// Off while the light is out: words are then in the page's own ink.
    var isLit = true
    /// The room and whether it is a small phone.
    @ViewBuilder var bar: Bar
    @ViewBuilder var heart: Heart
    @ViewBuilder var rest: (_ isShort: Bool) -> Rest

    var body: some View {
        GeometryReader { box in
            // The keyboard takes from one and gives to the other, so the heart doesn't move when it opens.
            let whole = box.size.height + box.safeAreaInsets.top + box.safeAreaInsets.bottom
            let middle = whole * light.heart - box.safeAreaInsets.top
            VStack(spacing: 0) {
                bar.inked(isLit ? .bar(dark: scheme == .dark) : .tide(dark: scheme == .dark))
                heart
                    .inked(isLit ? .heart : .tide(dark: scheme == .dark))
                    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                    .padding(.horizontal, 24)
                    .frame(maxWidth: .infinity)
                    .frame(height: max(150, 2 * (middle - TopBar.height)))
                rest(whole < 740).frame(maxHeight: .infinity)
            }
        }
    }
}
