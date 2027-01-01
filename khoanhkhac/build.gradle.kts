plugins { id("com.android.application") }

android {
    namespace = "com.apkforge.khoanhkhac"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.apkforge.khoanhkhac"
        minSdk = 29
        targetSdk = 34
        versionCode = (project.findProperty("buildNum") as String?)?.toIntOrNull() ?: 5
        versionName = (project.findProperty("buildNum") as String?)?.let { "1.4.0-$it" } ?: "1.4.0"
    }
    signingConfigs {
        getByName("debug") {
            storeFile = rootProject.file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.google.android.gms:play-services-mlkit-subject-segmentation:16.0.0-beta1")
}
