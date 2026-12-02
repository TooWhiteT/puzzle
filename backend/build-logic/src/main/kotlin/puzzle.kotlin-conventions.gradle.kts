import org.gradle.api.artifacts.dsl.LockMode
import org.gradle.api.tasks.testing.Test

plugins { kotlin("jvm") }

kotlin {
    jvmToolchain(21)
    compilerOptions { allWarningsAsErrors.set(true) }
}

val libs = extensions.getByType<VersionCatalogsExtension>().named("libs")
dependencies {
    "testImplementation"(libs.findLibrary("junit-jupiter").get())
    "testRuntimeOnly"(libs.findLibrary("junit-launcher").get())
}

tasks.withType<Test>().configureEach {
    useJUnitPlatform()
    testLogging { events("passed", "skipped", "failed") }
}

dependencyLocking {
    lockAllConfigurations()
    lockMode.set(LockMode.STRICT)
}

// Tool classpaths are isolated: Detekt's compiler must not be replaced by the application's Kotlin.
val ktlintTool by configurations.creating
val detektTool by configurations.creating
dependencies {
    ktlintTool(libs.findLibrary("ktlint-cli").get())
    detektTool(libs.findLibrary("detekt-cli").get())
}

val kotlinSources = fileTree("src") { include("**/*.kt") }
val ktlintCheck by tasks.registering(JavaExec::class) {
    group = "verification"
    description = "Check Kotlin source and build scripts with the pinned ktlint CLI."
    classpath = ktlintTool
    mainClass.set("com.pinterest.ktlint.Main")
    args("src/**/*.kt", "*.gradle.kts")
    inputs.files(kotlinSources, fileTree(".") { include("*.gradle.kts") })
}
tasks.register<JavaExec>("ktlintFormat") {
    group = "formatting"
    classpath = ktlintTool
    mainClass.set("com.pinterest.ktlint.Main")
    args("--format", "src/**/*.kt", "*.gradle.kts")
}
val detekt by tasks.registering(JavaExec::class) {
    group = "verification"
    description = "Run Detekt source analysis with an isolated compiler classpath."
    classpath = detektTool
    mainClass.set("io.gitlab.arturbosch.detekt.cli.Main")
    args("--input", "src", "--build-upon-default-config", "--config", rootProject.file("config/detekt.yml"))
    inputs.files(kotlinSources, rootProject.file("config/detekt.yml"))
}

tasks.named("check") { dependsOn(ktlintCheck, detekt) }
