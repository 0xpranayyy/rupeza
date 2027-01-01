import RupezaCore
import SwiftUI

/// One payment, from finding someone to the receipt. It is a single screen that changes, not a stack of them, so the
/// name, the amount and the rosette are never lost on the way.
struct Pay: View {
    enum Start: Identifiable, Hashable {
        case scan, find
        case payee(Payee, amount: Paise? = nil, note: String? = nil)
        var id: Self { self }
    }

    private enum Step: Equatable {
        case scan, find
        case amount(Payee, preset: Paise?, note: String?)
        case result(Payment)
    }

    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var still
    @Namespace private var space
    @State private var step: Step
    @State private var amount = Paise.zero

    init(start: Start) {
        let first: Step =
            switch start {
            case .scan: .scan
            case .find: .find
            case .payee(let payee, let amount, let note): .amount(payee, preset: amount, note: note)
            }
        _step = State(initialValue: first)
    }

    var body: some View {
        ZStack {
            switch step {
            case .scan:
                Scan(onClose: { dismiss() }, onFind: { step = .find }, onFound: found).transition(.opacity)
            case .find:
                Find(onClose: { dismiss() }, onFound: { found($0, nil, nil) }).transition(.opacity)
            case .amount(let payee, let preset, let note):
                AmountStep(
                    payee: payee, preset: preset, presetNote: note, amount: $amount, space: space,
                    onClose: { dismiss() }, onApproved: { step = .result($0) }
                )
                .transition(.opacity)
            case .result(let payment):
                Result(payment: payment, space: space, amount: $amount, onDone: { dismiss() }) {
                    // A new payment, which needs its own approval.
                    found(payment.payee, payment.amount, payment.note)
                }
                .transition(.opacity)
            }
        }
        .printed(on: amount)
        .animation(still ? .easeOut(duration: 0.15) : .settle, value: step)
    }

    private func found(_ payee: Payee, _ amount: Paise?, _ note: String?) {
        self.amount = amount ?? .zero
        step = .amount(payee, preset: amount, note: note)
    }
}

