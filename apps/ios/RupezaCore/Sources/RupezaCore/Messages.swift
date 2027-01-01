import Foundation

/// A title and what it means. Errors say what happened, whether money moved, and what to do next.
public struct Message: Equatable, Sendable {
    public let title: String
    public let body: String

    public init(title: String, body: String) {
        self.title = title
        self.body = body
    }
}

extension Phrasebook {
    public func message(for error: any Error) -> Message {
        let (title, body) = Self.english(UPIError(error))
        return Message(title: self(title), body: self(body))
    }

    public func message(for problem: PaymentCode.Problem) -> Message {
        let (title, body) = Self.english(problem)
        return Message(title: self(title), body: self(body))
    }

    /// Says what happened to the money before anything else.
    public func outcome(of payment: Payment) -> Message {
        let name = ["name": payment.payee.name]
        return switch payment.status {
        case .success:
            payment.direction == .received
                ? Message(title: self("Received"), body: self("From {name}", name))
                : Message(title: self("Paid"), body: self("{name} has the money.", name))
        case .awaitingPin, .pending:
            Message(
                title: self("Checking with your bank"),
                body: self("Don’t pay again yet. If it fails, any money taken comes back."))
        case .reversed:
            Message(
                title: self("Money returned"),
                body: self("{name}’s bank couldn’t accept it, so the money is back in your account.", name))
        case .created: Message(title: self("Not approved yet"), body: self("Nothing has been taken."))
        case .failed, .declined:
            Message(
                title: self("Not paid"), body: self(payment.reason.map(Self.english) ?? "Nothing was taken."))
        }
    }

    public func status(_ status: PaymentStatus) -> String {
        switch status {
        case .created: self("Not approved")
        case .awaitingPin, .pending: self("Pending")
        case .success: self("Paid")
        case .failed: self("Failed")
        case .declined: self("Declined")
        case .reversed: self("Refunded")
        }
    }

    /// Why this much can't be sent now, and when it can. Nil when it can.
    public func limit(_ allowance: Allowance, for amount: Paise) -> String? {
        let least = max(amount, .leastPayment)
        guard let refused = allowance.refuses(least) else { return nil }
        let at = allowance.whenAllowed(least)
        let when = at.map { later($0, now: allowance.asOf) } ?? ""
        if refused == .dailyCount {
            return self(
                "You’ve made {count} payments in 24 hours. You can pay again {when}.",
                ["count": "\(allowance.payments)", "when": when])
        }
        if allowance.left < .leastPayment {
            return self(
                "You’ve sent {limit} in 24 hours. You can send more {when}.",
                ["limit": allowance.most.formatted, "when": when])
        }
        let now = self("You can send up to {left} right now.", ["left": allowance.left.formatted])
        guard at != nil else { return now }
        return now + " "
            + self("The full {amount} is possible {when}.", ["amount": least.formatted, "when": when])
    }

    /// A line to show before approving, when something about the payment deserves a second look.
    public func secondLook(_ amount: Paise, past: [Payment]) -> String? {
        guard let most = past.map(\.amount).max() else { return self("This is your first payment to them here.") }
        guard amount >= .rupees(1000), amount.value >= most.value * 8 else { return nil }
        return self(
            "The most you’ve sent them before is {amount}. Check for an extra zero.", ["amount": most.formatted])
    }

    /// Leads with the test notice, so a shared receipt can't be passed off as proof of payment.
    public func receipt(_ payment: Payment) -> String {
        let who = ["amount": payment.amount.formatted, "name": payment.payee.name]
        var lines = [
            self("TEST PAYMENT. No real money moved."), "",
            self(payment.direction == .received ? "{amount} from {name}" : "{amount} to {name}", who),
            payment.payee.upiID,
            "\(status(payment.status)), \(stamp(payment.updatedAt))",
        ]
        if let note = payment.note { lines.append("\(self("Note")): \(note)") }
        if let reference = payment.bankReference { lines.append("\(self("Test reference")): \(reference)") }
        return (lines + ["", self("Sent from Rupeza")]).joined(separator: "\n")
    }

    private static func english(_ reason: FailureReason) -> String {
        switch reason {
        case .insufficientFunds: "There isn’t enough money in this account. Nothing was taken."
        case .payeeBankUnavailable: "Their bank isn’t responding. Nothing was taken."
        case .declinedByBank: "Your bank declined this payment. Nothing was taken."
        case .networkTimeout: "The bank never received it. Nothing was taken."
        case .notAuthorized: "It wasn’t approved. Nothing was taken."
        case .expired: "It wasn’t approved in time. Nothing was taken."
        }
    }

