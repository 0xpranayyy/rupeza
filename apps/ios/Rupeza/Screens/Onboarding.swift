import RupezaCore
import SwiftUI

/// From first launch to a linked account, as one movement. The rosette stays on screen throughout and turns with
/// each thing done; only what surrounds it changes.
struct Onboarding: View {
    enum Step: Int, Comparable {
        case welcome, number, code, device, bank
        static func < (a: Step, b: Step) -> Bool { a.rawValue < b.rawValue }
    }

    @Environment(Session.self) private var session
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var step = Step.welcome
    @State private var phone = ""
    @State private var notches = 0
    @State private var isWorking = false
    @State private var problem: Message?

    var body: some View {
        VStack(spacing: 0) {
            if step == .welcome {
                Welcome { go(to: .number) }.transition(.opacity)
            } else {
                TopBar(exit: .back) { back() }
                Progress(done: step.rawValue, of: Step.bank.rawValue)
                Rosette(mood: isWorking ? .sending : problem == nil ? .resting : .faded, notches: notches)
                    .frame(maxWidth: step == .device ? 300 : 148)
                    .padding(.vertical, 8)
                Group {
                    switch step {
                    case .welcome: EmptyView()
                    case .number: NumberStep(isWorking: isWorking) { person in await send(to: person) }
                    case .code:
                        CodeStep(
                            phone: phone, notches: $notches, isWorking: isWorking, problem: $problem, submit: verify)
                    case .device: DeviceStep(isWorking: isWorking) { await checkDevice() }
                    case .bank: BankStep(isWorking: $isWorking, notches: $notches, problem: $problem)
                    }
                }
                .transition(.opacity.combined(with: .offset(y: still ? 0 : 18)))
                if let problem { Trouble(message: problem).padding(.bottom, 12) }
            }
        }
        .printed()
        .animation(still ? .easeOut(duration: 0.15) : .settle, value: step)
        .animation(.easeOut(duration: 0.2), value: problem)
        .onAppear {
            // Carries on from wherever this person stopped.
            guard let profile = session.profile else { return }
            step = profile.isDeviceChecked ? .bank : .device
        }
    }

    private func go(to next: Step) {
        problem = nil
        notches += 1
        step = next
    }

    private func back() {
        guard !isWorking, let before = Step(rawValue: step.rawValue - 1) else { return }
        problem = nil
        notches -= 1
        // The phone is checked already, or the number has changed: either way, start from the number.
        step = before > .number ? .number : before
    }

    /// Runs one piece of work, and says plainly if it didn't happen.
    private func work(_ job: () async throws -> Void) async -> Bool {
        guard !isWorking else { return false }
        isWorking = true
        problem = nil
        defer { isWorking = false }
        do {
            try await job()
            return true
        } catch {
            problem = t.message(for: error)
            Feedback.refuse()
            return false
        }
    }

    private func send(to phone: String) async {
        self.phone = phone
        if await work({ try await session.provider.requestCode(phone: phone) }) { go(to: .code) }
    }

    private func verify(_ code: String) async {
        let isRight = await work { session.signedIn(try await session.provider.verify(phone: phone, code: code)) }
        if isRight { go(to: .device) }
    }

    private func checkDevice() async {
        guard await work({ try await session.provider.checkDevice() }) else { return }
        Feedback.armed()
        go(to: .bank)
        // Someone who linked an account before goes straight home.
        await session.refreshProfile()
    }
}

/// The notes in a wallet, which is what the whole app is made of.
private struct Welcome: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var isOut = false
    let onStart: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 6) {
                Mark().fill(page.ink).frame(width: 34, height: 34).padding(.leading, -7)
                Text(verbatim: "rupeza").font(.custom("HostGrotesk-SemiBold", fixedSize: 28)).tracking(-1)
                Spacer()
                TestMode()
            }
            .accessibilityElement(children: .combine)
            .padding(.horizontal, Metrics.gutter)
            .frame(minHeight: 48)

            GeometryReader { box in
                let gap = box.size.height / CGFloat(Note.all.count + 1)
                ForEach(Array(Note.all.dropLast().enumerated()), id: \.offset) { place, note in
                    Sheaf(note: note)
                        .frame(width: box.size.width * 1.12, height: box.size.height)
                        .rotationEffect(.degrees(-7))
                        .offset(
                            x: -box.size.width * 0.06,
                            y: isOut || still ? gap * (CGFloat(place) + 0.7) : box.size.height * 1.3
                        )
                        .animation(
                            still ? nil : .spring(response: 0.62, dampingFraction: 0.8).delay(Double(place) * 0.055),
                            value: isOut)
                }
            }
            .clipped()
            .accessibilityHidden(true)

            Text(t("Money in motion"))
                .face(.hero)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, Metrics.gutter)
                .padding(.top, 24)
            Text(t("Scan, pay and get on with your day."))
                .face(.body)
                .foregroundStyle(page.muted)
                .padding(.horizontal, Metrics.gutter)
                .padding(.bottom, 22)
            MainButton(title: t("Get started"), action: onStart)
                .padding(.horizontal, Metrics.gutter)
                .padding(.bottom, 12)
        }
        .onAppear { isOut = true }
    }
}

