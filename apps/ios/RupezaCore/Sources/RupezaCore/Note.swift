/// Every payment takes the colour of its size, as the notes in a wallet do. The colours follow India's
/// banknotes. Nothing else about a real note is copied. Kept equal to `apps/mobile/src/theme/notes.ts` by a test.
public struct Note: Equatable, Sendable {
    /// The smallest amount printed in this colour.
    public let from: Paise
    /// By day, the note's colour is the page.
    public let tone: UInt32
    public let ink: UInt32
    /// By night, the page is deep and the note's colour is the ink.
    public let deep: UInt32
    public let glow: UInt32

    public static let all = [
        Note(from: .rupees(2000), tone: 0xC02E7B, ink: 0xFFF0F7, deep: 0x2A0A1B, glow: 0xFF8CC6),
        Note(from: .rupees(500), tone: 0xA9B3AC, ink: 0x17201B, deep: 0x151A17, glow: 0xC3CEC6),
        Note(from: .rupees(200), tone: 0xFFA62B, ink: 0x331C00, deep: 0x251500, glow: 0xFFB44D),
        Note(from: .rupees(100), tone: 0xB3A7EA, ink: 0x1C1440, deep: 0x17112F, glow: 0xC2B8F5),
        Note(from: .rupees(50), tone: 0x58B9E8, ink: 0x06222F, deep: 0x051C27, glow: 0x74CBF5),
        Note(from: .rupees(20), tone: 0xD3DB4B, ink: 0x23260A, deep: 0x191B07, glow: 0xDCE45C),
        Note(from: Paise(1), tone: 0x8A5A3C, ink: 0xFFF3E6, deep: 0x23150C, glow: 0xE8B08A),
    ]

    /// Which note an amount is printed on. Nothing typed yet is plain paper.
    public static func on(_ amount: Paise) -> Note? { all.first { amount >= $0.from } }

    /// Light ink on a dark tone, by day.
    public var hasLightInk: Bool { ink >> 16 == 0xFF }
}
