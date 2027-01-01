import RupezaCore
import SwiftUI

/// From first launch to a linked account, on one light. It sinks to make room for what each step needs, and rises
/// again when someone is let in.
struct Onboarding: View {
    enum Step: Int, Comparable {
        case welcome, number, code, device, bank, done
        static func < (a: Step, b: Step) -> Bool { a.rawValue < b.rawValue }
    }

    @Environment(Session.self) private var session
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.dynamicTypeSize) private var type
    @State private var sea = Sea(.welcome)
    @State private var step = Step.welcome
    @State private var phone = ""
    @State private var code = ""
    @State private var found: BankStep.Found?
    @State private var linked: Account?
    @State private var isWorking = false
    @State private var problem: Message?

    private var light: Light {
        // Large words need more of the plain page under the light.
        let isLarge = type >= .xxLarge
        return switch step {
        case .welcome: isLarge ? .step : .welcome
        case .number, .code, .bank: .step
        case .device, .done: isLarge ? .step : .arrival
        }
    }

    var body: some View {
        ZStack {
            if step == .welcome {
                Welcome { go(to: .number) }.transition(.swap(still))
            } else {
                steps.transition(.swap(still))
            }
        }
        .afloat(on: sea)
        .animation(still ? .easeOut(duration: 0.15) : .settle, value: step)
        .animation(.easeOut(duration: 0.2), value: problem)
        .onChange(of: light) { _, light in sea.turn(to: light) }
        .onChange(of: isWorking && step == .device) { _, isChecking in
            if isChecking { sea.carry(.following, and: .arrival) } else { sea.turn(to: light) }
        }
        .onAppear {
            // Carries on from wherever this person stopped.
            guard let profile = session.profile else { return }
            step = profile.isDeviceChecked ? .bank : .device
        }
    }

    private var steps: some View {
        Lit(light: light) {
            if step == .done { TopBar() } else { TopBar(exit: .back) { back() } }
        } heart: {
            VStack(spacing: 10) {
                Ask(message: question)
                if step == .code { Dots(count: code.count) }
            }
            .id(step)
            .transition(.swap(still))
        } rest: { isShort in
            VStack(spacing: 0) {
                if step != .done { Progress(done: step.rawValue, of: Step.bank.rawValue) }
                Group {
                    switch step {
                    case .welcome: EmptyView()
                    case .number: NumberStep(isWorking: isWorking) { person in await send(to: person) }
                    case .code: CodeStep(isWorking: isWorking, isShort: isShort, code: code) { set($0) }
                    case .device: DeviceStep(isWorking: isWorking) { await checkDevice() }
                    case .bank:
                        BankStep(isWorking: $isWorking, found: $found, problem: $problem) { account in
                            linked = account
                            go(to: .done)
                        }
                    case .done: Done(account: linked) { await session.refreshProfile() }
                    }
                }
                .transition(.opacity)
                if let problem { Trouble(message: problem).padding(.vertical, 10) }
            }
        }
    }

    private var question: Message {
        switch step {
        case .welcome: Message(title: t("Money in motion"), body: "")
        case .number:
            Message(title: t("What’s your number?"), body: t("Test mode only accepts the sample numbers listed below."))
        case .code: Message(title: t("Enter the code"), body: t("For {phone}", ["phone": phone.spaced]))
        case .device:
            Message(
                title: t("Tie Rupeza to this phone"), body: t("Your UPI IDs will only work here, with your SIM inside.")
            )
        case .bank: BankStep.question(found, t)
        case .done:
            Message(
                title: t(
                    "You’re in, {name}",
                    ["name": session.profile?.name.split(separator: " ").first.map(String.init) ?? ""]), body: "")
        }
    }

    private func go(to next: Step) {
        problem = nil
        step = next
    }

    private func back() {
        guard !isWorking, let before = Step(rawValue: step.rawValue - 1) else { return }
        problem = nil
        if step == .bank, found != nil {
            found = nil
            return
        }
        code = ""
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
        code = ""
        if await work({ try await session.provider.requestCode(phone: phone) }) { go(to: .code) }
    }

    private func set(_ next: String) {
        guard !isWorking, next.count <= Samples.code.count else { return }
        code = next
        problem = nil
        // The last digit is the button.
        if code.count == Samples.code.count { Task { await verify() } }
    }

    private func verify() async {
        let isRight = await work { session.signedIn(try await session.provider.verify(phone: phone, code: code)) }
        if isRight { go(to: .device) } else { code = "" }
    }

    private func checkDevice() async {
        guard await work({ try await session.provider.checkDevice() }) else { return }
        Feedback.armed()
        go(to: .bank)
        // Someone who linked an account before goes straight home.
        await session.refreshProfile()
    }
}

private struct Welcome: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Environment(\.colorScheme) private var scheme
    let onStart: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            TopBar().inked(.bar(dark: scheme == .dark))
            Spacer(minLength: 0)
            HStack(spacing: 4) {
                Mark().fill(page.ink).frame(width: 30, height: 30).padding(.leading, -6)
                Text(verbatim: "Rupeza").font(.custom("HostGrotesk-SemiBold", fixedSize: 21)).tracking(-0.5)
            }
            .accessibilityElement(children: .combine)
            .padding(.bottom, 8)
            Text(t("Money in motion"))
                .face(.hero)
                .minimumScaleFactor(0.6)
                .accessibilityAddTraits(.isHeader)
            Text(t("Scan, pay and get on with your day."))
                .face(.body)
                .padding(.top, 6)
                .padding(.bottom, 24)
            MainButton(title: t("Get started"), action: onStart).padding(.bottom, 12)
        }
        .padding(.horizontal, Metrics.gutter)
    }
}

