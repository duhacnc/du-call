# CallApp – Ứng dụng điện thoại cho Android

Kotlin + Jetpack Compose (Material 3). minSdk 24, targetSdk 35.

## Tính năng
- Bàn phím quay số, danh bạ có tìm kiếm, lịch sử cuộc gọi
- Làm được **ứng dụng điện thoại mặc định** (role Dialer):
  - Màn hình cuộc gọi đến: trả lời / từ chối, hiện cả khi khóa màn hình
  - Màn hình đang gọi: thời gian, tắt mic, loa ngoài, kết thúc
  - Chọn SIM khi máy có 2 SIM
  - Mở số từ liên kết `tel:` của app khác

## Lấy file APK (chọn 1 trong 2 cách)

### Cách A – Android Studio
1. Mở thư mục này bằng Android Studio (Koala trở lên), chờ Gradle sync.
2. `Build > Build Bundle(s) / APK(s) > Build APK(s)`.
3. File ở `app/build/outputs/apk/debug/app-debug.apk`.

### Cách B – GitHub Actions (không cần cài gì)
1. Tạo repo GitHub, đẩy toàn bộ thư mục này lên.
2. Vào tab **Actions** > **Build APK** > chờ chạy xong (khoảng 3–5 phút).
3. Tải artifact `CallApp-debug-apk`, giải nén ra `app-debug.apk`.

## Cài lên điện thoại
1. Chép `app-debug.apk` sang điện thoại, mở file đó.
2. Cho phép "Cài ứng dụng không rõ nguồn" cho app đang dùng để mở file.
3. Mở app **Gọi điện**, cấp quyền, bấm **Đặt** ở thanh trên cùng và chọn app này làm ứng dụng điện thoại mặc định.

Muốn đổi lại: Cài đặt > Ứng dụng > Ứng dụng mặc định > Ứng dụng điện thoại.

## Lưu ý
- Gọi qua mạng di động (SIM). Muốn gọi qua Internet (VoIP) cần thêm SIP/WebRTC và máy chủ.
- Chưa có: bàn phím DTMF khi đang gọi, giữ cuộc gọi, hội nghị, thông báo cuộc gọi nhỡ, chặn số, hộp thư thoại.
- APK debug chỉ để dùng cá nhân. Phát hành lên Google Play cần ký bản release.
