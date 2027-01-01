import RupezaCore
import SwiftUI

/// One payment, from finding someone to the receipt. It is a single screen that changes, not a stack of them, over one
/// light that is never cut: it goes up as the money leaves and comes to rest in the colour of the answer.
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
    @State private var sea = Sea()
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
                Scan(onClose: { dismiss() }, onFind: { step = .find }, onFound: found).transition(.swap(still))
            case .find:
                Find(onClose: { dismiss() }, onFound: { found($0, nil, nil) }).transition(.swap(still))
            case .amount(let payee, let preset, let note):
                AmountStep(
                    payee: payee, preset: preset, presetNote: note, amount: $amount, space: space,
                    onClose: { dismiss() }, onApproved: { step = .result($0) }
                )
                .transition(.swap(still))
            case .result(let payment):
                Result(payment: payment, space: space, onDone: { dismiss() }) {
                    // A new payment, which needs its own approval.
                    found(payment.payee, payment.amount, payment.note)
                }
                .transition(.swap(still))
            }
        }
        .afloat(on: sea)
        .animation(still ? .easeOut(duration: 0.15) : .settle, value: step)
        .onChange(of: step, initial: true) { _, step in
            switch step {
            // Just showing over the edge, out of the way of the camera.
            case .scan: sea.wait(toward: .amount, height: 0.13)
            case .find: sea.turn(to: .none)
            case .amount: sea.turn(to: .amount)
            case .result: break
            }
        }
    }

    private func found(_ payee: Payee, _ amount: Paise?, _ note: String?) {
        self.amount = amount ?? .zero
        step = .amount(payee, preset: amount, note: note)
    }
}

