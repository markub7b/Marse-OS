plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val marseVersionCode = (project.findProperty("marseVersionCode") as String?)?.toIntOrNull() ?: 1
val marseVersionName = (project.findProperty("marseVersionName") as String?) ?: "1.0.0"
val marseGithubRepo = (project.findProperty("marseGithubRepo") as String?) ?: ""

val releaseStoreFile = providers.environmentVariable("MARSE_SIGNING_STORE_FILE").orNull
val releasePassword = providers.environmentVariable("MARSE_SIGNING_PASSWORD").orNull
val hasReleaseSigning = !releaseStoreFile.isNullOrBlank() && !releasePassword.isNullOrBlank()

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
        if (hasReleaseSigning) {
            create("marseRelease") {
                storeFile = file(releaseStoreFile!!)
                storeType = "PKCS12"
                storePassword = releasePassword!!
                keyAlias = "marse-release"
                keyPassword = releasePassword
                enableV1Signing = true
                enableV2Signing = true
            }
        }
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("debug")
        }
        getByName("release") {
            if (hasReleaseSigning) signingConfig = signingConfigs.getByName("marseRelease")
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

tasks.matching { it.name == "packageRelease" }.configureEach {
    doFirst {
        check(hasReleaseSigning) { "Release signing credentials are required. Configure MARSE_SIGNING_STORE_FILE and MARSE_SIGNING_PASSWORD." }
    }
}
dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.11.0")
}
