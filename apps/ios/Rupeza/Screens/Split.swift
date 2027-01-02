import RupezaCore
import SwiftUI

/// Sharing a bill: who was there, a message to send them, and then who has paid you back.
struct SplitScreen: View {
    private enum Step: Equatable { case shares, ask, progress }

    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.colorScheme) private var scheme
    @State private var split: Split
    @State private var step: Step?

    init(split: Split) { _split = State(initialValue: split) }

    private var saved: Split? { session.splits.first { $0.id == split.id } }

    var body: some View {
        let page = Page.paper(dark: scheme == .dark)
        ZStack {
            switch step ?? (saved == nil ? .shares : .progress) {
            case .shares:
                Shares(split: $split, onClose: { if saved == nil { dismiss() } else { step = .progress } }) {
                    step = .ask
                }
                .transition(.swap(still))
            case .ask:
                Ask(split: split, onBack: { step = .shares }, onDone: { step = .progress }).transition(.swap(still))
            case .progress:
                Progress(
                    split: saved ?? split, onClose: { dismiss() },
                    onChange: {
                        split = saved ?? split
                        step = .shares
                    }
                )
                .transition(.swap(still))
            }
        }
        .animation(still ? .easeOut(duration: 0.15) : .settle, value: step)
        .background { page.ground.ignoresSafeArea() }
        .environment(\.page, page)
        .foregroundStyle(page.ink)
        .tint(page.ink)
    }
}

/// Said the same way wherever the phone couldn't save.
private func unsaved(_ t: Phrasebook) -> Message {
    Message(title: t("Your phone couldn’t save that"), body: t("Free up some space, then try again."))
}

private struct Heading: View {
    @Environment(\.page) private var page
    let title: String
    let detail: String

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).face(.title).lineLimit(2).minimumScaleFactor(0.6).accessibilityAddTraits(.isHeader)
            Text(detail).face(.small).foregroundStyle(page.muted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Metrics.gutter)
        .padding(.top, 2)
        .padding(.bottom, 14)
    }
}

/// Bands can't be dragged by everyone, and with many people or very large words they get too thin to read.
private struct PrefersList: DynamicProperty {
    @Environment(\.dynamicTypeSize) private var size
    @Environment(\.accessibilityVoiceOverEnabled) private var isSpoken
    @Environment(\.accessibilitySwitchControlEnabled) private var isSwitched

    func callAsFunction(_ count: Int) -> Bool {
        count > Split.mostBands || size >= .accessibility1 || isSpoken || isSwitched
    }
}

/// One person's share, lit by where it stands.
private struct Band: View {
    let name: String
    var detail: (icon: String?, text: String)?
    let amount: Paise
    let mood: Light.Mood?
    let height: CGFloat

    var body: some View {
        let colors = Spectrum.wash(mood, hour: Sky.hour(of: .now)).map { Color(hex: $0) }
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 0) {
                Text(name).face(.strong).lineLimit(1)
                if let detail, height >= 56 {
                    HStack(spacing: 5) {
                        if let icon = detail.icon { Image(systemName: icon) }
                        Text(detail.text).lineLimit(1)
                    }
                    .face(.small)
                }
            }
            .minimumScaleFactor(0.7)
            Spacer(minLength: 0)
            AmountText(amount: amount, size: min(54, max(24, height * 0.36))).layoutPriority(1)
        }
        .foregroundStyle(Color(hex: Spectrum.ink))
        .padding(.horizontal, 24)
        .frame(maxWidth: .infinity)
        .frame(height: height)
        .background {
            EllipticalGradient(
                stops: [
                    .init(color: colors[0], location: 0.3), .init(color: colors[1], location: 0.6),
                    .init(color: colors[2], location: 0.95),
                ], center: .center, startRadiusFraction: 0, endRadiusFraction: 0.75)
        }
        .clipped()
        .contentShape(Rectangle())
    }
}

// MARK: Who pays what

private struct Shares: View {
    @Environment(Session.self) private var session
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    @Binding var split: Split
    let onClose: () -> Void
    let onAsk: () -> Void

    var prefersList = PrefersList()
    /// The split as it was when the finger came down. Everything is worked out from there, so nothing drifts.
    @State private var origin: Split?
    @State private var typing: Split.Part?
    @State private var typed = ""
    @State private var isNaming = false
    @State private var name = ""
    @State private var problem: Message?

