@file:Suppress(
    "MagicNumber",
    "TooManyFunctions",
    "LongMethod",
    "CyclomaticComplexMethod",
    "ComplexCondition",
    "NestedBlockDepth",
) // Explicit v3 wire limits and exhaustive DTO validation; no command replay.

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
import java.security.MessageDigest

/** M3 protocol/geometry/hash/scoring compatibility. Does not execute commands or establish a formal score. */
object CoreProtocolV3 {
    private val cuts = listOf("square", "classic", "geometric-template", "voronoi")
    private val generators = listOf("square-grid-v1", "classic-grid-v1", "template-tiling-v1", "voronoi-halfplane-v1")
    private val rules = listOf("casual", "classic", "challenge", "expert")
    private val assistance = arrayOf("preview", "ghost", "edges", "minimap", "organize")

    fun hash(
        domain: String,
        value: JsonElement,
        version: Int = 3,
    ): String {
        require(
            (version == 2 && domain == "definition") || (version == 3 && domain in setOf("config", "history", "state")),
        )
        return MessageDigest
            .getInstance(
                "SHA-256",
            ).digest(
                ("puzzle:$domain:v$version\n" + CanonicalJson.encode(value)).toByteArray(Charsets.UTF_8),
            ).joinToString("") {
                (
                    it.toInt() and
                        255
                ).toString(16).padStart(2, '0')
            }
    }

    fun config(
        value: JsonElement,
        definition: JsonObject,
    ): JsonObject {
        val c =
            value.fields(
                "protocolVersion",
                "hashVersion",
                "generatorVersion",
                "prngVersion",
                "ruleVersion",
                "scatterVersion",
                "scoringVersion",
                "imageId",
                "imageVersion",
                "cutStrategy",
                "playMode",
                "ruleMode",
                "scatterMode",
                "targetPieceCount",
                "rotationEnabled",
                "maxUndoSteps",
                "cutSeed",
                "scatterSeed",
                "snapDistanceFp",
                "referenceTimeMs",
                "timeLimitMs",
            )
        require(c["protocolVersion"] == JsonPrimitive(3) && c.text("hashVersion") == "jcs-sha256-v3")
        require(
            c.text("prngVersion") == "xoshiro128ss-v1" && c.text("ruleVersion") == "rules-v1" &&
                c.text("scatterVersion") == "scatter-v1" &&
                c.text("scoringVersion") == "local-score-v1",
        )
        require(c.text("imageId").length in 1..512 && c.text("imageVersion").length in 1..512)
        val cut = cuts.indexOf(c.text("cutStrategy"))
        require(
            cut >= 0 && c.text("generatorVersion") == generators[cut] &&
                c["generatorVersion"] == definition["generatorVersion"],
        )
        require(
            c.text("playMode") in setOf("fixed", "free", "mixed") && c.text("ruleMode") in rules &&
                c.text("scatterMode") in setOf("random", "grid", "mixed", "tray"),
        )
        c.number("targetPieceCount", 4, 1000)
        require(
            c["targetPieceCount"] == definition["targetPieceCount"] && c["rotationEnabled"] == JsonPrimitive(false) &&
                c["maxUndoSteps"] == JsonPrimitive(50),
        )
        Xoshiro128(c.text("cutSeed"))
        Xoshiro128(c.text("scatterSeed"))
        if (definition["protocolVersion"] ==
            JsonPrimitive(2)
        ) {
            require(c["cutSeed"] == definition.getValue("generation").jsonObject["cutSeed"])
        }
        val n = definition.number("actualPieceCount", 4, 1000)
        val scale =
            BigInteger
                .valueOf(
                    definition.number("logicalWidth", 1, CoreNumbers.LONG_SIDE),
                ).multiply(
                    BigInteger.valueOf(definition.number("logicalHeight", 1, CoreNumbers.LONG_SIDE)),
                ).divide(BigInteger.valueOf(n))
                .sqrt()
        val percent = listOf(12, 8, 8, 4)[rules.indexOf(c.text("ruleMode"))]
        val snap =
            CoreNumbers
                .roundRatio(
                    scale * BigInteger.valueOf(percent.toLong()),
                    BigInteger.valueOf(100),
                ).toLong()
                .coerceAtLeast(1)
        require(c.number("snapDistanceFp", 1, CoreNumbers.COORDINATE_LIMIT) == snap)
        require(c.number("referenceTimeMs", 60000, 6000000) == maxOf(60, 6 * n) * 1000)
        if (c.text("ruleMode") ==
            "challenge"
        ) {
            require(c.number("timeLimitMs", 60000, 86400000) % 1000 == 0L)
        } else {
            require(c["timeLimitMs"] == JsonNull)
        }
        return c
    }

