package com.puzzle.verifier

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import java.nio.file.Path

@Suppress("LongMethod") // One report assembles independent case and score vectors.
internal fun gameplayReport(fixture: JsonObject): JsonObject {
    val definitions = fixture.getValue("definitions").jsonObject.mapValues { CoreProtocolV3.definition(it.value) }
    val cases =
        (fixture.list("cases", 48, 48) + fixture.list("boundaries", 4, 4)).map { row ->
            val c0 = row.jsonObject
            val d = definitions.getValue(c0.getValue("config").jsonObject.text("cutStrategy"))
            val c = CoreProtocolV3.config(c0.getValue("config"), d)
            buildJsonObject {
                put("configHash", CoreProtocolV3.hash("config", c))
                put("definitionHash", d.getValue("definitionHash"))
                put(
                    "snapshots",
                    JsonArray(
                        c0.list("trace", 1, 100).map { checkpoint ->
                            val frame = checkpoint.jsonObject
                            if (frame["command"] != JsonNull) CoreProtocolV3.command(frame.getValue("command"))
                            val snapshot = CoreProtocolV3.snapshot(frame.getValue("snapshot"), c, d)
                            buildJsonObject {
                                put("stateHash", snapshot.getValue("stateHash"))
                                put("historyHash", snapshot.getValue("historyHash"))
                                put("progress", CoreProtocolV3.progress(snapshot, c, 4))
                                val s = snapshot.getValue("state").jsonObject
                                put(
                                    "score",
                                    if (s.text("status") ==
                                        "COMPLETED"
                                    ) {
                                        JsonPrimitive(
                                            CoreProtocolV3.score(
                                                c.text("cutStrategy"),
                                                c.text("ruleMode"),
                                                4,
                                                c.number("referenceTimeMs", 60000, 6000000),
                                                s
                                                    .getValue(
                                                        "clock",
                                                    ).jsonObject
                                                    .number("elapsedMs", 0, CoreNumbers.SAFE_INTEGER),
                                            ),
                                        )
                                    } else {
                                        JsonNull
                                    },
                                )
                            }
                        },
                    ),
                )
            }
        }
    val scores =
        fixture.list("scoring", 80, 80).map { v ->
            val r = v.jsonObject
            JsonPrimitive(
                CoreProtocolV3.score(
                    r.text("cut"),
                    r.text("rule"),
                    r.number("n", 4, 1000),
                    r.number("referenceTimeMs", 60000, 6000000),
                    r.number("elapsedMs", 0, CoreNumbers.SAFE_INTEGER),
                ),
            )
        }
    return buildJsonObject {
        put("geometryHashes", JsonObject(definitions.mapValues { it.value.getValue("definitionHash") }))
        put("cases", JsonArray(cases.take(48)))
        put("boundaries", JsonArray(cases.drop(48)))
        put("scores", JsonArray(scores))
    }
}

class GameplayCompatibilityTest {
    private val fixture = loadFixture(Path.of(System.getProperty("puzzle.repository")), "core-v3")

    @Test fun `48 combinations match Expected`() {
        assertEquals(fixture.getValue("expected"), gameplayReport(fixture))
    }

    @Test fun `legacy readers reject v3 and new hash domains are isolated`() {
        val c =
            fixture
                .list("cases", 48, 48)
                .first()
                .jsonObject
                .getValue("config")
        assertThrows(IllegalArgumentException::class.java) { CoreProtocol.config(c) }
        assertThrows(IllegalArgumentException::class.java) { CanonicalJson.hash("state", c, 3) }
        assertThrows(IllegalArgumentException::class.java) { CoreProtocolV3.hash("definition", c, 3) }
        assertThrows(IllegalArgumentException::class.java) { CoreProtocolV3.hash("state", c, 2) }
    }

    @Test fun `forged geometry area and forged snapshot digest are rejected`() {
        val d =
            fixture
                .getValue("definitions")
                .jsonObject
                .getValue("classic")
                .jsonObject
        val pieces = d.list("pieces", 4, 1000).toMutableList()
        pieces[0] = JsonObject(pieces[0].jsonObject + ("area2" to JsonPrimitive("1/1")))
        val changed = JsonObject(d + ("pieces" to JsonArray(pieces)))
        val rehashed =
            JsonObject(
                changed +
                    (
                        "definitionHash" to
                            JsonPrimitive(CoreProtocolV3.hash("definition", JsonObject(changed - "definitionHash"), 2))
                    ),
            )
        assertThrows(IllegalArgumentException::class.java) { CoreProtocolV3.definition(rehashed) }
        val row = fixture.list("cases", 48, 48).first().jsonObject
        val definition = CoreProtocolV3.definition(fixture.getValue("definitions").jsonObject.getValue("square"))
        val config = CoreProtocolV3.config(row.getValue("config"), definition)
        val snapshot =
            row
                .list("trace", 1, 100)
                .last()
                .jsonObject
                .getValue("snapshot")
                .jsonObject
        assertThrows(IllegalArgumentException::class.java) {
            CoreProtocolV3.snapshot(
                JsonObject(snapshot + ("stateHash" to JsonPrimitive("0".repeat(64)))),
                config,
                definition,
            )
        }
    }
}
