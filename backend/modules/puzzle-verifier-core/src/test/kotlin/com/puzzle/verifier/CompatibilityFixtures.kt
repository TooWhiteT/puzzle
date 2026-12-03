package com.puzzle.verifier

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.math.BigInteger
import java.nio.file.Files
import java.nio.file.Path

internal fun loadFixture(
    repository: Path,
    name: String = "core-v1",
): JsonObject =
    CanonicalJson.parse(Files.readString(repository.resolve("protocol/fixtures/$name/golden.json"))).jsonObject

internal fun compatibilityReport(fixture: JsonObject): JsonObject {
    val config = CoreProtocol.config(fixture.getValue("config"))
    val definition = CoreProtocol.definition(fixture.getValue("definition"))
    val protocol = config.number("protocolVersion", 1, 2).toInt()
    return buildJsonObject {
        if (protocol == 1) {
            put("rounding", roundingVectors(fixture))
            put("random", randomVectors(fixture))
            put("canonical", canonicalVectors(fixture))
        }
        put("configHash", CanonicalJson.hash("config", config, protocol))
        put("definitionHash", definition.text("definitionHash"))
        put(
            "snapshots",
            JsonArray(
                fixture.getValue("trace").jsonArray.map {
                    val frame = it.jsonObject
                    if (frame["command"] != JsonNull) {
                        CoreProtocol.command(frame.getValue("command"), protocol)
                    }
                    val snapshot = CoreProtocol.snapshot(frame.getValue("snapshot"), config, definition)
                    buildJsonObject {
                        put("stateHash", snapshot.text("stateHash"))
                        put("historyHash", snapshot.text("historyHash"))
                        put("progress", CoreProtocol.progress(snapshot, definition.number("actualPieceCount", 4, 1000)))
                    }
                },
            ),
        )
    }
}

private fun roundingVectors(fixture: JsonObject): JsonArray =
    JsonArray(
        fixture.getValue("rounding").jsonArray.map {
            val vector = it.jsonObject
            JsonPrimitive(
                CoreNumbers
                    .roundRatio(
                        BigInteger(vector.text("numerator")),
                        BigInteger(vector.text("denominator")),
                    ).toString(),
            )
        },
    )

private fun randomVectors(fixture: JsonObject): JsonArray =
    JsonArray(
        fixture.getValue("random").jsonArray.map {
            val vector = it.jsonObject
            val random = Xoshiro128(vector.text("seed"))
            buildJsonObject {
                put(
                    "outputs",
                    JsonArray(vector.getValue("outputs").jsonArray.map { JsonPrimitive(random.nextUint32()) }),
                )
                put("finalState", random.stateHex())
            }
        },
    )

private fun canonicalVectors(fixture: JsonObject): JsonArray =
    JsonArray(
        fixture.getValue("canonical").jsonArray.map { vector ->
            runCatching {
                val parsed = CanonicalJson.parse(vector.jsonObject.text("inputJson"))
                buildJsonObject {
                    put("canonical", CanonicalJson.encode(parsed))
                    put("hash", CanonicalJson.hash("state", parsed))
                }
            }.getOrElse { buildJsonObject { put("rejected", true) } }
        },
    )

fun main(args: Array<String>) {
    val repository = Path.of(args.single())
    for ((name, outputName) in listOf("core-v1" to "kotlin.json", "core-v2" to "kotlin-v2.json")) {
        val fixture = loadFixture(repository, name)
        val report: JsonElement = compatibilityReport(fixture)
        check(report == fixture.getValue("expected")) { "Kotlin $name must equal independent Expected" }
        val output = repository.resolve(".cache/fixtures/$outputName")
        Files.createDirectories(output.parent)
        Files.writeString(output, CanonicalJson.encode(report) + "\n")
    }
    val gameplayFixture = loadFixture(repository, "core-v3")
    val gameplay = gameplayReport(gameplayFixture)
    check(gameplay == gameplayFixture.getValue("expected")) { "Kotlin v3 must equal independent Expected" }
    Files.writeString(repository.resolve(".cache/fixtures/kotlin-v3.json"), CanonicalJson.encode(gameplay) + "\n")
    println(
        "Kotlin v1 + v2 + v3 = Expected: minimal protocol/hash compatibility; M7 command replay is not implemented.",
    )
}
