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

    buildTypes {
        release {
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
