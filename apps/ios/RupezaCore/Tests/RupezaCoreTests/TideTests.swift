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

    private let hours = stride(from: 0.0, to: 24, by: 1.0 / 12).map { $0 }

    /// Words are readable in every light and at every hour: the bar at the top, and the heart with what is beside it.
    func testWordsStandOut() {
        func luminance(_ color: UInt32) -> Double {
            let parts = linear(color)
            return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]
        }
        func contrast(_ a: UInt32, _ b: UInt32) -> Double {
            let (light, dark) = (max(luminance(a), luminance(b)), min(luminance(a), luminance(b)))
            return (light + 0.05) / (dark + 0.05)
        }
        for mood in Light.Mood.allCases {
            for (dark, hour) in hours.flatMap({ [(true, $0), (false, $0)] }) {
                let colors = Spectrum.of(mood, dark: dark, hour: hour)
                let place = "\(mood), \(dark ? "dark" : "light"), \(hour)"
                for ground in [colors.cap, colors.band] {
                    XCTAssertGreaterThan(contrast(Spectrum.barInk(dark: dark), ground), 4.5, "bar, \(place)")
                }
                XCTAssertGreaterThan(contrast(Spectrum.ink, colors.heart), 7, "heart, \(place)")
                for ground in [colors.side, colors.body, colors.glow] + Spectrum.wash(mood, hour: hour) {
                    XCTAssertGreaterThan(contrast(Spectrum.ink, ground), 4.5, "\(String(ground, radix: 16)), \(place)")
                }
            }
        }
        for ground in Spectrum.wash(nil, hour: 0) { XCTAssertGreaterThan(contrast(Spectrum.ink, ground), 4.5) }
    }

    private func linear(_ color: UInt32) -> [Double] {
        [16, 8, 0].map { shift in
            let part = Double((color >> UInt32(shift)) & 0xFF) / 255
            return part <= 0.04045 ? part / 12.92 : pow((part + 0.055) / 1.055, 2.4)
        }
    }

    /// How different two colours look (OKLab). Under 0.02 is hard to see side by side; 0.15 is plainly another colour.
    private func difference(_ a: UInt32, _ b: UInt32) -> Double {
        func lab(_ color: UInt32) -> [Double] {
            let c = linear(color)
            let l = cbrt(0.4122214708 * c[0] + 0.5363325363 * c[1] + 0.0514459929 * c[2])
            let m = cbrt(0.2119034982 * c[0] + 0.6806995451 * c[1] + 0.1073969566 * c[2])
            let s = cbrt(0.0883024619 * c[0] + 0.2817188376 * c[1] + 0.6299787005 * c[2])
            return [
                0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
                1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
                0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
            ]
        }
        return sqrt(zip(lab(a), lab(b)).reduce(0) { $0 + pow($1.0 - $1.1, 2) })
    }

    func testTheSkyNeverLooksLikeAnAnswer() {
        for hour in hours {
            let sky = Spectrum.of(.day, dark: true, hour: hour)
            for mood in [Light.Mood.paid, .checking, .unpaid] {
                let answer = Spectrum.of(mood, dark: true, hour: hour)
                XCTAssertEqual(answer, Spectrum.of(mood, dark: true, hour: 13), "An answer is the same at any hour")
                XCTAssertGreaterThan(difference(sky.body, answer.body), 0.15, "\(mood) at \(hour)")
                XCTAssertGreaterThan(difference(sky.side, answer.side), 0.12, "\(mood) sides at \(hour)")
            }
        }
    }

    /// Through a whole day, midnight included, no minute looks different from the one before it.
    func testTheSkyNeverJumps() {
        for dark in [true, false] {
            for minute in 0..<1440 {
                let now = Spectrum.of(.day, dark: dark, hour: Double(minute) / 60)
                let next = Spectrum.of(.day, dark: dark, hour: Double((minute + 1) % 1440) / 60)
                for part in [\Spectrum.cap, \.band, \.side, \.body, \.heart, \.glow] {
                    XCTAssertLessThan(difference(now[keyPath: part], next[keyPath: part]), 0.02, "minute \(minute)")
                }
            }
        }
    }

    func testTheSkyGoesByThePhonesClock() {
        let date = Date(timeIntervalSince1970: 1_800_000_000)  // 08:00 in London, 13:30 in India
        XCTAssertEqual(Sky.hour(of: date, in: TimeZone(identifier: "Asia/Kolkata")!), 13.5)
        XCTAssertEqual(Sky.hour(of: date, in: TimeZone(identifier: "UTC")!), 8)
        let bodies = [8.0, 13.5, 19, 23, 2].map { Spectrum.of(.day, dark: true, hour: $0).body }
        XCTAssertEqual(bodies, [0xFF825C, 0xFF8B2B, 0xFF6A4C, 0xE2558C, 0xE2558C])
    }

    /// Every light has room above the page for its words, and leaves the page room for a list or a keypad.
    func testEveryScreenHasRoomUnderItsLight() {
        for light in [Light.step, .amount, .home, .activity, .you, .result(of: .success)] {
            XCTAssertGreaterThan(light.heart, 0.23)
            XCTAssertLessThan(light.end, 0.54)
        }
        XCTAssertGreaterThan(Light.welcome.heart, Light.arrival.heart)
    }
}