    fun command(value: JsonElement): JsonObject {
        val c = value.jsonObject
        when (c.text("type")) {
            "MOVE_GROUP" -> {
                c.fields("type", "atMs", "groupId", "targetOffset")
                c.number("groupId", 1, 1000)
                pointV3(c.getValue("targetOffset"))
            }

            "PLACE_FROM_TRAY" -> {
                c.fields("type", "atMs", "pieceId", "targetOffset")
                c.number("pieceId", 1, 1000)
                pointV3(c.getValue("targetOffset"))
            }

            "RETURN_TO_TRAY" -> {
                c.fields("type", "atMs", "pieceId")
                c.number("pieceId", 1, 1000)
            }

            "USE_ASSISTANCE" -> {
                c.fields("type", "atMs", "assistance")
                require(c.text("assistance") in assistance && c.text("assistance") != "organize")
            }

            else -> {
                c.fields("type", "atMs")
                require(c.text("type") in setOf("START", "PAUSE", "RESUME", "EXIT", "TICK", "UNDO", "ORGANIZE_PIECES"))
            }
        }
        c.number("atMs", 0, CoreNumbers.SAFE_INTEGER)
        return c
    }

    fun definition(value: JsonElement): JsonObject =
        if (value.jsonObject["protocolVersion"] ==
            JsonPrimitive(1)
        ) {
            CoreProtocol.definition(value)
        } else {
            GeometryV2.read(value)
        }

    fun progress(
        snapshot: JsonObject,
        c: JsonObject,
        n: Long,
    ): JsonObject {
        val s = snapshot.getValue("state").jsonObject
        val groups = s.list("groups", 1, 1000)
        val free = c.text("playMode") == "free"
        val locked =
            groups.sumOf {
                val g = it.jsonObject
                if (g.flag("anchored")) g.list("pieceIds", 1, 1000).size.toLong() else 0
            }
        val num = if (free) n - groups.size else locked
        val den = if (free) n - 1 else n
        val complete = s.list("tray", 0, 1000).isEmpty() && (if (free) groups.size == 1 else locked == n)
        return buildJsonObject {
            put("numerator", num)
            put("denominator", den)
            put(
                "basisPoints",
                if (complete) {
                    10000
                } else {
                    minOf(
                        9999,
                        num * 10000 / den,
                    )
                },
            )
            put("completed", complete)
        }
    }

    fun score(
        cut: String,
        rule: String,
        n: Long,
        referenceMs: Long,
        elapsedMs: Long,
    ): Long {
        require(n in 4..1000 && referenceMs in 60000..6000000 && elapsedMs in 0..CoreNumbers.SAFE_INTEGER)
        val kc = listOf(11000, 10000, 12000, 13000)[cuts.indexOf(cut)]
        val kr = listOf(10000, 11000, 13000, 15000)[rules.indexOf(rule)]
        val ref = BigInteger.valueOf(referenceMs)
        val t = BigInteger.valueOf(elapsedMs)
        val numerator =
            BigInteger.valueOf(n * 10) * BigInteger.valueOf(kc.toLong()) * BigInteger.valueOf(kr.toLong()) *
                (ref * BigInteger.valueOf(13) + t * BigInteger.valueOf(7))
        val denominator = BigInteger.valueOf(1000000000) * (ref + t)
        return CoreNumbers.roundRatio(numerator, denominator).longValueExact()
    }

