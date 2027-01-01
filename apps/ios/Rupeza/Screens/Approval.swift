import RupezaCore
import SwiftUI

/// Asks before showing a balance. It stands where the bank's own PIN screen will open, never asks for a PIN, and does
/// not imitate the screen that will.
struct Approval: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.words) private var t
    @Environment(\.dismiss) private var dismiss
    let title: String
    let detail: String
    let label: String
    let onApprove: () -> Void
    @State private var height: CGFloat = 420

    /// A sheet is always plain paper, so its colours can't come from the screen beneath it.
    private var page: Page { .paper(dark: scheme == .dark) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).face(.heading).accessibilityAddTraits(.isHeader)
                    Text(detail).face(.body).foregroundStyle(page.muted)
                }
                Label {
                    Text(
                        t(
                            "This is a test approval. In the live app your bank’s own secure screen opens here for your UPI PIN. Don’t type your PIN anywhere in this build."
                        ))
                } icon: {
                    Image(systemName: "lock")
                }
                .face(.small)
                .padding(16)
                .background(page.surface, in: RoundedRectangle(cornerRadius: Metrics.control, style: .continuous))
                MainButton(title: label, action: onApprove)
                MainButton(title: t("Cancel"), kind: .quiet) { dismiss() }
            }
            .padding(Metrics.gutter)
            .padding(.top, 8)
            .background {
                GeometryReader { box in
                    Color.clear.onChange(of: box.size.height, initial: true) { _, tall in height = tall }
                }
            }
        }
        .scrollBounceBehavior(.basedOnSize)
        .printed()
        .presentationDetents([.height(height), .large])
        .presentationCornerRadius(32)
    }
}
