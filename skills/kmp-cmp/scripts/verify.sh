#!/usr/bin/env bash
# KMP / CMP 验证脚本：在工程根目录执行
set -euo pipefail

SHARED_MODULE="${1:-:shared}"

echo "==> ${SHARED_MODULE}:allTests"
./gradlew "${SHARED_MODULE}:allTests"

if ./gradlew tasks --all 2>/dev/null | grep -q ":composeApp:assembleDebug"; then
  echo "==> :composeApp:assembleDebug"
  ./gradlew :composeApp:assembleDebug
fi

if [ -d "iosApp" ] && command -v xcodebuild >/dev/null 2>&1; then
  echo "==> xcodebuild (simulator)"
  xcodebuild -project iosApp/iosApp.xcodeproj -scheme iosApp \
    -destination 'platform=iOS Simulator,name=iPhone 16' build
else
  echo "==> 跳过 iOS 构建（非 macOS 或无 iosApp 工程）"
fi
