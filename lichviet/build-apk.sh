#!/usr/bin/env bash
set -euo pipefail

echo "===================================================="
echo "  LICH VIET - TU DONG DONG GOI FILE ANDROID APK"
echo "===================================================="

echo "[1/5] Cai dat thu vien..."
npm install

echo "[2/5] Bien dich giao dien Lich Viet..."
npm run build

if [ ! -d "android" ]; then
  echo "[3/5] Khoi tao du an Android Capacitor..."
  npx cap add android
fi

echo "[4/5] Tao Icon ung dung & dong bo Android..."
npx @capacitor/assets generate --android --iconBackgroundColor "#B91C1C" --splashBackgroundColor "#F9F6F0" || true
npx cap sync android

echo "[5/5] Xuat file APK (Gradle assembleDebug)..."
(cd android && chmod +x gradlew && ./gradlew assembleDebug)

cp android/app/build/outputs/apk/debug/app-debug.apk ./LichViet-v1.0.0.apk
echo ""
echo "THANH CONG! File APK da duoc xuat tai: ./LichViet-v1.0.0.apk"
