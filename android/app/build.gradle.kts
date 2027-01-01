import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

/**
 * Packs the web's offline files into the APK: every .json.gz in the repo's bibles folder (assets/bibles/) and the reader's data
 * files sections.json + kjv-red-letter.json (assets/data/). Same files the site serves, so nothing is copied in git.
 */
abstract class BundleBibles : DefaultTask() {
    @get:InputDirectory abstract val source: DirectoryProperty
    @get:InputFiles abstract val dataFiles: ConfigurableFileCollection
    @get:OutputDirectory abstract val output: DirectoryProperty
    @TaskAction fun run() {
        val root = output.get().asFile
        root.deleteRecursively()
        val bibles = root.resolve("bibles").apply { mkdirs() }
        source.get().asFile.listFiles { f -> f.name.endsWith(".json.gz") }!!.forEach { it.copyTo(bibles.resolve(it.name)) }
        val data = root.resolve("data").apply { mkdirs() }
        dataFiles.forEach { it.copyTo(data.resolve(it.name)) }
    }
}
val bundleBibles = tasks.register<BundleBibles>("bundleBibles") {
    source.set(rootProject.layout.projectDirectory.dir("../bibles"))
    dataFiles.from(rootProject.file("../sections.json"), rootProject.file("../kjv-red-letter.json"))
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
            excludes += setOf("lib/armeabi-v7a/libonnxruntime*.so", "lib/x86/libonnxruntime*.so", "lib/x86_64/libonnxruntime*.so") // Bibley Voice: arm64 only
        }
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
        unitTests.isIncludeAndroidResources = true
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
    implementation(project(":feature:account"))
    implementation(project(":feature:fellowship"))
    implementation(project(":feature:plans"))
    implementation(project(":feature:audio"))
    implementation(project(":feature:notebook"))
    implementation(project(":feature:settings"))
    implementation(project(":feature:notes"))
    implementation(project(":feature:ai"))
    implementation(project(":feature:reference"))
    implementation(project(":feature:scroll"))
    implementation(project(":feature:grow"))

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1")
    testImplementation("androidx.test:core:1.6.1")
}

// Print the whole stack trace of a failing test in the CI log.
tasks.withType<Test>().configureEach {
    testLogging {
        events("failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
        showStackTraces = true
    }
}
