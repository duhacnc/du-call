pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "DuCall"
include(":app")
include(":sms")
include(":fakecall")
include(":hub")
include(":video")
include(":mark")
include(":khoanhkhac")