/// Everything about a payment in one place, so approving it is the very next step.
private struct AmountStep: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    let payee: Payee
    let preset: Paise?
    let presetNote: String?
    @Binding var amount: Paise
    let space: Namespace.ID
    let onClose: () -> Void
    let onApproved: (Payment) -> Void

    @State private var typed = ""
    @State private var note = ""
    @State private var notches = 0
    @State private var shakes = 0
    @State private var chosen: Account?
    @State private var isStarting = false
    @State private var problem: Message?
    @State private var asksAgain = false
    @State private var isChoosing = false
    @State private var waiting: Payment?
    /// One key for each thing someone means to pay: the same through every retry, new once any part changes.
    @State private var intent: (request: PaymentRequest, key: UUID)?
    @FocusState private var isWriting: Bool

    private var account: Account? { chosen ?? session.accounts.first }
    private var past: [Payment]? { session.past(to: payee) }

    private var limit: String? {
        if amount > .mostPayment {
            return t("One payment can be at most {amount}", ["amount": Paise.mostPayment.formatted])
        }
        // Without an answer nothing is claimed: the payment is still checked when it is made.
        return session.allowance.flatMap { t.limit($0, for: amount) }
    }

    private var isReady: Bool { amount >= .leastPayment && limit == nil && account != nil }

    var body: some View {
        GeometryReader { box in
            let isShort = box.size.height < 640
            ZStack(alignment: .topTrailing) {
                Rosette(mood: .resting, notches: notches)
                    .matchedGeometryEffect(id: "rosette", in: space)
                    .frame(width: 300, height: 300)
                    .offset(x: 150, y: 30)
                    .opacity(page.isNote ? 0.55 : 0.16)
                VStack(spacing: 0) {
                    TopBar(exit: .close, onExit: onClose)
                    ScrollView {
                        VStack(alignment: .leading, spacing: 0) {
                            name
                            Spacer(minLength: 12)
                            AmountText(amount: amount, typed: Key.shown(typed), size: isShort ? 68 : 118)
                                .opacity(typed.isEmpty ? 0.34 : 1)
                                .matchedGeometryEffect(id: "amount", in: space, properties: .position)
                                .modifier(Shake(times: CGFloat(shakes)))
                                .frame(maxWidth: .infinity, alignment: .leading)
                            aside.frame(minHeight: 24, alignment: .top)
                            belowAmount.frame(minHeight: 52)
                            Spacer(minLength: 8)
                        }
                        .padding(.horizontal, Metrics.gutter)
                        .frame(minHeight: max(0, box.size.height - (isShort ? 372 : 436)))
                    }
                    .scrollBounceBehavior(.basedOnSize)
                    .scrollDismissesKeyboard(.interactively)
                    footer(isShort: isShort)
                }
            }
        }
        .onAppear {
            guard typed.isEmpty, note.isEmpty else { return }
            if let preset { typed = preset.typed }
            note = presetNote ?? ""
        }
        .sheet(item: $waiting) { payment in
            Approval(
                title: t("{amount} to {name}", ["amount": payment.amount.formatted, "name": payee.name]),
                detail: payee.upiID, warning: past.flatMap { t.secondLook(payment.amount, past: $0) },
                label: t("Approve {amount}", ["amount": payment.amount.formatted]), amount: payment.amount
            ) {
                waiting = nil
                onApproved(payment)
            }
        }
        .confirmationDialog(t("Pay from"), isPresented: $isChoosing, titleVisibility: .visible) {
            ForEach(session.accounts) { account in
                Button("\(account.bankName) \(account.last4)") { chosen = account }
            }
        }
        .alert(t("Pay {name} again?", ["name": payee.name]), isPresented: $asksAgain) {
            Button(t("Don’t pay"), role: .cancel) {}
            Button(t("Pay {amount} again", ["amount": amount.formatted])) { begin(again: true) }
        } message: {
            Text(
                t(
                    "You sent them {amount} less than two minutes ago. Only pay if you mean to send it twice.",
                    ["amount": amount.formatted]))
        }
    }

    private var name: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(payee.name).face(.title).lineLimit(2).minimumScaleFactor(0.7)
            Label(t("Bank-verified name"), systemImage: "checkmark.seal.fill").face(.small).foregroundStyle(
                page.verified)
            Text(payee.upiID).face(.small).foregroundStyle(page.muted).lineLimit(1).truncationMode(.middle)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
            t("Paying {name}, bank-verified name, {vpa}", ["name": payee.name, "vpa": payee.upiID]))
    }

    @ViewBuilder private var aside: some View {
        if let trouble = limit ?? problem.map({ "\($0.title). \($0.body)" }) {
            Label(trouble, systemImage: "exclamationmark.triangle").face(.small).foregroundStyle(page.negative)
        } else if amount >= .rupees(1000) {
            Text(amount.spelled(t.tongue)).face(.small)
        } else if typed.isEmpty, let last = past?.first {
            Text(
                t("Last paid: {amount}, {day}", ["amount": last.amount.formatted, "day": t.day(last.createdAt)])
            )
            .face(.small).foregroundStyle(page.muted)
        }
    }

    /// What they're usually paid, until typing starts. Then the note takes the same place, so nothing moves.
    @ViewBuilder private var belowAmount: some View {
        if typed.isEmpty, !usual.isEmpty {
            HStack(spacing: 8) {
                ForEach(usual, id: \.self) { entry in Usual(amount: entry) { set(entry.typed) } }
            }
        } else {
            HStack(spacing: 8) {
                TextField(t("Add a note"), text: $note, prompt: Text(t("Add a note")).foregroundStyle(page.muted))
                    .face(.body)
                    .focused($isWriting)
                    .submitLabel(.done)
                    .fixedSize(horizontal: note.count < 24, vertical: false)
                    .onChange(of: note) { _, text in if text.count > 80 { note = String(text.prefix(80)) } }
                    .accessibilityLabel(t("Note, optional"))
                Image(systemName: "pencil").accessibilityHidden(true)
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
            .onTapGesture { isWriting = true }
        }
    }

    /// Never offers an amount that would only be refused.
    private var usual: [Paise] {
        var seen: [Paise] = []
        for payment in past ?? [] where !seen.contains(payment.amount) { seen.append(payment.amount) }
        return Array(seen.filter { session.allowance?.refuses($0) == nil }.prefix(3))
    }

    private func footer(isShort: Bool) -> some View {
        VStack(spacing: 0) {
            if !isWriting {
                Keypad(height: isShort ? 48 : 62, onKey: { press($0) }, onClear: { set("") }).disabled(isStarting)
            }
            MainButton(
                title: isReady ? t("Pay {amount}", ["amount": amount.formatted]) : t("Pay"), isWorking: isStarting
            ) { begin(again: false) }
            .disabled(!isReady)
            .accessibilityHint(t("Opens approval. Nothing is sent until you approve."))
            .padding(.top, 6)
            Button {
                if session.accounts.isEmpty { Task { await session.load() } } else { isChoosing = true }
            } label: {
                HStack(spacing: 5) {
                    Text(
                        account.map { t("From {account}", ["account": "\($0.bankName) \($0.last4)"]) }
                            ?? t(session.problem == nil ? "Loading accounts" : "Accounts didn’t load. Try again"))
                    Image(systemName: "chevron.right").font(.system(size: 12, weight: .semibold))
                }
                .face(.small)
                .frame(minHeight: 46)
            }
            .disabled(isStarting || session.accounts.count == 1)
        }
        .padding(.horizontal, Metrics.gutter)
    }

    private func press(_ key: Key) {
        let next = key.applied(to: typed)
        if next == typed, key != .delete {
            Feedback.refuse()
            if !still { withAnimation(.linear(duration: 0.3)) { shakes += 1 } }
            return
        }
        set(next)
    }

    private func set(_ next: String) {
        let before = amount
        notches += next.count >= typed.count ? 1 : -1
        withAnimation(still ? nil : .spring(response: 0.3, dampingFraction: 0.8)) {
            typed = next
            amount = Key.amount(next)
        }
        problem = nil
        // A step up to a bigger note is felt as well as seen.
        if let now = Note.on(amount), let then = Note.on(before), now.from > then.from { Feedback.tick() }
    }

    private func begin(again: Bool) {
        guard let account, !isStarting else { return }
        isWriting = false
        var request = PaymentRequest(
            key: UUID(), payee: payee.upiID, amount: amount, accountID: account.id, note: note.isEmpty ? nil : note)
        if let intent, intent.request.means(request) { request.key = intent.key }
        request.allowDuplicate = again
        intent = (request, request.key)
        isStarting = true
        problem = nil
        Task {
            do {
                waiting = try await session.provider.start(request)
            } catch {
                if UPIError(error) == .duplicateSuspected {
                    asksAgain = true
                } else {
                    problem = t.message(for: error)
                    await session.load()
                }
                Feedback.refuse()
            }
            isStarting = false
        }
    }
}

