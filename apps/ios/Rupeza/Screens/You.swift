import CoreImage.CIFilterBuiltins
import RupezaCore
import SwiftUI

/// Your code, your accounts, and how the app looks and feels.
struct You: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Environment(\.dismiss) private var dismiss
    @AppStorage(Preference.language) private var language = "system"
    @AppStorage(Preference.theme) private var theme = "system"
    @AppStorage(Preference.sounds) private var sounds = true
    @AppStorage(Preference.vibration) private var vibration = true
    @State private var sea = Sea(.you)
    @State private var isLinking = false
    @State private var isLeaving = false
    @State private var isClearing = false
    @State private var problem: Message?

    var body: some View {
        Lit(light: .you) {
            TopBar(title: t("You"), exit: .back) { dismiss() }
        } heart: {
            if let profile = session.profile {
                // A code can't wait for large words: it keeps its size.
                ScanCode(code: PaymentCode(payee: profile.upiID, claimedName: profile.name), size: 176)
                    .accessibilityLabel(t("Your payment code for {vpa}", ["vpa": profile.upiID]))
            }
        } rest: { _ in
            settings
        }
        .afloat(on: sea)
        .toolbar(.hidden, for: .navigationBar)
        .modifier(SwipeBack())
        .sheet(isPresented: $isLinking) { LinkAccount() }
        .alert(t("Sign out of Rupeza?"), isPresented: $isLeaving) {
            Button(t("Stay signed in"), role: .cancel) {}
            Button(t("Sign out"), role: .destructive) { run { try await session.signOut() } }
        } message: {
            Text(t("You’ll verify your number and this phone again when you come back."))
        }
    }

    private var settings: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                if let profile = session.profile { Owner(profile: profile) }
                if let problem { Trouble(message: problem).padding(.horizontal, -Metrics.gutter) }
                accounts
                look
                promises
                #if SIMULATION
                    bench
                #endif
                VStack(spacing: 4) {
                    MainButton(title: t("Sign out"), kind: .quiet) { isLeaving = true }
                    // Tells which build is on a phone.
                    Text(t("Version {version}", ["version": Self.version])).face(.small).foregroundStyle(page.muted)
                }
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.top, 14)
            .padding(.bottom, 30)
        }
        .scrollIndicators(.hidden)
        .fadingAtTop()
    }

    private static let version =
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""

    private func section(_ title: String, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).face(.heading).accessibilityAddTraits(.isHeader)
            content()
        }
    }

    private var accounts: some View {
        section(t("Accounts")) {
            ForEach(session.accounts) { account in
                let isDefault = account == session.accounts.first
                Button {
                    run { try await session.provider.makeDefault(account) }
                } label: {
                    Line(
                        title: "\(account.bankName) \(account.last4)",
                        detail: isDefault ? t("Payments come from here first") : t("Make this the default")
                    ) {
                        if isDefault { Image(systemName: "checkmark") }
                    }
                }
                .buttonStyle(Pressable())
                .disabled(isDefault)
                Divider()
            }
            Button {
                isLinking = true
            } label: {
                Line(title: t("Link another account")) { Image(systemName: "plus") }
            }
            .buttonStyle(Pressable())
        }
    }

    private var look: some View {
        section(t("Look and feel")) {
            picker(t("Language"), $language) {
                Text(t("Match my phone")).tag("system")
                Text(verbatim: "English").tag(Tongue.english.rawValue)
                Text(verbatim: "हिन्दी").tag(Tongue.hindi.rawValue)
            }
            picker(t("Theme"), $theme) {
                Text(t("Match my phone")).tag("system")
                Text(t("Light")).tag("light")
                Text(t("Dark")).tag("dark")
            }
            Toggle(t("Sounds"), isOn: $sounds).face(.strong).frame(minHeight: 52).tint(page.positive)
            Toggle(t("Vibration"), isOn: $vibration).face(.strong).frame(minHeight: 52).tint(page.positive)
        }
    }

    private func picker(_ title: String, _ choice: Binding<String>, @ViewBuilder options: () -> some View) -> some View
    {
        HStack {
            Text(title).face(.strong)
            Spacer()
            Picker(title, selection: choice, content: options).labelsHidden()
        }
        .frame(minHeight: 52)
    }

    private var promises: some View {
        section(t("What Rupeza never does")) {
            Text(t("Ask for your UPI PIN")).face(.strong)
            Text(t("Only your bank’s secure screen will. If anyone else does, it’s a scam.")).foregroundStyle(
                page.muted)
            Text(t("Need a PIN to receive money")).face(.strong).padding(.top, 8)
            Text(t("If you’re asked for one, you’re paying, not being paid.")).foregroundStyle(page.muted)
        }
        .face(.body)
    }

    #if SIMULATION
        private var bench: some View {
            section(t("Test bench")) {
                Text(t("Everything here is made up. Nothing reaches a bank.")).face(.body).foregroundStyle(page.muted)
                SandboxSwitch()
                if !session.usesSandbox {
                    Toggle(
                        t("Pretend to be offline"),
                        isOn: Binding(
                            get: { session.isPretendingOffline },
                            set: { offline in Task { await session.pretendOffline(offline) } })
                    )
                    .face(.strong).frame(minHeight: 52).tint(page.positive)
                }
                Button {
                    isClearing = true
                } label: {
                    Line(title: t("Start over"), detail: t("Clears the made-up accounts and payments")) {
                        Image(systemName: "arrow.counterclockwise")
                    }
                }
                .buttonStyle(Pressable())
            }
            .alert(t("Start over?"), isPresented: $isClearing) {
                Button(t("Cancel"), role: .cancel) {}
                Button(t("Start over"), role: .destructive) { Task { await session.startOver() } }
            } message: {
                Text(
                    t(
                        "This clears every made-up account and payment on this phone and takes you back to the first screen."
                    ))
            }
        }
    #endif

    private func run(_ work: @escaping () async throws -> Void) {
        problem = nil
        Task {
            do {
                try await work()
                await session.load()
                Feedback.tick()
            } catch {
                problem = t.message(for: error)
                Feedback.refuse()
            }
        }
    }
}