    fun snapshot(
        value: JsonElement,
        c: JsonObject,
        d: JsonObject,
    ): JsonObject {
        val v =
            value.fields(
                "protocolVersion",
                "snapshotVersion",
                "hashVersion",
                "configHash",
                "definitionHash",
                "state",
                "statistics",
                "history",
                "historyHash",
                "stateHash",
            )
        require(
            v["protocolVersion"] == JsonPrimitive(3) && v["snapshotVersion"] == JsonPrimitive(3) &&
                v.text("hashVersion") == "jcs-sha256-v3",
        )
        require(v.text("configHash") == hash("config", c) && v["definitionHash"] == d["definitionHash"])
        val s =
            v
                .getValue(
                    "state",
                ).fields("revision", "sequence", "status", "groups", "tray", "workspace", "randomState", "clock")
        require(
            s.text("revision").matches(Regex("0|[1-9][0-9]*")) &&
                BigInteger(s.text("revision")) <= BigInteger.valueOf(Long.MAX_VALUE),
        )
        val sequence = s.number("sequence", 0, CoreNumbers.SEQUENCE_LIMIT)
        val status = s.text("status")
        require(status in setOf("READY", "RUNNING", "PAUSED", "COMPLETED", "TIMED_OUT"))
        val n = d.number("actualPieceCount", 4, 1000)
        val groups = groupList(s.getValue("groups"), 1)
        val membership =
            groups
                .flatMap {
                    it.jsonObject.list("pieceIds", 1, 1000)
                }.map { it.jsonPrimitive.content.toLong() }
                .sorted()
        require(membership == (1..n).toList())
        val tray = s.list("tray", 0, 1000)
        idsV3(tray, n)
        for (id in tray) {
            require(
                groups.any {
                    val g = it.jsonObject
                    g.list("pieceIds", 1, 1000) == listOf(id) &&
                        !g.flag("anchored")
                },
            )
        }
        val workspace = boundsV3(s.getValue("workspace"))
        val w = d.number("logicalWidth", 1, CoreNumbers.LONG_SIDE)
        val h = d.number("logicalHeight", 1, CoreNumbers.LONG_SIDE)
        require(
            workspace.number("minX", -CoreNumbers.COORDINATE_LIMIT, 0) >= Math.floorDiv(-7 * w, 2) &&
                workspace.number("maxX", w, CoreNumbers.COORDINATE_LIMIT) <= Math.floorDiv(-7 * w, 2) + 8 * w,
        )
        require(
            workspace.number("minY", -CoreNumbers.COORDINATE_LIMIT, 0) >= Math.floorDiv(-7 * h, 2) &&
                workspace.number("maxY", h, CoreNumbers.COORDINATE_LIMIT) <= Math.floorDiv(-7 * h, 2) + 8 * h,
        )
        Xoshiro128(s.text("randomState"))
        val clock = s.getValue("clock").fields("lastAtMs", "elapsedMs")
        val cursor = clock.number("lastAtMs", 0, CoreNumbers.SAFE_INTEGER)
        val elapsed = clock.number("elapsedMs", 0, cursor)
        if (c.text("ruleMode") ==
            "challenge"
        ) {
            require((status == "TIMED_OUT") == (elapsed >= c.number("timeLimitMs", 60000, 86400000)))
        } else {
            require(status != "TIMED_OUT")
        }
        if (status ==
            "READY"
        ) {
            require(
                cursor == 0L && elapsed == 0L && sequence == 0L && s.text("revision") == "0" &&
                    groups.size.toLong() == n &&
                    groups.none { it.jsonObject.flag("anchored") },
            )
        }
        val byPiece = d.list("pieces", 4, 1000).associate { it.jsonObject.number("id", 1, n) to it.jsonObject }
        for (g0 in groups) {
            val g = g0.jsonObject
            val members = g.list("pieceIds", 1, 1000).map { it.jsonPrimitive.content.toLong() }.toSet()
            if (c.text("playMode") == "fixed") require(members.size == 1)
            if (c.text("playMode") == "free") require(!g.flag("anchored"))
            val visited = mutableSetOf(members.first())
            val queue = ArrayDeque(visited)
            while (queue.isNotEmpty()) {
                for (id in byPiece.getValue(queue.removeFirst()).list("neighborIds", 0, 1000).map {
                    it.jsonPrimitive.content.toLong()
                }) {
                    if (id in
                        members &&
                        visited.add(id)
                    ) {
                        queue.add(id)
                    }
                }
            }
            require(visited == members)
            if (g.flag("anchored")) {
                require(
                    g.getValue("offset") ==
                        buildJsonObject {
                            put("x", 0)
                            put("y", 0)
                        },
                )
            }
        }
        val stat = v.getValue("statistics").fields("moves", "undos", "merges", "assistance")
        val moves = stat.number("moves", 0, sequence)
        val undos = stat.number("undos", 0, moves)
        val merges =
            stat.number(
                "merges",
                n - groups.size,
                CoreNumbers.SAFE_INTEGER,
            )
        require(moves + undos <= sequence && merges <= moves * (n - 1))
        val assist = stat.getValue("assistance").fields("preview", "ghost", "edges", "minimap", "organize")
        assistance.forEach { assist.number(it, 0, sequence) }
        require(assist.number("organize", 0, sequence) <= moves)
        val history = v.list("history", 0, 50)
        require(history.size <= moves - undos)
        var previous = 0L
        var atMs = 0L
        for (entry in history) {
            val e = entry.fields("sequence", "command", "forwardPatch", "inversePatch")
            previous = e.number("sequence", previous + 1, sequence)
            val cmd = command(e.getValue("command"))
            require(cmd.text("type") in setOf("MOVE_GROUP", "PLACE_FROM_TRAY", "RETURN_TO_TRAY", "ORGANIZE_PIECES"))
            atMs =
                cmd.number("atMs", atMs, cursor)
            for (field in listOf("forwardPatch", "inversePatch")) {
                val delta =
                    e
                        .getValue(
                            field,
                        ).fields("upsertGroups", "removedGroupIds", "workspace", "tray", "randomState")
                groupList(delta.getValue("upsertGroups"), 0)
                idsV3(delta.getValue("removedGroupIds"), n)
                idsV3(delta.getValue("tray"), n)
                boundsV3(delta.getValue("workspace"))
                Xoshiro128(delta.text("randomState"))
            }
        }
        val normalizedState = JsonObject(s + ("groups" to groups))
        val result = JsonObject(v + ("state" to normalizedState))
        require((status == "COMPLETED") == progress(result, c, n).flag("completed"))
        require(v.text("historyHash") == hash("history", history))
        require(v.text("stateHash") == hash("state", JsonObject(result - setOf("stateHash", "history"))))
        return result
    }

