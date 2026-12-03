plugins { id("puzzle.kotlin-conventions") }

dependencies { implementation(libs.kotlinx.serialization.json) }

tasks.test {
    systemProperty("puzzle.repository", rootProject.projectDir.parentFile.absolutePath)
    inputs.files(
        fileTree(rootProject.projectDir.parentFile.resolve("protocol/fixtures")) {
            include("core-v*/golden.json")
        },
    )
}

tasks.register<JavaExec>("fixtureReport") {
    group = "verification"
    description = "M1–M3 protocol compatibility; full command replay belongs to M7."
    dependsOn(tasks.testClasses)
    classpath = sourceSets.test.get().runtimeClasspath
    mainClass.set("com.puzzle.verifier.CompatibilityFixturesKt")
    args(rootProject.projectDir.parentFile.absolutePath)
}
