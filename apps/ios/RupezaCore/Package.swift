// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "RupezaCore",
    defaultLocalization: "en",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "RupezaCore", targets: ["RupezaCore"])],
    targets: [
        .target(name: "RupezaCore", resources: [.process("hi.json")]),
        .testTarget(name: "RupezaCoreTests", dependencies: ["RupezaCore"], resources: [.copy("vectors.json")]),
    ]
)
