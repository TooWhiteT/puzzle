plugins { `kotlin-dsl` }

kotlin { jvmToolchain(21) }

dependencies {
    implementation(libs.kotlin.gradle.plugin)
    implementation(libs.kotlin.serialization.plugin)
}

dependencyLocking {
    lockAllConfigurations()
    lockMode.set(LockMode.STRICT)
}

tasks.register("resolveAndLockAll") {
    doLast { configurations.filter { it.isCanBeResolved }.forEach { it.resolve() } }
}
