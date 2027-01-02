import AVFoundation
import RupezaCore
import SwiftUI

/// Reads a code and says whose it is. A code's own words are never trusted: the name shown comes from the bank.
struct Scan: View {
    private enum Camera {
        case asking, off, missing
        case on(AVCaptureSession)
    }

    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.openURL) private var openURL
    let onClose: () -> Void
    let onFind: () -> Void
    let onFound: (Payee, Paise?, String?) -> Void
    @State private var camera = Camera.asking
    @State private var isReading = false
    @State private var isChecking = false
    @State private var problem: Message?
    @State private var showsSamples = false

    var body: some View {
        VStack(spacing: 20) {
            TopBar(exit: .close, onExit: onClose)
            words
            window
            Spacer(minLength: 0)
            footer
        }
        .task { await open() }
        .onDisappear { close() }
        .sheet(isPresented: $showsSamples) {
            SampleCodes { data in
                showsSamples = false
                read(data)
            }
        }
    }

    /// What the camera sees. Its edge thickens while the name is being checked.
    private var window: some View {
        let shape = RoundedRectangle(cornerRadius: 32, style: .continuous)
        return ZStack {
            page.ink.opacity(0.07)
            if case .on(let capture) = camera {
                Viewfinder(capture: capture).accessibilityHidden(true)
            } else {
                Image(systemName: "qrcode").font(.system(size: 64, weight: .light)).foregroundStyle(page.muted)
                    .accessibilityHidden(true)
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .frame(maxWidth: 340, maxHeight: 340)
        .clipShape(shape)
        .overlay { shape.strokeBorder(isChecking ? page.ink : page.rule, lineWidth: isChecking ? 4 : 1.5) }
        .scaleEffect(isChecking && !still ? 0.96 : 1)
        .animation(still ? nil : .settle, value: isChecking)
        .padding(.horizontal, 28)
    }

    private var words: some View {
        VStack(spacing: 4) {
            Text(title).face(.title).minimumScaleFactor(0.7)
            if let detail { Text(detail).face(.body).foregroundStyle(page.muted) }
        }
        .multilineTextAlignment(.center)
        .padding(.horizontal, Metrics.gutter)
        .accessibilityElement(children: .combine)
    }

    private var title: String {
        if isChecking { return t("Checking who this is") }
        if let problem { return problem.title }
        return switch camera {
        case .asking, .on: t("Point at a UPI code")
        case .off: t("Let Rupeza see the code")
        case .missing: t("The camera won’t open")
        }
    }

    private var detail: String? {
        if isChecking { return nil }
        if let problem { return problem.body }
        return switch camera {
        case .asking, .on: nil
        case .off: t("Camera access is off for Rupeza. Turn it on in Settings, or pay with a UPI ID.")
        case .missing: t("Close other apps that use it, or pay with a UPI ID.")
        }
    }

    private var footer: some View {
        VStack(spacing: 2) {
            if problem != nil {
                MainButton(title: t("Scan again")) {
                    problem = nil
                    isReading = true
                }
            } else if case .off = camera {
                MainButton(title: t("Open Settings")) {
                    if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                }
            }
            MainButton(title: t("Use a test code"), kind: .quiet) { showsSamples = true }
            MainButton(title: t("Pay a UPI ID instead"), kind: .quiet, action: onFind)
        }
        .disabled(isChecking)
        .padding(.horizontal, Metrics.gutter)
    }

    private func open() async {
        guard await AVCaptureDevice.requestAccess(for: .video) else {
            camera = .off
            return
        }
        guard let capture = await Reader.shared.start(onRead: { if isReading, !showsSamples { read($0) } }) else {
            camera = .missing
            return
        }
        camera = .on(capture)
        isReading = true
    }

    private func close() {
        isReading = false
        Reader.shared.stop()
    }

    private func read(_ data: String) {
        guard !isChecking else { return }
        isReading = false
        switch PaymentCode.read(data) {
        case .failure(let trouble):
            problem = t.message(for: trouble)
            Feedback.refuse()
        case .success(let code):
            problem = nil
            isChecking = true
            Feedback.scanned()
            Task {
                do {
                    let payee = try await session.provider.payee(code.payee)
                    onFound(payee, code.amount, code.note)
                } catch {
                    problem = t.message(for: error)
                    Feedback.refuse()
                }
                isChecking = false
            }
        }
    }
}

/// The camera, kept apart from the screen. Nothing it sees is recorded: it only reports the text of a QR code.
@MainActor
private final class Reader: NSObject, AVCaptureMetadataOutputObjectsDelegate {
    static let shared = Reader()
    private let queue = DispatchQueue(label: "app.rupeza.camera")
    private var capture: AVCaptureSession?
    private var onRead: ((String) -> Void)?

    func start(onRead: @escaping (String) -> Void) async -> AVCaptureSession? {
        self.onRead = onRead
        guard let device = AVCaptureDevice.default(for: .video), let input = try? AVCaptureDeviceInput(device: device)
        else { return nil }
        let capture = AVCaptureSession()
        let output = AVCaptureMetadataOutput()
        guard capture.canAddInput(input), capture.canAddOutput(output) else { return nil }
        capture.addInput(input)
        capture.addOutput(output)
        guard output.availableMetadataObjectTypes.contains(.qr) else { return nil }
        output.metadataObjectTypes = [.qr]
        output.setMetadataObjectsDelegate(self, queue: .main)
        self.capture = capture
        // Starting can take a moment, so it never holds up the screen.
        queue.async { capture.startRunning() }
        return capture
    }

    func stop() {
        onRead = nil
        guard let capture else { return }
        self.capture = nil
        queue.async { capture.stopRunning() }
    }

    nonisolated func metadataOutput(
        _ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection
    ) {
        guard let text = (objects.first as? AVMetadataMachineReadableCodeObject)?.stringValue else { return }
        // Delivered on the main queue, as asked for above.
        MainActor.assumeIsolated { onRead?(text) }
    }
}

private struct Viewfinder: UIViewRepresentable {
    final class Preview: UIView {
        override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
    }

    let capture: AVCaptureSession

    func makeUIView(context: Context) -> Preview {
        let view = Preview()
        let layer = view.layer as? AVCaptureVideoPreviewLayer
        layer?.session = capture
        layer?.videoGravity = .resizeAspectFill
        return view
    }

    func updateUIView(_ view: Preview, context: Context) {}
}

private struct SampleCodes: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let onPick: (String) -> Void

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                Text(t("Test codes")).face(.title).accessibilityAddTraits(.isHeader)
                if !session.usesSandbox {
                    Text(t("Each one leads to a different result.")).face(.body).padding(.bottom, 10)
                }
                ForEach(Samples.codes) { code in
                    Button {
                        onPick(code.data)
                    } label: {
                        Line(title: t(code.title), detail: session.usesSandbox ? t("You choose how it ends on Razorpay’s dashboard") : t(code.outcome)) { Image(systemName: "arrow.right") }
                    }
                    .buttonStyle(Pressable())
                    Divider()
                }
            }
            .padding(Metrics.gutter)
            .padding(.top, 8)
        }
        .plain()
        .presentationDetents([.medium, .large])
        .presentationCornerRadius(32)
    }
}

