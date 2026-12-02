plugins {
    id("puzzle.serialization-conventions")
    application
}

dependencies {
    implementation(project(":shared:protocol"))
    implementation(libs.ktor.server.core)
    implementation(libs.ktor.server.netty)
    implementation(libs.ktor.server.content.negotiation)
    implementation(libs.ktor.serialization.json)
    runtimeOnly(libs.logback.classic)
    testImplementation(libs.ktor.server.test.host)
    testImplementation(libs.kotlinx.serialization.json)
}

application { mainClass.set("com.puzzle.bootstrap.MainKt") }

tasks.test { systemProperty("puzzle.protocol.dir", rootProject.file("../protocol").absolutePath) }
