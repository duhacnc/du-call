plugins { id("com.android.application") }

android {
    namespace = "com.apkforge.nhanban"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.apkforge.nhanban"
        minSdk = 26
        targetSdk = 35
        val num = (System.getenv("BUILD_NUM") ?: "1").toInt()
        versionCode = num
        versionName = "udkep-$num"
    }
    signingConfigs {
        create("release") {
            val path = System.getenv("KEYSTORE_FILE")
            if (!path.isNullOrBlank()) {
                storeFile = file(path)
                storePassword = "android"
                keyAlias = "androiddebugkey"
                keyPassword = "android"
            }
        }
    }
    buildTypes {
        getByName("release") {
            signingConfig = signingConfigs.getByName(
                if (System.getenv("KEYSTORE_FILE").isNullOrBlank()) "debug" else "release"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