    var body: some View {
        let isList = prefersList(split.parts.count)
        VStack(spacing: 0) {
            TopBar(title: t("Split"), exit: .close, onExit: onClose)
            Heading(
                title: t.bill(split),
                detail: split.others.isEmpty
                    ? t("Who was with you?")
                    : isList ? t("Tap an amount to type it") : t("Drag an edge to change who pays what"))
            if isList { list } else { bands }
            people
            if let problem { Trouble(message: problem).padding(.bottom, 8) }
            footer
        }
        .alert(
            t("How much does {name} pay?", ["name": typing?.name ?? ""]),
            isPresented: Binding(get: { typing != nil }, set: { if !$0 { typing = nil } })
        ) {
            TextField("₹", text: $typed).keyboardType(.decimalPad)
            Button(t("Cancel"), role: .cancel) {}
            Button(t("Save")) { [typing] in if let typing { set(typing) } }
        } message: {
            Text(t("The rest comes out of your share."))
        }
        .alert(t("Add someone"), isPresented: $isNaming) {
            TextField(t("Their name"), text: $name)
            Button(t("Cancel"), role: .cancel) {}
            Button(t("Add")) { change { $0.add(name: name) } }
        }
    }

    private var bands: some View {
        GeometryReader { box in
            let gaps = CGFloat(split.parts.count - 1) * 2
            let room = max(0, box.size.height - gaps)
            let heights = Split.heights(of: split.parts.map(\.amount), in: Double(room), least: 46)
            VStack(spacing: 2) {
                ForEach(Array(split.parts.enumerated()), id: \.element.id) { index, part in
                    Band(
                        name: part.isYou ? t("You") : part.name, detail: detail(part), amount: part.amount,
                        mood: part.isYou ? nil : .day, height: CGFloat(heights[index])
                    )
                    .onTapGesture { if !part.isYou { type(part) } }
                    .overlay(alignment: .bottom) {
                        if index < split.parts.count - 1 { grip(index, room: room) }
                    }
                    .zIndex(Double(split.parts.count - index))
                }
            }
        }
        .frame(maxHeight: .infinity)
    }

    /// The edge itself is thin. What can be held reaches well to either side of it.
    private func grip(_ edge: Int, room: CGFloat) -> some View {
        Capsule()
            .fill(Color(hex: Spectrum.ink).opacity(origin == nil ? 0.45 : 0.8))
            .frame(width: 38, height: 4)
            .padding(.bottom, 5)
            .frame(maxWidth: .infinity)
            .frame(height: 36, alignment: .center)
            .contentShape(Rectangle())
            .offset(y: 14)
            .gesture(
                // Measured on the screen, because the band under the finger moves as it is dragged.
                DragGesture(minimumDistance: 3, coordinateSpace: .global)
                    .onChanged { drag in
                        let start = origin ?? split
                        if origin == nil { origin = split }
                        guard room > 0 else { return }
                        var moved = start
                        moved.slide(
                            edge: edge,
                            by: Paise(Int(Double(start.total.value) * Double(drag.translation.height / room))))
                        guard moved != split else { return }
                        Feedback.tick()
                        problem = nil
                        split = moved
                    }
                    .onEnded { _ in origin = nil })
    }

    private var list: some View {
        ScrollView {
            VStack(spacing: 0) {
                ForEach(split.parts) { part in
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 12) {
                            title(part)
                            Spacer(minLength: 8)
                            stepper(part)
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            title(part)
                            stepper(part)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(.vertical, 8)
                    .frame(minHeight: 60)
                }
            }
            .padding(.horizontal, Metrics.gutter)
        }
        .frame(maxHeight: .infinity)
    }

    private func title(_ part: Split.Part) -> some View {
        Text(part.isYou ? t("Your share") : part.name).face(.strong).lineLimit(2)
    }

    @ViewBuilder private func stepper(_ part: Split.Part) -> some View {
        if part.isYou {
            amount(part)
        } else {
            HStack(spacing: 4) {
                step("minus", t("Less for {name}", ["name": part.name])) { $0.nudge(part.id, up: false) }
                Button {
                    type(part)
                } label: {
                    amount(part).frame(minWidth: 72, minHeight: 44)
                }
                step("plus", t("More for {name}", ["name": part.name])) { $0.nudge(part.id, up: true) }
            }
        }
    }

    private func amount(_ part: Split.Part) -> some View {
        Text(part.amount.formatted)
            .font(.custom("HostGrotesk-SemiBold", size: 18, relativeTo: .body))
            .fixedSize()
            .accessibilityLabel(part.amount.spoken(t.tongue))
    }

    private func step(_ icon: String, _ label: String, _ move: @escaping (inout Split) -> Void) -> some View {
        Button {
            change(move)
        } label: {
            Image(systemName: icon).font(.system(size: 18, weight: .medium)).frame(width: 44, height: 44)
        }
        .buttonStyle(Pressable(give: 0.85))
        .accessibilityLabel(label)
    }