/// An amount they've been paid before, in the colour it will turn the screen.
private struct Usual: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.words) private var t
    let amount: Paise
    let action: () -> Void

    var body: some View {
        let page = Page.on(Note.on(amount), dark: scheme == .dark)
        Button {
            Feedback.key()
            action()
        } label: {
            Text(amount.formatted)
                .font(.custom("RupezaNumerals", fixedSize: 18))
                .foregroundStyle(page.ink)
                .padding(.horizontal, 16)
                .frame(minHeight: 44)
                .background(page.ground, in: RoundedRectangle(cornerRadius: Metrics.tile, style: .continuous))
        }
        .buttonStyle(Pressable(give: 0.93))
        .accessibilityLabel(t("Use {amount}, as before", ["amount": amount.spoken(t.tongue)]))
    }
}

/// No, not that key.
private struct Shake: GeometryEffect {
    var times: CGFloat
    var animatableData: CGFloat {
        get { times }
        set { times = newValue }
    }
    func effectValue(size: CGSize) -> ProjectionTransform {
        ProjectionTransform(CGAffineTransform(translationX: 7 * sin(times * .pi * 4), y: 0))
    }
}

/// The moment the app is for. The same rosette comes to the middle, turns while the money is on its way, and opens
/// when it has arrived.
private struct Result: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    let payment: Payment
    let space: Namespace.ID
    @Binding var amount: Paise
    let onDone: () -> Void
    let onAgain: () -> Void
    @State private var run: PaymentRun?

    private var stage: PaymentRun.Stage { run?.stage ?? .sending }
    private var latest: Payment { if case .known(let payment, _) = stage { payment } else { payment } }
    private var isChecking: Bool { if case .known(_, true) = stage { true } else { false } }
    private var isSending: Bool { stage == .sending }
    private var isUnsent: Bool { if case .unsent = stage { true } else { false } }
    private var limit: UPIError? { if case .unsent(let limit) = stage { limit } else { nil } }

    private var mood: Rosette.Mood {
        if isSending { return .sending }
        if isUnsent { return .faded }
        return switch latest.status {
        case .success: .open
        case .created, .awaitingPin, .pending: .waiting
        case .failed, .declined, .reversed: .faded
        }
    }

    /// Short enough for the middle of the rosette. The full words are underneath.
    private var word: (text: String, icon: String?, color: Color) {
        if isSending { return (t("Sending"), nil, page.ink) }
        if isUnsent { return (t("Not sent"), "exclamationmark.triangle", page.negative) }
        return switch latest.status {
        case .success: (t("Paid"), "checkmark.circle.fill", page.positive)
        case .failed, .declined: (t("Not paid"), "exclamationmark.triangle", page.negative)
        case .reversed: (t("Returned"), "arrow.uturn.backward", page.ink)
        case .created, .awaitingPin, .pending: (t("Checking"), "clock", page.ink)
        }
    }

    private var message: Message {
        if let limit { return t.message(for: limit) }
        if isUnsent {
            return Message(
                title: t("Not sent"),
                body: t("You lost your connection before this left your phone. Nothing was taken."))
        }
        return t.outcome(of: latest)
    }

    var body: some View {
        GeometryReader { box in
            let size = min(box.size.width * 1.06, box.size.height * 0.46)
            VStack(spacing: 0) {
                TopBar()
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        Rosette(mood: mood)
                            .matchedGeometryEffect(id: "rosette", in: space)
                            .frame(width: size, height: size)
                            .overlay { middle(size) }
                            .frame(maxWidth: .infinity)
                            .padding(.horizontal, -Metrics.gutter)
                        words
                        if !isSending, !isUnsent { Receipt(payment: latest).transition(.opacity) }
                    }
                    .padding(.horizontal, Metrics.gutter)
                }
                .scrollIndicators(.hidden)
                if !isSending { footer.transition(.move(edge: .bottom).combined(with: .opacity)) }
            }
        }
        .animation(still ? .easeOut(duration: 0.15) : .settle, value: stage)
        .task {
            guard run == nil else { return }
            let run = PaymentRun(provider: session.provider, id: payment.id)
            self.run = run
            await run.send()
            land()
        }
        // Leaving halfway through would leave someone wondering. It lasts seconds.
        .interactiveDismissDisabled()
    }

    /// Sound and touch arrive with the picture, not before it.
    private func land() {
        // A payment that took nothing, or was handed back, is no longer a note.
        if mood == .faded { amount = .zero }
        if isUnsent { Feedback.refuse() } else { Feedback.result(latest.status) }
        AccessibilityNotification.Announcement("\(message.title). \(message.body)").post()
        Task { await session.load() }
    }

    private func middle(_ size: CGFloat) -> some View {
        VStack(spacing: 0) {
            HStack(spacing: 5) {
                if let icon = word.icon { Image(systemName: icon) }
                Text(word.text).lineLimit(1).minimumScaleFactor(0.7)
            }
            .face(.strong)
            .foregroundStyle(word.color)
            .id(word.text)
            .transition(.opacity)
            AmountText(amount: payment.amount, size: size * 0.2)
                .matchedGeometryEffect(id: "amount", in: space, properties: .position)
        }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .frame(width: size * Rosette.clear)
        .accessibilityElement(children: .combine)
    }

    private var words: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(payment.payee.name).face(.title).lineLimit(2).minimumScaleFactor(0.7)
            if mood != .open, !isSending {
                if message.title != word.text { Text(message.title).face(.strong) }
                Text(message.body).face(.body)
            }
            if run?.checkFailed == true {
                Text(t("We couldn’t check just now. Try once you’re connected.")).face(.strong)
            }
            if !isSending {
                Text(t("Test payment. No real money moved.")).face(.small).foregroundStyle(page.muted)
            }
        }
    }

    @ViewBuilder private var footer: some View {
        VStack(spacing: 4) {
            if !isUnsent, latest.status.isInFlight {
                MainButton(title: t("Check again"), isWorking: isChecking) {
                    Task {
                        await run?.check()
                        if run?.checkFailed != true { land() }
                    }
                }
                MainButton(title: t("Done"), kind: .quiet, action: onDone)
            } else if isUnsent, limit == nil {
                MainButton(title: t("Try again")) {
                    amount = payment.amount
                    Task {
                        await run?.send()
                        land()
                    }
                }
                MainButton(title: t("Done"), kind: .quiet, action: onDone)
            } else if latest.status == .failed || latest.status == .declined {
                MainButton(title: t("Try again"), action: onAgain)
                MainButton(title: t("Done"), kind: .quiet, action: onDone)
            } else {
                HStack(spacing: 10) {
                    MainButton(title: t("Done"), action: onDone)
                    if latest.status == .success {
                        ShareLink(item: t.receipt(latest)) {
                            Image(systemName: "square.and.arrow.up")
                                .font(.system(size: 22, weight: .medium))
                                .frame(width: 60, height: 60)
                                .overlay {
                                    RoundedRectangle(cornerRadius: Metrics.control, style: .continuous)
                                        .strokeBorder(page.ink, lineWidth: 1.5)
                                }
                        }
                        .accessibilityLabel(t("Share receipt"))
                    }
                }
            }
        }
        .padding(.horizontal, Metrics.gutter)
        .padding(.vertical, 10)
    }
}

