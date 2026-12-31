import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

/** Packs the repo's offline Bibles (the ../../bibles folder, every .json.gz, the same files the web serves) into assets/bibles/. */
abstract class BundleBibles : DefaultTask() {
    @get:InputDirectory abstract val source: DirectoryProperty
    @get:OutputDirectory abstract val output: DirectoryProperty
    @TaskAction fun run() {
        val out = output.get().asFile.resolve("bibles")
        out.deleteRecursively(); out.mkdirs()
        source.get().asFile.listFiles { f -> f.name.endsWith(".json.gz") }!!.forEach { it.copyTo(out.resolve(it.name)) }
    }
}
val bundleBibles = tasks.register<BundleBibles>("bundleBibles") {
    source.set(rootProject.layout.projectDirectory.dir("../bibles"))
}
androidComponents {
    onVariants { v -> v.sources.assets?.addGeneratedSourceDirectory(bundleBibles, BundleBibles::output) }
}

// versionCode comes from CI (-PversionCode=<run number>); local builds default to 1.
val vCode = (project.findProperty("versionCode") as String?)?.toIntOrNull() ?: 1

// Release signing: env vars (CI) or android/keystore.properties (local, git-ignored).
val ksProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
fun sign(key: String, env: String): String? = System.getenv(env)?.takeIf { it.isNotBlank() } ?: ksProps.getProperty(key)

android {
    namespace = "com.bibley.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.bibley.app"
        minSdk = 24
        targetSdk = 36
        versionCode = vCode
        versionName = "3.0.$vCode"
        buildConfigField("String", "SITE_URL", "\"https://olivercraftboycompany-design.github.io/Bibley-/\"")
        buildConfigField("String", "RELEASES_API", "\"https://api.github.com/repos/olivercraftboycompany-design/Bibley-/releases?per_page=30\"")
    }

    signingConfigs {
        create("release") {
            val store = sign("storeFile", "BIBLEY_KEYSTORE_PATH")
            if (store != null) {
                storeFile = file(store)
                storePassword = sign("storePassword", "BIBLEY_KEYSTORE_PASSWORD")
                keyAlias = sign("keyAlias", "BIBLEY_KEY_ALIAS")
                keyPassword = sign("keyPassword", "BIBLEY_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            val rel = signingConfigs.getByName("release")
            if (rel.storeFile != null) signingConfig = rel
        }
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { buildConfig = true; compose = true }

    // Phone AI native libs: arm64 only, extracted to disk (the Hexagon DSP loads its skel by path),
    // never stripped (DSP skels must stay intact; there is no NDK in CI anyway).
    packaging {
        jniLibs {
            useLegacyPackaging = true
            keepDebugSymbols += setOf("**/*.so")
        }
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }

    lint {
        abortOnError = false
        checkReleaseBuilds = false
        disable += setOf("SetJavaScriptEnabled", "JavascriptInterface")
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
    implementation("androidx.activity:activity-compose:1.9.3")

    implementation(project(":core:model"))
    implementation(project(":core:data"))
    implementation(project(":core:ui"))
    implementation(project(":feature:reader"))

    testImplementation("junit:junit:4.13.2")
}
