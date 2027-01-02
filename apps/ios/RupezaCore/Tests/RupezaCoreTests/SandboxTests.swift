import XCTest

@testable import RupezaCore

#if canImport(FoundationNetworking)
    import FoundationNetworking
#endif

/// Answers as Rupeza's server does, and can lose a reply or refuse a pass.
private final class Server: @unchecked Sendable {
    enum Trouble { case unreachable, lostAfter, code(Int, String) }
    private let lock = NSLock()
    private var payments: [[String: Any]] = []
    private var access = 0
    private(set) var log: [String] = []
    var trouble: [String: Trouble] = [:]
    var mode = "sandbox"
    var outcome = "PENDING"

    func settle(_ status: String) { lock.withLock { move(0, to: status) } }
    func expirePasses() { lock.withLock { access += 1 } }
    func count(_ call: String) -> Int { lock.withLock { log.filter { $0.hasPrefix(call) }.count } }

    private func move(_ index: Int, to status: String) {
        payments[index]["status"] = status
        payments[index]["bankReference"] = "pout_1"
        payments[index]["timeline"] =
            (payments[index]["timeline"] as! [[String: Any]]) + [["status": status, "at": 1_800_000_001_000]]
    }

    @Sendable func answer(_ request: URLRequest) async throws -> (Data, URLResponse) {
        try lock.withLock {
            let path = request.url!.path
            let call = "\(request.httpMethod!) \(path)"
            log.append(call)
            let trouble = self.trouble.removeValue(forKey: path.split(separator: "/").last.map(String.init) ?? "")
            if case .unreachable = trouble { throw URLError(.cannotConnectToHost) }
            if case .code(let status, let code) = trouble { return reply(["error": ["code": code]], request, status) }
            let body =
                request.httpBody.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:]
            if !path.hasPrefix("/health"), !path.hasPrefix("/v1/auth"),
                request.value(forHTTPHeaderField: "Authorization") != "Bearer pass-\(access)"
            {
                return reply(["error": ["code": "SESSION_EXPIRED"]], request, 401)
            }
            let result: [String: Any]
            switch path {
            case "/health": result = ["ok": true, "mode": mode]
            case "/v1/auth/code": result = ["challengeId": "c", "simulatedCode": "246810"]
            case "/v1/auth/verify", "/v1/auth/refresh":
                access += 1
                result = ["accessToken": "pass-\(access)", "refreshToken": "r-\(access)", "expiresAt": 4e12]
            case "/v1/limits":
                result = ["asOf": 1_800_000_000_000, "amount": 1_00_000_00, "payments": 20, "recent": []]
            case "/v1/payments" where request.httpMethod == "GET":
                result = ["items": payments.filter { $0["status"] as? String != "CREATED" }]
            case "/v1/payments":
                var made = body
                made["id"] = "p\(payments.count)"
                made["counterparty"] = ["vpa": body["payeeVpa"], "name": "Meghdoot Chai"]
                made["status"] = "CREATED"
                made["createdAt"] = 1_800_000_000_000
                made["simulated"] = true
                made["timeline"] = [["status": "CREATED", "at": 1_800_000_000_000]]
                payments.append(made)
                result = made
            default:
                if path.hasSuffix("/authorize") {
                    move(0, to: "PENDING")
                    if outcome != "PENDING" { move(0, to: outcome) }
                }
                result = payments[0]
            }
            if case .lostAfter = trouble { throw URLError(.timedOut) }
            return reply(result, request, 200)
        }
    }

    private func reply(_ body: [String: Any], _ request: URLRequest, _ status: Int) -> (Data, URLResponse) {
        let data = try! JSONSerialization.data(withJSONObject: body)
        return (data, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
    }
}

final class SandboxTests: XCTestCase {
    private func ready(_ server: Server) async throws -> (SandboxProvider, PaymentRequest) {
        let (bench, account) = try await signedIn()
        let sandbox = SandboxProvider(
            bench: bench, server: ServerAddress("localhost")!, store: MemoryStore(), transport: server.answer)
        try await sandbox.connect(to: ServerAddress("localhost")!)
        return (
            sandbox,
            PaymentRequest(key: UUID(), payee: "meghdoot.chai@rupezatest", amount: .rupees(30), accountID: account.id)
        )
    }

    func testOnlyTheirOwnComputerIsAccepted() {
        XCTAssertEqual(ServerAddress("localhost")?.url.absoluteString, "http://localhost:8787")
        XCTAssertEqual(ServerAddress(" My-Mac.local ")?.url.absoluteString, "http://my-mac.local:8787")
        XCTAssertEqual(ServerAddress("http://my-mac.local:9000/")?.url.absoluteString, "http://my-mac.local:9000")
        for bad in [
            "", "rupeza.com", "https://localhost", "http://a.local@evil.com", "evil.com/.local", "localhost.evil.com",
            ".local", "192.168.1.4", "api.razorpay.com", "my-mac.local?x=1",
        ] { XCTAssertNil(ServerAddress(bad), bad) }
    }

    func testRefusesAServerThatIsNotTheSandbox() async throws {
        let server = Server()
        server.mode = "simulation"
        let error = await failure { try await self.ready(server) }
        XCTAssertEqual(error, .notConfigured)
        XCTAssertEqual(server.count("POST"), 0)
    }