/// Everything about a payment in one place, so approving it is the very next step.
private struct AmountStep: View {
    @Environment(Session.self) private var session
    @Environment(Sea.self) private var sea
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
        ZStack {
            // Kept while approving, so going back finds everything as it was.
            form
                .opacity(waiting == nil ? 1 : 0)
                .disabled(waiting != nil)
                .accessibilityHidden(waiting != nil)
            if let payment = waiting {
                Review(
                    payment: payment, account: account, space: space,
                    warning: past.flatMap { t.secondLook(payment.amount, past: $0) },
                    onBack: {
                        waiting = nil
                        sea.turn(to: .amount)
                    }, onApprove: { onApproved(payment) }
                )
                .transition(.swap(still))
            }
        }
        .animation(still ? .easeOut(duration: 0.15) : .settle, value: waiting?.id)
        .onAppear {
            guard typed.isEmpty, note.isEmpty else { return }
            if let preset { typed = preset.typed }
            note = presetNote ?? ""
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

    private var form: some View {
        Lit(light: .amount) {
            TopBar(exit: .close, onExit: onClose)
        } heart: {
            VStack(spacing: 2) {
                name
                AmountText(amount: amount, typed: Key.shown(typed), size: 84)
                    .opacity(typed.isEmpty ? 0.45 : 1)
                    .matchedGeometryEffect(id: "amount", in: space, properties: .position, isSource: waiting == nil)
                    .modifier(Shake(times: CGFloat(shakes)))
            }
            .multilineTextAlignment(.center)
        } rest: { isShort in
            VStack(spacing: 0) {
                VStack(spacing: 0) {
                    aside.frame(minHeight: 22, alignment: .top).multilineTextAlignment(.center)
                    Spacer(minLength: 0)
                    belowAmount.frame(minHeight: 46)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, Metrics.gutter)
                footer(isShort: isShort)
            }
        }
    }

    private var name: some View {
        VStack(spacing: 1) {
            Text(payee.name).face(.heading).lineLimit(2).minimumScaleFactor(0.7)
            Label(t("Bank-verified name"), systemImage: "checkmark.seal.fill").face(.small)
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
            .face(.small)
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
                Keypad(height: isShort ? 44 : 58, onKey: { press($0) }, onClear: { set("") }).disabled(isStarting)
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
        withAnimation(still ? nil : .spring(response: 0.3, dampingFraction: 0.8)) {
            typed = next
            amount = Key.amount(next)
        }
        problem = nil
        // One digit more is ten times the money, so that is felt.
        if amount >= .rupees(1000), before < .rupees(1000) { Feedback.tick() }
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
                sea.wait(toward: .moving)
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

/// An amount they've been paid before.
private struct Usual: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let amount: Paise
    let action: () -> Void

    var body: some View {
        Button {
            Feedback.key()
            action()
        } label: {
            Text(amount.formatted)
                .face(.strong)
                .padding(.horizontal, 16)
                .frame(minHeight: 44)
                .background(page.ink.opacity(0.1), in: RoundedRectangle(cornerRadius: Metrics.tile, style: .continuous))
        }
        .buttonStyle(Pressable(give: 0.93))
        .accessibilityLabel(t("Use {amount}, as before", ["amount": amount.spoken(t.tongue)]))
    }
}

extension AnyTransition {
    /// One set of words gives way to the next through a blur, as if the wave had washed over them.
    static func swap(_ still: Bool) -> AnyTransition { still ? .opacity : AnyTransition(.blurReplace) }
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

/// The last look before money moves. The wave waits at the bottom and follows the finger: nothing is paid by a tap.
private struct Review: View {
    @Environment(Sea.self) private var sea
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let payment: Payment
    let account: Account?
    let space: Namespace.ID
    let warning: String?
    let onBack: () -> Void
    let onApprove: () -> Void

    var body: some View {
        Lit(light: .moving, isLit: false) {
            TopBar(exit: .back, onExit: onBack)
        } heart: {
            VStack(spacing: 3) {
                Text(t("You’re paying")).face(.small).foregroundStyle(page.muted)
                Text(payment.payee.name).face(.title).lineLimit(2).minimumScaleFactor(0.6)
                    .accessibilityAddTraits(.isHeader)
                Label(t("Bank-verified name"), systemImage: "checkmark.seal.fill").face(.small)
                AmountText(amount: payment.amount, size: 104)
                    .matchedGeometryEffect(id: "amount", in: space, properties: .position)
                Text(payment.payee.upiID).face(.small).foregroundStyle(page.muted).lineLimit(1).truncationMode(.middle)
                if let account {
                    Text(t("From {account}", ["account": "\(account.bankName) \(account.last4)"])).face(.small)
                        .foregroundStyle(page.muted)
                }
            }
            .multilineTextAlignment(.center)
        } rest: { isShort in
            SwipeToPay(
                label: t("Approve {amount}", ["amount": payment.amount.formatted]), height: isShort ? 104 : 168,
                onPay: pay
            ) {
                VStack(spacing: 12) {
                    if let warning { Label(warning, systemImage: "exclamationmark.triangle").face(.strong) }
                    Text(
                        t(
                            "This is a test approval. In the live app your bank’s own secure screen opens here for your UPI PIN. Don’t type your PIN anywhere in this build."
                        )
                    )
                    .face(.small)
                    .foregroundStyle(page.muted)
                }
                .multilineTextAlignment(.center)
                .padding(.horizontal, 28)
            }
        }
    }

    private func pay() {
        Feedback.sent()
        sea.carry(.moving, and: .following)
        onApprove()
    }
}

/// The lower part of the screen, all of it a handle. With VoiceOver, Switch Control or reduced motion it is a plain
/// button that does the same thing.
private struct SwipeToPay<Above: View>: View {
    @Environment(Sea.self) private var sea
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.accessibilityVoiceOverEnabled) private var hasVoiceOver
    @Environment(\.accessibilitySwitchControlEnabled) private var hasSwitchControl
    let label: String
    let height: CGFloat
    let onPay: () -> Void
    @ViewBuilder var above: Above
    @State private var step = 0
    @State private var isDone = false

    /// Points from the start of a swipe to where letting go pays, and how many ticks are felt on the way.
    private static var far: CGFloat { 130 }
    private static var steps: Int { 4 }

    private var isButton: Bool { still || hasVoiceOver || hasSwitchControl }
    private var isArmed: Bool { step == Self.steps }

    var body: some View {
        VStack(spacing: 0) {
            ScrollView { above.frame(maxWidth: .infinity) }.scrollBounceBehavior(.basedOnSize)
            if isButton {
                MainButton(title: label, action: pay).padding(Metrics.gutter)
            } else {
                VStack(spacing: 6) {
                    Image(systemName: isArmed ? "checkmark" : "chevron.up").font(.system(size: 22, weight: .semibold))
                        .frame(height: 26)
                    Text(t(isArmed ? "Let go to pay" : "Swipe up to pay")).face(.strong)
                }
                .frame(maxWidth: .infinity)
                .frame(minHeight: height, alignment: .bottom)
                .padding(.bottom, 20)
                .contentShape(Rectangle())
                .gesture(swipe)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(label)
                .accessibilityAddTraits(.isButton)
                .accessibilityAction(.default, pay)
            }
        }
    }

    private var swipe: some Gesture {
        DragGesture(minimumDistance: 4)
            .onChanged { drag in
                guard !isDone else { return }
                let up = max(0, -drag.translation.height)
                sea.pull(Double(up / (Self.far * 2)))
                let reached = min(Self.steps, Int(up / Self.far * CGFloat(Self.steps)))
                if reached > step { reached == Self.steps ? Feedback.armed() : Feedback.tick() }
                step = reached
            }
            .onEnded { _ in
                guard !isDone else { return }
                if isArmed {
                    pay()
                } else {
                    step = 0
                    sea.letGo()
                }
            }
    }

    private func pay() {
        guard !isDone else { return }
        isDone = true
        onPay()
    }
}

/// The moment the app is for. Waves go up while the money is on its way. The last one leaves the colour of the answer.
private struct Result: View {
    @Environment(Session.self) private var session
    @Environment(Sea.self) private var sea
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    let payment: Payment
    let space: Namespace.ID
    let onDone: () -> Void
    let onAgain: () -> Void
    @State private var run: PaymentRun?
    /// The first wave has passed the words, so they can be in the ink for light.
    @State private var isLit = false
    @State private var splitting: Split?

    private var stage: PaymentRun.Stage { run?.stage ?? .sending }
    private var latest: Payment { if case .known(let payment, _) = stage { payment } else { payment } }
    private var isChecking: Bool { if case .known(_, true) = stage { true } else { false } }
    private var isSending: Bool { stage == .sending }
    private var isUnsent: Bool { if case .unsent = stage { true } else { false } }
    private var limit: UPIError? { if case .unsent(let limit) = stage { limit } else { nil } }
    private var light: Light { .result(of: isUnsent ? nil : latest.status) }

    /// Short enough for the heart of the light. The full words are underneath.
    private var word: (text: String, icon: String?, color: Color) {
        let page = Page.heart
        if isSending { return (t("Sending"), nil, page.ink) }
        if isUnsent { return (t("Not sent"), "exclamationmark.triangle", page.negative) }
        return latest.verdict(t)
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
        Lit(light: isSending ? .moving : light, isLit: isLit) {
            TopBar()
        } heart: {
            if isSending { sending.transition(.swap(still)) } else { answer.transition(.swap(still)) }
        } rest: { _ in
            if !isSending {
                VStack(spacing: 0) {
                    ScrollView {
                        VStack(spacing: 14) {
                            words
                            Receipt(payment: latest, showsPayee: true)
                        }
                        .padding(.horizontal, Metrics.gutter)
                    }
                    .scrollIndicators(.hidden)
                    .scrollBounceBehavior(.basedOnSize)
                    footer
                }
                .transition(still ? .opacity : .opacity.combined(with: .offset(y: 24)))
            }
        }
        .animation(still ? .easeOut(duration: 0.15) : .settle, value: stage)
        .task {
            guard run == nil else { return }
            withAnimation(still ? nil : .easeOut(duration: 0.2).delay(0.12)) { isLit = true }
            // With reduced motion nothing was waiting, so the light is set here.
            if still { sea.carry(.moving, and: .moving) }
            let run = PaymentRun(provider: session.provider, id: payment.id)
            self.run = run
            await run.send()
            land()
        }
        .onChange(of: stage) { _, stage in
            if stage != .sending { sea.turn(to: light) }
        }
        .fullScreenCover(item: $splitting) { SplitScreen(split: $0) }
        // Leaving halfway through would leave someone wondering. It lasts seconds.
        .interactiveDismissDisabled()
    }

    /// Sound and touch arrive with the picture, not before it.
    private func land() {
        if isUnsent { Feedback.refuse() } else { Feedback.result(latest.status) }
        AccessibilityNotification.Announcement("\(message.title). \(message.body)").post()
        Task { await session.load() }
    }

    private var sending: some View {
        VStack(spacing: 4) {
            figure(104)
            Text(t("Sending to {name}", ["name": payment.payee.name])).face(.strong).lineLimit(2)
        }
        .multilineTextAlignment(.center)
        .accessibilityElement(children: .combine)
    }

    private var answer: some View {
        Verdict(word: word) { figure(84) }
    }

    private func figure(_ size: CGFloat) -> some View {
        AmountText(amount: payment.amount, size: size)
            .matchedGeometryEffect(id: "amount", in: space, properties: .position)
    }

    private var words: some View {
        VStack(spacing: 4) {
            if latest.status != .success || isUnsent {
                if message.title != word.text { Text(message.title).face(.strong) }
                Text(message.body).face(.body)
            }
            if run?.checkFailed == true {
                Text(t("We couldn’t check just now. Try once you’re connected.")).face(.strong)
            }
            Text(t("Test payment. No real money moved.")).face(.small).foregroundStyle(page.muted)
        }
        .multilineTextAlignment(.center)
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
                    sea.carry(.moving, and: .following)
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
                if Split.canSplit(latest) {
                    MainButton(title: t("Split with others"), kind: .quiet) {
                        splitting = session.split(of: latest) ?? Split(of: latest)
                    }
                }
            }
        }
        .padding(.horizontal, Metrics.gutter)
        .padding(.vertical, 10)
    }
}

extension Payment {
    /// How it ended in a word, for the heart of the light. Always with an icon, never by colour alone.
    func verdict(_ t: Phrasebook) -> (text: String, icon: String?, color: Color) {
        let page = Page.heart
        return switch status {
        case .success where direction == .received: (t("Received"), "arrow.down.circle.fill", page.positive)
        case .success: (t("Paid"), "checkmark.circle.fill", page.positive)
        case .failed, .declined: (t("Not paid"), "exclamationmark.triangle", page.negative)
        case .reversed: (t("Returned"), "arrow.uturn.backward", page.ink)
        case .created, .awaitingPin, .pending: (t("Checking"), "clock", page.ink)
        }
    }
}

/// The verdict and the amount, in the heart of the light.
struct Verdict<Amount: View>: View {
    let word: (text: String, icon: String?, color: Color)
    @ViewBuilder var amount: Amount

    var body: some View {
        VStack(spacing: 2) {
            HStack(spacing: 7) {
                if let icon = word.icon { Image(systemName: icon) }
                Text(word.text).lineLimit(1).minimumScaleFactor(0.7)
            }
            .face(.heading)
            .foregroundStyle(word.color)
            amount
        }
        .accessibilityElement(children: .combine)
    }
}

/// The facts of a payment, the same wherever it is shown.
struct Receipt: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let payment: Payment
    /// Where the name isn't already above it.
    var showsPayee = false

    var body: some View {
        VStack(spacing: 0) {
            if showsPayee { fact(t(payment.direction == .received ? "From" : "To"), payment.payee.name) }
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
