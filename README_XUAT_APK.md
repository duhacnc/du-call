# Du Call — Hướng dẫn xuất file APK

Bộ mã nguồn này đã được cấu hình đầy đủ theo chuẩn **Android Studio (Kotlin + Jetpack Compose)** và **đã sửa các lỗi biên dịch** từ bản nháp trước:

- Sửa lỗi `IconButton(onLongClick = null)` trong `MainActivity.kt` thành `combinedClickable` (bấm xóa 1 số, giữ xóa hết).
- Sửa lỗi `LIMIT 150` trong `sortOrder` của `CallLog.Calls` gây crash trên Android 11+ (API 30+).
- Bổ sung đọc cột `CallLog.Calls.PHONE_ACCOUNT_ID` để hiện rõ **SIM 1 / SIM 2** trong lịch sử cuộc gọi.
- Thêm tìm kiếm tiếng Việt không dấu (`foldVietnamese`) trên cả bàn phím và tab Danh bạ.
- Thêm `verticalScroll` trên màn hình cuộc gọi `InCallActivity.kt` để tên siêu dài không bao giờ che mất nút điều khiển.
- Bổ sung icon ứng dụng dạng Adaptive Icon, `themes.xml`, `strings.xml`, và `ON_RESUME` tự động làm mới dữ liệu.

## Cách 1: Xuất file APK bằng GitHub Actions (Không cần cài Android Studio)
1. Giải nén file `.zip` này ra thư mục.
2. Tạo một kho (repository) mới trên GitHub và tải toàn bộ file (nhớ giữ cả thư mục `.github/workflows/build-apk.yml`).
3. Vào tab **Actions** trên GitHub -> chọn **Build Android APK** -> bấm **Run workflow**.
4. Chờ khoảng 2–3 phút, kéo xuống mục **Artifacts** và tải file `app-debug.apk` về cài lên điện thoại Android.

## Cách 2: Xuất file APK trực tiếp bằng Android Studio
1. Mở **Android Studio** -> **Open** -> chọn thư mục vừa giải nén.
2. Đợi Android Studio chạy **Gradle Sync** xong.
3. Chọn menu **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**.
4. Bấm **locate** ở thông báo góc phải dưới để lấy file `app/build/outputs/apk/debug/app-debug.apk`.

## Lưu ý khi cài lên máy Oppo / Android
- Lần mở đầu tiên, cấp đủ các quyền Danh bạ, Nhật ký cuộc gọi, Điện thoại và Thông báo.
- Bấm thanh xanh **"Chạm để đặt làm ứng dụng Gọi điện mặc định"** để thay thế trình quay số gốc.
