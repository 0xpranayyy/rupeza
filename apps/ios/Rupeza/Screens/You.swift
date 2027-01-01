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
    @State private var isLinking = false
    @State private var isLeaving = false
    @State private var isClearing = false
    @State private var problem: Message?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                if let profile = session.profile { Code(profile: profile) }
                if let problem { Trouble(message: problem).padding(.horizontal, -Metrics.gutter) }
                accounts
                look
                promises
                #if SIMULATION
                    bench
                #endif
                MainButton(title: t("Sign out"), kind: .quiet) { isLeaving = true }
            }
            .padding(.horizontal, Metrics.gutter)
            .padding(.bottom, 30)
        }
        .safeAreaInset(edge: .top, spacing: 0) { TopBar(title: t("You"), exit: .back) { dismiss() } }
        .printed()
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
                Toggle(
                    t("Pretend to be offline"),
                    isOn: Binding(
                        get: { session.isPretendingOffline },
                        set: { offline in Task { await session.pretendOffline(offline) } })
                )
                .face(.strong).frame(minHeight: 52).tint(page.positive)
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

/// Links one more account, with the same steps as the first.
private struct LinkAccount: View {
    @Environment(\.dismiss) private var dismiss
    @State private var isWorking = false
    @State private var notches = 0
    @State private var problem: Message?

    var body: some View {
        VStack(spacing: 0) {
            TopBar(exit: .close) { dismiss() }.padding(.top, 10)
            Rosette(mood: isWorking ? .sending : .resting, notches: notches).frame(maxWidth: 130)
            BankStep(isWorking: $isWorking, notches: $notches, problem: $problem) { dismiss() }
            if let problem { Trouble(message: problem).padding(.bottom, 12) }
        }
        .printed()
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

private struct Code: View {
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let profile: Profile

    var body: some View {
        VStack(spacing: 4) {
            ZStack {
                Rosette(mood: .open).frame(maxWidth: 360)
                ScanCode(code: PaymentCode(payee: profile.upiID, claimedName: profile.name))
                    .accessibilityLabel(t("Your payment code for {vpa}", ["vpa": profile.upiID]))
            }
            Text(profile.name).face(.title)
            Text(profile.upiID).face(.body).foregroundStyle(page.muted).textSelection(.enabled)
            Text(t("This is a test code. Real UPI apps can’t pay it.")).face(.small).foregroundStyle(page.muted)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
    }
}
