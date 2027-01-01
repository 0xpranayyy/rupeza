import RupezaCore
import SwiftUI

/// Gives under the finger.
struct Pressable: ButtonStyle {
    var give: CGFloat = 0.97
    @Environment(\.accessibilityReduceMotion) private var still

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .contentShape(Rectangle())
            .scaleEffect(configuration.isPressed && !still ? give : 1)
            .opacity(configuration.isPressed ? 0.8 : 1)
            .animation(.spring(response: 0.25, dampingFraction: 0.7), value: configuration.isPressed)
    }
}

/// The main action of a screen. While it works, it becomes its own progress bar.
struct MainButton: View {
    enum Kind { case filled, quiet }

    @Environment(\.page) private var page
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.accessibilityReduceMotion) private var still
    let title: String
    var icon: String?
    var kind = Kind.filled
    var isWorking = false
    let action: () -> Void

    var body: some View {
        Button {
            guard !isWorking else { return }
            Feedback.press()
            action()
        } label: {
            HStack(spacing: 10) {
                if let icon { Image(systemName: icon).fontWeight(.medium) }
                Text(title).multilineTextAlignment(.center)
            }
            .face(.strong)
            .foregroundStyle(kind == .filled ? page.ground : page.ink)
            .opacity(isWorking ? 0.55 : 1)
            .padding(.horizontal, 16)
            .frame(maxWidth: .infinity, minHeight: kind == .filled ? 60 : 50)
            .background {
                if kind == .filled {
                    shape.fill(page.ink).overlay { if isWorking { Sweep().clipShape(shape) } }
                }
            }
        }
        .buttonStyle(Pressable())
        .opacity(isEnabled ? 1 : 0.34)
        .animation(still ? nil : .settle, value: isWorking)
        .accessibilityAddTraits(isWorking ? .updatesFrequently : [])
    }

    private var shape: some Shape { RoundedRectangle(cornerRadius: Metrics.control, style: .continuous) }
}

/// Work with no known length: a band that keeps crossing.
private struct Sweep: View {
    @Environment(\.page) private var page
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        GeometryReader { box in
            TimelineView(.animation(paused: still)) { timeline in
                let share = timeline.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1.3) / 1.3
                page.ground.opacity(0.22)
                    .frame(width: box.size.width * 0.4)
                    .offset(x: still ? 0 : box.size.width * (share * 1.4 - 0.4))
            }
        }
    }
}

/// Money moves only when it is moved: a tap never pays. With VoiceOver, Switch Control or reduced motion it is a
/// plain button that does the same thing.
struct SlideToApprove: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.accessibilityVoiceOverEnabled) private var hasVoiceOver
    @Environment(\.accessibilitySwitchControlEnabled) private var hasSwitchControl
    let label: String
    let onApprove: () -> Void
    @State private var offset: CGFloat = 0
    @State private var step = 0
    @State private var isDone = false

    private let knob: CGFloat = 56
    private let inset: CGFloat = 4
    private static let armed = 0.86
    private static let steps = 5

    var body: some View {
        if still || hasVoiceOver || hasSwitchControl {
            MainButton(title: label, action: approve)
        } else {
            track
        }
    }

    private func approve() {
        guard !isDone else { return }
        isDone = true
        Feedback.sent()
        onApprove()
    }

    private var track: some View {
        GeometryReader { box in
            let end = max(box.size.width - knob - inset * 2, 1)
            ZStack(alignment: .leading) {
                shape.fill(page.ground).overlay { shape.strokeBorder(page.rule) }
                Text(t("Slide to approve"))
                    .face(.strong)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .frame(maxWidth: .infinity)
                    .padding(.leading, knob + inset)
                    .padding(.trailing, 12)
                    .opacity(1 - Double(offset / (end * 0.5)))
                shape.fill(page.ink).frame(width: offset + knob + inset * 2)
                Image(systemName: "arrow.right")
                    .font(.system(size: 22, weight: .semibold))
                    .foregroundStyle(page.ground)
                    .frame(width: knob, height: knob)
                    .offset(x: offset + inset)
            }
            .contentShape(shape)
            .gesture(slide(to: end))
        }
        .frame(height: knob + inset * 2)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityAddTraits(.isButton)
        .accessibilityAction(.default, approve)
    }

    private func slide(to end: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 4)
            .onChanged { drag in
                guard !isDone else { return }
                offset = min(max(drag.translation.width, 0), end)
                // Four light detents on the way, then a firmer one where letting go approves.
                let share = Double(offset / end) / Self.armed
                let reached = min(Self.steps, Int(share * Double(Self.steps)))
                if reached > step { reached == Self.steps ? Feedback.armed() : Feedback.tick() }
                step = reached
            }
            .onEnded { _ in
                guard !isDone else { return }
                if step == Self.steps {
                    withAnimation(.easeOut(duration: 0.09)) { offset = end }
                    approve()
                } else {
                    step = 0
                    withAnimation(.settle) { offset = 0 }
                }
            }
    }

    private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: Metrics.control, style: .continuous) }
}

