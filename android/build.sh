#!/usr/bin/env bash
# Build with Android SDK 35 and a private PKCS12 keystore. Run from any path.
set -euo pipefail
cd "$(dirname "$0")/.."
SDK=${ANDROID_HOME:-}
TOOLS=${BUILD_TOOLS:-"$SDK/build-tools/35.0.0"}
PLATFORM=${ANDROID_JAR:-"$SDK/platforms/android-35/android.jar"}
KEYDIR=${BIRD_KEYDIR:-"$HOME/.bird-game-signing"}
VERSION=$(node -p "require('./package.json').version")
test -r "$KEYDIR/bird-game.p12" && test -r "$KEYDIR/password" || { echo "Missing private signing files in BIRD_KEYDIR" >&2; exit 1; }
test -x "$TOOLS/aapt2" && test -r "$PLATFORM" || { echo "Set ANDROID_HOME or BUILD_TOOLS and ANDROID_JAR" >&2; exit 1; }

mkdir -p dist
WORK=$(mktemp -d "$PWD/dist/android.XXXXXXXX")
mkdir -p "$WORK/classes" "$WORK/dex" "$WORK/res/drawable-nodpi"
cp -R android/res/. "$WORK/res/"
cp public/art/b1.webp "$WORK/res/drawable-nodpi/penguin.webp"
CODE=$(node android/assets.js "$WORK/assets" "$VERSION")
"$TOOLS/aapt2" compile --dir "$WORK/res" -o "$WORK/res.zip"
"$TOOLS/aapt2" link -I "$PLATFORM" --manifest android/AndroidManifest.xml \
  --version-code "$CODE" --version-name "$VERSION" -A "$WORK/assets" \
  -o "$WORK/base.apk" "$WORK/res.zip"

if [[ -n "${ECJ_JAR:-}" ]]; then
  COMPILER=(java -jar "$ECJ_JAR" -1.8)
else
  COMPILER=(javac -source 8 -target 8)
fi
"${COMPILER[@]}" -encoding UTF-8 -proc:none -bootclasspath "$PLATFORM" -d "$WORK/classes" android/src/*.java
"$TOOLS/d8" --release --min-api 26 --lib "$PLATFORM" --output "$WORK/dex" \
  "$WORK"/classes/io/github/poteha2015glitch/birdgame/*.class
(cd "$WORK/dex" && zip -q "$WORK/base.apk" classes.dex)
"$TOOLS/zipalign" -f -P 16 4 "$WORK/base.apk" "$WORK/aligned.apk"
"$TOOLS/apksigner" sign --ks "$KEYDIR/bird-game.p12" --ks-key-alias bird-game \
  --ks-pass "file:$KEYDIR/password" \
  --v2-signing-enabled true --v3-signing-enabled true --v4-signing-enabled false \
  --out "$WORK/signed.apk" "$WORK/aligned.apk"
"$TOOLS/apksigner" verify --verbose --print-certs "$WORK/signed.apk"
"$TOOLS/zipalign" -c -P 16 4 "$WORK/signed.apk"
cp "$WORK/signed.apk" dist/Bird-Game.apk
echo "Bird Game $VERSION ($CODE) — dist/Bird-Game.apk"
