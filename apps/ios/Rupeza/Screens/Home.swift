import RupezaCore
import SwiftUI

/// Where each part of the app opens from. Paying opens over everything, because it is one job from start to end.
enum Place: Hashable {
    case activity, you
    case payment(Payment.ID)
    case spending(Month)
    case kind(SpendingKind, Month)
}

struct Home: View {
    @Environment(Session.self) private var session
    @State private var path: [Place] = []
    @State private var paying: Pay.Start?

    var body: some View {
        NavigationStack(path: $path) {
            HomeScreen(path: $path, paying: $paying)
                .navigationDestination(for: Place.self) { place in
                    switch place {
                    case .activity: Activity(path: $path)
                    case .you: You()
                    case .payment(let id): PaymentDetail(id: id, paying: $paying)
                    case .spending(let month): SpendingScreen(month: month, path: $path)
                    case .kind(let kind, let month): KindScreen(kind: kind, month: month)
                    }
                }
        }
        .fullScreenCover(item: $paying, onDismiss: { Task { await session.load() } }) { start in
            Pay(start: start)
        }
    }
}

private struct HomeScreen: View {
    @Environment(Session.self) private var session
    @Environment(\.words) private var t
    @Binding var path: [Place]
    @Binding var paying: Pay.Start?
    @State private var splitting: Split?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                if let account = session.accounts.first {
                    AccountNote(account: account)
                } else if session.problem == nil {
                    RoundedRectangle(cornerRadius: Metrics.group, style: .continuous)
                        .fill(.quaternary).frame(height: 190)
                }
                people
                comingBack
                SpendingLine(path: $path)
                Recent(path: $path)
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.bottom, 16)
        }
        .scrollIndicators(.hidden)
        .refreshable { await session.load() }
        .safeAreaInset(edge: .top, spacing: 0) { top }
        .safeAreaInset(edge: .bottom, spacing: 0) { bottom }
        .fullScreenCover(item: $splitting) { SplitScreen(split: $0) }
        .printed()
        .toolbar(.hidden, for: .navigationBar)
    }

    private var top: some View {
        HStack {
            MarkInk()
            Spacer()
            TestMode()
        }
        .padding(.horizontal, Metrics.gutter)
        .frame(minHeight: 48)
        .modifier(OnGround())
    }

    /// Money others still owe, for as long as they do.
    @ViewBuilder private var comingBack: some View {
        let open = session.splits.filter { !$0.isSettled }
        if !open.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                Text(t("Coming back to you")).face(.heading).accessibilityAddTraits(.isHeader)
                ForEach(open) { split in
                    Button {
                        Feedback.press()
                        splitting = split
                    } label: {
                        Line(
                            title: split.title,
                            detail: t(
                                "{back} of {asked} back",
                                ["back": split.returned.formatted, "asked": split.asked.formatted])
                        ) {
                            Image(systemName: "chevron.right").font(.system(size: 14, weight: .semibold))
                                .accessibilityHidden(true)
                        }
                    }
                    .buttonStyle(Pressable(give: 0.985))
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    private var people: some View {
        ScrollView(.horizontal) {
            HStack(alignment: .top, spacing: 18) {
                Button {
                    Feedback.press()
                    paying = .find
                } label: {
                    VStack(spacing: 7) {
                        Image(systemName: "plus").font(.system(size: 19, weight: .medium)).frame(width: 56, height: 40)
                            .overlay { RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(.tertiary) }
                        Text(t("New")).face(.small)
                    }
                }
                .buttonStyle(Pressable(give: 0.92))
                .accessibilityLabel(t("Pay someone new"))
                ForEach(session.peopleByLastPaid) { payee in
                    Button {
                        Feedback.press()
                        paying = .payee(payee)
                    } label: {
                        VStack(spacing: 7) {
                            Chip(payee: payee, amount: session.history?.first { $0.payee == payee }?.amount)
                            Text(payee.name.split(separator: " ").first.map(String.init) ?? payee.name)
                                .face(.small)
                                .lineLimit(1)
                        }
                    }
                    .buttonStyle(Pressable(give: 0.92))
                    .accessibilityLabel(t("Pay {name}", ["name": payee.name]))
                }
            }
            .padding(.horizontal, Metrics.gutter)
        }
        .scrollIndicators(.hidden)
        .padding(.horizontal, -Metrics.gutter)
    }

    /// The one thing people open the app to do, where a thumb already is.
    private var bottom: some View {
        HStack(spacing: 8) {
            side("clock.arrow.circlepath", t("Activity")) { path.append(.activity) }
            MainButton(title: t("Scan and pay"), icon: "qrcode.viewfinder") { paying = .scan }
            side("person", t("You")) { path.append(.you) }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .modifier(OnGround())
    }

    private func side(_ icon: String, _ name: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 23)).frame(width: 56, height: 56)
        }
        .buttonStyle(Pressable(give: 0.85))
        .accessibilityLabel(name)
    }
}

private struct MarkInk: View {
    @Environment(\.page) private var page
    var body: some View {
        Mark().fill(page.ink).frame(width: 34, height: 34).padding(.leading, -7).accessibilityLabel(
            Text(verbatim: "Rupeza"))
    }
}

/// Keeps scrolled content from showing through a bar.
private struct OnGround: ViewModifier {
    @Environment(\.page) private var page
    func body(content: Content) -> some View { content.background { page.ground.ignoresSafeArea() } }
}

