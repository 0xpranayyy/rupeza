import RupezaCore
import SwiftUI

/// Every payment, by day, and findable by anything someone might remember about it.
struct Activity: View {
    private enum Filter: String, CaseIterable {
        case all = "All"
        case sent = "Sent"
        case received = "Received"
        case pending = "Pending"
        case failed = "Didn’t go through"

        func keeps(_ payment: Payment) -> Bool {
            switch self {
            case .all: true
            case .sent: payment.direction == .sent && payment.status == .success
            case .received: payment.direction == .received && payment.status == .success
            case .pending: payment.status.isInFlight
            case .failed: [.failed, .declined, .reversed].contains(payment.status)
            }
        }
    }

    @Environment(Session.self) private var session
    @Environment(\.words) private var t
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var still
    @Binding var path: [Place]
    @State private var sea = Sea(.activity)
    @State private var search = ""
    @FocusState private var isTyping: Bool
    @State private var filter = Filter.all

    private func name(_ filter: Filter) -> String {
        switch filter {
        case .all: t("All")
        case .sent: t("Sent")
        case .received: t("Received")
        case .pending: t("Pending")
        case .failed: t("Didn’t go through")
        }
    }

    private var days: [(day: String, payments: [Payment])] {
        var days: [(day: String, payments: [Payment])] = []
        for payment in session.history ?? [] where filter.keeps(payment) && payment.matches(search) {
            let day = t.day(payment.createdAt)
            if days.last?.day == day {
                days[days.count - 1].payments.append(payment)
            } else {
                days.append((day, [payment]))
            }
        }
        return days
    }

    var body: some View {
        // Looking for something, the answers need the room.
        let isSearching = isTyping || !search.isEmpty
        Lit(light: .activity, isLit: !isSearching, isOpen: !isSearching) {
            TopBar(title: t("Activity"), exit: .back) { dismiss() }
        } heart: {
            week
        } rest: { _ in
            VStack(spacing: 0) {
                controls
                list
            }
        }
        .animation(still ? .easeOut(duration: 0.15) : .settle, value: isSearching)
        .afloat(on: sea)
        .onChange(of: isSearching) { _, isSearching in sea.turn(to: isSearching ? .none : .activity) }
        .toolbar(.hidden, for: .navigationBar)
        .modifier(SwipeBack())
    }

    /// Nothing is claimed until the payments have loaded.
    @ViewBuilder private var week: some View {
        if let history = session.history {
            VStack(spacing: 2) {
                Text(t("Sent in the last 7 days")).face(.body)
                AmountText(amount: history.sent(since: .now.addingTimeInterval(-7 * 86_400)), size: 60)
            }
            .accessibilityElement(children: .combine)
        } else if session.problem == nil {
            ProgressView().accessibilityLabel(t("Loading"))
        }
    }

    private var list: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if search.isEmpty && filter == .all { SpendingLine(path: $path) }
                if let problem = session.problem {
                    Notice(
                        message: t.message(for: problem), action: (t("Try again"), { Task { await session.load() } }))
                }
                if session.history?.isEmpty == true {
                    Notice(
                        message: Message(title: t("Nothing here yet"), body: t("Your payments will show up here.")))
                } else if session.history != nil, days.isEmpty {
                    Notice(message: Message(title: t("No matches"), body: t("Nothing here fits that search.")))
                }
                ForEach(days, id: \.day) { day, payments in
                    Section {
                        ForEach(payments) { payment in
                            PaymentLine(payment: payment) { path.append(.payment(payment.id)) }
                        }
                    } header: {
                        DayHeader(day: day, payments: payments)
                    }
                }
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.bottom, 24)
        }
        .scrollDismissesKeyboard(.immediately)
        .refreshable { await session.load() }
    }

    private var controls: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                Image(systemName: "magnifyingglass").accessibilityHidden(true)
                TextField(t("Name, note or amount"), text: $search).face(.body).autocorrectionDisabled()
                    .focused($isTyping)
                if !search.isEmpty {
                    Button {
                        search = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill").frame(width: 44, height: 44)
                    }
                    .accessibilityLabel(t("Clear search"))
                }
            }
            .padding(.leading, 16)
            .frame(minHeight: 52)
            .overlay { RoundedRectangle(cornerRadius: Metrics.control, style: .continuous).strokeBorder(.tertiary) }
            ScrollView(.horizontal) {
                HStack(spacing: 20) {
                    ForEach(Filter.allCases, id: \.self) { choice in
                        Button {
                            Feedback.tick()
                            withAnimation(.settle) { filter = choice }
                        } label: {
                            Text(name(choice))
                                .face(choice == filter ? .strong : .body)
                                .opacity(choice == filter ? 1 : 0.62)
                                .frame(minHeight: 44)
                                .overlay(alignment: .bottom) {
                                    if choice == filter { Rectangle().frame(height: 2) }
                                }
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(choice == filter ? .isSelected : [])
                    }
                }
            }
            .scrollIndicators(.hidden)
        }
        .padding(.horizontal, Metrics.gutter)
        .padding(.top, 8)
    }
}

