#!/usr/bin/env bash
# Android 验证脚本：在项目根目录执行
set -euo pipefail

GRADLE="./gradlew"
if [ ! -x "$GRADLE" ] && [ -f "./gradlew.bat" ]; then
  GRADLE="./gradlew.bat"
fi

MODULE="${1:-:app}"

echo "==> assembleDebug ($MODULE)"
"$GRADLE" "$MODULE:assembleDebug"

echo "==> lintDebug + testDebugUnitTest"
"$GRADLE" "$MODULE:lintDebug" "$MODULE:testDebugUnitTest"
