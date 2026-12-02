package com.puzzle.bootstrap

import com.puzzle.protocol.HealthResponse
import io.ktor.http.HttpHeaders
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.install
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import kotlinx.serialization.json.Json

fun main() {
    val config = ServerConfig.fromEnvironment(System.getenv())
    embeddedServer(Netty, host = config.host, port = config.port, module = Application::module).start(wait = true)
}

fun Application.module() {
    install(ContentNegotiation) { json(Json { encodeDefaults = true }) }
    routing {
        // M0 has no DB/Redis adapters. scope=bootstrap explicitly avoids claiming their readiness.
        listOf("/health/live", "/health/ready", "/health/startup").forEach { path ->
            get(path) {
                call.response.header(HttpHeaders.CacheControl, "no-store")
                call.respond(HealthResponse())
            }
        }
    }
}
