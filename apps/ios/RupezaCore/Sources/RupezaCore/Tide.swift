import Foundation

/// What the light behind a screen looks like when it is still.
public struct Light: Equatable, Sendable {
    /// The colour says how things stand. Words and an icon always say the same.
    public enum Mood: CaseIterable, Sendable { case day, moving, paid, checking, unpaid }

    public var mood: Mood
    /// How far down the screen it reaches, as a share of a normal screen.
    public var level: Double
    /// None is a plain page.
    public var strength: Double

    public init(_ mood: Mood, level: Double = 1, strength: Double = 1) {
        self.mood = mood
        self.level = level
        self.strength = strength
    }

    public static let none = Light(.day, strength: 0)
    /// The first thing anyone sees, so it has most of the screen.
    public static let welcome = Light(.day, level: 1)
    /// Steps with a list or a keypad under them.
    public static let step = Light(.day, level: 0.68)
    /// Steps with little under them: checking the phone, and being let in.
    public static let arrival = Light(.day, level: 0.95)
    public static let home = Light(.day, level: 0.72)
    public static let activity = Light(.day, level: 0.62)
    /// Tall enough to hold a code to scan.
    public static let you = Light(.day, level: 0.78)

    /// While an amount is typed. Short, so the keypad has the plain page to itself.
    public static let amount = Light(.day, level: 0.68)

    /// While money leaves, one wave after the other.
    public static let moving = Light(.moving, level: 0.9)
    public static let following = Light(.day, level: 0.9)

    /// How a payment ended, or that it hasn't yet. Nil is one that never left the phone.
    public static func result(of status: PaymentStatus?) -> Light {
        let mood: Mood =
            switch status {
            case .success: .paid
            case .created, .awaitingPin, .pending: .checking
            case .failed, .declined, .reversed, nil: .unpaid
            }
        return Light(mood, level: 0.8)
    }

    /// The middle of the pale part, where words go, as a share of the screen's height.
    public var heart: Double { 0.39 * level }
    /// Where the light has given way to the page.
    public var end: Double { 0.66 * level }
}

/// The light, and the wave that carries it from one state to the next. Money leaving is a wave going up.
/// Only times and shares are worked out here, so all of it can be tested; `Tide.metal` draws it.
public struct Tide: Equatable, Sendable {
    /// One moment of it.
    public struct Frame: Equatable, Sendable {
        public var from: Light
        public var to: Light
        /// How much of the way up the wave has come. 1 is at rest.
        public var progress: Double

        public init(from: Light, to: Light, progress: Double) {
            self.from = from
            self.to = to
            self.progress = progress
        }
    }

    private struct Wave: Equatable {
        var from: Light
        var to: Light
        var begin: Double
        var length: Double
        /// Where in its course it sets off. Not 0 when it takes over from a finger.
        var start = 0.0
        /// Keeps going back and forth with this until it is told how things turned out.
        var other: Light?

        func course(at time: Double) -> Double {
            length > 0 ? start + (1 - start) * min(1, max(0, (time - begin) / length)) : 1
        }

        /// The crossing under way at a moment, once back-and-forth ones are counted out.
        func now(at time: Double) -> Wave {
            guard let other, time > begin + length else { return self }
            let turn = Tide.length + Tide.rest
            let count = ((time - begin - length) / turn).rounded(.down)
            let isOut = count.truncatingRemainder(dividingBy: 2) == 0
            return Wave(
                from: isOut ? to : other, to: isOut ? other : to, begin: begin + length + count * turn,
                length: Tide.length)
        }
    }

    /// A wave waiting under a finger.
    private struct Held: Equatable {
        var from: Light
        var to: Light
        var begin: Double
        /// How far up it stands.
        var height: Double
        var pull = 0.0
        var letGo: Double?
    }

    static let length = 1.25
    static let rest = 0.15
    /// How far up a waiting wave stands.
    public static let waiting = 0.28
    /// How much further a finger can take it.
    static let reach = 0.32

    private var waves: [Wave]
    private var held: Held?

    public init(_ light: Light = .none) { waves = [Wave(from: light, to: light, begin: 0, length: 0)] }

    public func frame(at time: Double) -> Frame {
        if let held, time >= held.begin {
            let age = time - held.begin
            var from = held.from
            from.strength *= max(0, 1 - age / 0.5)
            let arrived = min(1, age / 0.7)
            // Let go too soon, it sinks back.
            let pull = held.letGo.map { held.pull * exp(-9 * max(0, time - $0)) } ?? held.pull
            return Frame(
                from: from, to: held.to,
                progress: held.height * (1 - pow(1 - arrived, 3)) + Self.reach * pull)
        }
        let wave = (waves.last { $0.begin <= time } ?? waves[0]).now(at: time)
        return Frame(from: wave.from, to: wave.to, progress: Self.ease(wave.course(at: time)))
    }

    /// Where it is heading, for anyone who would rather it didn't move. A wave waiting under a finger is left out.
    public var destination: Light { held == nil ? waves.last?.to ?? .none : .none }

    /// Whether the picture is changing. At rest it only breathes, which needs far fewer frames.
    public func isMoving(at time: Double) -> Bool {
        if let held {
            if let letGo = held.letGo { return time < letGo + 1 }
            return held.pull > 0 || time < held.begin + 0.8
        }
        guard let last = waves.last else { return false }
        return last.other != nil || time < last.begin + last.length
    }

