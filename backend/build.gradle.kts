plugins { base }

group = "com.puzzle"
version = "0.0.0"

dependencyLocking {
    lockAllConfigurations()
    lockMode.set(LockMode.STRICT)
}

val ktlintTool by configurations.creating {
    attributes {
        attribute(Usage.USAGE_ATTRIBUTE, objects.named(Usage.JAVA_RUNTIME))
        attribute(Bundling.BUNDLING_ATTRIBUTE, objects.named(Bundling.SHADOWED))
    }
}
dependencies { ktlintTool(libs.ktlint.cli) }
val ktlintBuildLogicCheck by tasks.registering(JavaExec::class) {
    group = "verification"
    classpath = ktlintTool
    mainClass.set("com.pinterest.ktlint.Main")
    args("*.gradle.kts", "build-logic/*.gradle.kts", "build-logic/src/**/*.kts")
}
tasks.register<JavaExec>("ktlintBuildLogicFormat") {
    group = "formatting"
    classpath = ktlintTool
    mainClass.set("com.pinterest.ktlint.Main")
    args("--format", "*.gradle.kts", "build-logic/*.gradle.kts", "build-logic/src/**/*.kts")
}

tasks.named("check") {
    dependsOn(ktlintBuildLogicCheck)
    dependsOn(":app:server-bootstrap:check", ":shared:protocol:check", ":modules:puzzle-verifier-core:check")
    dependsOn(gradle.includedBuild("build-logic").task(":check"))
}

tasks.named("assemble") {
    dependsOn(":app:server-bootstrap:assemble", ":shared:protocol:assemble", ":modules:puzzle-verifier-core:assemble")
}

// Only used deliberately when updating committed lockfiles; never on normal CI runs.
tasks.register("resolveAndLockAll") {
    doLast {
        allprojects.forEach { project ->
            project.configurations.filter { it.isCanBeResolved }.forEach { it.resolve() }
        }
    }
}
