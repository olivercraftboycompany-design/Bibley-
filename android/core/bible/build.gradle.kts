// Kotlin Multiplatform: shared code in commonMain (no Android or java.* imports), platform parts in jvmMain.
// The jvm target serves both the Android app and the desktop app.
plugins {
    id("org.jetbrains.kotlin.multiplatform")
    id("org.jetbrains.kotlin.plugin.serialization")
}

kotlin {
    jvm { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }
    compilerOptions { freeCompilerArgs.add("-Xexpect-actual-classes") }

    sourceSets {
        commonMain.dependencies {
            api(project(":core:model"))
            api(project(":core:network"))
            api("org.jetbrains.kotlinx:kotlinx-coroutines-core:1.8.1")
            api("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
        }
        // The web version list, generated into src/main/resources by android/tools/gen-versions.mjs.
        jvmMain { resources.srcDir("src/main/resources") }
        jvmTest.dependencies {
            implementation("junit:junit:4.13.2")
            implementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.8.1")
        }
    }
}

// CI and docs call :core:bible:test; keep that name working.
tasks.register("test") { dependsOn("jvmTest") }