/// One note, seen from above in a pile.
private struct Sheaf: View {
    @Environment(\.colorScheme) private var scheme
    let note: Note

    var body: some View {
        let page = Page.on(note, dark: scheme == .dark)
        RoundedRectangle(cornerRadius: 18, style: .continuous)
            .fill(page.ground)
            .overlay(alignment: .topTrailing) {
                Image(.rosetteInner)
                    .resizable()
                    .foregroundStyle(page.ink)
                    .opacity(0.5)
                    .frame(width: 230, height: 230)
                    .offset(x: 24, y: -40)
            }
            .overlay(alignment: .topLeading) {
                Text(note.from.formatted)
                    .font(.custom("HostGrotesk-Medium", fixedSize: 34))
                    .foregroundStyle(page.ink)
                    .padding(.leading, 36)
                    .padding(.top, 14)
            }
            .overlay { RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(page.rule) }
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
}

private struct Progress: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let done: Int
    let of: Int

    var body: some View {
        HStack(spacing: 6) {
            ForEach(1...of, id: \.self) { part in
                Capsule().fill(part <= done ? page.ink : page.rule).frame(height: 4)
            }
        }
        .padding(.horizontal, Metrics.gutter)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(t("Page {page} of {total}", ["page": "\(done)", "total": "\(of)"]))
    }
}

/// The question, then what it's for.
private struct Ask: View {
    @Environment(\.page) private var page
    let title: String
    let detail: String

    var body: some View {
        VStack(spacing: 4) {
            Text(title).face(.title).accessibilityAddTraits(.isHeader)
            Text(detail).face(.body).foregroundStyle(page.muted)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .padding(.horizontal, Metrics.gutter)
        .padding(.bottom, 14)
    }
}

/// What went wrong, in words and a sign, never by colour alone.
struct Trouble: View {
    @Environment(\.page) private var page
    let message: Message

    var body: some View {
        Label {
            Text("\(message.title). \(message.body)")
        } icon: {
            Image(systemName: "exclamationmark.triangle")
        }
        .face(.small)
        .foregroundStyle(page.negative)
        .padding(.horizontal, Metrics.gutter)
        .transition(.opacity)
    }
}

private struct NumberStep: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let isWorking: Bool
    let onPick: (String) async -> Void

    var body: some View {
        ScrollView {
            Ask(
                title: t("What’s your number?"), detail: t("Test mode only accepts the sample numbers listed below."))
            VStack(spacing: 0) {
                ForEach(Samples.people) { person in
                    Button {
                        Feedback.press()
                        Task { await onPick(person.phone) }
                    } label: {
                        Line(title: person.phone.spaced, detail: t(person.about)) {
                            Image(systemName: "arrow.right").foregroundStyle(page.muted)
                        }
                    }
                    .buttonStyle(Pressable())
                    Divider().overlay(page.rule)
                }
            }
            .disabled(isWorking)
            .padding(.horizontal, Metrics.gutter)
        }
    }
}

extension String {
    /// 5550000001 reads as 55500 00001, the way numbers are said in India.
    var spaced: String { count == 10 ? "\(prefix(5)) \(suffix(5))" : self }
}

