@file:Suppress("MagicNumber") // Explicit negative vectors and protocol limits.

package com.puzzle.verifier

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.math.BigInteger
import java.nio.file.Path

class CoreCompatibilityTest {
    private val fixture = loadFixture(Path.of(System.getProperty("puzzle.repository")))
    private val config = CoreProtocol.config(fixture.getValue("config"))
    private val definition = CoreProtocol.definition(fixture.getValue("definition"))
    private val initial =
        fixture
            .getValue("trace")
            .jsonArray
            .first()
            .jsonObject
            .getValue("snapshot")
            .jsonObject

    @Test
    fun `portable results equal independent Python expectations`() {
        assertEquals(fixture.getValue("expected"), compatibilityReport(fixture))
    }

    @Test
    fun `readers reject versions extra fields invalid membership and digest damage`() {
        assertThrows(IllegalArgumentException::class.java) {
            CoreProtocol.config(
                JsonObject(config + ("protocolVersion" to JsonPrimitive(2))),
            )
        }
        assertThrows(IllegalArgumentException::class.java) {
            CoreProtocol.command(CanonicalJson.parse("{\"type\":\"UNDO\",\"extra\":1}"))
        }
        assertThrows(
            IllegalStateException::class.java,
        ) { CoreProtocol.command(CanonicalJson.parse("{\"type\":\"REDO\"}")) }
        assertThrows(IllegalArgumentException::class.java) {
            CoreProtocol.definition(
                JsonObject(definition + ("definitionHash" to JsonPrimitive("0".repeat(64)))),
            )
        }
        val state = initial.getValue("state").jsonObject
        val groups = state.getValue("groups").jsonArray
        val damaged = JsonObject(state + ("groups" to JsonArray(groups + groups.first())))
        assertThrows(IllegalArgumentException::class.java) {
            CoreProtocol.snapshot(
                JsonObject(initial + ("state" to damaged)),
                config,
                definition,
            )
        }
        assertThrows(IllegalArgumentException::class.java) {
            CoreProtocol.snapshot(
                JsonObject(initial + ("stateHash" to JsonPrimitive("0".repeat(64)))),
                config,
                definition,
            )
        }
    }

    @Test
    fun `unordered DTO collections normalize before hashing`() {
        val state = initial.getValue("state").jsonObject
        val reversed = JsonObject(state + ("groups" to JsonArray(state.getValue("groups").jsonArray.reversed())))
        assertEquals(initial, CoreProtocol.snapshot(JsonObject(initial + ("state" to reversed)), config, definition))
        val permuted =
            JsonObject(definition + ("pieces" to JsonArray(definition.getValue("pieces").jsonArray.reversed())))
        assertEquals(definition, CoreProtocol.definition(permuted))
    }

    @Test
    fun `integer parser detects duplicates lossy decimals and invalid unicode`() {
        for (raw in listOf("{\"x\":1,\"x\":1}", "[9007199254740993]", "[1.00000000000000001]", "\"\\ud800\"", "[1,]")) {
            assertTrue(runCatching { CanonicalJson.parse(raw) }.isFailure, raw)
        }
        assertEquals("{\"x\":1}", CanonicalJson.encode(CanonicalJson.parse("{\"x\":10e-1}")))
        val value = CanonicalJson.parse("{\"emoji\":\"🧩\"}")
        assertNotEquals(CanonicalJson.hash("state", value), CanonicalJson.hash("history", value))
        assertThrows(IllegalArgumentException::class.java) { CoreNumbers.roundRatio(BigInteger.ONE, BigInteger.ZERO) }
    }

    @Test
    fun `PRNG state is explicit bounded and independent`() {
        val seed = config.text("cutSeed")
        val first = Xoshiro128(seed)
        val second = Xoshiro128(seed)
        assertEquals(first.nextUint32(), second.nextUint32())
        repeat(1000) { assertTrue(first.nextInt(7) in 0..6) }
        assertEquals(0L, first.nextInt(1))
        assertThrows(IllegalArgumentException::class.java) { Xoshiro128("0".repeat(32)) }
        assertThrows(IllegalArgumentException::class.java) { first.nextInt(0) }
        assertThrows(IllegalArgumentException::class.java) { first.nextInt(0x100000001L) }
    }
}
