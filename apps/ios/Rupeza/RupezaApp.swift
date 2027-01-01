import RupezaCore
import SwiftUI

@main
struct RupezaApp: App {
    @AppStorage(Preference.language) private var language = "system"
    @AppStorage(Preference.theme) private var theme = "system"

    private var words: Phrasebook {
        if let chosen = Tongue(rawValue: language) { return Phrasebook(chosen) }
        return Phrasebook(Locale.preferredLanguages.first?.hasPrefix("hi") == true ? .hindi : .english)
    }

    var body: some Scene {
        WindowGroup {
            Group {
                #if SIMULATION
                    Root()
                #else
                    // No licensed provider exists yet, so a build without the simulator can't pay anyone.
                    Unavailable()
                #endif
            }
            .environment(\.words, words)
            .environment(\.locale, Locale(identifier: words.tongue == .hindi ? "hi_IN" : "en_IN"))
            .preferredColorScheme(theme == "light" ? .light : theme == "dark" ? .dark : nil)
        }
    }
}

#if SIMULATION
    private struct Root: View {
        @State private var session = Session()

        var body: some View {
            Group {
                if !session.hasStarted {
                    Color.clear.printed()
                } else if session.isReady {
                    Home().transition(.opacity)
                } else {
                    Onboarding().transition(.opacity)
                }
            }
            .animation(.easeOut(duration: 0.3), value: session.isReady)
            // Sets the page's colours for every screen and sheet that follows.
            .printed()
            .environment(session)
            .task {
                Feedback.prepare()
                await session.start()
            }
        }
    }
#else
    private struct Unavailable: View {
        @Environment(\.words) private var t

        var body: some View {
            Notice(message: t.message(for: UPIError.notConfigured))
                .padding(Metrics.gutter)
                .frame(maxHeight: .infinity)
                .printed()
        }
    }
#endif
