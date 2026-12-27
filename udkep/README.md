# Du UDkep — mã nguồn đầy đủ

Tạo bản thứ hai của ứng dụng bằng Hồ sơ công việc của Android (Android 8 trở lên).

## Cách 1: Xuất APK bằng GitHub
1. Tạo repository mới trên GitHub, tải toàn bộ nội dung thư mục này lên nhánh `main` (nhớ cả thư mục ẩn `.github`).
2. Mở tab **Actions** → **Build APK**, chờ chạy xong.
3. Tải `DuUDkep-apk` ở mục **Artifacts**, giải nén rồi cài file `.apk`.

## Cách 2: Android Studio
Mở thư mục này, chọn JDK 17, rồi **Build > Build APK(s)**.

## Khóa ký (nên có)
Thêm secret `KEYSTORE_PASSWORD` và `KEYSTORE_BASE64` (alias `release-key`) để các bản sau cài đè được.
Không đưa file khóa vào repository.

## Lưu ý khi cập nhật
Nếu bản mới ký khác khóa: bấm **Xóa tất cả** trong app, gỡ app, rồi cài bản mới. Dữ liệu trong bản sao sẽ mất.
