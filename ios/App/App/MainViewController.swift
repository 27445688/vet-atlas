import UIKit
import Capacitor

// The app's web view: registers the plugins that live in this app rather than in a package.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(KeychainPlugin())
        bridge?.registerPluginInstance(CaseFilesPlugin())
    }
}
