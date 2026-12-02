@file:Suppress("MagicNumber", "TooManyFunctions") // M1 wire field limits; helpers each validate one DTO shape.

package com.puzzle.verifier

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.math.BigInteger

/**
 * M1 wire readers and normalized hashes. No generator, SnapResolver, command
 * executor, authoritative initial-state verification or retained-history replay.
 * Those are explicitly M7 work; accepting a DTO here never establishes a score.
 */
object CoreProtocol {
    fun config(value: JsonElement): JsonObject {
        val data =
            value.fields(
                "protocolVersion",
                "generatorVersion",
                "prngVersion",
                "hashVersion",
                "imageId",
                "imageVersion",
                "cutStrategy",
                "playMode",
                "ruleMode",
                "targetPieceCount",
                "rotationEnabled",
                "maxUndoSteps",
                "snapDistanceFp",
                "cutSeed",
                "scatterSeed",
            )
        val protocol = data.number("protocolVersion", 1, 2).toInt()
        version(data, "generatorVersion", JsonPrimitive("square-grid-v1"))
        version(data, "prngVersion", JsonPrimitive("xoshiro128ss-v1"))
        version(data, "hashVersion", JsonPrimitive("jcs-sha256-v$protocol"))
        require(data.text("imageId").isNotEmpty() && data.text("imageVersion").isNotEmpty())
        require(
            data.text(
                "cutStrategy",
            ) == "square" && data.text("playMode") == "free" && data.text("ruleMode") == "casual",
        )
        require(data["rotationEnabled"] == JsonPrimitive(false))
        data.number("maxUndoSteps", 50, 50)
        data.number("targetPieceCount", 4, 1000)
        data.number("snapDistanceFp", 0, CoreNumbers.COORDINATE_LIMIT)
        Xoshiro128(data.text("cutSeed"))
        Xoshiro128(data.text("scatterSeed"))
        return data
    }

    fun command(
        value: JsonElement,
        protocol: Int = 1,
    ): JsonObject {
        require(protocol in 1..2) { "Unsupported command version" }
        val data = value.jsonObject
        return when (data.text("type")) {
            "UNDO" -> {
                value.fields("type")
            }

            "MOVE_GROUP" -> {
                value.fields("type", "groupId", "targetOffset").also {
                    it.number("groupId", 1, 1000)
                    point(it.getValue("targetOffset"))
                }
            }

            "PLACE_FROM_TRAY" -> {
                require(protocol == 2) { "Tray commands require v2" }
                value.fields("type", "pieceId", "targetOffset").also {
                    it.number("pieceId", 1, 1000)
                    point(it.getValue("targetOffset"))
                }
            }

            "RETURN_TO_TRAY" -> {
                require(protocol == 2) { "Tray commands require v2" }
                value.fields("type", "pieceId").also { it.number("pieceId", 1, 1000) }
            }

            else -> {
                error("Unsupported M1 command")
            }
        }
    }

    fun definition(value: JsonElement): JsonObject {
        val data =
            value.fields(
                "protocolVersion",
                "generatorVersion",
                "hashVersion",
                "logicalWidth",
                "logicalHeight",
                "targetPieceCount",
                "actualPieceCount",
                "rows",
                "columns",
                "pieces",
                "sharedEdges",
                "definitionHash",
            )
        version(data, "protocolVersion", JsonPrimitive(1))
        version(data, "generatorVersion", JsonPrimitive("square-grid-v1"))
        version(data, "hashVersion", JsonPrimitive("jcs-sha256-v1"))
        val width = data.number("logicalWidth", 1, CoreNumbers.LONG_SIDE)
        val height = data.number("logicalHeight", 1, CoreNumbers.LONG_SIDE)
        require(maxOf(width, height) == CoreNumbers.LONG_SIDE)
        val count = data.number("actualPieceCount", 4, 1000)
        data.number("targetPieceCount", 4, 1000)
        require(data.number("rows", 1, height) * data.number("columns", 1, width) == count)
        val pieces = data.list("pieces", 4, 1000).map { piece(it, count) }.sortedBy { it.number("id", 1, count) }
        require(pieces.map { it.number("id", 1, count) } == (1..count).toList())
        val edges = data.list("sharedEdges", 1, 3001).map { edge(it, count) }.sortedBy { it.number("id", 1, 3001) }
        require(edges.map { it.number("id", 1, 3001) } == (1..edges.size.toLong()).toList())
        require(
            pieces.all { p ->
                p.list("boundary", 4, 4).all { it.jsonObject.number("edgeId", 1, 3001) <= edges.size }
            },
        )
        val normalized = JsonObject(data + mapOf("pieces" to JsonArray(pieces), "sharedEdges" to JsonArray(edges)))
        require(
            CanonicalJson.hash(
                "definition",
                JsonObject(normalized - "definitionHash"),
            ) == data.digest("definitionHash"),
        ) {
            "Definition hash mismatch"
        }
        return normalized
    }