    // MARK: Who

    private var people: some View {
        let known = session.peopleByLastPaid.filter { !$0.isShop && $0.name != split.title }
        let named = split.others.filter { $0.upiID == nil }
        return ScrollView(.horizontal) {
            HStack(alignment: .top, spacing: 10) {
                if split.hasRoom {
                    Person(name: t("New"), icon: "plus", isIn: false) {
                        name = ""
                        isNaming = true
                    }
                    .accessibilityLabel(t("Add someone"))
                }
                ForEach(named) { part in
                    Person(name: part.name, icon: "checkmark", isIn: true) { change { $0.remove(part.id) } }
                }
                ForEach(known) { payee in
                    let isIn = split.others.contains { $0.id == payee.id }
                    Person(name: payee.name, icon: isIn ? "checkmark" : nil, isIn: isIn) {
                        change { if isIn { $0.remove(payee.id) } else { $0.add(payee) } }
                    }
                    .disabled(!isIn && !split.hasRoom)
                }
            }
            .padding(.horizontal, Metrics.gutter)
        }
        .scrollIndicators(.hidden)
        .padding(.vertical, 14)
    }

    private var footer: some View {
        VStack(spacing: 2) {
            MainButton(title: request) {
                do {
                    try session.save(split)
                    onAsk()
                } catch {
                    problem = unsaved(t)
                    Feedback.refuse()
                }
            }
            .disabled(split.others.isEmpty)
            // Keeps its place, so nothing above it moves while shares change.
            MainButton(title: t("Share equally"), kind: .quiet) { change { $0.shareEqually() } }
                .opacity(split.isEqual ? 0 : 1)
                .disabled(split.isEqual)
                .accessibilityHidden(split.isEqual)
        }
        .padding(.horizontal, Metrics.gutter)
    }

    private var request: String {
        switch split.others.count {
        case 0: t("Add someone")
        case 1: t("Ask {name} for {amount}", ["name": split.others[0].name, "amount": split.asked.formatted])
        default:
            t("Ask {count} people for {amount}", ["count": "\(split.others.count)", "amount": split.asked.formatted])
        }
    }

    private func detail(_ part: Split.Part) -> (icon: String?, text: String)? {
        var equal = split
        equal.shareEqually()
        let fair = equal.parts.first { $0.id == part.id }?.amount ?? part.amount
        if part.amount > fair { return (nil, t("{amount} more", ["amount": (part.amount - fair).formatted])) }
        if part.amount < fair { return (nil, t("{amount} less", ["amount": (fair - part.amount).formatted])) }
        return part.isYou ? (nil, t("Your share")) : nil
    }

    // MARK: Changing

    private func change(_ move: (inout Split) -> Void) {
        var next = split
        move(&next)
        guard next != split else { return Feedback.refuse() }
        Feedback.tick()
        problem = nil
        withAnimation(still ? nil : .settle) { split = next }
    }

    private func type(_ part: Split.Part) {
        typed = part.amount.typed
        typing = part
    }

    private func set(_ part: Split.Part) {
        var next = split
        // Read strictly: a comma could mean thousands or a decimal, so it is asked for again, never guessed.
        if let amount = Paise(rupees: typed), next.set(part.id, to: amount) {
            problem = nil
            withAnimation(still ? nil : .settle) { split = next }
        } else {
            problem = Message(
                title: t("Check the amount"),
                body: t(
                    "{name} can pay from {least} to {most}. The rest is your share.",
                    [
                        "name": part.name, "least": Paise.leastPayment.formatted,
                        "most": split.most(for: part.id).formatted,
                    ]))
            Feedback.refuse()
        }
    }
}

/// Someone who can be added or taken out with a tap.
private struct Person: View {
    @Environment(\.page) private var page
    let name: String
    var icon: String?
    let isIn: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 5) {
                Group {
                    if let icon {
                        Image(systemName: icon).font(.system(size: 18, weight: .semibold))
                    } else {
                        Text(String(name.prefix(1))).font(.custom("HostGrotesk-SemiBold", fixedSize: 19))
                    }
                }
                .foregroundStyle(isIn ? page.ground : page.ink)
                .frame(width: 50, height: 50)
                .background(isIn ? page.ink : page.rule, in: Circle())
                Text(name.split(separator: " ").first.map(String.init) ?? name).face(.small).lineLimit(1)
            }
            .frame(minWidth: 62)
        }
        .buttonStyle(Pressable(give: 0.92))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(name)
        .accessibilityAddTraits(isIn ? [.isButton, .isSelected] : .isButton)
    }
}

