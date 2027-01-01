import XCTest

@testable import RupezaCore

/// The same answers as the other app and the server. `vectors.json` is written by `packages/core/test/swift.test.ts`.
final class AgreementTests: XCTestCase {
    struct Vectors: Decodable {
        struct Amount: Decodable {
            let value: Int
            let formatted, upi, spoken, spokenHindi, spelled, spelledHindi: String
        }
        struct Typed: Decodable {
            let text: String
            let value: Int?
        }
        struct Address: Decodable {
            let text: String
            let valid: Bool
        }
        struct Code: Decodable {
            let data: String
            let error, payee, name, note: String?
            let amount: Int?
        }
        struct Tone: Decodable {
            let from: Int
            let tone, ink, deep, glow: String
        }
        struct Journey: Decodable {
            let payee: String
            let answers: [String]
            let balance: Int
        }
        let amounts: [Amount]
        let typed: [Typed]
        let addresses: [Address]
        let codes: [Code]
        let moves, banks, people, payees, testCodes, history: [String]
        let notes: [Tone]
        let journeys: [Journey]
    }

    private let vectors: Vectors = {
        let url = Bundle.module.url(forResource: "vectors", withExtension: "json")!
        return try! JSONDecoder().decode(Vectors.self, from: Data(contentsOf: url))
    }()

    func testMoney() {
        for amount in vectors.amounts {
            let paise = Paise(amount.value)
            XCTAssertEqual(paise.formatted, amount.formatted)
            XCTAssertEqual(paise.upiAmount, amount.upi)
            XCTAssertEqual(paise.spoken(.english), amount.spoken)
            XCTAssertEqual(paise.spoken(.hindi), amount.spokenHindi)
            XCTAssertEqual(paise.spelled(.english), amount.spelled)
            XCTAssertEqual(paise.spelled(.hindi), amount.spelledHindi)
        }
        for typed in vectors.typed { XCTAssertEqual(Paise(rupees: typed.text)?.value, typed.value, typed.text) }
    }

    func testAddresses() {
        for address in vectors.addresses { XCTAssertEqual(UPIID.isValid(address.text), address.valid, address.text) }
    }

    func testCodes() {
        for code in vectors.codes {
            switch PaymentCode.read(code.data) {
            case .failure(let problem): XCTAssertEqual(problem.rawValue, code.error, code.data)
            case .success(let read):
                XCTAssertNil(code.error, code.data)
                XCTAssertEqual(read.payee, code.payee)
                XCTAssertEqual(read.claimedName, code.name)
                XCTAssertEqual(read.amount?.value, code.amount)
                XCTAssertEqual(read.note, code.note)
                XCTAssertEqual(PaymentCode.read(read.link), .success(read), "a code we make reads back the same")
            }
        }
    }

    func testStatusMoves() {
        let moves = PaymentStatus.allCases.flatMap { from in
            PaymentStatus.allCases.filter(from.canBecome).map { "\(from.rawValue)>\($0.rawValue)" }
        }
        XCTAssertEqual(moves, vectors.moves)
    }

    func testNoteColours() {
        let hex = { (color: UInt32) in "#" + String(format: "%06X", color) }
        XCTAssertEqual(Note.all.count, vectors.notes.count)
        for (note, expected) in zip(Note.all, vectors.notes) {
            XCTAssertEqual(note.from.value, expected.from)
            XCTAssertEqual(
                [hex(note.tone), hex(note.ink), hex(note.deep), hex(note.glow)],
                [expected.tone, expected.ink, expected.deep, expected.glow])
        }
    }

    func testSamples() {
        XCTAssertEqual(Samples.banks.map { "\($0.id) \($0.name)" }, vectors.banks)
        XCTAssertEqual(
            Samples.people.map { person in
                "\(person.phone) \(person.name), \(person.about): "
                    + person.accounts.map { "\($0.account.id) \($0.account.kind.rawValue) \($0.opening.value)" }
                    .joined(separator: ", ")
            }, vectors.people)
        XCTAssertEqual(
            Samples.directory.map { "\($0.payee.upiID) \($0.payee.name), \($0.payee.category ?? "-"): \($0.outcome)" },
            vectors.payees)
        XCTAssertEqual(
            Samples.codes.map { "\($0.title): \($0.outcome)" },
            vectors.testCodes.map { String($0[..<($0.range(of: " upi://") ?? $0.range(of: " https://"))!.lowerBound]) })
        XCTAssertEqual(
            Samples.history.map { _, local, rupees, direction, status, note in
                "\(local)@rupezatest \(rupees * 100) \(direction.rawValue) \(status.rawValue) \(note ?? "-")"
            }, vectors.history)
    }

    func testEveryOutcomeEndsTheSameWay() async throws {
        for journey in vectors.journeys {
            let (simulator, account) = try await signedIn()
            var answers: [String] = []
            var id: String?
            func ask(_ step: () async throws -> Payment) async {
                do {
                    let payment = try await step()
                    id = payment.id
                    answers.append(payment.status.rawValue)
                } catch { answers.append(UPIError(error).rawValue) }
            }
            await ask {
                try await simulator.start(
                    PaymentRequest(key: UUID(), payee: journey.payee, amount: Paise(12_345), accountID: account.id))
            }
            if let id {
                await ask { try await simulator.approve(id) }
                for _ in 0..<4 { await ask { try await simulator.refresh(id) } }
            }
            XCTAssertEqual(answers, journey.answers, journey.payee)
            let balance = try await simulator.balance(of: account)
            XCTAssertEqual(balance.value, journey.balance, journey.payee)
        }
    }
}