    /// Sends a wave up that leaves the screen in a new light.
    public mutating func turn(to light: Light, at time: Double) {
        if held == nil, let last = waves.last, last.to == light, last.other == nil { return }
        send(light, other: nil, at: time)
    }

    /// Sends one wave after another until `turn` says how it ended.
    public mutating func carry(_ light: Light, and other: Light, at time: Double) {
        send(light, other: other, at: time)
    }

    /// Puts out the light and brings a wave part of the way up, for a finger to take further.
    public mutating func wait(toward light: Light, height: Double = waiting, at time: Double) {
        let begin = settle(at: time)
        held = Held(from: waves.last?.to ?? .none, to: light, begin: begin, height: height)
    }

    /// How far the finger has taken it, from 0 to 1.
    public mutating func pull(_ share: Double) {
        held?.pull = min(1, max(0, share))
        held?.letGo = nil
    }

    public mutating func letGo(at time: Double) { held?.letGo = time }

    private mutating func send(_ light: Light, other: Light?, at time: Double) {
        if let held, time >= held.begin {
            let now = frame(at: time)
            self.held = nil
            let start = Self.course(now.progress)
            waves = [
                Wave(
                    from: now.from, to: light, begin: time, length: Self.length * (1 - start), start: start,
                    other: other)
            ]
            return
        }
        held = nil
        let begin = settle(at: time)
        waves.append(Wave(from: waves.last?.to ?? .none, to: light, begin: begin, length: Self.length, other: other))
    }

    /// A wave already on its way is never cut off. It hurries, and the next one follows it. Returns when it is done.
    private mutating func settle(at time: Double) -> Double {
        var wave = (waves.last { $0.begin <= time } ?? waves[0]).now(at: time)
        let course = wave.course(at: time)
        guard course < 1 else {
            waves = [Wave(from: wave.to, to: wave.to, begin: time, length: 0)]
            return time
        }
        wave.start = course
        wave.begin = time
        wave.length = Self.length * (1 - course) / 2.6
        waves = [wave]
        return time + wave.length
    }

    /// Gathers, then slows into place.
    static func ease(_ course: Double) -> Double {
        course < 0.5 ? 4 * pow(course, 3) : 1 - pow(2 - 2 * course, 3) / 2
    }

    /// The point in its course at which a wave has come this far.
    static func course(_ progress: Double) -> Double {
        progress < 0.5 ? cbrt(max(0, progress) / 4) : 1 - cbrt(2 * (1 - min(1, progress))) / 2
    }
}

/// The colours of one light, as the shader takes them.
public struct Spectrum: Equatable, Sendable {
    /// From the top of the screen down: behind the clock, under it, the sides, the body, the pale heart, the glow.
    public let cap, band, side, body, heart, glow: UInt32

    /// Words on the pale heart.
    public static let ink: UInt32 = 0x2A0F04
    /// Words in the bar at the top.
    public static func barInk(dark: Bool) -> UInt32 { dark ? 0xFFFDF8 : 0x1B1611 }
    /// The page under the light.
    public static func page(dark: Bool) -> UInt32 { dark ? 0x0B0A09 : 0xFBF9F4 }

    /// By day the top is pale and by night it is deep, so the clock reads against it in either.
    public static func of(_ mood: Light.Mood, dark: Bool, hour: Double) -> Spectrum {
        switch mood {
        case .day: Sky.spectrum(at: hour, dark: dark)
        case .moving:
            Spectrum(
                cap: dark ? 0x4A0A1E : 0xFFE3CF, band: dark ? 0xC92A52 : 0xFFB08A, side: 0xEE4F70, body: 0xFF9A4A,
                heart: 0xFFF6DE, glow: 0xFFD65C)
        case .paid:
            Spectrum(
                cap: dark ? 0x04332C : 0xEFF7C4, band: dark ? 0x0B7650 : 0xB9E07A, side: 0x1FA873, body: 0x6CCB5F,
                heart: 0xF4FBD6, glow: 0xC6E94F)
        case .checking:
            Spectrum(
                cap: dark ? 0x101D3B : 0xE2EEFD, band: dark ? 0x2F56A3 : 0xB7D3F5, side: 0x5B8AD6, body: 0x86B4EA,
                heart: 0xEFF6FF, glow: 0xB7D3F5)
        case .unpaid:
            Spectrum(
                cap: dark ? 0x2A2826 : 0xEDE9E1, band: dark ? 0x55514C : 0xC9C4BA, side: 0x8E887E, body: 0xA39D93,
                heart: 0xE6E1D8, glow: 0xB9B3A8)
        }
    }

    /// The same light on something small, from its pale heart outwards. Dark ink reads on all of it.
    public static func wash(_ mood: Light.Mood?, hour: Double) -> [UInt32] {
        guard let mood else { return [0xEFE9DD, 0xDDD5C6, 0xCBC2B1] }
        if mood == .paid { return [0xF4FBD6, 0xB9E68A, 0x6CCB5F] }
        // Light and dark themes differ only in the colours at the top of a screen, which aren't used here.
        let colors = of(mood, dark: true, hour: hour)
        return [colors.heart, colors.glow, colors.body]
    }

    /// Six colours as red, green and blue from 0 to 1, in the order above.
    public var values: [Float] {
        [cap, band, side, body, heart, glow].flatMap { color in
            [16, 8, 0].map { Float((color >> UInt32($0)) & 0xFF) / 255 }
        }
    }
}