// MARK: Asking

private struct Ask: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let split: Split
    let onBack: () -> Void
    let onDone: () -> Void

    var body: some View {
        let upiID = session.profile?.upiID ?? ""
        let message = t.ask(split.others, for: split, upiID: upiID)
        VStack(spacing: 0) {
            TopBar(title: t("Split"), exit: .back, onExit: onBack)
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Heading(
                        title: t("Send this message"),
                        detail: t("You choose the app and the chat. Rupeza doesn’t send it for you."))
                    VStack(alignment: .leading, spacing: 26) {
                        Text(message)
                            .face(.body)
                            .textSelection(.enabled)
                            .padding(18)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .overlay {
                                RoundedRectangle(cornerRadius: Metrics.control, style: .continuous)
                                    .strokeBorder(page.rule)
                            }
                        code(upiID)
                    }
                    .padding(.horizontal, Metrics.gutter)
                }
                .padding(.bottom, 16)
            }
            VStack(spacing: 2) {
                Send(message: message, title: t("Choose where to send it"))
                MainButton(title: t("Done"), kind: .quiet, action: onDone)
            }
            .padding(.horizontal, Metrics.gutter)
        }
    }

    /// For people still at the table. It carries the amount only when everyone owes the same.
    @ViewBuilder private func code(_ upiID: String) -> some View {
        let amounts = Set(split.others.map(\.amount))
        let each = amounts.count == 1 ? amounts.first : nil
        VStack(alignment: .leading, spacing: 10) {
            Text(t("Or let them scan this")).face(.heading)
            ScanCode(
                code: PaymentCode(payee: upiID, claimedName: session.profile?.name, amount: each, note: split.title),
                size: 132
            )
            .accessibilityLabel(
                each.map { t("Your code for {amount}", ["amount": $0.spoken(t.tongue)]) }
                    ?? t("Your payment code for {vpa}", ["vpa": upiID]))
            if let each { Text(t("Your code for {amount}", ["amount": each.formatted])).face(.small) }
            Text(t("This is a test code. Real UPI apps can’t pay it.")).face(.small).foregroundStyle(page.muted)
        }
    }
}

/// Opens the phone's own share sheet, so the person picks the app and the chat.
private struct Send: View {
    @Environment(\.page) private var page
    let message: String
    let title: String

    var body: some View {
        ShareLink(item: message) {
            HStack(spacing: 10) {
                Image(systemName: "square.and.arrow.up").fontWeight(.medium)
                Text(title).multilineTextAlignment(.center)
            }
            .face(.strong)
            .foregroundStyle(page.ground)
            .padding(.horizontal, 16)
            .frame(maxWidth: .infinity, minHeight: 60)
            .background(page.ink, in: RoundedRectangle(cornerRadius: Metrics.control, style: .continuous))
        }
        .buttonStyle(Pressable())
    }
}

// MARK: Coming back

