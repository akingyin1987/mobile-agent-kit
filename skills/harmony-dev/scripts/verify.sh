#!/usr/bin/env bash
# HarmonyOS 验证脚本：在工程根目录执行
set -euo pipefail

if [ -f "oh-package.json5" ]; then
  echo "==> ohpm install --all"
  ohpm install --all
fi

echo "==> hvigorw assembleHap"
hvigorw assembleHap --mode module -p product=default -p buildMode=debug

echo "==> hvigorw test"
hvigorw test
