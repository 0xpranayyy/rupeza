import Foundation
import Observation

/// Sends one approved payment and reports what the provider says about it. A lost or late reply is unknown: the
/// bank is asked again, and it is never assumed to have worked or failed.
@MainActor @Observable
public final class PaymentRun {
    public enum Stage: Equatable, Sendable {
        case sending
        case known(Payment, isChecking: Bool)
        /// Approval never left the phone, so nothing can have been taken. Carries the limit that stopped it, if one did.
        case unsent(UPIError?)
    }

    public private(set) var stage = Stage.sending
    /// The last check got no answer, so what is shown is the last thing known.
    public private(set) var checkFailed = false

    private let provider: any PaymentProvider
    private let id: Payment.ID
    private let pause: Duration
    private var isBusy = false

    /// Checks made without being asked. Apps may only ask a bank a few times, so the rest are the person's choice.
    private static let checks = 2

    /// `pause` is how long sending lasts at least. A result that flashes past is harder to trust than one that lands.
    public init(provider: any PaymentProvider, id: Payment.ID, pause: Duration = .milliseconds(1100)) {
        self.provider = provider
        self.id = id
        self.pause = pause
    }

    public func send() async {
        guard !isBusy else { return }
        isBusy = true
        defer { isBusy = false }
        stage = .sending
        checkFailed = false
        async let underway: Void? = try? Task.sleep(for: pause)

        var payment: Payment
        do {
            payment = try await provider.approve(id)
        } catch {
            let error = UPIError(error)
            guard let latest = try? await provider.payment(id),
                latest.status != .created || error == .networkTimeout
            else {
                stage = .unsent([.dailyLimit, .dailyCount].contains(error) ? error : nil)
                return
            }
            payment = latest
        }
        await underway
        for _ in 0..<Self.checks where !payment.status.isSettled {
            stage = .known(payment, isChecking: true)
            try? await Task.sleep(for: pause)
            payment = (try? await provider.refresh(id)) ?? payment
        }
        stage = .known(payment, isChecking: false)
    }

    /// Asks the bank once more, when the person wants to know.
    public func check() async {
        guard !isBusy, case .known(let payment, _) = stage else { return }
        isBusy = true
        defer { isBusy = false }
        checkFailed = false
        stage = .known(payment, isChecking: true)
        do {
            stage = .known(try await provider.refresh(id), isChecking: false)
        } catch {
            checkFailed = true
            stage = .known(payment, isChecking: false)
        }
    }
}