private struct CodeStep: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let phone: String
    @Binding var notches: Int
    let isWorking: Bool
    @Binding var problem: Message?
    let submit: (String) async -> Void
    @State private var code = ""

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                Ask(title: t("Enter the code"), detail: t("For {phone}", ["phone": phone.spaced]))
                HStack(spacing: 14) {
                    ForEach(0..<Samples.code.count, id: \.self) { place in
                        Circle()
                            .strokeBorder(page.ink, lineWidth: 1.5)
                            .background(Circle().fill(place < code.count ? page.ink : .clear))
                            .frame(width: 15, height: 15)
                            .scaleEffect(place == code.count - 1 ? 1.25 : 1)
                    }
                }
                .animation(.spring(response: 0.25, dampingFraction: 0.5), value: code)
                .padding(.vertical, 8)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(t("Six-digit code"))
                .accessibilityValue("\(code.count)")
                HStack(spacing: 10) {
                    Text(t("Your test code is {code}", ["code": Samples.code]))
                    Button(t("Fill it in")) { set(Samples.code) }
                        .underline()
                        .frame(minHeight: 44)
                }
                .face(.small)
                Text(t("No SMS is sent in test mode. Never type a real bank OTP here."))
                    .face(.small)
                    .foregroundStyle(page.muted)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, Metrics.gutter)
            }
            Keypad(hasPoint: false) { key in
                switch key {
                case .digit(let digit): set(code + "\(digit)")
                case .delete: set(String(code.dropLast()))
                case .point: break
                }
            } onClear: {
                set("")
            }
            .disabled(isWorking)
            .padding(.horizontal, Metrics.gutter)
        }
    }

    private func set(_ next: String) {
        guard !isWorking, next.count <= Samples.code.count else { return }
        notches += next.count - code.count
        code = next
        problem = nil
        guard code.count == Samples.code.count else { return }
        // The last digit is the button.
        Task {
            await submit(code)
            if problem != nil { code = "" }
        }
    }
}

private struct DeviceStep: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let isWorking: Bool
    let onCheck: () async -> Void

    var body: some View {
        ScrollView {
            Ask(
                title: t("Tie Rupeza to this phone"),
                detail: t("Your UPI IDs will only work here, with your SIM inside."))
        }
        Text(t("In test mode no SMS is sent.")).face(.small).foregroundStyle(page.muted).padding(.bottom, 12)
        MainButton(title: t("Verify this phone"), isWorking: isWorking) { Task { await onCheck() } }
            .padding(.horizontal, Metrics.gutter)
            .padding(.bottom, 12)
    }
}

/// Finds and links an account. Used at the start and again from You.
struct BankStep: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Binding var isWorking: Bool
    @Binding var notches: Int
    @Binding var problem: Message?
    var onLinked: () -> Void = {}
    @State private var found: (bank: Bank, accounts: [Account])?

    var body: some View {
        ScrollView {
            if let found {
                Ask(title: t("Found at {bank}", ["bank": found.bank.name]), detail: t("Choose an account"))
                list(found.accounts) { account in
                    let isLinked = session.accounts.contains(account)
                    row(
                        t("Account ending {digits}", ["digits": account.last4]),
                        detail: isLinked ? t("Already linked") : t(account.kind == .savings ? "Savings" : "Current")
                    ) {
                        try await session.provider.link(account)
                        Feedback.armed()
                        await session.refreshProfile()
                        onLinked()
                    }
                    .disabled(isLinked)
                }
                MainButton(title: t("Try another bank"), kind: .quiet) { self.found = nil }
            } else {
                Ask(
                    title: t("Choose your bank"),
                    detail: t("We’ll look for accounts on your number. These banks are made up for testing."))
                list(Samples.banks) { bank in
                    row(bank.name) { found = (bank, try await session.provider.findAccounts(at: bank)) }
                }
            }
        }
        .animation(.settle, value: found?.bank)
    }

    private func list<Item: Identifiable>(_ items: [Item], @ViewBuilder row: @escaping (Item) -> some View) -> some View
    {
        VStack(spacing: 0) {
            ForEach(items) { item in
                row(item)
                Divider().overlay(page.rule)
            }
        }
        .disabled(isWorking)
        .padding(.horizontal, Metrics.gutter)
    }

    private func row(_ title: String, detail: String? = nil, work: @escaping () async throws -> Void) -> some View {
        Button {
            Feedback.press()
            Task {
                isWorking = true
                problem = nil
                do {
                    try await work()
                    notches += 1
                } catch {
                    problem = t.message(for: error)
                    Feedback.refuse()
                }
                isWorking = false
            }
        } label: {
            Line(title: title, detail: detail) {
                Image(systemName: "arrow.right").foregroundStyle(page.muted)
            }
        }
        .buttonStyle(Pressable())
    }
}