/// The facts of a payment, the same wherever it is shown.
struct Receipt: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let payment: Payment

    var body: some View {
        VStack(spacing: 0) {
            fact(t("UPI ID"), payment.payee.upiID, canCopy: true)
            if let account = session.accounts.first(where: { $0.id == payment.accountID }) {
                fact(t(payment.direction == .received ? "Into" : "From"), "\(account.bankName) \(account.last4)")
            }
            fact(t("Time"), t.stamp(payment.updatedAt))
            if let note = payment.note { fact(t("Note"), note) }
            if let reference = payment.bankReference { fact(t("Test reference"), reference, canCopy: true) }
        }
    }

    private func fact(_ name: String, _ value: String, canCopy: Bool = false) -> some View {
        VStack(spacing: 0) {
            Rectangle().fill(page.rule).frame(height: 1)
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 12) {
                    Text(name).foregroundStyle(page.muted)
                    Spacer(minLength: 12)
                    Text(value).lineLimit(1)
                }
                VStack(alignment: .leading, spacing: 0) {
                    Text(name).foregroundStyle(page.muted)
                    Text(value)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .face(.small)
            .padding(.vertical, 11)
        }
        .contentShape(Rectangle())
        .contextMenu {
            if canCopy {
                Button(t("Copy"), systemImage: "doc.on.doc") { UIPasteboard.general.string = value }
            }
        }
        .accessibilityElement(children: .combine)
    }
}
