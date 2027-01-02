plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

android {
    namespace = "in.dripzy.workforce"
    compileSdk = 37
    lint {
        checkReleaseBuilds = false
    }
    ndkVersion = flutter.ndkVersion

    compileOptions {
        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "in.dripzy.workforce"
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    flavorDimensions += "audience"
    productFlavors {
        create("staff") {
            dimension = "audience"
            applicationIdSuffix = ".staff"
            manifestPlaceholders["appLabel"] = "Dripzy Staff"
        }
        create("owner") {
            dimension = "audience"
            applicationIdSuffix = ".owner"
            manifestPlaceholders["appLabel"] = "Dripzy Owner"
        }
    }
    // Distribution keys are provisioned independently from development builds.
    val releasePath = System.getenv("DRIPZY_KEYSTORE")
    val isReleaseTask = gradle.startParameter.taskNames.any {
        it.contains("Release", ignoreCase = true)
    }
    if (isReleaseTask && (releasePath.isNullOrBlank() || !file(releasePath).exists())) {
        throw GradleException(
            "Missing DRIPZY_KEYSTORE for release build. Run scripts/release-apk.ps1 so the APK is signed with dripzy-release.jks and updates in-place without 'App not installed'."
        )
    }
    if (!releasePath.isNullOrBlank()) {
        signingConfigs.create("distribution") {
            storeFile = file(releasePath)
            storePassword = System.getenv("DRIPZY_STORE_PASSWORD")
            keyAlias = System.getenv("DRIPZY_KEY_ALIAS")
            keyPassword = System.getenv("DRIPZY_KEY_PASSWORD")
        }
        buildTypes.getByName("release") {
            signingConfig = signingConfigs.getByName("distribution")
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")
}
