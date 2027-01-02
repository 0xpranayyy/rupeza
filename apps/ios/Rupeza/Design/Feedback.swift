import AVFoundation
import RupezaCore
import UIKit

/// One touch and one sound for each kind of event, so they can be told apart without looking.
@MainActor
enum Feedback {
    enum Sound: String, CaseIterable { case paid, sent, waiting, failed, scanned }

    private static var players: [Sound: AVAudioPlayer] = [:]

    /// Loaded before the first payment, so a sound never trails the moment it belongs to.
    static func prepare() {
        guard players.isEmpty else { return }
        // Quiet when the phone is on silent, and never interrupts music.
        try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers)
        for sound in Sound.allCases {
            guard let url = Bundle.main.url(forResource: sound.rawValue, withExtension: "wav") else { continue }
            players[sound] = try? AVAudioPlayer(contentsOf: url)
            players[sound]?.prepareToPlay()
        }
    }

    private static func isOn(_ choice: String) -> Bool {
        UserDefaults.standard.object(forKey: choice) as? Bool ?? true
    }

    private static func play(_ sound: Sound) {
        guard isOn(Preference.sounds) else { return }
        players[sound]?.currentTime = 0
        players[sound]?.play()
    }

    private static func impact(_ style: UIImpactFeedbackGenerator.FeedbackStyle) {
        guard isOn(Preference.vibration) else { return }
        UIImpactFeedbackGenerator(style: style).impactOccurred()
    }

    private static func notify(_ kind: UINotificationFeedbackGenerator.FeedbackType) {
        guard isOn(Preference.vibration) else { return }
        UINotificationFeedbackGenerator().notificationOccurred(kind)
    }

    static func key() { impact(.soft) }
    static func press() { impact(.light) }
    static func refuse() { notify(.warning) }
    /// A detent passed while sliding, or a step up to a bigger note.
    static func tick() {
        guard isOn(Preference.vibration) else { return }
        UISelectionFeedbackGenerator().selectionChanged()
    }
    /// Far enough: letting go now will do it.
    static func armed() { impact(.rigid) }

    static func scanned() {
        armed()
        play(.scanned)
    }

    static func sent() {
        impact(.heavy)
        play(.sent)
    }

    static func result(_ status: PaymentStatus) {
        switch status {
        case .success:
            notify(.success)
            play(.paid)
        case .failed, .declined:
            notify(.error)
            play(.failed)
        case .reversed:
            notify(.warning)
            play(.waiting)
        case .created, .awaitingPin, .pending:
            impact(.light)
            play(.waiting)
        }
    }
}

enum Preference {
    static let language = "language"
    static let theme = "theme"
    static let sounds = "sounds"
    static let vibration = "vibration"
    static let sandbox = "sandbox"
    static let sandboxServer = "sandboxServer"
}
