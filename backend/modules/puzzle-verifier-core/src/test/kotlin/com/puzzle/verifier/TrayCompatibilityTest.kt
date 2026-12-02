package com.puzzle.verifier

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import java.nio.file.Path

class TrayCompatibilityTest {
    private val fixture = loadFixture(Path.of(System.getProperty("puzzle.repository")), "core-v2")

    @Test
    fun `v2 protocol hashes and ordered tray snapshots equal independent expected`() {
        assertEquals(fixture.getValue("expected"), compatibilityReport(fixture))
    }

    @Test
    fun `v1 refuses tray commands and v2 refuses mixed metadata`() {
        val command = CanonicalJson.parse("{\"type\":\"RETURN_TO_TRAY\",\"pieceId\":1}")
        assertThrows(IllegalArgumentException::class.java) { CoreProtocol.command(command) }
        assertEquals(command, CoreProtocol.command(command, 2))
        assertNotEquals(CanonicalJson.hash("history", command), CanonicalJson.hash("history", command, 2))
        val config = CoreProtocol.config(fixture.getValue("config"))
        val definition = CoreProtocol.definition(fixture.getValue("definition"))
        val snapshot =
            fixture
                .getValue("trace")
                .jsonArray
                .first()
                .jsonObject
                .getValue("snapshot")
                .jsonObject
        assertThrows(IllegalArgumentException::class.java) {
            CoreProtocol.snapshot(JsonObject(snapshot + ("snapshotVersion" to JsonPrimitive(1))), config, definition)
        }
    }
}