    private fun groupList(
        value: JsonElement,
        minimum: Int,
    ): JsonArray {
        require(value is JsonArray && value.size in minimum..1000)
        val groups =
            value
                .map {
                    val g = it.fields("id", "pieceIds", "offset", "anchored")
                    val id = g.number("id", 1, 1000)
                    val members = idsV3(g.getValue("pieceIds"), 1000)
                    require(
                        members.any { p ->
                            p.jsonPrimitive.content.toLong() ==
                                id
                        },
                    )
                    pointV3(g.getValue("offset"))
                    g.flag("anchored")
                    require(members.isNotEmpty())
                    require(members == g["pieceIds"])
                    g
                }.sortedBy { it.number("id", 1, 1000) }
        require(groups.map { it["id"] }.toSet().size == groups.size)
        return JsonArray(groups)
    }
}

internal fun JsonObject.flag(name: String): Boolean {
    require(getValue(name) in setOf(JsonPrimitive(true), JsonPrimitive(false)))
    return getValue(name) == JsonPrimitive(true)
}

internal fun pointV3(value: JsonElement): Pair<Long, Long> {
    val p = value.fields("x", "y")
    return p.number("x", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) to
        p.number("y", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT)
}

internal fun boundsV3(value: JsonElement): JsonObject {
    val b = value.fields("minX", "minY", "maxX", "maxY")
    b.keys.forEach { b.number(it, -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) }
    require(
        b.number("minX", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) <
            b.number("maxX", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) &&
            b.number("minY", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) <
            b.number("maxY", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT),
    )
    return b
}

internal fun idsV3(
    value: JsonElement,
    max: Long,
): JsonArray {
    require(value is JsonArray && value.size <= 1000)
    val numbers =
        value.map {
            require(it is JsonPrimitive && !it.isString)
            ; it.content.toLong().also { n -> require(n in 1..max) }
        }
    ; require(numbers.toSet().size == numbers.size)
    return JsonArray(numbers.sorted().map(::JsonPrimitive))
}
