# Hướng Dẫn Xuất File APK Cho Ứng Dụng Lịch Việt

Bộ mã nguồn này đã được cấu hình sẵn **Capacitor 6 (Android)**, biểu tượng ứng dụng (512×512), bộ 10 ảnh phong cảnh Việt Nam, và sẵn **2 cách xuất file `.apk`** cực nhanh:

---

## Cách 1: Xuất file APK miễn phí trên Cloud bằng GitHub Actions (KHÔNG cần cài Android Studio)
Phù hợp nhất nếu máy tính chưa cài Android Studio / Java / Android SDK:
1. Giải nén file ZIP này và tạo một kho lưu trữ (Repository) mới trên [GitHub](https://github.com/new).
2. Tải toàn bộ thư mục vừa giải nén lên GitHub (hoặc `git init && git add . && git commit -m "init" && git push`).
3. Mở tab **Actions** trên GitHub → chọn workflow **Build Lich Viet Android APK** → bấm **Run workflow**.
4. Chờ khoảng 3 phút → kéo xuống mục **Artifacts** và bấm tải **LichViet-Android-APK** (bên trong chứa sẵn file `app-debug.apk` cài thẳng lên mọi điện thoại Android).

---

## Cách 2: Xuất APK trực tiếp trên máy tính (Windows / macOS / Linux)
Yêu cầu máy đã cài **Node.js 20+**, **Java JDK 17** và **Android Studio** (có Android SDK):

### Trên Windows:
- Nhấp đúp chuột vào file **`build-apk.bat`** để tự động cài đặt, tạo icon và xuất thẳng file **`LichViet-v1.0.0.apk`**.

### Trên macOS / Linux:
```bash
chmod +x build-apk.sh
./build-apk.sh
```

### Hoặc mở trực tiếp trong Android Studio để ký bản phát hành (Signed Release APK):
```bash
npm install
npm run cap:init
npm run cap:open
```
Trong Android Studio: chọn **Build → Build Bundle(s) / APK(s) → Build APK(s)** (hoặc **Generate Signed Bundle / APK** nếu muốn đăng lên Google Play).

---

## Thông tin cấu hình gói Android
- **Tên ứng dụng**: Lịch Việt
- **Package ID**: `vn.lichviet.amduong` (có thể đổi trong `capacitor.config.ts`)
- **Hoạt động ngoại tuyến 100%**: Toàn bộ thuật toán Lịch Âm Dương 1900–2100, văn khấn, sổ tay ngày giỗ và 10 ảnh phong cảnh Việt Nam được đóng gói sẵn bên trong APK, không cần mạng vẫn chạy mượt.
