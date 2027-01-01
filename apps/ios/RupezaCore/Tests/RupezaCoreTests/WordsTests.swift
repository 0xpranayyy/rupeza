import XCTest

@testable import RupezaCore

final class WordsTests: XCTestCase {
    private let english = Phrasebook(.english)
    private let hindi = Phrasebook(.hindi)

    func testEveryMessageHasHindi() {
        for error in UPIError.allCases {
            XCTAssertNotEqual(hindi.message(for: error).title, english.message(for: error).title, error.rawValue)
            XCTAssertNotEqual(hindi.message(for: error).body, english.message(for: error).body, error.rawValue)
        }
        for problem in PaymentCode.Problem.allCases {
            XCTAssertNotEqual(hindi.message(for: problem).title, english.message(for: problem).title)
            XCTAssertNotEqual(hindi.message(for: problem).body, english.message(for: problem).body)
        }
        for status in PaymentStatus.allCases { XCTAssertNotEqual(hindi.status(status), english.status(status)) }
    }

    /// Reads the screens' own source: every phrase they show must be one the Hindi has.
    func testEveryPhraseOnScreenHasHindi() throws {
        let ios = URL(fileURLWithPath: #filePath).appendingPathComponent("../../../..").standardizedFileURL
        let call = try NSRegularExpression(
            pattern: #"\b(?:t|self|say)\(\s*((?:[^()"]*\?\s*)?"[^"\n]+"(?:\s*:\s*"[^"\n]+")*)"#)
        let phrase = try NSRegularExpression(pattern: #""([^"\n]+)""#)
        var seen = 0
        for folder in ["Rupeza", "RupezaCore/Sources"] {
            let files = FileManager.default.enumerator(
                at: ios.appendingPathComponent(folder), includingPropertiesForKeys: nil)
            while let file = files?.nextObject() as? URL {
                guard file.pathExtension == "swift" else { continue }
                let source = try String(contentsOf: file, encoding: .utf8)
                let all = NSRange(source.startIndex..., in: source)
                for match in call.matches(in: source, range: all) {
                    for found in phrase.matches(in: source, range: match.range(at: 1)) {
                        let text = String(source[Range(found.range(at: 1), in: source)!])
                        seen += 1
                        XCTAssertNotNil(Phrasebook.hindi[text], "\(file.lastPathComponent): \(text)")
                    }
                }
            }
        }
        XCTAssertGreaterThan(seen, 30)
    }

    func testNamesAreNeverReadAsInstructions() {
        XCTAssertEqual(english("{amount} to {name}", ["amount": "₹1", "name": "{amount}"]), "₹1 to {amount}")
    }

    func testKeypad() {
        func type(_ keys: Key...) -> String { keys.reduce("") { $1.applied(to: $0) } }
        XCTAssertEqual(type(.digit(0), .digit(5)), "5")
        XCTAssertEqual(type(.point, .digit(5), .digit(0), .digit(9)), "0.50")
        XCTAssertEqual(type(.digit(1), .point, .point, .delete), "1")
        XCTAssertEqual(Key.amount("12."), .rupees(12))
        XCTAssertEqual(Key.amount(""), .zero)
        XCTAssertEqual(Key.shown("123456."), "₹1,23,456.")
        XCTAssertEqual(Key.digit(7).applied(to: "999999"), "999999")
    }

    func testSecondLook() async throws {
        let (simulator, _) = try await signedIn()
        let tara = try await simulator.history().filter { $0.payee.name == "Tara Kulkarni" && $0.direction == .sent }
        XCTAssertEqual(english.secondLook(.rupees(10), past: []), "This is your first payment to them here.")
        XCTAssertNil(english.secondLook(.rupees(6799), past: tara))
        XCTAssertEqual(
            english.secondLook(.rupees(8500), past: tara),
            "The most you’ve sent them before is ₹850. Check for an extra zero.")
    }

    func testAReceiptSaysItIsATestFirst() async throws {
        let (simulator, _) = try await signedIn()
        let payment = try await simulator.history()[0]
        XCTAssertTrue(english.receipt(payment).hasPrefix("TEST PAYMENT. No real money moved."))
        XCTAssertFalse(hindi.receipt(payment).contains("TEST PAYMENT"))
    }
}
