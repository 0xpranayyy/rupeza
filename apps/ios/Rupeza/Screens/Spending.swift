import RupezaCore
import SwiftUI

/// The way in: what this month has cost so far.
struct SpendingLine: View {
    @Environment(Session.self) private var session
    @Environment(\.words) private var t
    @Binding var path: [Place]

    var body: some View {
        let month = Month(of: .now)
        if session.history?.isEmpty == false, let spending = session.spending(in: month) {
            Button {
                Feedback.press()
                path.append(.spending(month))
            } label: {
                Line(title: t("Spent in {month}", ["month": t.month(month)])) {
                    HStack(spacing: 10) {
                        AmountText(amount: spending.total(), size: 20).fixedSize()
                        Image(systemName: "chevron.right").font(.system(size: 14, weight: .semibold))
                            .accessibilityHidden(true)
                    }
                }
            }
            .buttonStyle(Pressable(give: 0.985))
            .accessibilityElement(children: .combine)
        }
    }
}

extension Light {
    fileprivate static let spending = Light(.day, level: 0.64)
}

extension SpendingKind {
    fileprivate var icon: String {
        switch self {
        case .groceries: "basket"
        case .eatingOut: "fork.knife"
        case .travel: "car"
        case .shopping: "bag"
        case .medicine: "cross.case"
        case .other: "square.grid.2x2"
        case .people: "person.2"
        }
    }
}

/// A month's spending, rising day by day, with the month before behind it. Slide along it to compare any day.
struct SpendingScreen: View {
    @Environment(Session.self) private var session
    @Environment(\.words) private var t
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var sea = Sea()
    @State var month: Month
    @Binding var path: [Place]

    var body: some View {
        let history = session.history ?? []
        let spending = session.spending(in: month)
        let hasSpent = spending.map { $0.total() > .zero } ?? false
        ZStack {
            if let spending, hasSpent {
                Wave(
                    spending: spending,
                    before: Spending.canCompare(month, history: history) ? session.spending(in: month.previous) : nil,
                    onBack: { dismiss() }, onMonth: { month = $0 }, hasEarlier: hasEarlier, path: $path
                )
                .id(month)
                .transition(.opacity)
            } else {
                plain(spending).transition(.opacity)
            }
        }
        .animation(still ? nil : .settle, value: month)
        .afloat(on: sea)
        .onChange(of: hasSpent, initial: true) { _, hasSpent in sea.turn(to: hasSpent ? .spending : .none) }
        .toolbar(.hidden, for: .navigationBar)
        .modifier(SwipeBack())
    }

    private var hasEarlier: Bool {
        let start = month.start()
        return session.history?.contains { $0.direction == .sent && $0.status == .success && $0.createdAt < start }
            ?? false
    }

    /// No light without spending: still loading, couldn't load, or a month with none.
    private func plain(_ spending: Spending?) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            TopBar(title: t("Spending"), exit: .back) { dismiss() }
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    if let problem = session.problem {
                        Notice(
                            message: t.message(for: problem),
                            action: (t("Try again"), { Task { await session.load() } }))
                    }
                    if let spending {
                        let name = ["month": t.month(month)]
                        Notice(
                            message: spending.isCurrent
                                ? Message(
                                    title: t("Nothing spent in {month} yet", name),
                                    body: t("Your first payment to a shop starts the month."))
                                : Message(
                                    title: t("Nothing spent in {month}", name),
                                    body: t("No payments to shops that month.")))
                        PeopleLine(spending: spending, path: $path)
                    } else if session.problem == nil {
                        ProgressView().frame(maxWidth: .infinity, minHeight: 200).accessibilityLabel(t("Loading"))
                    }
                }
                .padding(.horizontal, Metrics.gutter)
            }
            VStack(spacing: 2) {
                if hasEarlier {
                    MainButton(title: t("See {month}", ["month": t.month(month.previous)])) { month = month.previous }
                }
                if let spending, !spending.isCurrent {
                    MainButton(title: t("See {month}", ["month": t.month(month.next)]), kind: .quiet) {
                        month = month.next
                    }
                }
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.bottom, 8)
        }
    }
}