/// The last step: the UPI ID that is now theirs, and where its money goes.
private struct Done: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let account: Account?
    let onHome: () async -> Void
    @State private var isOpening = false

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Spacer(minLength: 0)
            Text(t("Your UPI ID")).face(.body)
            Text(session.profile?.upiID ?? "").face(.heading).lineLimit(1).minimumScaleFactor(0.5)
            if let account {
                Text(
                    t("Money sent here goes to {account}.", ["account": "\(account.bankName) \(account.last4)"])
                )
                .face(.body).foregroundStyle(page.muted)
            }
            MainButton(title: t("Go to home"), isWorking: isOpening) {
                isOpening = true
                Task {
                    await onHome()
                    isOpening = false
                }
            }
            .padding(.top, 22)
            .padding(.bottom, 12)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Metrics.gutter)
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
                Capsule().fill(part <= done ? page.ink : page.ink.opacity(0.25)).frame(height: 4)
            }
        }
        .padding(.horizontal, Metrics.gutter)
        .padding(.bottom, 6)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(t("Page {page} of {total}", ["page": "\(done)", "total": "\(of)"]))
    }
}

/// The question, then what it's for.
private struct Ask: View {
    let message: Message

    var body: some View {
        VStack(spacing: 4) {
            Text(message.title).face(.title).lineLimit(3).accessibilityAddTraits(.isHeader)
            if !message.body.isEmpty { Text(message.body).face(.body).lineLimit(4) }
        }
        .minimumScaleFactor(0.7)
        .multilineTextAlignment(.center)
        .frame(maxWidth: 300)
    }
}

private struct Dots: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let count: Int

    var body: some View {
        HStack(spacing: 14) {
            ForEach(0..<Samples.code.count, id: \.self) { place in
                Circle()
                    .strokeBorder(page.ink, lineWidth: 1.5)
                    .background(Circle().fill(place < count ? page.ink : .clear))
                    .frame(width: 15, height: 15)
                    .scaleEffect(place == count - 1 ? 1.25 : 1)
            }
        }
        .animation(.spring(response: 0.25, dampingFraction: 0.5), value: count)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(t("Six-digit code"))
        .accessibilityValue("\(count)")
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
    let isWorking: Bool
    let isShort: Bool
    let code: String
    let onChange: (String) -> Void

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(spacing: 0) {
                    ViewThatFits {
                        HStack(spacing: 10) { hint }
                        VStack(spacing: 0) { hint }
                    }
                    .face(.small)
                    Text(t("No SMS is sent in test mode. Never type a real bank OTP here."))
                        .face(.small)
                        .foregroundStyle(page.muted)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                .padding(.horizontal, Metrics.gutter)
            }
            .scrollBounceBehavior(.basedOnSize)
            Keypad(height: isShort ? 46 : 60, hasPoint: false) { key in
                switch key {
                case .digit(let digit): onChange(code + "\(digit)")
                case .delete: onChange(String(code.dropLast()))
                case .point: break
                }
            } onClear: {
                onChange("")
            }
            .disabled(isWorking)
            .padding(.horizontal, Metrics.gutter)
        }
    }

    @ViewBuilder private var hint: some View {
        Text(t("Your test code is {code}", ["code": Samples.code]))
        Button(t("Fill it in")) { onChange(Samples.code) }.underline().frame(minHeight: 44)
    }
}

private struct DeviceStep: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let isWorking: Bool
    let onCheck: () async -> Void

    var body: some View {
        VStack(spacing: 12) {
            Spacer(minLength: 0)
            Text(t("In test mode no SMS is sent.")).face(.small).foregroundStyle(page.muted)
            MainButton(title: t("Verify this phone"), isWorking: isWorking) { Task { await onCheck() } }
        }
        .padding(.horizontal, Metrics.gutter)
        .padding(.bottom, 12)
    }
}

/// Finds and links an account. Used at the start and again from You.
struct BankStep: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    struct Found {
        let bank: Bank
        let accounts: [Account]
    }

    @Binding var isWorking: Bool
    @Binding var found: Found?
    @Binding var problem: Message?
    let onLinked: (Account) -> Void

    /// What is being asked, shown by whoever shows this list.
    static func question(_ found: Found?, _ t: Phrasebook) -> Message {
        if let found {
            return Message(title: t("Found at {bank}", ["bank": found.bank.name]), body: t("Choose an account"))
        }
        return Message(
            title: t("Choose your bank"),
            body: t("We’ll look for accounts on your number. These banks are made up for testing."))
    }

    var body: some View {
        ScrollView {
            if let found {
                list(found.accounts) { account in
                    let isLinked = session.accounts.contains(account)
                    row(
                        t("Account ending {digits}", ["digits": account.last4]),
                        detail: isLinked ? t("Already linked") : t(account.kind == .savings ? "Savings" : "Current")
                    ) {
                        try await session.provider.link(account)
                        Feedback.armed()
                        onLinked(account)
                    }
                    .disabled(isLinked)
                }
                MainButton(title: t("Try another bank"), kind: .quiet) { self.found = nil }
            } else {
                list(Samples.banks) { bank in
                    row(bank.name) {
                        found = Found(bank: bank, accounts: try await session.provider.findAccounts(at: bank))
                    }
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
