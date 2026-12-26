// Les bibliothèques de Maven Central, prises dans le miroir qu'en tient Google : les ordinateurs de GitHub partagent leurs adresses avec
// beaucoup d'autres, et Maven Central leur répond parfois « trop de demandes » pendant plus de huit minutes.
val miroir = "https://maven-central.storage-download.googleapis.com/maven2/"

fun RepositoryHandler.parLeMiroir() {
    all {
        if (this is MavenArtifactRepository && url.host in setOf("repo.maven.apache.org", "repo1.maven.org")) setUrl(miroir)
    }
}

// Le portail des greffons de Gradle renvoie lui-même vers Maven Central : le miroir passe avant lui.
beforeSettings {
    pluginManagement.repositories {
        maven { url = uri(miroir) }
        gradlePluginPortal()
    }
}

allprojects {
    buildscript.repositories.parLeMiroir()
    repositories.parLeMiroir()
    // Robolectric va chercher Android lui-même, pendant les essais.
    tasks.withType<Test>().configureEach {
        systemProperty("robolectric.dependency.repo.url", miroir)
        systemProperty("robolectric.dependency.repo.id", "miroir")
    }
}
