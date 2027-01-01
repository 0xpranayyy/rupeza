import Foundation

public enum UPIID {
    /// Every made-up address ends in this. It is not a registered handle, so it can never be a real person's.
    public static let testHandle = "rupezatest"

    public static func normalize(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    }

    public static func isValid(_ text: String) -> Bool {
        normalize(text).range(
            of: "^[a-z0-9][a-z0-9._-]{1,254}@[a-z][a-z0-9]{1,63}$", options: .regularExpression) != nil
    }

    public static func isTest(_ text: String) -> Bool { isValid(text) && normalize(text).hasSuffix("@" + testHandle) }
}
