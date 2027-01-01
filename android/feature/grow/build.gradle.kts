plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

/** Packs the web's prophecy library (bibley-prophecies.json) into the APK, so the Finder works offline; nothing is copied in git. */
abstract class BundleProphecies : DefaultTask() {
    @get:InputFile abstract val source: RegularFileProperty
    @get:OutputDirectory abstract val output: DirectoryProperty
    @TaskAction fun run() {
        val dir = output.get().asFile.resolve("grow").apply { deleteRecursively(); mkdirs() }
        source.get().asFile.copyTo(dir.resolve("bibley-prophecies.json"))
    }
}
val bundleProphecies = tasks.register<BundleProphecies>("bundleProphecies") {
    source.set(rootProject.layout.projectDirectory.file("../bibley-prophecies.json"))
}
androidComponents {
    onVariants { v -> v.sources.assets?.addGeneratedSourceDirectory(bundleProphecies, BundleProphecies::output) }
}

android {
    namespace = "com.bibley.feature.grow"
    compileSdk = 36
    defaultConfig { minSdk = 24 }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true }
    testOptions {
        unitTests.isIncludeAndroidResources = true
        // Screenshots (Roborazzi) are always recorded, into build/test-results so CI's test-report artifact carries them.
        unitTests.all {
            it.systemProperty("roborazzi.test.record", "true")
            it.systemProperty("bibley.shots", layout.buildDirectory.dir("test-results/roborazzi").get().asFile.absolutePath)
            // the tests read the web app's prophecy library from the repo root
            it.systemProperty("bibley.repoRoot", rootProject.projectDir.parentFile.absolutePath)
        }
    }
}

dependencies {
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation(project(":core:ui"))
    implementation(project(":core:data"))
    val bom = platform("androidx.compose:compose-bom:2024.12.01")
    api(bom)
    api("androidx.compose.ui:ui")
    api("androidx.compose.foundation:foundation")
    api("androidx.compose.material3:material3")
    api("androidx.compose.ui:ui-tooling-preview")
    debugImplementation("androidx.compose.ui:ui-tooling")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.8.1")
    testImplementation("org.robolectric:robolectric:4.14.1")
    testImplementation("androidx.test:core:1.6.1")
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
    testImplementation("io.github.takahirom.roborazzi:roborazzi:1.40.1")
    testImplementation("io.github.takahirom.roborazzi:roborazzi-compose:1.40.1")
}