#if SIMULATION
    /// Sends test payments through Razorpay's sandbox, by way of the server on the person's own Mac.
    private struct SandboxSwitch: View {
        @Environment(Session.self) private var session
        @Environment(\.page) private var page
        @Environment(\.words) private var t
        @AppStorage(Preference.sandboxServer) private var saved = "localhost"
        @State private var server = ""
        @State private var isConnecting = false
        @State private var problem: Message?

        var body: some View {
            VStack(alignment: .leading, spacing: 6) {
                Toggle(
                    t("Use Razorpay’s sandbox"),
                    isOn: Binding(get: { session.usesSandbox || isConnecting }, set: { change(to: $0) })
                )
                .face(.strong).frame(minHeight: 52).tint(page.positive)
                .disabled(isConnecting)
                Text(
                    session.usesSandbox
                        ? t("Test payments go to Razorpay. Choose how each one ends on its dashboard. No real money moves.")
                        : t("Needs the Rupeza server running on your Mac.")
                )
                .face(.small).foregroundStyle(page.muted)
                if isConnecting { ProgressView().accessibilityLabel(t("Loading")) }
                if !session.usesSandbox {
                    HStack {
                        Text(t("Mac’s name")).face(.strong)
                        TextField("localhost", text: $server)
                            .face(.body)
                            .multilineTextAlignment(.trailing)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .keyboardType(.URL)
                            .accessibilityLabel(t("Mac’s name"))
                    }
                    .frame(minHeight: 52)
                }
                if let problem { Trouble(message: problem).padding(.horizontal, -Metrics.gutter) }
            }
            .onAppear { server = saved.replacing("http://", with: "").replacing(":8787", with: "") }
        }

        private func change(to isOn: Bool) {
            problem = nil
            guard isOn else {
                Task { await session.leaveSandbox() }
                return
            }
            guard let address = ServerAddress(server) else {
                return refuse(
                    t("Check the name"), t("Use localhost in the simulator, or your Mac’s name ending in .local on an iPhone."))
            }
            isConnecting = true
            Task {
                do {
                    try await session.useSandbox(at: address)
                    Feedback.tick()
                } catch UPIError.notConfigured {
                    refuse(t("The server isn’t using the sandbox"), t("Set RUPEZA_MODE=sandbox in its settings, then start it again."))
                } catch UPIError.offline, UPIError.networkTimeout {
                    refuse(t("Can’t reach the server"), t("Start it on your Mac, and keep both on the same Wi-Fi."))
                } catch {
                    let message = t.message(for: error)
                    refuse(message.title, message.body)
                }
                isConnecting = false
            }
        }

        private func refuse(_ title: String, _ body: String) {
            problem = Message(title: title, body: body)
            Feedback.refuse()
        }
    }
#endif

/// Links one more account, with the same steps as the first.
private struct LinkAccount: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Environment(\.words) private var t
    @State private var isWorking = false
    @State private var found: BankStep.Found?
    @State private var problem: Message?

    var body: some View {
        let question = BankStep.question(found, t)
        VStack(alignment: .leading, spacing: 0) {
            TopBar(exit: .close) { dismiss() }.padding(.top, 10)
            Group {
                Text(question.title).face(.title).accessibilityAddTraits(.isHeader)
                Text(question.body).face(.body).padding(.bottom, 10)
            }
            .padding(.horizontal, Metrics.gutter)
            if isWorking { ProgressView().frame(maxWidth: .infinity).accessibilityLabel(t("Loading")) }
            BankStep(isWorking: $isWorking, found: $found, problem: $problem) { _ in
                dismiss()
                Task { await session.load() }
            }
            if let problem { Trouble(message: problem).padding(.bottom, 12) }
        }
        .plain()
        .presentationCornerRadius(32)
    }
}

/// A code to scan. Always dark on white, whatever the theme: that is what scanners read best.
struct ScanCode: View {
    let code: PaymentCode
    var size: CGFloat = 148

    var body: some View {
        if let image = Self.draw(code.link) {
            Image(decorative: image, scale: 1)
                .interpolation(.none)
                .resizable()
                .frame(width: size, height: size)
                .padding(12)
                .background(.white, in: RoundedRectangle(cornerRadius: Metrics.tile, style: .continuous))
                .accessibilityHidden(false)
        }
    }

    private static func draw(_ link: String) -> CGImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(link.utf8)
        filter.correctionLevel = "M"
        return filter.outputImage.flatMap { CIContext().createCGImage($0, from: $0.extent) }
    }
}

/// Whose code it is, under it.
private struct Owner: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let profile: Profile

    var body: some View {
        VStack(spacing: 4) {
            Text(profile.name).face(.title)
            Text(profile.upiID).face(.body).textSelection(.enabled)
            Text(t("This is a test code. Real UPI apps can’t pay it.")).face(.small).foregroundStyle(page.muted)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
    }
}