    private fun piece(
        value: JsonElement,
        count: Long,
    ): JsonObject {
        val data = value.fields("id", "origin", "localBounds", "area2", "boundary", "neighborIds", "isBorderPiece")
        data.number("id", 1, count)
        point(data.getValue("origin"))
        bounds(data.getValue("localBounds"))
        require(data.text("area2").matches(Regex("[1-9][0-9]*")))
        require(BigInteger(data.text("area2")).signum() > 0)
        data.list("boundary", 4, 4).forEach {
            val reference = it.fields("edgeId", "reversed")
            reference.number("edgeId", 1, 3001)
            reference.boolean("reversed")
        }
        data.boolean("isBorderPiece")
        return JsonObject(data + ("neighborIds" to ids(data.getValue("neighborIds"), count, 0, 4)))
    }

    private fun edge(
        value: JsonElement,
        count: Long,
    ): JsonObject {
        val data = value.fields("id", "pieceA", "pieceB", "kind", "start", "end")
        data.number("id", 1, 3001)
        data.number("pieceA", 1, count)
        if (data["pieceB"] != JsonNull) data.number("pieceB", 1, count)
        require(data.text("kind") == "line")
        point(data.getValue("start"))
        point(data.getValue("end"))
        require(data["start"] != data["end"])
        return data
    }

    fun snapshot(
        value: JsonElement,
        config: JsonObject,
        definition: JsonObject,
    ): JsonObject {
        val data =
            value.fields(
                "protocolVersion",
                "snapshotVersion",
                "hashVersion",
                "definitionHash",
                "configHash",
                "state",
                "history",
                "statistics",
                "historyHash",
                "stateHash",
            )
        val protocol = config.number("protocolVersion", 1, 2).toInt()
        version(data, "protocolVersion", JsonPrimitive(protocol))
        version(data, "snapshotVersion", JsonPrimitive(protocol))
        version(data, "hashVersion", JsonPrimitive("jcs-sha256-v$protocol"))
        require(data.digest("definitionHash") == definition.digest("definitionHash"))
        require(data.digest("configHash") == CanonicalJson.hash("config", config, protocol))
        val state = state(data.getValue("state"))
        validateMembership(state, definition)
        val history =
            history(data.getValue("history"), state.number("sequence", 0, CoreNumbers.SEQUENCE_LIMIT), protocol)
        val statistics = data.getValue("statistics").fields("moves", "undos", "merges")
        val moves = statistics.number("moves", 0, CoreNumbers.SEQUENCE_LIMIT)
        val undos = statistics.number("undos", 0, CoreNumbers.SEQUENCE_LIMIT)
        require(
            moves + undos == state.number("sequence", 0, CoreNumbers.SEQUENCE_LIMIT) && undos <= moves &&
                moves - undos >= history.size,
        )
        require(
            statistics.number("merges", 0, CoreNumbers.SAFE_INTEGER) >=
                definition.number("actualPieceCount", 4, 1000) - state.list("groups", 1, 1000).size,
        )
        require(
            CanonicalJson.hash("history", history, protocol) == data.digest("historyHash"),
        ) { "History hash mismatch" }
        val normalized = JsonObject(data + mapOf("state" to state, "history" to history))
        val payload = JsonObject(normalized - setOf("stateHash", "history", "statistics"))
        require(CanonicalJson.hash("state", payload, protocol) == data.digest("stateHash")) { "State hash mismatch" }
        return normalized
    }

    fun progress(
        snapshot: JsonObject,
        count: Long,
    ): JsonObject {
        val state = snapshot.getValue("state").jsonObject
        val numerator = count - state.list("groups", 1, 1000).size
        val complete = state.list("groups", 1, 1000).size == 1 && state.list("tray", 0, 1000).isEmpty()
        return buildJsonObject {
            put("numerator", numerator)
            put("denominator", count - 1)
            put("basisPoints", if (complete) 10000 else minOf(9999, numerator * 10000 / (count - 1)))
            put("completed", complete)
        }
    }

    private fun state(value: JsonElement): JsonObject {
        val data = value.fields("revision", "sequence", "status", "groups", "tray", "workspace", "randomState")
        val revision = data.text("revision")
        require(
            revision.matches(Regex("0|[1-9][0-9]{0,18}")) && BigInteger(revision) <= BigInteger.valueOf(Long.MAX_VALUE),
        )
        data.number("sequence", 0, CoreNumbers.SEQUENCE_LIMIT)
        require(data.text("status") in setOf("ACTIVE", "COMPLETED") && data["randomState"] == JsonNull)
        bounds(data.getValue("workspace"))
        ids(data.getValue("tray"), 1000, 0, 1000) // Validate uniqueness; preserve original tray order.
        return JsonObject(data + ("groups" to groups(data.getValue("groups"), 1)))
    }

    private fun groups(
        value: JsonElement,
        minimum: Int,
    ): JsonArray {
        require(value is JsonArray && value.size in minimum..1000)
        val normalized =
            value
                .map {
                    val data = it.fields("id", "pieceIds", "offset", "anchored")
                    val id = data.number("id", 1, 1000)
                    val members = ids(data.getValue("pieceIds"), 1000, 1, 1000)
                    require(members.any { member -> member.jsonPrimitive.content.toLong() == id })
                    require(!data.boolean("anchored"))
                    point(data.getValue("offset"))
                    JsonObject(data + ("pieceIds" to members))
                }.sortedBy { it.number("id", 1, 1000) }
        require(normalized.map { it["id"] }.toSet().size == normalized.size)
        return JsonArray(normalized)
    }

