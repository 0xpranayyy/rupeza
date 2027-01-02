import Foundation

#if canImport(FoundationNetworking)
    import FoundationNetworking
#endif

/// Where the test server runs. Only the person's own computer is accepted, so test payments and sign-ins can never
/// be sent to a stranger's server.
public struct ServerAddress: Hashable, Sendable {
    public let url: URL

    /// "localhost" from the iPhone simulator, or the Mac's own name, such as "my-mac.local", from an iPhone.
    public init?(_ text: String) {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard var parts = URLComponents(string: text.contains("://") ? text : "http://\(text)"),
            parts.scheme == "http", parts.user == nil, parts.password == nil, parts.query == nil,
            parts.fragment == nil, ["", "/"].contains(parts.path), let host = parts.host,
            host == "localhost" || (host.hasSuffix(".local") && host.count > 6)
        else { return nil }
        parts.path = ""
        parts.port = parts.port ?? 8787
        guard let url = parts.url else { return nil }
        self.url = url
    }
}

/// Sends payments through Rupeza's server to a payment company's sandbox, so a real bank-side system decides how
/// each one ends. No money moves. People, accounts and balances stay made up, and come from the simulator.
public actor SandboxProvider: PaymentProvider {
    public typealias Transport = @Sendable (URLRequest) async throws -> (Data, URLResponse)

    private struct Pass: Codable {
        let phone: String
        var access: String
        var refresh: String
        var expiresAt: Date
    }

    private let bench: Simulator
    private let store: any Store
    private let now: @Sendable () -> Date
    private let transport: Transport
    private var server: ServerAddress
    private var pass: Pass?
    /// Shared by everything that needs a pass at once: using one refresh token twice ends the session.
    private var renewal: Task<Pass, any Error>?
    /// The last thing known about each payment, for when the server can't be reached.
    private var known: [Payment.ID: Payment] = [:]

    public init(
        bench: Simulator, server: ServerAddress, store: any Store, now: @escaping @Sendable () -> Date = { Date() },
        transport: @escaping Transport = { try await URLSession.shared.data(for: $0) }
    ) {
        self.bench = bench
        self.server = server
        self.store = store
        self.now = now
        self.transport = transport
        pass = store.read().flatMap { try? JSONDecoder().decode(Pass.self, from: $0) }
    }

    /// Checks that a server is there and really uses the sandbox, before any payment is trusted to it.
    public func connect(to server: ServerAddress) async throws {
        self.server = server
        forgetPass()
        _ = try await currentPass()
    }

    // MARK: Made up, as in the simulator

    public func restore() async -> Profile? { await bench.restore() }
    public func requestCode(phone: String) async throws { try await bench.requestCode(phone: phone) }
    public func verify(phone: String, code: String) async throws -> Profile {
        try await bench.verify(phone: phone, code: code)
    }
    public func checkDevice() async throws { try await bench.checkDevice() }
    public func findAccounts(at bank: Bank) async throws -> [Account] { try await bench.findAccounts(at: bank) }
    public func link(_ account: Account) async throws { try await bench.link(account) }
    public func accounts() async throws -> [Account] { try await bench.accounts() }
    public func makeDefault(_ account: Account) async throws { try await bench.makeDefault(account) }
    public func payee(_ upiID: String) async throws -> Payee { try await bench.payee(upiID) }
    public func people() async throws -> [Payee] { try await bench.people() }

    /// The made-up balance, less what has been sent from it here. The sandbox has its own balance, and decides by that.
    public func balance(of account: Account) async throws -> Paise {
        let spent = try await history().filter { $0.accountID == account.id && $0.status.countsTowardsLimit }
        return max(.zero, spent.reduce(try await bench.balance(of: account)) { $0 - $1.amount })
    }

    public func signOut() async throws {
        try await bench.signOut()
        if let pass { _ = try? await send("POST", "/v1/auth/sign-out", body: nil, token: pass.access) }
        forgetPass()
        known = [:]
    }

    // MARK: Payments

    public func allowance() async throws -> Allowance {
        struct Reply: Decodable {
            struct Spend: Decodable {
                let amount: Paise
                let at: Double
            }
            let asOf: Double
            let amount: Paise
            let payments: Int
            let recent: [Spend]
        }
        let reply: Reply = try await call("GET", "/v1/limits")
        var allowance = Allowance(
            asOf: Date(milliseconds: reply.asOf),
            recent: reply.recent.map { .init(amount: $0.amount, at: Date(milliseconds: $0.at)) })
        allowance.most = reply.amount
        allowance.payments = reply.payments
        return allowance
    }

    public func history() async throws -> [Payment] {
        struct Page: Decodable {
            let items: [Record]
            let nextCursor: String?
        }
        var all: [Payment] = []
        var cursor: String?
        repeat {
            let page: Page = try await call("GET", "/v1/payments?limit=50" + (cursor.map { "&cursor=\($0)" } ?? ""))
            all += try page.items.map { keep(try $0.payment) }
            cursor = page.nextCursor
        } while cursor != nil
        return all
    }

    public func start(_ request: PaymentRequest) async throws -> Payment {
        struct Body: Encodable {
            let payeeVpa: String
            let amount: Paise
            let accountId: String
            let note: String?
            let allowDuplicate: Bool
        }
        let payee = try await bench.payee(request.payee)
        guard try await bench.accounts().contains(where: { $0.id == request.accountID }) else {
            throw UPIError.accountNotFound
        }
        let body = Body(
            payeeVpa: payee.upiID, amount: request.amount, accountId: request.accountID,
            note: PaymentCode.clean(request.note, limit: 80), allowDuplicate: request.allowDuplicate)
        let record: Record = try await call("POST", "/v1/payments", body: JSONEncoder().encode(body), key: request.key)
        return keep(try record.payment)
    }

    public func approve(_ id: Payment.ID) async throws -> Payment {
        let before = known[id]
        // Until the server answers, it may have been sent.
        known[id]?.become(.awaitingPin, at: now())
        do {
            let record: Record = try await call("POST", "/v1/payments/\(id)/authorize")
            return keep(try record.payment)
        } catch {
            // Only these say for certain that nothing was sent.
            let certain: [UPIError] = [.offline, .sessionExpired, .paymentNotFound, .dailyLimit, .dailyCount]
            if certain.contains(UPIError(error)) { known[id] = before }
            throw error
        }
    }

    public func refresh(_ id: Payment.ID) async throws -> Payment {
        let record: Record = try await call("POST", "/v1/payments/\(id)/refresh")
        return keep(try record.payment)
    }

    public func payment(_ id: Payment.ID) async throws -> Payment {
        do {
            let record: Record = try await call("GET", "/v1/payments/\(id)")
            return keep(try record.payment)
        } catch {
            guard let last = known[id] else { throw error }
            return last
        }
    }

    private func keep(_ fresh: Payment) -> Payment {
        // An approval on its way may not have arrived yet. The server closes it as expired if it never does.
        if fresh.status == .created, let last = known[fresh.id], last.status != .created { return last }
        known[fresh.id] = fresh
        return fresh
    }

    private struct Record: Decodable {
        struct Person: Decodable {
            let vpa: String
            let name: String
        }
        struct Event: Decodable {
            let status: PaymentStatus
            let at: Double
        }
        let id: String
        let counterparty: Person
        let amount: Paise
        let accountId: String
        let note: String?
        let status: PaymentStatus
        let reason: FailureReason?
        let bankReference: String?
        let createdAt: Double
        let timeline: [Event]
        let simulated: Bool

        /// Built by making every move again, so a history that breaks the rules is refused and not shown.
        var payment: Payment {
            get throws {
                guard simulated else { throw UPIError.notConfigured }
                let category = Samples.find(counterparty.vpa)?.payee.category
                var payment = Payment(
                    id: id, payee: Payee(upiID: counterparty.vpa, name: counterparty.name, category: category),
                    amount: amount, note: note, accountID: accountId, at: Date(milliseconds: createdAt))
                for event in timeline.dropFirst() {
                    let why = event.status == status ? reason : nil
                    guard payment.become(event.status, at: Date(milliseconds: event.at), reason: why) else {
                        throw UPIError.unknown
                    }
                }
                guard payment.status == status else { throw UPIError.unknown }
                payment.bankReference = bankReference
                return payment
            }
        }
    }

    // MARK: Signing in to the server

    /// The server knows the same made-up people, and their code is published, so this asks the person for nothing.
    private func currentPass() async throws -> Pass {
        guard let phone = await bench.restore()?.phone else { throw UPIError.sessionExpired }
        if let pass, pass.phone == phone, pass.expiresAt > now().addingTimeInterval(30) { return pass }
        if let renewal { return try await renewal.value }
        let old = pass?.phone == phone ? pass : nil
        let task = Task { try await self.renew(old, phone: phone) }
        renewal = task
        defer { renewal = nil }
        return try await task.value
    }

    private func renew(_ old: Pass?, phone: String) async throws -> Pass {
        struct Health: Decodable { let mode: String }
        struct Code: Decodable {
            let challengeId: String
            let simulatedCode: String
        }
        struct Tokens: Decodable {
            let accessToken: String
            let refreshToken: String
            let expiresAt: Double
        }
        let health: Health = try await ask("GET", "/health")
        guard health.mode == "sandbox" else { throw UPIError.notConfigured }

        var tokens: Tokens?
        if let old {
            do {
                tokens = try await ask("POST", "/v1/auth/refresh", ["refreshToken": old.refresh])
            } catch UPIError.sessionExpired {
                // The server was restarted or the month is up. Sign in again.
            }
        }
        if tokens == nil {
            let code: Code = try await ask("POST", "/v1/auth/code", ["phone": phone])
            tokens = try await ask(
                "POST", "/v1/auth/verify", ["challengeId": code.challengeId, "code": code.simulatedCode])
        }
        let new = Pass(
            phone: phone, access: tokens!.accessToken, refresh: tokens!.refreshToken,
            expiresAt: Date(milliseconds: tokens!.expiresAt))
        pass = new
        try? store.write(JSONEncoder().encode(new))
        return new
    }

    private func forgetPass() {
        pass = nil
        try? store.clear()
    }

    // MARK: Talking to the server

    private func call<Reply: Decodable>(
        _ method: String, _ path: String, body: Data? = nil, key: UUID? = nil
    ) async throws -> Reply {
        let pass = try await currentPass()
        do {
            return try Self.read(try await send(method, path, body: body, key: key, token: pass.access))
        } catch UPIError.sessionExpired {
            // Turned away at the door, so nothing was done and asking again is safe.
            if self.pass?.access == pass.access { self.pass?.expiresAt = .distantPast }
            let token = try await currentPass().access
            return try Self.read(try await send(method, path, body: body, key: key, token: token))
        }
    }

    private func ask<Reply: Decodable>(
        _ method: String, _ path: String, _ body: [String: String]? = nil
    ) async throws -> Reply {
        try Self.read(try await send(method, path, body: body.map { try JSONEncoder().encode($0) }))
    }

    private func send(
        _ method: String, _ path: String, body: Data?, key: UUID? = nil, token: String? = nil
    ) async throws -> Data {
        guard let url = URL(string: server.url.absoluteString + path) else { throw UPIError.unknown }
        // Longer than the server waits for the sandbox, so its answer arrives first.
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        request.httpMethod = method
        if let body {
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        if let key { request.setValue(key.uuidString, forHTTPHeaderField: "Idempotency-Key") }
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await transport(request)
        } catch let error as URLError {
            switch error.code {
            case .cancelled: throw CancellationError()
            // No connection was made, so nothing can have arrived.
            case .notConnectedToInternet, .cannotConnectToHost, .cannotFindHost, .dnsLookupFailed,
                .appTransportSecurityRequiresSecureConnection:
                throw UPIError.offline
            default: throw UPIError.networkTimeout
            }
        }
        guard let status = (response as? HTTPURLResponse)?.statusCode else { throw UPIError.unknown }
        guard (200..<300).contains(status) else {
            struct Refusal: Decodable {
                struct Reason: Decodable { let code: String }
                let error: Reason
            }
            let code = (try? JSONDecoder().decode(Refusal.self, from: data))?.error.code
            throw code.flatMap(UPIError.init(rawValue:)) ?? .unknown
        }
        return data
    }

    private static func read<Reply: Decodable>(_ data: Data) throws -> Reply {
        do { return try JSONDecoder().decode(Reply.self, from: data) } catch { throw UPIError.unknown }
    }
}

extension Date {
    fileprivate init(milliseconds: Double) { self.init(timeIntervalSince1970: milliseconds / 1000) }
}
