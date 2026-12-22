# Ship Tổng Hợp

Ứng dụng web/PWA dành cho shipper Việt Nam: quản lý sổ nợ khách hàng theo nhóm, gom đơn theo khu vực, quay video/chụp ảnh hàng thu hồi & đồng kiểm, quét mã vận đơn (QR, mã vạch & chữ viết tay AI), và chốt COD cuối ngày.

## Chạy thử trên máy tính

```bash
npm install
npm run dev
```

Tạo file `.env` từ `.env.example` và điền `GEMINI_API_KEY` nếu muốn bật tính năng AI đọc mã đơn viết tay / bóc tách đơn từ ảnh chụp màn hình.

## Build bản web / PWA

```bash
npm run build
```

## Đóng gói Android Studio (tạo file `.apk`)

1. Cài Capacitor vào dự án:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap init "Ship Tong Hop" "com.shiptonghop.app" --web-dir dist
   ```
2. Build web và tạo project Android:
   ```bash
   npm run build
   npx cap add android
   npx cap sync android
   npx cap open android
   ```
3. Trong **Android Studio**, chọn **Build → Build Bundle(s) / APK(s) → Build APK(s)** để xuất file `.apk`.

> Lưu ý: Các API AI (`/api/ocr-tracking`, `/api/extract-orders`, `/api/reverse-geocode`) chạy qua server Express (`server.ts`). Khi đóng gói thành app Android riêng, hãy trỏ các yêu cầu `/api/*` tới URL backend đã xuất bản của bạn.
