plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val marseVersionCode = (project.findProperty("marseVersionCode") as String?)?.toIntOrNull() ?: 1
val marseVersionName = (project.findProperty("marseVersionName") as String?) ?: "1.0.0"
val marseGithubRepo = (project.findProperty("marseGithubRepo") as String?) ?: ""

android {
    namespace = "os.marse.launcher"
    compileSdk = 34

    defaultConfig {
        applicationId = "os.marse.launcher"
        minSdk = 24
        targetSdk = 34
        versionCode = marseVersionCode
        versionName = marseVersionName

        buildConfigField("String", "GITHUB_REPO", "\"${marseGithubRepo.replace("\"", "")}\"")
    }

    buildFeatures {
        buildConfig = true
    }

    androidResources {
        noCompress += listOf("mp4")
    }

    signingConfigs {
        create("marse") {
            storeFile = file("marse-signing.p12")
            storeType = "PKCS12"
            storePassword = (project.findProperty("marseStorePassword") as String?) ?: "marseos2026"
            keyAlias = (project.findProperty("marseKeyAlias") as String?) ?: "marseos"
            keyPassword = (project.findProperty("marseKeyPassword") as String?) ?: "marseos2026"
            enableV1Signing = true
            enableV2Signing = true
        }
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("marse")
        }
        getByName("release") {
            signingConfig = signingConfigs.getByName("marse")
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.11.0")
}
