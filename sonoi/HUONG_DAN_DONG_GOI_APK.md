# Sổ Nổi Shipper 1.1.0: đóng gói APK

## Cách 1: GitHub Actions (không cần cài gì)
1. Giải nén, tải TOÀN BỘ nội dung thư mục này lên một repo GitHub (nhánh `main`), gồm cả thư mục ẩn `.github`.
2. Vào tab **Actions** → **Build Android APK** → **Run workflow**.
3. Khi có dấu xanh, mở lần chạy đó, tải `SoNoiShipper-debug-apk` ở mục **Artifacts**, giải nén được `app-debug.apk`.

## Cách 2: Build trên máy tính
Cần Node.js 20.19 trở lên, JDK 17, Android SDK (API 34) và Gradle 8.7.

```bash
npm install
npm run build
npx cap sync android
cd android
gradle assembleDebug
```
APK nằm ở `android/app/build/outputs/apk/debug/app-debug.apk`.
Nếu mở bằng Android Studio: chạy 3 lệnh đầu trước, rồi mở thư mục `android/`.

## Quyền Android
- Micro: giữ bong bóng để nói (máy cần có ứng dụng Google).
- Hiển thị trên ứng dụng khác: bong bóng nổi.
- Dịch vụ nền dùng micro và thông báo: giữ bong bóng chạy khi đã thoát app.

## Lưu ý
- Bong bóng bị Android ẩn trong màn hình Cài đặt. Sau khi khởi động lại máy, mở app một lần.
- `android/app/sonoi-debug.keystore` là khóa ký cố định để cài đè không mất sổ. Đừng đổi hoặc xóa, và nên để repo ở chế độ riêng tư.