private struct DayHeader: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let day: String
    let payments: [Payment]

    var body: some View {
        let sent = payments.filter { $0.direction == .sent && $0.status == .success }.reduce(.zero) { $0 + $1.amount }
        HStack {
            Text(day).accessibilityAddTraits(.isHeader)
            Spacer()
            if sent > .zero { Text(t("{amount} paid", ["amount": sent.formatted])) }
        }
        .face(.small)
        .foregroundStyle(page.muted)
        .padding(.top, 14)
        .padding(.bottom, 2)
    }
}

extension Payment {
    fileprivate func matches(_ search: String) -> Bool {
        let wanted = search.trimmingCharacters(in: .whitespaces)
        guard !wanted.isEmpty else { return true }
        if [payee.name, payee.upiID, note, bankReference].contains(where: {
            $0?.localizedCaseInsensitiveContains(wanted) == true
        }) {
            return true
        }
        let digits = wanted.filter { !"₹, ".contains($0) }
        return !digits.isEmpty && amount.typed.hasPrefix(digits)
    }
}

/// Hiding the system's bar also turns off swiping back. This turns it on again.
struct SwipeBack: ViewModifier {
    func body(content: Content) -> some View { content.background { Enabler().frame(width: 0, height: 0) } }

    private struct Enabler: UIViewControllerRepresentable {
        func makeUIViewController(context: Context) -> Controller { Controller() }
        func updateUIViewController(_ controller: Controller, context: Context) {}
    }

    private final class Controller: UIViewController, UIGestureRecognizerDelegate {
        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            navigationController?.interactivePopGestureRecognizer?.delegate = self
        }

        func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
            (navigationController?.viewControllers.count ?? 0) > 1
        }
    }
}

/// One payment, in the light of how it ended.
struct PaymentDetail: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Environment(\.dismiss) private var dismiss
    let id: Payment.ID
    @Binding var paying: Pay.Start?
    @State private var sea = Sea()
    @State private var isChecking = false
    @State private var splitting: Split?
    @State private var problem: Message?

    var body: some View {
        let payment = session.history?.first { $0.id == id }
        let light = payment.map { Light.result(of: $0.status) } ?? .none
        Lit(light: light, isLit: payment != nil, isOpen: payment != nil) {
            TopBar(exit: .back) { dismiss() }
        } heart: {
            if let payment {
                Verdict(word: payment.verdict(t)) { AmountText(amount: payment.amount, size: 84) }
            }
        } rest: { _ in
            VStack(spacing: 0) {
                if let payment {
                    ScrollView { facts(payment).padding(.horizontal, Metrics.gutter) }
                        .scrollIndicators(.hidden)
                        .scrollBounceBehavior(.basedOnSize)
                    footer(payment)
                } else {
                    Notice(message: t.message(for: UPIError.paymentNotFound)).padding(.horizontal, Metrics.gutter)
                    Spacer()
                }
            }
        }
        .fullScreenCover(item: $splitting) { SplitScreen(split: $0) }
        .afloat(on: sea)
        .onChange(of: light, initial: true) { _, light in sea.turn(to: light) }
        .toolbar(.hidden, for: .navigationBar)
        .modifier(SwipeBack())
    }

    private func facts(_ payment: Payment) -> some View {
        let words = t.outcome(of: payment)
        return VStack(spacing: 14) {
            VStack(spacing: 4) {
                if payment.status != .success {
                    if words.title != payment.verdict(t).text { Text(words.title).face(.strong) }
                    Text(words.body).face(.body)
                }
                Text(t("Test payment. No real money moved.")).face(.small).foregroundStyle(page.muted)
            }
            .multilineTextAlignment(.center)
            Receipt(payment: payment, showsPayee: true)
            if let problem { Trouble(message: problem).padding(.horizontal, -Metrics.gutter) }
        }
    }

    private func footer(_ payment: Payment) -> some View {
        VStack(spacing: 2) {
            if payment.status.isInFlight {
                MainButton(title: t("Check status"), isWorking: isChecking) { Task { await check(payment) } }
            } else {
                MainButton(
                    title: t(payment.direction == .received ? "Pay {name}" : "Pay again", ["name": payment.payee.name])
                ) {
                    paying = .payee(payment.payee)
                }
            }
            if let split = session.split(of: payment) {
                MainButton(title: t("See the split"), kind: .quiet) { splitting = split }
            } else if Split.canSplit(payment) {
                MainButton(title: t("Split with others"), kind: .quiet) { splitting = Split(of: payment) }
            }
            ShareLink(item: t.receipt(payment)) {
                Text(t("Share receipt")).face(.strong).frame(maxWidth: .infinity, minHeight: 50)
            }
        }
        .padding(.horizontal, Metrics.gutter)
        .padding(.bottom, 8)
    }

    private func check(_ payment: Payment) async {
        isChecking = true
        problem = nil
        do {
            let latest = try await session.provider.refresh(payment.id)
            await session.load()
            Feedback.result(latest.status)
        } catch {
            problem = t.message(for: error)
            Feedback.refuse()
        }
        isChecking = false
    }
}