/// Pays someone by name or UPI ID.
struct Find: View {
    @Environment(Session.self) private var session
    @Environment(\.page) private var page
    @Environment(\.words) private var t
    let onClose: () -> Void
    let onFound: (Payee) -> Void
    @State private var text = ""
    @State private var isChecking = false
    @State private var problem: Message?
    @FocusState private var isTyping: Bool

    private var matches: [Payee] {
        let wanted = text.trimmingCharacters(in: .whitespaces)
        guard !wanted.isEmpty else { return session.peopleByLastPaid }
        return session.peopleByLastPaid.filter {
            $0.name.localizedCaseInsensitiveContains(wanted) || $0.upiID.localizedCaseInsensitiveContains(wanted)
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            TopBar(exit: .close, onExit: onClose)
            Text(t("Who are you paying?")).face(.title).accessibilityAddTraits(.isHeader)
                .padding(.horizontal, Metrics.gutter)
            HStack {
                TextField(t("Name or UPI ID"), text: $text)
                    .face(.strong)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .keyboardType(.emailAddress)
                    .submitLabel(.go)
                    .focused($isTyping)
                    .onSubmit(check)
                // The system's own button, so the clipboard is only ever read when it is tapped.
                PasteButton(payloadType: String.self) { pasted in
                    let first = pasted.first ?? ""
                    Task { @MainActor in text = PaymentCode.clean(first, limit: 120) ?? "" }
                }
                .labelStyle(.iconOnly)
                .tint(page.rule)
            }
            .padding(.leading, 18)
            .padding(.trailing, 10)
            .frame(minHeight: 60)
            .background(page.surface, in: RoundedRectangle(cornerRadius: Metrics.control, style: .continuous))
            .padding(Metrics.gutter)
            ScrollView {
                LazyVStack(spacing: 0) {
                    ForEach(matches) { payee in
                        Button {
                            Feedback.press()
                            onFound(payee)
                        } label: {
                            Line(title: payee.name, detail: payee.upiID) {
                                Chip(payee: payee)
                            } trailing: {
                                EmptyView()
                            }
                        }
                        .buttonStyle(Pressable())
                    }
                    if matches.isEmpty, !UPIID.isValid(text) {
                        Notice(
                            message: Message(
                                title: t("No one by that name"), body: t("Check the spelling, or enter their UPI ID.")))
                    }
                }
                .padding(.horizontal, Metrics.gutter)
            }
            .scrollDismissesKeyboard(.immediately)
            if let problem { Trouble(message: problem).padding(.vertical, 8) }
            if UPIID.isValid(text) {
                MainButton(title: t("Check UPI ID"), isWorking: isChecking, action: check)
                    .padding(.horizontal, Metrics.gutter)
                    .padding(.bottom, 10)
            }
        }
        .onChange(of: text) { problem = nil }
        .onAppear { isTyping = true }
    }

    private func check() {
        guard !isChecking, UPIID.isValid(text) else { return }
        isChecking = true
        Task {
            do { onFound(try await session.provider.payee(text)) } catch {
                problem = t.message(for: error)
                Feedback.refuse()
            }
            isChecking = false
        }
    }
}
