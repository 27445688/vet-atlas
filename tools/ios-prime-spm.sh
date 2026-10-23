#!/bin/sh
# Seeds the Swift package download cache with Capacitor's two prebuilt frameworks. On some machines
# (seen behind a local HTTP proxy) Xcode's own download of them stalls, and every later build then
# waits on its lock; curl fetches them instead. SwiftPM still checks them against the checksums in
# capacitor-swift-pm's manifest before use. Harmless where downloads work.
#   sh tools/ios-prime-spm.sh
set -eu
cd "$(dirname "$0")/.."
VERSION=$(grep -o 'capacitor-swift-pm.git", exact: "[^"]*' ios/App/CapApp-SPM/Package.swift | grep -o '[0-9][0-9.]*$')
CACHE="$HOME/Library/Caches/org.swift.swiftpm/artifacts"
mkdir -p "$CACHE"
for NAME in Capacitor Cordova; do
  URL="https://github.com/ionic-team/capacitor-swift-pm/releases/download/$VERSION/$NAME.xcframework.zip"
  OUT="$CACHE/$(printf '%s' "$URL" | sed 's/[^A-Za-z0-9]/_/g')" # SwiftPM's name for the cached download
  [ -s "$OUT" ] || curl -fsSL -o "$OUT" "$URL"
done
