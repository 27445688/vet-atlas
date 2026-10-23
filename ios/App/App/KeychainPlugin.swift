import Foundation
import Capacitor
import Security

// The visitor's AI keys (src/app/keys.js): one generic password per provider in this app's keychain,
// readable after the first unlock, in the default access group so a re-signed build still reads it.
// Some re-signing tools leave the app without keychain rights (errSecMissingEntitlement, -34018); then
// the key goes into a file in the app's own container instead: protected until the first unlock and
// never backed up. Every answer says where the key is ("keychain" or "file").
@objc(KeychainPlugin)
public class KeychainPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "KeychainPlugin"
    public let jsName = "Keychain"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
    ]
    private let service = "com.amoroneself.vetatlas"

    private func query(_ key: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: key]
    }

    // ---- the fallback: one file per key in Application Support/ai-keys ----
    private var folder: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("ai-keys", isDirectory: true)
    }
    private func fileURL(_ key: String) -> URL {
        folder.appendingPathComponent(String(key.map { $0.isLetter || $0.isNumber ? $0 : "_" }))
    }
    private func readFile(_ key: String) -> String? {
        guard let data = try? Data(contentsOf: fileURL(key)), let value = String(data: data, encoding: .utf8), !value.isEmpty else { return nil }
        return value
    }
    private func writeFile(_ key: String, _ value: String) throws {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        var dir = folder
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try dir.setResourceValues(values)
        try Data(value.utf8).write(to: fileURL(key), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
    private func removeFile(_ key: String) { try? FileManager.default.removeItem(at: fileURL(key)) }

    // → { value: string | null, storage: "keychain" | "file" | null }
    @objc func get(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else { call.reject("key is required"); return }
        var q = query(key)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        let status = SecItemCopyMatching(q as CFDictionary, &out)
        if status == errSecSuccess, let data = out as? Data, let value = String(data: data, encoding: .utf8) {
            call.resolve(["value": value, "storage": "keychain"]); return
        }
        guard status == errSecItemNotFound || status == errSecMissingEntitlement else {
            call.reject("keychain read failed", String(status)); return
        }
        if let value = readFile(key) { call.resolve(["value": value, "storage": "file"]) } else { call.resolve(["value": NSNull(), "storage": NSNull()]) }
    }

    // → { storage: "keychain" | "file" }
    @objc func set(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), let value = call.getString("value") else { call.reject("key and value are required"); return }
        let changes: [String: Any] = [kSecValueData as String: Data(value.utf8), kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlock]
        var status = SecItemUpdate(query(key) as CFDictionary, changes as CFDictionary)
        if status == errSecItemNotFound { status = SecItemAdd(query(key).merging(changes) { $1 } as CFDictionary, nil) }
        if status == errSecSuccess { removeFile(key); call.resolve(["storage": "keychain"]); return }
        guard status == errSecMissingEntitlement else { call.reject("keychain write failed", String(status)); return }
        do { try writeFile(key, value); call.resolve(["storage": "file"]) } catch { call.reject("file write failed", "file") }
    }

    // Deletes the key wherever it is.
    @objc func remove(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else { call.reject("key is required"); return }
        let status = SecItemDelete(query(key) as CFDictionary)
        removeFile(key)
        if status == errSecSuccess || status == errSecItemNotFound || status == errSecMissingEntitlement { call.resolve() } else { call.reject("keychain delete failed", String(status)) }
    }
}