    private static func english(_ error: UPIError) -> (String, String) {
        switch error {
        case .offline:
            (
                "You’re offline",
                "Connect to the internet and try again. Nothing was sent."
            )
        case .networkTimeout:
            (
                "That took too long",
                "The network is slow. Try again in a moment."
            )
        case .notConfigured:
            (
                "Payments aren’t set up",
                "This build has no payment provider installed."
            )
        case .invalidPhone:
            (
                "Not a test number",
                "Test mode only accepts the sample numbers listed below."
            )
        case .invalidCode:
            (
                "Wrong code",
                "Check the test code shown above and enter it again."
            )
        case .codeExpired:
            (
                "That code has expired",
                "Go back and request a new one."
            )
        case .tooManyAttempts:
            (
                "Too many wrong codes",
                "Go back and request a new one."
            )
        case .bindingFailed:
            (
                "We couldn’t check your SIM",
                "The verification SMS didn’t arrive. Check your signal, then try again."
            )
        case .deviceNotBound:
            (
                "This phone isn’t verified",
                "Verify it again before you pay."
            )
        case .noAccounts:
            (
                "No account found",
                "This bank has no account on your number. Try another bank."
            )
        case .accountNotFound:
            (
                "Account unavailable",
                "That account is no longer linked. Choose another one."
            )
        case .lastAccount:
            (
                "This is your only account",
                "Link another account before you remove this one."
            )
        case .invalidVpa:
            (
                "Check the UPI ID",
                "It should look like name@rupezatest."
            )
        case .vpaNotFound:
            (
                "No one uses that UPI ID",
                "Check the spelling, or ask them for their code."
            )
        case .vpaNotSimulated:
            (
                "That’s outside test mode",
                "Rupeza can’t pay real UPI IDs yet. Use one ending in @rupezatest."
            )
        case .vpaTaken:
            (
                "That UPI ID is taken",
                "Try a different name."
            )
        case .primaryVpa:
            (
                "This is your main UPI ID",
                "Make another one your main ID first."
            )
        case .selfPayment:
            (
                "That’s your own UPI ID",
                "Choose someone else to pay."
            )
        case .invalidAmount:
            (
                "Enter at least ₹1",
                "Payments start at ₹1."
            )
        case .limitExceeded:
            (
                "Above the limit",
                "One payment can be at most ₹1,00,000."
            )
        case .dailyLimit:
            (
                "Daily limit reached",
                "This would take you past what you can send in 24 hours. Nothing was sent."
            )
        case .dailyCount:
            (
                "Daily limit reached",
                "You’ve made the most payments allowed in 24 hours. Nothing was sent."
            )
        case .balanceCheckLimit:
            (
                "No checks left today",
                "UPI apps can only ask your bank so many times in 24 hours. You can still pay."
            )
        case .accountLookupLimit:
            (
                "Too many searches today",
                "UPI apps can only look for your accounts so many times in 24 hours. Try again tomorrow."
            )
        case .alreadyStarted:
            (
                "Already started",
                "Check its status before paying again."
            )
        case .duplicateSuspected:
            (
                "Pay again?",
                "You just paid them the same amount."
            )
        case .idempotencyConflict:
            (
                "This payment changed",
                "Go back and start it again. Nothing was sent."
            )
        case .paymentNotFound:
            (
                "Payment not found",
                "It isn’t on this phone any more."
            )
        case .sessionExpired:
            (
                "You’ve been signed out",
                "Sign in again to carry on."
            )
        case .unknown:
            (
                "Something went wrong",
                "Try again. If it keeps happening, check Help."
            )
        }
    }

    private static func english(_ problem: PaymentCode.Problem) -> (String, String) {
        switch problem {
        case .empty:
            (
                "Nothing in that code",
                "Hold the camera steady and scan again."
            )
        case .tooLong:
            (
                "Not a payment code",
                "That code holds far more than a UPI payment."
            )
        case .notUPI:
            (
                "Not a payment code",
                "It leads somewhere else, so we haven’t opened it. Look for the shop’s UPI code."
            )
        case .malformed:
            (
                "This code is damaged",
                "Ask for a fresh code or their UPI ID."
            )
        case .duplicateField:
            (
                "Don’t pay with this code",
                "It names more than one payee, which can mean someone changed it. Ask for their UPI ID."
            )
        case .missingPayee:
            (
                "No payee in this code",
                "Ask for a fresh code or their UPI ID."
            )
        case .invalidPayee:
            (
                "The UPI ID in this code is wrong",
                "Ask for a fresh code or their UPI ID."
            )
        case .invalidAmount:
            (
                "The amount in this code is wrong",
                "Ask for a fresh code, or pay their UPI ID and type the amount."
            )
        case .unsupportedCurrency:
            (
                "Only rupees work here",
                "This code asks for another currency."
            )
        }
    }
}
