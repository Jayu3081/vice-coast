#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
BUILD_TOOLS="$ANDROID_HOME/build-tools/35.0.0"
PLATFORM_JAR="$ANDROID_HOME/platforms/android-35/android.jar"

BUILD_DIR="$SCRIPT_DIR/build"
GEN_DIR="$BUILD_DIR/gen"
OBJ_DIR="$BUILD_DIR/obj"
DEX_DIR="$BUILD_DIR/dex"
RES_ZIP="$BUILD_DIR/res.zip"
UNSIGNED_APK="$BUILD_DIR/vice-coast-unsigned.apk"
ALIGNED_APK="$BUILD_DIR/vice-coast-aligned.apk"
FINAL_APK="$SCRIPT_DIR/VICE_COAST.apk"
KEYSTORE="$SCRIPT_DIR/vice-coast-release.jks"
KEY_ALIAS="vicecoast"
KEY_PASS="vicecoast2027"

echo "=== 1. Syncing offline dist/ assets ==="
rm -rf "$SCRIPT_DIR/assets/www"
mkdir -p "$SCRIPT_DIR/assets/www"
cp -r "$PROJECT_ROOT/dist/." "$SCRIPT_DIR/assets/www/"

echo "=== 2. Preparing build workspace ==="
rm -rf "$BUILD_DIR"
mkdir -p "$GEN_DIR" "$OBJ_DIR" "$DEX_DIR"

echo "=== 3. Compiling Android resources (aapt2) ==="
"$BUILD_TOOLS/aapt2" compile --dir "$SCRIPT_DIR/res" -o "$RES_ZIP"

echo "=== 4. Linking manifest, resources & bundled offline assets ==="
"$BUILD_TOOLS/aapt2" link \
  -o "$UNSIGNED_APK" \
  -I "$PLATFORM_JAR" \
  --manifest "$SCRIPT_DIR/AndroidManifest.xml" \
  -A "$SCRIPT_DIR/assets" \
  --java "$GEN_DIR" \
  --auto-add-overlay \
  "$RES_ZIP"

echo "=== 5. Compiling Java sources (Java 8 bytecode target for Android) ==="
javac -source 1.8 -target 1.8 \
  -bootclasspath "$PLATFORM_JAR" \
  -d "$OBJ_DIR" \
  "$SCRIPT_DIR/src/com/vicecoast/game/MainActivity.java" \
  "$GEN_DIR/com/vicecoast/game/R.java"

echo "=== 6. Converting class files to DEX (d8) ==="
"$BUILD_TOOLS/d8" \
  --release \
  --min-api 24 \
  --lib "$PLATFORM_JAR" \
  --output "$DEX_DIR" \
  $(find "$OBJ_DIR" -name "*.class")

echo "=== 7. Packaging classes.dex into APK ==="
(cd "$DEX_DIR" && zip -q "$UNSIGNED_APK" classes.dex)

echo "=== 8. Aligning APK (zipalign) ==="
"$BUILD_TOOLS/zipalign" -f -p 4 "$UNSIGNED_APK" "$ALIGNED_APK"

echo "=== 9. Signing release APK (v1 + v2 + v3) ==="
if [[ ! -f "$KEYSTORE" ]]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=VICE COAST, O=ViceCoast Studio, C=IN"
fi

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$FINAL_APK" \
  "$ALIGNED_APK"

echo "=== 10. Verifying signed APK ==="
"$BUILD_TOOLS/apksigner" verify --verbose "$FINAL_APK"
"$BUILD_TOOLS/aapt2" dump badging "$FINAL_APK" | head -n 22
ls -lh "$FINAL_APK"
