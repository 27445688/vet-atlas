import Foundation
import Capacitor

// 病例历史's files (src/app/case-files.js, case-store.js): text files and photos under
// Application Support/cases, which is kept in the phone's iCloud / computer backups. Every write
// replaces the whole file at once (.atomic: a temporary file, then a rename), so a crash or a dead
// battery leaves either the old file or the new one, never half of one. Paths are relative to that
// folder and may hold only letters, digits, '.', '_', '-' and '/', never "..".
@objc(CaseFilesPlugin)
public class CaseFilesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CaseFilesPlugin"
    public let jsName = "CaseFiles"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "list", returnType: CAPPluginReturnPromise),
    ]

    private var root: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("cases", isDirectory: true)
    }
    private func url(_ call: CAPPluginCall) -> URL? {
        guard let path = call.getString("path"), !path.isEmpty, !path.contains(".."),
              path.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || "._-/".contains($0)) }) else { return nil }
        return root.appendingPathComponent(path)
    }

    // { path, base64? } → { data: string | null } (base64: the file's bytes as base64, for photos)
    @objc func read(_ call: CAPPluginCall) {
        guard let file = url(call) else { call.reject("bad path"); return }
        guard let data = try? Data(contentsOf: file) else { call.resolve(["data": NSNull()]); return }
        if call.getBool("base64") ?? false { call.resolve(["data": data.base64EncodedString()]); return }
        call.resolve(["data": String(data: data, encoding: .utf8) ?? NSNull()])
    }

    // { path, data, base64? }
    @objc func write(_ call: CAPPluginCall) {
        guard let file = url(call), let text = call.getString("data") else { call.reject("path and data are required"); return }
        let bytes = (call.getBool("base64") ?? false) ? Data(base64Encoded: text) : Data(text.utf8)
        guard let data = bytes else { call.reject("bad base64"); return }
        do {
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            call.resolve()
        } catch { call.reject("write failed", nil, error) }
    }

    // { path }: a file or a folder with everything in it; nothing there is fine.
    @objc func remove(_ call: CAPPluginCall) {
        guard let file = url(call) else { call.reject("bad path"); return }
        if FileManager.default.fileExists(atPath: file.path) {
            do { try FileManager.default.removeItem(at: file) } catch { call.reject("remove failed", nil, error); return }
        }
        call.resolve()
    }

    // { path } → { names: [string] } (a missing folder has none)
    @objc func list(_ call: CAPPluginCall) {
        guard let dir = url(call) else { call.reject("bad path"); return }
        let names = (try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []
        call.resolve(["names": names])
    }
}