private struct Progress: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    let split: Split
    let onClose: () -> Void
    let onChange: () -> Void

    var prefersList = PrefersList()
    @State private var chosen: Split.Part?
    @State private var isRemoving = false
    @State private var problem: Message?

    /// The bank can take a payment back after it was split.
    private var wasReturned: Bool { session.history?.first { $0.id == split.id }?.status == .reversed }

    var body: some View {
        VStack(spacing: 0) {
            TopBar(title: t("Split"), exit: .back, onExit: onClose)
            Heading(
                title: split.isSettled
                    ? t("All {amount} is back", ["amount": split.asked.formatted])
                    : t("{back} of {asked} back", ["back": split.returned.formatted, "asked": split.asked.formatted]),
                detail: "\(t.bill(split)), \(t.day(split.createdAt))")
            if prefersList(split.others.count) { list } else { bands }
            footer
        }
        .animation(still ? .easeOut(duration: 0.2) : .settle, value: split)
        .task { await session.load() }
        .confirmationDialog(
            chosen.map { "\($0.name), \($0.amount.formatted)" } ?? "",
            isPresented: Binding(get: { chosen != nil }, set: { if !$0 { chosen = nil } }), titleVisibility: .visible,
            presenting: chosen
        ) { part in choices(part) }
        .confirmationDialog(t("Remove this split?"), isPresented: $isRemoving, titleVisibility: .visible) {
            Button(t("Remove"), role: .destructive) {
                do {
                    try session.remove(split)
                    onClose()
                } catch { fail() }
            }
            Button(t("Keep it"), role: .cancel) {}
        } message: {
            Text(t("Your payment stays as it was. Only who owes what is forgotten."))
        }
    }

    private var bands: some View {
        GeometryReader { box in
            let room = max(0, min(box.size.height, 470) - CGFloat(split.others.count - 1) * 2)
            let heights = Split.heights(of: split.others.map(\.amount), in: Double(room), least: 60)
            VStack(spacing: 2) {
                ForEach(Array(split.others.enumerated()), id: \.element.id) { index, part in
                    Button {
                        Feedback.press()
                        chosen = part
                    } label: {
                        Band(
                            name: part.name, detail: state(part), amount: part.amount,
                            mood: part.back == nil ? .day : .paid, height: CGFloat(heights[index]))
                    }
                    .buttonStyle(Pressable(give: 0.99))
                    .disabled(isReported(part))
                }
            }
        }
        .frame(maxHeight: .infinity)
    }

    private var list: some View {
        ScrollView {
            VStack(spacing: 0) {
                ForEach(split.others) { part in
                    Button {
                        Feedback.press()
                        chosen = part
                    } label: {
                        Line(title: part.name, detail: state(part).text) {
                            HStack(spacing: 8) {
                                if part.back != nil { Image(systemName: "checkmark") }
                                Text(part.amount.formatted)
                                    .font(.custom("HostGrotesk-SemiBold", size: 18, relativeTo: .body))
                                    .fixedSize()
                                    .accessibilityLabel(part.amount.spoken(t.tongue))
                            }
                            .foregroundStyle(part.back == nil ? page.ink : page.positive)
                        }
                    }
                    .buttonStyle(Pressable(give: 0.985))
                    .disabled(isReported(part))
                    .accessibilityElement(children: .combine)
                }
            }
            .padding(.horizontal, Metrics.gutter)
        }
        .frame(maxHeight: .infinity)
    }

    /// The bank said so, and that isn't undone by hand.
    private func isReported(_ part: Split.Part) -> Bool {
        if case .payment = part.back { true } else { false }
    }

    private func state(_ part: Split.Part) -> (icon: String?, text: String) {
        switch part.back {
        case nil: (nil, t("Not paid back yet"))
        case .payment(_, let date): ("checkmark", t("Paid back, {day}", ["day": t.day(date)]))
        case .marked(let date): ("checkmark", t("You marked this paid, {day}", ["day": t.day(date)]))
        }
    }

    @ViewBuilder private func choices(_ part: Split.Part) -> some View {
        switch part.back {
        case nil:
            Button(t("They paid me back")) { mark(part, paid: true) }
            #if SIMULATION
                if let upiID = part.upiID, !session.usesSandbox {
                    Button(t("Pretend they pay you now")) {
                        Task {
                            do {
                                try await session.simulator.receive(part.amount, from: upiID, note: split.title)
                                await session.load()
                                Feedback.result(.success)
                            } catch {
                                problem = t.message(for: error)
                                Feedback.refuse()
                            }
                        }
                    }
                }
            #endif
        case .marked: Button(t("They haven’t paid me back")) { mark(part, paid: false) }
        case .payment: EmptyView()
        }
    }

    private func mark(_ part: Split.Part, paid: Bool) {
        var next = split
        next.mark(part.id, paid: paid)
        do {
            try session.save(next)
            problem = nil
            Feedback.armed()
        } catch { fail() }
    }

    private func fail() {
        problem = unsaved(t)
        Feedback.refuse()
    }

    private var footer: some View {
        VStack(spacing: 2) {
            if let problem {
                Trouble(message: problem).padding(.horizontal, -Metrics.gutter)
            } else if wasReturned {
                Text(t("This payment came back to you, so nobody owes you for it.")).face(.small)
            } else if !split.isSettled {
                Text(t("Paid you in cash? Tap their name to mark it.")).face(.small).foregroundStyle(page.muted)
            }
            Group {
                if split.isSettled || wasReturned {
                    MainButton(title: t("Done"), action: onClose)
                } else {
                    Send(
                        message: t.ask(split.waiting, for: split, upiID: session.profile?.upiID ?? ""),
                        title: split.waiting.count == 1
                            ? t("Remind {name}", ["name": split.waiting[0].name])
                            : t("Remind {count} people", ["count": "\(split.waiting.count)"]))
                }
            }
            .padding(.top, 12)
            HStack(spacing: 0) {
                if split.canChange, !wasReturned {
                    MainButton(title: t("Change shares"), kind: .quiet, action: onChange)
                }
                MainButton(title: t("Remove this split"), kind: .quiet) { isRemoving = true }
            }
        }
        .padding(.horizontal, Metrics.gutter)
        .padding(.top, 14)
    }
}