    func testFollowsAPaymentToItsEnd() async throws {
        let server = Server()
        let (sandbox, request) = try await ready(server)
        let made = try await sandbox.start(request)
        XCTAssertEqual(made.status, .created)
        XCTAssertEqual(made.payee.category, "Tea stall")
        let sent = try await sandbox.approve(made.id)
        XCTAssertEqual(sent.status, .pending)
        server.settle("SUCCESS")
        let paid = try await sandbox.refresh(made.id)
        XCTAssertEqual(paid.status, .success)
        XCTAssertEqual(paid.bankReference, "pout_1")
        XCTAssertEqual(paid.timeline.map(\.status), [.created, .pending, .success])
        let history = try await sandbox.history()
        XCTAssertEqual(history, [paid])
        let account = try await sandbox.accounts()[0]
        let balance = try await sandbox.balance(of: account)
        XCTAssertEqual(balance, .rupees(48_220))
        server.settle("REVERSED")
        let after = try await sandbox.balance(of: account)
        XCTAssertEqual(after, .rupees(48_250))
    }

    @MainActor func testALostApprovalIsNeverCalledUnsent() async throws {
        let server = Server()
        let (sandbox, request) = try await ready(server)
        let made = try await sandbox.start(request)
        // The server got it, its answer was lost, and then it can't be reached at all.
        server.trouble = ["authorize": .lostAfter, made.id: .unreachable]
        let run = PaymentRun(provider: sandbox, id: made.id, pause: .zero)
        await run.send()
        guard case .known(let shown, _) = run.stage else { return XCTFail("\(run.stage)") }
        XCTAssertEqual(shown.status, .pending)
        XCTAssertEqual(server.count("POST /v1/payments/\(made.id)/authorize"), 1)
    }

    func testAnApprovalTheServerHasNotSeenStaysOpen() async throws {
        let server = Server()
        let (sandbox, request) = try await ready(server)
        let made = try await sandbox.start(request)
        server.trouble = ["authorize": .code(500, "INTERNAL")]
        _ = await failure { try await sandbox.approve(made.id) }
        let status = try await sandbox.payment(made.id).status
        XCTAssertEqual(status, .awaitingPin)
    }

    @MainActor func testAnUnreachableServerMeansNothingWasSent() async throws {
        let server = Server()
        let (sandbox, request) = try await ready(server)
        let made = try await sandbox.start(request)
        server.trouble = ["authorize": .unreachable, made.id: .unreachable]
        let run = PaymentRun(provider: sandbox, id: made.id, pause: .zero)
        await run.send()
        XCTAssertEqual(run.stage, .unsent(nil))
    }

    func testAnExpiredPassIsRenewedOnceForEverythingAtOnce() async throws {
        let server = Server()
        let (sandbox, _) = try await ready(server)
        server.expirePasses()
        async let history = sandbox.history()
        async let allowance = sandbox.allowance()
        async let again = sandbox.history()
        _ = try await (history, allowance, again)
        XCTAssertEqual(server.count("POST /v1/auth/refresh"), 1)
        XCTAssertEqual(server.count("POST /v1/auth/code"), 1)
    }

    func testRefusalsKeepTheirMeaning() async throws {
        let server = Server()
        let (sandbox, request) = try await ready(server)
        server.trouble = ["payments": .code(409, "DUPLICATE_SUSPECTED")]
        let error = await failure { try await sandbox.start(request) }
        XCTAssertEqual(error, .duplicateSuspected)
        var toSelf = request
        toSelf.payee = "aarohi@rupezatest"
        let refused = await failure { [toSelf] in try await sandbox.start(toSelf) }
        XCTAssertEqual(refused, .selfPayment)
    }

    /// Runs against a real server when RUPEZA_SERVER is set, such as "localhost". Steps: docs/razorpay.md.
    func testAgainstARunningServer() async throws {
        guard let address = ProcessInfo.processInfo.environment["RUPEZA_SERVER"].flatMap(ServerAddress.init) else {
            throw XCTSkip("RUPEZA_SERVER is not set.")
        }
        let (bench, account) = try await signedIn()
        let sandbox = SandboxProvider(bench: bench, server: address, store: MemoryStore())
        try await sandbox.connect(to: address)
        var request = PaymentRequest(
            key: UUID(), payee: "meghdoot.chai@rupezatest", amount: .rupees(20), accountID: account.id, note: "चाय")
        request.allowDuplicate = true
        let before = try await sandbox.history().count
        let made = try await sandbox.start(request)
        let again = try await sandbox.start(request)
        XCTAssertEqual(made.id, again.id)
        let sent = try await sandbox.approve(made.id)
        print("approved:", sent.status, sent.bankReference ?? "no reference")
        XCTAssertTrue([.pending, .success].contains(sent.status))
        let history = try await sandbox.history()
        XCTAssertEqual(history.count, before + 1)
        XCTAssertEqual(history[0].note, "चाय")
        let allowance = try await sandbox.allowance()
        XCTAssertLessThan(allowance.left, .mostPayment)
        try await sandbox.signOut()
    }
}