private struct Wave: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Environment(\.dynamicTypeSize) private var type
    let spending: Spending
    let before: Spending?
    let onBack: () -> Void
    let onMonth: (Month) -> Void
    let hasEarlier: Bool
    @Binding var path: [Place]
    /// The day under the finger. Without one it is the whole month.
    @State private var day: Int?

    var body: some View {
        Lit(light: .spending) {
            TopBar(title: t("Spending"), exit: .back, onExit: onBack)
        } heart: {
            heart
        } rest: { isShort in
            VStack(spacing: 0) {
                chart.frame(height: type >= .accessibility1 ? 110 : isShort ? 138 : 172)
                axis
                kinds
            }
        }
    }

    private var heart: some View {
        // Close together, so that on a small phone the last line is still on the bright part of the light.
        VStack(spacing: -5) {
            HStack(spacing: 0) {
                turn("chevron.left", t("Month before"), isOn: hasEarlier) { onMonth(spending.month.previous) }
                Text(
                    day.map { t("By {date}", ["date": t.day($0, of: spending.month)]) }
                        ?? t("Spent in {month}", ["month": t.month(spending.month)])
                )
                .face(.strong).lineLimit(1).minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity)
                .accessibilityAddTraits(.isHeader)
                turn("chevron.right", t("Month after"), isOn: !spending.isCurrent) { onMonth(spending.month.next) }
            }
            .frame(maxWidth: 290)
            AmountText(amount: spending.total(by: day), size: 72)
            if let before {
                let same = spending.matching(day, in: before)
                Change(
                    now: spending.total(by: day), before: before.total(by: same), month: before.month,
                    day: same < before.days ? same : nil)
            }
        }
    }

    /// Kept in place when there is nowhere to go, so the words between them don't shift.
    private func turn(_ icon: String, _ name: String, isOn: Bool, action: @escaping () -> Void) -> some View {
        Button {
            Feedback.press()
            action()
        } label: {
            Image(systemName: icon).font(.system(size: 15, weight: .semibold)).frame(width: 44, height: 44)
        }
        .buttonStyle(Pressable(give: 0.85))
        .opacity(isOn ? 1 : 0)
        .disabled(!isOn)
        .accessibilityHidden(!isOn)
        .accessibilityLabel(name)
    }

    private var chart: some View {
        GeometryReader { box in
            let days = spending.days
            let most = max(spending.total().value, before?.total().value ?? 0, 1)
            let day = day ?? spending.lastDay
            let here = Rise.point(day, of: spending.running, days: days, most: most, in: box.size)
            let colors = Spectrum.wash(.day, hour: Sky.hour(of: .now)).map { Color(hex: $0) }
            ZStack(alignment: .topLeading) {
                Rise(running: Array(spending.running.prefix(day)), days: days, most: most, isFilled: true)
                    .fill(
                        LinearGradient(
                            colors: [colors[1], colors[2], colors[2].opacity(0.12)], startPoint: .top,
                            endPoint: .bottom))
                if let before {
                    Rise(running: before.running, days: days, most: most)
                        .stroke(page.muted, style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [1, 5]))
                }
                Rise(running: Array(spending.running.prefix(day)), days: days, most: most)
                    .stroke(page.ink, style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
                if self.day != nil {
                    Rectangle().fill(page.ink.opacity(0.5))
                        .frame(width: 1, height: max(0, box.size.height - here.y)).offset(x: here.x - 0.5, y: here.y)
                }
                Circle().fill(page.ink).frame(width: 12, height: 12)
                    .padding(2).background(page.ground, in: Circle())
                    .offset(x: here.x - 8, y: here.y - 8)
            }
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { drag in
                        let share = Double(drag.location.x / max(1, box.size.width))
                        let new = min(max(Int((share * Double(days)).rounded()), 1), spending.lastDay)
                        guard new != self.day else { return }
                        Feedback.tick()
                        self.day = new
                    }
                    .onEnded { _ in self.day = nil })
        }
        .padding(.horizontal, Metrics.gutter)
        .accessibilityElement()
        .accessibilityLabel(t("Spending through {month}", ["month": t.month(spending.month)]))
        .accessibilityValue(
            t(
                "By {date}, {amount}",
                [
                    "date": t.day(day ?? spending.lastDay, of: spending.month),
                    "amount": spending.total(by: day).spoken(t.tongue),
                ])
        )
        .accessibilityAdjustableAction { direction in
            let now = day ?? spending.lastDay
            switch direction {
            case .increment: day = now + 1 < spending.lastDay ? now + 1 : nil
            case .decrement: day = max(1, now - 1)
            @unknown default: break
            }
        }
    }

    /// The days, and which line is which.
    private var axis: some View {
        HStack(spacing: 6) {
            Text(verbatim: "1")
            Spacer()
            Capsule().fill(page.ink).frame(width: 14, height: 2)
            Text(t.month(spending.month)).padding(.trailing, 10)
            if before != nil {
                HStack(spacing: 3) { ForEach(0..<3, id: \.self) { _ in Circle().frame(width: 2.5, height: 2.5) } }
                Text(t.month(spending.month.previous))
            }
            Spacer()
            Text(verbatim: "\(spending.days)")
        }
        .face(.small)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .foregroundStyle(page.muted)
        .padding(.horizontal, Metrics.gutter)
        .padding(.vertical, 6)
        .accessibilityHidden(true)
    }

    private var kinds: some View {
        let kinds = spending.kinds(by: day)
        return ScrollView {
            VStack(spacing: 0) {
                if let problem = session.problem { Trouble(message: t.message(for: problem)).padding(.vertical, 8) }
                ForEach(kinds, id: \.kind) { kind, amount in
                    Button {
                        Feedback.press()
                        path.append(.kind(kind, spending.month))
                    } label: {
                        HStack(spacing: 14) {
                            Image(systemName: kind.icon).font(.system(size: 20)).frame(width: 28)
                            VStack(spacing: 7) {
                                HStack {
                                    Text(t.name(of: kind)).face(.strong)
                                    Spacer()
                                    AmountText(amount: amount, size: 17).fixedSize()
                                }
                                Bar(share: Double(amount.value) / Double(max(1, kinds[0].amount.value)))
                            }
                        }
                        .frame(minHeight: 50)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(Pressable(give: 0.985))
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(t.name(of: kind)), \(amount.spoken(t.tongue))")
                    .accessibilityAddTraits(.isButton)
                }
                PeopleLine(spending: spending, path: $path)
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.bottom, 12)
        }
        .scrollIndicators(.hidden)
        .frame(maxHeight: .infinity)
    }
}