    private fun delta(
        value: JsonElement,
        protocol: Int,
    ): JsonObject {
        val data =
            if (protocol ==
                2
            ) {
                value.fields("upsertGroups", "removedGroupIds", "workspace", "status", "tray")
            } else {
                value.fields("upsertGroups", "removedGroupIds", "workspace", "status")
            }
        if (protocol == 2) ids(data.getValue("tray"), 1000, 0, 1000)
        bounds(data.getValue("workspace"))
        require(data.text("status") in setOf("ACTIVE", "COMPLETED"))
        return JsonObject(
            data +
                mapOf(
                    "upsertGroups" to groups(data.getValue("upsertGroups"), 0),
                    "removedGroupIds" to ids(data.getValue("removedGroupIds"), 1000, 0, 1000),
                ),
        )
    }

    private fun history(
        value: JsonElement,
        sequence: Long,
        protocol: Int,
    ): JsonArray {
        require(value is JsonArray && value.size <= CoreNumbers.UNDO_LIMIT)
        var previous = 0L
        return JsonArray(
            value.map {
                val data = it.fields("sequence", "command", "forwardPatch", "inversePatch")
                previous = data.number("sequence", previous + 1, sequence)
                require(command(data.getValue("command"), protocol).text("type") != "UNDO")
                JsonObject(
                    data +
                        mapOf(
                            "forwardPatch" to delta(data.getValue("forwardPatch"), protocol),
                            "inversePatch" to delta(data.getValue("inversePatch"), protocol),
                        ),
                )
            },
        )
    }

    private fun validateMembership(
        state: JsonObject,
        definition: JsonObject,
    ) {
        val count = definition.number("actualPieceCount", 4, 1000)
        val groups = state.list("groups", 1, 1000)
        val members =
            groups
                .flatMap {
                    it.jsonObject.list("pieceIds", 1, 1000)
                }.map { it.jsonPrimitive.content.toLong() }
                .sorted()
        require(members == (1..count).toList()) { "Missing/duplicate membership" }
        val tray = state.list("tray", 0, 1000).map { it.jsonPrimitive.content.toLong() }
        require(
            tray.all { id ->
                groups.any { g -> g.jsonObject.list("pieceIds", 1, 1000) == listOf(JsonPrimitive(id)) }
            },
        )
        require((state.text("status") == "COMPLETED") == (groups.size == 1 && tray.isEmpty()))
    }
}

internal fun JsonElement.fields(vararg names: String): JsonObject {
    val value = this as? JsonObject ?: error("Expected object")
    require(value.keys == names.toSet()) { "Unexpected/missing fields" }
    return value
}

internal fun JsonObject.text(name: String): String {
    val value = getValue(name).jsonPrimitive
    require(value.isString)
    return value.content
}

internal fun JsonObject.number(
    name: String,
    minimum: Long,
    maximum: Long,
): Long {
    val value = getValue(name).jsonPrimitive
    require(!value.isString)
    return value.content.toLong().also { require(it in minimum..maximum) { "Invalid $name" } }
}

private fun JsonObject.boolean(name: String): Boolean {
    require(getValue(name) in setOf(JsonPrimitive(true), JsonPrimitive(false)))
    return getValue(name) == JsonPrimitive(true)
}

internal fun JsonObject.list(
    name: String,
    minimum: Int,
    maximum: Int,
): JsonArray {
    val value = getValue(name) as? JsonArray ?: error("Expected array")
    require(value.size in minimum..maximum)
    return value
}

private fun JsonObject.digest(name: String): String = text(name).also { require(it.matches(Regex("[0-9a-f]{64}"))) }

private fun version(
    data: JsonObject,
    field: String,
    expected: JsonElement,
) {
    require(data[field] == expected) { "Unsupported $field" }
}

private fun point(value: JsonElement) {
    val data = value.fields("x", "y")
    data.number("x", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT)
    data.number("y", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT)
}

private fun bounds(value: JsonElement) {
    val data = value.fields("minX", "minY", "maxX", "maxY")
    data.keys.forEach { data.number(it, -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) }
    require(
        data.number("minX", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) <
            data.number("maxX", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT),
    )
    require(
        data.number("minY", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) <
            data.number("maxY", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT),
    )
}

private fun ids(
    value: JsonElement,
    maximum: Long,
    minimumSize: Int,
    maximumSize: Int,
): JsonArray {
    require(value is JsonArray && value.size in minimumSize..maximumSize)
    val values =
        value
            .map {
                require(it is JsonPrimitive && !it.isString)
                it.content.toLong().also { number -> require(number in 1..maximum) }
            }.sorted()
    require(values.toSet().size == values.size)
    return JsonArray(values.map(::JsonPrimitive))
}
