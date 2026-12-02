package com.puzzle.bootstrap

import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import java.io.File

class ApplicationTest {
    @Test
    fun `health probes match the shared fixture`() =
        testApplication {
            application { module() }
            val fixture =
                File(
                    System.getProperty("puzzle.protocol.dir"),
                    "fixtures/bootstrap/health-up.json",
                ).readText()
            listOf("/health/live", "/health/ready", "/health/startup").forEach { path ->
                val response = client.get(path)
                assertEquals(HttpStatusCode.OK, response.status)
                assertEquals("no-store", response.headers[HttpHeaders.CacheControl])
                assertEquals(ContentType.Application.Json, response.contentType()?.withoutParameters())
                assertEquals(Json.parseToJsonElement(fixture), Json.parseToJsonElement(response.bodyAsText()))
            }
        }

    @Test
    fun `future player and admin endpoints do not exist`() =
        testApplication {
            application { module() }
            listOf("/api/v1/users/me", "/api/admin/v1/users").forEach { path ->
                assertEquals(HttpStatusCode.NotFound, client.get(path).status)
            }
        }
}