/// How much one month differs from the other. The arrow and the words say it; colour doesn't judge it.
private struct Change: View {
    @Environment(\.words) private var t
    let now: Paise
    let before: Paise
    let month: Month
    /// The day it is compared up to. None is the whole month.
    let day: Int?

    var body: some View {
        HStack(spacing: 5) {
            if now != before {
                Image(systemName: now < before ? "arrow.down" : "arrow.up").font(.system(size: 14, weight: .semibold))
                    .accessibilityHidden(true)
            }
            Text(t.compare(now, with: before, in: month, by: day))
        }
        .face(.small)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }
}

private struct Bar: View {
    @Environment(\.page) private var page
    let share: Double

    var body: some View {
        GeometryReader { box in
            Capsule().fill(Color(hex: Spectrum.wash(.day, hour: Sky.hour(of: .now))[2]))
                .frame(width: max(6, box.size.width * CGFloat(share)))
        }
        .frame(height: 6)
        .background(page.rule, in: Capsule())
    }
}

/// What was sent to people, apart from the rest and said to be so.
private struct PeopleLine: View {
    @Environment(\.words) private var t
    let spending: Spending
    @Binding var path: [Place]

    var body: some View {
        let sent = spending.total(of: .people)
        if sent > .zero {
            Button {
                Feedback.press()
                path.append(.kind(.people, spending.month))
            } label: {
                Line(title: t.name(of: .people), detail: t("Not counted as spending")) {
                    Image(systemName: SpendingKind.people.icon).font(.system(size: 18)).frame(width: 28)
                } trailing: {
                    AmountText(amount: sent, size: 17).fixedSize()
                }
            }
            .buttonStyle(Pressable(give: 0.985))
            .accessibilityElement(children: .combine)
        }
    }
}

/// The running total as a line across the month, or the ground under it.
private struct Rise: Shape {
    let running: [Paise]
    let days: Int
    let most: Int
    var isFilled = false

