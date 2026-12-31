import Capacitor
import Foundation

/// Keeps the player's saves in iCloud, under their own Apple Account. `src/cloud.ts` decides what to keep and joins
/// what two devices saved. Without iCloud the store only holds what this device wrote, and the game plays on its own copy.
@objc(CloudSavePlugin)
final class CloudSavePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "CloudSavePlugin"
    let jsName = "CloudSave"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise)
    ]

    private let store = NSUbiquitousKeyValueStore.default
    private let key = "save"

    override func load() {
        NotificationCenter.default.addObserver(
            self, selector: #selector(changed), name: NSUbiquitousKeyValueStore.didChangeExternallyNotification, object: store)
        store.synchronize()
    }

    private var held: JSObject {
        store.string(forKey: key).map { ["text": $0] } ?? [:]
    }

    @objc func read(_ call: CAPPluginCall) {
        call.resolve(held)
    }

    @objc func write(_ call: CAPPluginCall) {
        guard let text = call.getString("text") else { return call.reject("Nothing to save") }
        store.set(text, forKey: key)
        store.synchronize()
        call.resolve()
    }

    @objc private func changed(_ note: Notification) {
        let reason = note.userInfo?[NSUbiquitousKeyValueStoreChangeReasonKey] as? Int
        // Being out of room changes nothing in the store.
        guard reason != NSUbiquitousKeyValueStoreQuotaViolationChange else { return }
        DispatchQueue.main.async { self.notifyListeners("changed", data: self.held) }
    }
}
