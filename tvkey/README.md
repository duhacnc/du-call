# Du TvKey 1.0.2 - bàn phím tiếng Việt cho Android

## Xuất APK

Cần: JDK 17, Android SDK (platform 34). Gradle 8.9 được `gradlew` tự tải (cần mạng).

**Cách 1 - Android Studio:** mở thư mục này, chờ đồng bộ xong, chọn Build > Build APK(s).

**Cách 2 - dòng lệnh:**

    chmod +x gradlew
    export ANDROID_HOME=/đường/dẫn/Android/Sdk
    ./gradlew assembleDebug          # Windows: gradle assembleDebug (cần cài Gradle 8.9)

APK nằm ở `app/build/outputs/apk/debug/app-debug.apk`.

**Cách 3 - GitHub Actions:** đẩy toàn bộ nội dung (kể cả thư mục `.github`) lên nhánh `go-viet`.
Workflow build APK rồi phát hành vào Releases với tag `dutvkey-v1.0.0`.

## Lưu ý

- APK tự build dùng khóa ký khác bản đã tải trước đó, nên phải gỡ bản cũ rồi mới cài.
- Sau khi cài: mở app, bấm ⚙, bật bàn phím, chọn bàn phím, cho phép micro.

## Kiểm thử bộ gõ

    node test/engine.test.js
