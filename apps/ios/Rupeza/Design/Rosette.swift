import RupezaCore
import SwiftUI

/// The thread through the app. The same engraved rosette is there from the first screen to the last: it turns a
/// notch for each thing you do, turns on its own while money is on its way, holds still while the bank is asked,
/// and opens only when the money has arrived.
struct Rosette: View {
    enum Mood: Equatable { case resting, sending, waiting, open, faded }

    /// The clear middle, as a share of the whole.
    static let clear: CGFloat = 0.44
    /// Degrees from one petal to the next. Every petal is alike, so any of them can be the top.
    static let petal = 36.0

    @Environment(\.page) private var page
    @Environment(\.accessibilityReduceMotion) private var still
    let mood: Mood
    /// How many notches it has been turned by hand.
    var notches = 0
    @State private var angle = 0.0
    @State private var setOff: Date?

    var body: some View {
        ZStack {
            Image(.rosetteOuter)
                .resizable()
                .foregroundStyle(page.ink)
                .scaleEffect(mood == .open ? 1 : 0.72)
                .opacity(mood == .open ? 1 : 0)
            TimelineView(.animation(paused: setOff == nil)) { timeline in
                Image(.rosetteInner)
                    .resizable()
                    .foregroundStyle(mood == .faded ? page.muted : page.ink)
                    .rotationEffect(.degrees(angle + drift(at: timeline.date)))
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .opacity(mood == .faded ? 0.3 : 0.6)
        .animation(still ? nil : .bloom, value: mood)
        .onChange(of: notches) { before, after in
            guard !still, setOff == nil else { return }
            withAnimation(.spring(response: 0.5, dampingFraction: 0.58)) {
                angle += Double(after - before) * Self.petal / 2
            }
        }
        .onChange(of: mood, initial: true) { _, mood in
            guard !still else { return }
            if mood == .sending {
                setOff = .now
            } else if setOff != nil {
                // Slows to a stop at the next petal, from exactly where it is.
                angle += drift(at: .now)
                setOff = nil
                withAnimation(.easeOut(duration: 0.55)) {
                    angle = ((angle + 9) / Self.petal).rounded(.up) * Self.petal
                }
            }
        }
        .accessibilityHidden(true)
    }

    private func drift(at date: Date) -> Double {
        // Eases in over the first moments, so it never jerks into motion.
        guard let setOff else { return 0 }
        let time = max(0, date.timeIntervalSince(setOff))
        return time < 0.5 ? 70 * time * time : 70 * (time - 0.25)
    }
}

/// An R whose top stroke runs on past it, the way letters share a headline in Hindi.
struct Mark: Shape {
    func path(in box: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: 20, y: 24))
        path.addLine(to: CGPoint(x: 94, y: 24))
        path.move(to: CGPoint(x: 26, y: 24))
        path.addLine(to: CGPoint(x: 26, y: 86))
        path.move(to: CGPoint(x: 26, y: 31))
        path.addLine(to: CGPoint(x: 47, y: 31))
        path.addArc(
            center: CGPoint(x: 47, y: 45.5), radius: 14.5, startAngle: .degrees(-90), endAngle: .degrees(90),
            clockwise: false)
        path.addLine(to: CGPoint(x: 26, y: 60))
        path.move(to: CGPoint(x: 48, y: 60))
        path.addLine(to: CGPoint(x: 67, y: 86))
        let scale = min(box.width, box.height) / 100
        return path.strokedPath(StrokeStyle(lineWidth: 12)).applying(CGAffineTransform(scaleX: scale, y: scale))
    }
}
