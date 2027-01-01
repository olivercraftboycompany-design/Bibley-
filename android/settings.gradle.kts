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
rootProject.name = "Bibley"

include(":app")

// Pure Kotlin (JVM) modules: no Android imports, so they can become Kotlin Multiplatform `commonMain` later.
include(":core:model")
include(":core:network")
include(":core:bible")

// Android modules.
include(":core:data")
include(":core:ui")

// One module per native feature (see NATIVE.md). Add yours on its own line.
include(":feature:reader")
include(":feature:account")
include(":feature:fellowship")
include(":feature:plans")
include(":feature:audio")
include(":feature:notebook")
include(":feature:settings")
include(":feature:notes")
include(":feature:ai")
include(":feature:reference")
include(":feature:scroll")
include(":feature:grow")