/// The account, printed like a note. Its balance is asked for, shown with its time, and hidden again.
private struct AccountNote: View {
    @Environment(Session.self) private var session
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    let account: Account
    @State private var balance: Paise?
    @State private var isAsking = false
    @State private var isChecking = false
    @State private var problem: Message?
    private let ink = Color(hex: 0xE9F3EC)

    var body: some View {
        Button {
            if balance == nil { isAsking = true } else { balance = nil }
        } label: {
            VStack(alignment: .leading, spacing: 0) {
                Text(account.bankName).face(.strong)
                Text("\(t(account.kind == .savings ? "Savings" : "Current")) \(account.last4)").face(.small).opacity(
                    0.8)
                Spacer(minLength: 34)
                if let balance {
                    Text(t("Balance, just now")).face(.small).opacity(0.8)
                    AmountText(amount: balance, size: 44)
                } else {
                    Text(problem?.title ?? t("Check balance")).face(.heading)
                }
            }
            .foregroundStyle(ink)
            .padding(20)
            .frame(maxWidth: .infinity, minHeight: 190, alignment: .leading)
            .background(alignment: .trailing) {
                Rosette(mood: isChecking ? .sending : balance == nil ? .resting : .open)
                    .frame(width: 270, height: 270)
                    .offset(x: 78)
                    .opacity(0.75)
                    .environment(
                        \.page,
                        Page(
                            ground: Color(hex: 0x1F3B34), surface: .clear, ink: ink, muted: ink, rule: ink,
                            positive: ink,
                            negative: ink, verified: ink, hasLightInk: true))
            }
            .background(Color(hex: 0x1F3B34))
            .clipShape(RoundedRectangle(cornerRadius: Metrics.group, style: .continuous))
        }
        .buttonStyle(Pressable(give: 0.985))
        .animation(still ? nil : .settle, value: balance)
        .accessibilityLabel(
            balance.map { t("Balance {amount}. Hide balance", ["amount": $0.spoken(t.tongue)]) }
                ?? "\(t("{bank}, ending {digits}", ["bank": account.bankName, "digits": account.last4])). \(t("Check balance"))"
        )
        .sheet(isPresented: $isAsking) {
            Approval(
                title: t("Check your balance"), detail: t("It hides again after 30 seconds."),
                label: t("Approve and show balance")
            ) {
                isAsking = false
                Task { await check() }
            }
        }
        .task(id: balance) {
            guard balance != nil else { return }
            try? await Task.sleep(for: .seconds(30))
            if !Task.isCancelled { balance = nil }
        }
    }

    private func check() async {
        guard !isChecking else { return }
        isChecking = true
        problem = nil
        do {
            balance = try await session.provider.balance(of: account)
        } catch {
            problem = t.message(for: error)
            Feedback.refuse()
        }
        isChecking = false
    }
}

private struct Recent: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Binding var path: [Place]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text(t("Recent payments")).face(.heading).accessibilityAddTraits(.isHeader)
                Spacer()
                if session.history?.isEmpty == false {
                    Button(t("See all")) { path.append(.activity) }.face(.small).frame(minHeight: 44)
                }
            }
            if let problem = session.problem {
                Notice(message: t.message(for: problem), action: (t("Try again"), { Task { await session.load() } }))
            }
            if let history = session.history {
                if history.isEmpty {
                    Notice(
                        message: Message(
                            title: t("Nothing here yet"), body: t("Scan a test code to make your first payment.")))
                }
                ForEach(history.prefix(5)) { payment in
                    PaymentLine(payment: payment) { path.append(.payment(payment.id)) }
                }
            } else if session.problem == nil {
                ForEach(0..<4, id: \.self) { _ in
                    RoundedRectangle(cornerRadius: 8, style: .continuous).fill(page.rule).frame(height: 40)
                        .padding(.vertical, 11)
                }
                .accessibilityHidden(true)
            }
        }
    }
}

/// A payment in a list: a small note in its own colour, who, and how much.
struct PaymentLine: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let payment: Payment
    let action: () -> Void

    var body: some View {
        let isIn = payment.direction == .received
        let isPaid = payment.status == .success
        Button(action: action) {
            Line(title: payment.payee.name, detail: detail) {
                // What took nothing, or was handed back, is no longer a note.
                Chip(payee: payment.payee, amount: isPaid || payment.status.isInFlight ? payment.amount : nil)
            } trailing: {
                Text((isIn ? "+" : "") + payment.amount.formatted)
                    .font(.custom("HostGrotesk-Medium", size: 18, relativeTo: .body))
                    .strikethrough(payment.status == .failed || payment.status == .declined)
                    .foregroundStyle(isIn && isPaid ? page.positive : isPaid ? page.ink : page.muted)
                    .fixedSize()
            }
        }
        .buttonStyle(Pressable(give: 0.985))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
            "\(isPaid ? t(isIn ? "Received from {name}" : "Paid {name}", ["name": payment.payee.name]) : payment.payee.name), \(payment.amount.spoken(t.tongue)), \(t.status(payment.status)), \(t.day(payment.createdAt))"
        )
        .accessibilityAddTraits(.isButton)
    }

    private var detail: String {
        let day = t.day(payment.createdAt)
        return payment.status == .success ? payment.note ?? day : "\(t.status(payment.status)), \(day)"
    }
}