    /// Where the end of a day is. The month starts at nothing, in the corner.
    nonisolated static func point(_ day: Int, of running: [Paise], days: Int, most: Int, in size: CGSize) -> CGPoint {
        let value = day < 1 || running.isEmpty ? 0 : running[min(day, running.count) - 1].value
        let top: CGFloat = 8
        return CGPoint(
            x: size.width * CGFloat(day) / CGFloat(days),
            y: top + (size.height - top) * (1 - CGFloat(value) / CGFloat(most)))
    }

    nonisolated func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: Self.point(0, of: running, days: days, most: most, in: rect.size))
        for day in 0..<running.count {
            path.addLine(to: Self.point(day + 1, of: running, days: days, most: most, in: rect.size))
        }
        if isFilled {
            path.addLine(to: CGPoint(x: rect.width * CGFloat(running.count) / CGFloat(days), y: rect.height))
            path.closeSubpath()
        }
        return path
    }
}

/// Everyone paid under one kind. Tapping one moves it, for every month.
struct KindScreen: View {
    @Environment(Session.self) private var session
    @Environment(\.words) private var t
    @Environment(\.dismiss) private var dismiss
    @State private var sea = Sea()
    @State private var moving: Payee?
    @State private var problem: Message?
    let kind: SpendingKind
    let month: Month

    var body: some View {
        let spending = session.spending(in: month)
        let shops = spending?.shops(in: kind) ?? []
        Lit(light: .spending) {
            TopBar(title: t.month(month), exit: .back) { dismiss() }
        } heart: {
            VStack(spacing: 2) {
                Text(t.name(of: kind)).face(.strong).accessibilityAddTraits(.isHeader)
                AmountText(amount: shops.map(\.amount).reduce(.zero, +), size: 84)
                if kind == .people {
                    Text(t("Not counted as spending")).face(.small)
                } else if let spending, Spending.canCompare(month, history: session.history ?? []),
                    let before = session.spending(in: month.previous)
                {
                    let same = spending.matching(nil, in: before)
                    Change(
                        now: spending.total(of: kind), before: before.total(of: kind, by: same), month: before.month,
                        day: same < before.days ? same : nil)
                }
            }
        } rest: { _ in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    if let problem { Trouble(message: problem).padding(.horizontal, -Metrics.gutter) }
                    if shops.isEmpty {
                        Notice(
                            message: Message(
                                title: t("Nothing left here"), body: t("You moved everything to another place.")))
                    } else {
                        Text(t("Something in the wrong place? Tap it to move it.")).face(.small)
                            .padding(.vertical, 8)
                    }
                    ForEach(shops) { shop in row(shop) }
                }
                .padding(.horizontal, Metrics.gutter)
            }
        }
        .afloat(on: sea)
        .onChange(of: kind, initial: true) { sea.turn(to: .spending) }
        .confirmationDialog(
            t("Where does {name} belong?", ["name": moving?.name ?? ""]),
            isPresented: Binding(get: { moving != nil }, set: { if !$0 { moving = nil } }),
            titleVisibility: .visible
        ) { [moving] in
            ForEach(SpendingKind.allCases.filter { $0 != kind }, id: \.self) { kind in
                Button(kind == .people ? t("People, not spending") : t.name(of: kind)) {
                    if let moving { move(moving, to: kind) }
                }
            }
            Button(t("Cancel"), role: .cancel) {}
        } message: {
            Text(t("It stays there from now on, in every month."))
        }
        .toolbar(.hidden, for: .navigationBar)
        .modifier(SwipeBack())
    }

    private func row(_ shop: Spending.Shop) -> some View {
        Button {
            Feedback.press()
            moving = shop.payee
        } label: {
            Line(
                title: shop.payee.name,
                detail: shop.payments == 1 ? t("1 payment") : t("{count} payments", ["count": "\(shop.payments)"])
            ) {
                Chip(payee: shop.payee, amount: nil)
            } trailing: {
                AmountText(amount: shop.amount, size: 17).fixedSize()
            }
        }
        .buttonStyle(Pressable(give: 0.985))
        .accessibilityElement(children: .combine)
    }

    private func move(_ payee: Payee, to kind: SpendingKind) {
        do {
            try session.move(payee, to: kind)
            problem = nil
            Feedback.tick()
        } catch {
            problem = Message(
                title: t("Your phone couldn’t save that"), body: t("Free up some space, then try again."))
            Feedback.refuse()
        }
    }
}