struct Keypad: View {
    @Environment(\.words) private var t
    var height: CGFloat = 62
    /// Codes have no decimal point.
    var hasPoint = true
    let onKey: (Key) -> Void
    let onClear: () -> Void

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 3), spacing: 0) {
            ForEach(Key.all, id: \.self) { key in
                if key == .point, !hasPoint {
                    Color.clear.frame(height: height)
                } else {
                    button(key)
                }
            }
        }
        // Left to right in every language, like every keypad people know.
        .environment(\.layoutDirection, .leftToRight)
    }

    private func button(_ key: Key) -> some View {
        Button {
            Feedback.key()
            onKey(key)
        } label: {
            Group {
                switch key {
                case .digit(let digit): Text("\(digit)")
                case .point: Text(".")
                case .delete: Image(systemName: "delete.left").font(.system(size: 23))
                }
            }
            .font(.custom("RupezaNumerals", fixedSize: 29))
            .frame(maxWidth: .infinity)
            .frame(height: height)
        }
        .buttonStyle(Pressable(give: 0.8))
        .accessibilityLabel(name(of: key))
        .simultaneousGesture(
            LongPressGesture(minimumDuration: 0.45).onEnded { _ in if key == .delete { onClear() } })
    }

    private func name(of key: Key) -> String {
        switch key {
        case .digit(let digit): "\(digit)"
        case .point: t("Decimal point")
        case .delete: t("Delete")
        }
    }
}

/// A payment or a person, as a small note in the colour of its amount.
struct Chip: View {
    @Environment(\.colorScheme) private var scheme
    let payee: Payee
    let amount: Paise?

    var body: some View {
        let page = Page.on(amount.flatMap(Note.on), dark: scheme == .dark)
        Group {
            if let icon = Self.icons[payee.category ?? ""] {
                Image(systemName: icon).font(.system(size: 18, weight: .medium))
            } else {
                Text(String(payee.name.prefix(1))).font(.custom("AnekLatin-SemiBold", fixedSize: 20))
            }
        }
        .foregroundStyle(page.ink)
        .frame(width: 56, height: 40)
        .background(amount == nil ? page.rule : page.ground, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
        .accessibilityHidden(true)
    }

    private static let icons = [
        "Tea stall": "cup.and.saucer.fill", "Vegetables": "carrot.fill", "Bookshop": "book.fill",
        "Pharmacy": "cross.case.fill", "Cafe": "mug.fill", "Restaurant": "fork.knife", "Fuel": "fuelpump.fill",
        "Transport": "car.fill",
    ]
}

/// A row in a list: who or what, a detail under it, and something at the end.
struct Line<Leading: View, Trailing: View>: View {
    @Environment(\.page) private var page
    let title: String
    var detail: String?
    @ViewBuilder var leading: Leading
    @ViewBuilder var trailing: Trailing

    var body: some View {
        HStack(spacing: 14) {
            leading
            VStack(alignment: .leading, spacing: 1) {
                Text(title).face(.strong)
                if let detail { Text(detail).face(.small).foregroundStyle(page.muted) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            trailing
        }
        .multilineTextAlignment(.leading)
        .padding(.vertical, 11)
        .frame(minHeight: 60)
        .contentShape(Rectangle())
    }
}

extension Line where Leading == EmptyView {
    init(title: String, detail: String? = nil, @ViewBuilder trailing: () -> Trailing) {
        self.init(title: title, detail: detail, leading: { EmptyView() }, trailing: trailing)
    }
}

/// Something that isn't there, or didn't load, and what to do about it.
struct Notice: View {
    @Environment(\.page) private var page
    let message: Message
    var action: (title: String, perform: () -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(message.title).face(.heading)
            Text(message.body).face(.body).foregroundStyle(page.muted)
            if let action { MainButton(title: action.title, action: action.perform).padding(.top, 14) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 24)
        .accessibilityElement(children: .contain)
    }
}

/// Always in sight, so a made-up payment can never be taken for a real one.
struct TestMode: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t

    var body: some View {
        Text(t("Test mode"))
            .face(.small)
            .foregroundStyle(page.muted)
            .fixedSize()
            .accessibilityLabel(t("Test mode. No real money moves."))
    }
}

/// The top of every screen: a way out, and the test notice.
struct TopBar: View {
    enum Exit { case back, close }

    @Environment(\.words) private var t
    var title: String?
    var exit: Exit?
    var onExit: () -> Void = {}

    var body: some View {
        HStack(spacing: 8) {
            if let exit {
                Button(action: onExit) {
                    Image(systemName: exit == .back ? "arrow.left" : "xmark")
                        .font(.system(size: 20, weight: .medium))
                        .frame(width: 44, height: 44, alignment: .leading)
                }
                .buttonStyle(Pressable(give: 0.85))
                .accessibilityLabel(exit == .back ? t("Back") : t("Close"))
            }
            if let title { Text(title).face(.heading).accessibilityAddTraits(.isHeader) }
            Spacer(minLength: 0)
            TestMode()
        }
        .frame(minHeight: 48)
        .padding(.horizontal, Metrics.gutter)
    }
}
