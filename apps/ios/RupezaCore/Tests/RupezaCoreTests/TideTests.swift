import XCTest

@testable import RupezaCore

final class TideTests: XCTestCase {
    private let day = Light(.day, level: 0.84)
    private let moving = Light(.moving)
    private let paid = Light(.paid, level: 0.8)

    private func sample(_ tide: Tide, _ from: Double, _ to: Double) -> [Tide.Frame] {
        stride(from: from, through: to, by: 1.0 / 120).map { tide.frame(at: $0) }
    }

    func testAWaveLeavesTheScreenInTheNewLight() {
        var tide = Tide()
        tide.turn(to: day, at: 10)
        XCTAssertEqual(tide.frame(at: 10), .init(from: .none, to: day, progress: 0))
        XCTAssertTrue(tide.isMoving(at: 10.5))
        XCTAssertEqual(tide.frame(at: 20).to, day)
        XCTAssertEqual(tide.frame(at: 20).progress, 1)
        XCTAssertFalse(tide.isMoving(at: 20))
    }

    func testTheSameLightSendsNoWave() {
        var tide = Tide(day)
        tide.turn(to: day, at: 5)
        XCTAssertFalse(tide.isMoving(at: 5))
    }

    /// Someone quick must never see it jump: a wave only changes once the one before has gone all the way.
    func testInterruptingNeverJumps() {
        for moment in stride(from: 0.05, to: 1.3, by: 0.1) {
            var tide = Tide()
            tide.turn(to: day, at: 0)
            let before = tide.frame(at: moment)
            tide.turn(to: paid, at: moment)
            XCTAssertEqual(
                tide.frame(at: moment).progress.truncatingRemainder(dividingBy: 1),
                before.progress.truncatingRemainder(dividingBy: 1), accuracy: 0.001)
            let frames = sample(tide, moment, moment + 3)
            for (a, b) in zip(frames, frames.dropFirst()) where a.to != b.to {
                XCTAssertGreaterThan(a.progress, 0.97)
                XCTAssertLessThan(b.progress, 0.01)
                XCTAssertEqual(b.from, a.to)
            }
            XCTAssertEqual(frames.last, .init(from: day, to: paid, progress: 1))
        }
    }

    func testAFingerTakesItFurtherAndItSinksBack() {
        var tide = Tide(day)
        tide.wait(toward: moving, at: 0)
        XCTAssertEqual(tide.frame(at: 1).progress, Tide.waiting, accuracy: 0.001)
        XCTAssertEqual(tide.frame(at: 1).from.strength, 0)
        tide.pull(0.5)
        XCTAssertEqual(tide.frame(at: 2).progress, Tide.waiting + Tide.reach / 2, accuracy: 0.001)
        tide.letGo(at: 2)
        XCTAssertEqual(tide.frame(at: 2).progress, Tide.waiting + Tide.reach / 2, accuracy: 0.001)
        XCTAssertEqual(tide.frame(at: 4).progress, Tide.waiting, accuracy: 0.001)
        XCTAssertTrue(tide.isMoving(at: 2.5))
        XCTAssertFalse(tide.isMoving(at: 4), "An abandoned swipe goes back to rest")
        tide.pull(9)
        XCTAssertEqual(tide.frame(at: 5).progress, Tide.waiting + Tide.reach, accuracy: 0.001)
    }

    func testApprovingCarriesOnFromTheFinger() {
        var tide = Tide(day)
        tide.wait(toward: moving, at: 0)
        tide.pull(0.9)
        let before = tide.frame(at: 3).progress
        tide.carry(moving, and: day, at: 3)
        XCTAssertEqual(tide.frame(at: 3).progress, before, accuracy: 0.001)
        let frames = sample(tide, 3, 12)
        for (a, b) in zip(frames, frames.dropFirst()) where a.to == b.to {
            XCTAssertGreaterThanOrEqual(b.progress, a.progress)
        }
        XCTAssertTrue(tide.isMoving(at: 12), "It keeps going until there is an answer")
        XCTAssertEqual(Set(frames.map(\.to.mood)), [.moving, .day])
        tide.turn(to: paid, at: 12)
        XCTAssertEqual(tide.frame(at: 20), .init(from: tide.frame(at: 20).from, to: paid, progress: 1))
        XCTAssertFalse(tide.isMoving(at: 20))
    }

    func testEaseAndItsInverseAgree() {
        for course in stride(from: 0.0, through: 1, by: 0.05) {
            XCTAssertEqual(Tide.course(Tide.ease(course)), course, accuracy: 0.0001)
        }
    }

    func testOnlyAPaidPaymentIsGreen() {
        for status in PaymentStatus.allCases {
            XCTAssertEqual(Light.result(of: status).mood == .paid, status == .success, status.rawValue)
            XCTAssertEqual(Light.result(of: status).mood == .checking, !status.isSettled, status.rawValue)
        }
        XCTAssertEqual(Light.result(of: nil).mood, .unpaid)
    }

    /// Words are readable in every light: the bar at the top, and the heart with the colours beside it.
    func testWordsStandOut() {
        func luminance(_ color: UInt32) -> Double {
            let parts = [16, 8, 0].map { shift -> Double in
                let part = Double((color >> UInt32(shift)) & 0xFF) / 255
                return part <= 0.04045 ? part / 12.92 : pow((part + 0.055) / 1.055, 2.4)
            }
            return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]
        }
        func contrast(_ a: UInt32, _ b: UInt32) -> Double {
            let (light, dark) = (max(luminance(a), luminance(b)), min(luminance(a), luminance(b)))
            return (light + 0.05) / (dark + 0.05)
        }
        for mood in Light.Mood.allCases {
            for dark in [true, false] {
                let colors = Spectrum.of(mood, dark: dark)
                for ground in [colors.cap, colors.band] {
                    XCTAssertGreaterThan(contrast(Spectrum.barInk(dark: dark), ground), 4.5, "\(mood) bar \(dark)")
                }
                XCTAssertGreaterThan(contrast(Spectrum.ink, colors.heart), 7, "\(mood) heart")
                for ground in [colors.side, colors.body, colors.glow] {
                    XCTAssertGreaterThan(contrast(Spectrum.ink, ground), 4.5, "\(mood) \(String(ground, radix: 16))")
                }
            }
        }
    }
}
