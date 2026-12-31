import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        GameViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

final class GameViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(CloudSavePlugin())
    }

    #if targetEnvironment(simulator)
    // `npm run release:ios` opens the app with --check. It answers once the game has drawn, then quits.
    // Built for the simulator only, so none of this reaches a player.
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if ProcessInfo.processInfo.arguments.contains("--check") { answerOnceDrawn() }
    }

    private func answerOnceDrawn(tries: Int = 0) {
        let drawn = "document.querySelectorAll('.menu-item').length > 0"
        webView?.evaluateJavaScript(drawn) { [weak self] result, _ in
            if result as? Bool == true || tries >= 150 {
                print(result as? Bool == true ? "CURIOSA DRAWN" : "CURIOSA NEVER APPEARED")
                fflush(stdout)
                exit(0)
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { self?.answerOnceDrawn(tries: tries + 1) }
        }
    }
    #endif
}
