#!/bin/sh
# Builds the iOS app as an unsigned IPA that anyone can re-sign and install:
#   release/VetAtlas-<version>.ipa  (version from package.json, build number from the time)
# The app's pages are built and synced into ios/, archived for devices without signing, and the .app
# is zipped under Payload/ as an IPA expects.
set -eu
cd "$(dirname "$0")/.."
ROOT=$(pwd)
VERSION=$(node -p "require('./package.json').version")
BUILD=$(date +%Y%m%d%H%M)
OUT="$ROOT/release/VetAtlas-$VERSION.ipa"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

npm run app:ios
sh tools/ios-prime-spm.sh
xcodebuild archive -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination generic/platform=iOS -archivePath "$WORK/App.xcarchive" -derivedDataPath build/ios \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  MARKETING_VERSION="$VERSION" CURRENT_PROJECT_VERSION="$BUILD" -quiet

mkdir -p "$WORK/Payload" "$ROOT/release"
cp -R "$WORK/App.xcarchive/Products/Applications/App.app" "$WORK/Payload/"
rm -f "$OUT"
(cd "$WORK" && zip -qry "$OUT" Payload)
echo "$OUT"
