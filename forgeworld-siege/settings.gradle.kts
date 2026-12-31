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

rootProject.name = "forgeworld-siege"

include(":engine") // Pure Kotlin/JVM rules, cards, AI. No Android imports, no third-party libraries.
include(":app")    // Jetpack Compose client.
