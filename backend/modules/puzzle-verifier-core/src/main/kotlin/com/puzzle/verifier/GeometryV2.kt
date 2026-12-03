@file:Suppress(
    "MagicNumber",
    "TooManyFunctions",
    "LongMethod",
    "CyclomaticComplexMethod",
    "ComplexCondition",
    "NestedBlockDepth",
) // Exact geometry DTO validation and Green-integral coefficients.

package com.puzzle.verifier

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import java.math.BigInteger

internal data class Fraction(
    val numerator: BigInteger,
    val denominator: BigInteger = BigInteger.ONE,
) {
    init {
        require(denominator.signum() > 0)
    }

    operator fun plus(b: Fraction): Fraction =
        normalized(
            numerator * b.denominator + b.numerator * denominator,
            denominator * b.denominator,
        )

    fun negated(): Fraction = Fraction(-numerator, denominator)

    override fun toString(): String = "$numerator/$denominator"

    companion object {
        fun normalized(
            n: BigInteger,
            d: BigInteger,
        ): Fraction {
            val gcd = n.gcd(d)
            return Fraction(n / gcd, d / gcd)
        }

        fun decode(s: String): Fraction {
            require(s.matches(Regex("(0|-?[1-9][0-9]*)/[1-9][0-9]*")))
            val (n, d) = s.split('/').map(::BigInteger)
            val result = normalized(n, d)
            require(result.toString() == s)
            return result
        }
    }
}

/** Shared line/cubic geometry only. Seed reproduction and authoritative gameplay replay remain M7. */
internal object GeometryV2 {
    fun read(value: JsonElement): JsonObject {
        val d =
            value.fields(
                "protocolVersion",
                "hashVersion",
                "generatorVersion",
                "logicalWidth",
                "logicalHeight",
                "targetPieceCount",
                "actualPieceCount",
                "rows",
                "columns",
                "pieces",
                "sharedEdges",
                "generation",
                "definitionHash",
            )
        require(d["protocolVersion"] == JsonPrimitive(2) && d.text("hashVersion") == "jcs-sha256-v2")
        require(d.text("generatorVersion") in setOf("classic-grid-v1", "template-tiling-v1", "voronoi-halfplane-v1"))
        val width = d.number("logicalWidth", 1, CoreNumbers.LONG_SIDE)
        val height = d.number("logicalHeight", 1, CoreNumbers.LONG_SIDE)
        require(maxOf(width, height) == CoreNumbers.LONG_SIDE)
        val n = d.number("actualPieceCount", 4, 1000)
        d.number("targetPieceCount", 4, 1000)
        val rows = d.number("rows", 1, height)
        val columns = d.number("columns", 1, width)
        val generation = d.getValue("generation").fields("cutSeed", "perturbationBps", "templateIds")
        Xoshiro128(generation.text("cutSeed"))
        val perturb = generation.number("perturbationBps", 0, 2500)
        require(perturb in setOf(0L, 1250L, 2500L))
        val templates = generation.list("templateIds", 0, 250)
        if (d.text("generatorVersion") ==
            "template-tiling-v1"
        ) {
            require(
                templates.size.toLong() == rows * columns &&
                    templates.all { it in listOf(JsonPrimitive(4), JsonPrimitive(6), JsonPrimitive(7)) } &&
                    templates.sumOf { (it as JsonPrimitive).content.toLong() } == n &&
                    perturb == 0L,
            )
        } else {
            require(templates.isEmpty() && rows * columns == n)
        }
        if (d.text("generatorVersion") == "classic-grid-v1") require(perturb == 0L)
        val edges =
            d
                .list(
                    "sharedEdges",
                    1,
                    8000,
                ).map { edge(it, n, width, height) }
                .sortedBy { it.number("id", 1, 8000) }
        require(edges.map { it.number("id", 1, 8000) } == (1..edges.size.toLong()).toList())
        require(d.text("generatorVersion") == "classic-grid-v1" || edges.all { it.text("kind") == "line" })
        val pieces =
            d
                .list("pieces", 4, 1000)
                .map {
                    it.fields("id", "origin", "localBounds", "area2", "boundary", "neighborIds", "isBorderPiece")
                }.sortedBy { it.number("id", 1, n) }
        require(pieces.size.toLong() == n && pieces.map { it.number("id", 1, n) } == (1..n).toList())
        val uses = mutableMapOf<Long, MutableList<Pair<Long, Boolean>>>()
        var total = Fraction(BigInteger.ZERO)
        for (p in pieces) {
            val id = p.number("id", 1, n)
            val origin = pointV3(p.getValue("origin"))
            val box = boundsV3(p.getValue("localBounds"))
            val path = p.list("boundary", 3, 8000)
            val points = mutableListOf<Pair<Long, Long>>()
            var sum = Fraction(BigInteger.ZERO)
            val neighbors = mutableSetOf<Long>()
            var border = false
            val starts = mutableListOf<Pair<Long, Long>>()
            val ends = mutableListOf<Pair<Long, Long>>()
            for (ref in path) {
                val r = ref.fields("edgeId", "reversed")
                val edgeId = r.number("edgeId", 1, edges.size.toLong())
                val e =
                    edges[
                        (
                            edgeId -
                                1
                        ).toInt(),
                    ]
                ; val reversed = r.flag("reversed")
                val a = e.number("pieceA", 1, n)
                val b =
                    if (e["pieceB"] ==
                        JsonNull
                    ) {
                        null
                    } else {
                        e.number("pieceB", 1, n)
                    }
                ; require(id == a || id == b)
                uses.getOrPut(edgeId) { mutableListOf() }.add(id to reversed)
                sum += if (reversed) area(e).negated() else area(e)
                points.addAll(edgePoints(e))
                starts.add(pointV3(e.getValue(if (reversed) "end" else "start")))
                ends.add(pointV3(e.getValue(if (reversed) "start" else "end")))
                if (b == null) border = true else neighbors.add(if (id == a) b else a)
            }
            require(starts.indices.all { ends[it] == starts[(it + 1) % starts.size] })
            require(sum == Fraction.decode(p.text("area2")) && sum.numerator.signum() > 0)
            require(
                p.flag("isBorderPiece") == border &&
                    idsV3(p.getValue("neighborIds"), n) == JsonArray(neighbors.sorted().map(::JsonPrimitive)),
            )
            require(
                box.number("minX", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) ==
                    points.minOf { it.first } - origin.first &&
                    box.number("maxX", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) ==
                    points.maxOf { it.first } - origin.first,
            )
            require(
                box.number("minY", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) ==
                    points.minOf { it.second } - origin.second &&
                    box.number("maxY", -CoreNumbers.COORDINATE_LIMIT, CoreNumbers.COORDINATE_LIMIT) ==
                    points.maxOf { it.second } - origin.second,
            )
            if (d.text("generatorVersion") ==
                "voronoi-halfplane-v1"
            ) {
                require(
                    starts.indices.all {
                        cross(
                            starts[it],
                            starts[(it + 1) % starts.size],
                            starts[
                                (
                                    it +
                                        2
                                ) %
                                    starts.size,
                            ],
                        ) >=
                            0
                    },
                )
            }
            total += sum
        }
        require(total == Fraction(BigInteger.valueOf(width) * BigInteger.valueOf(height) * BigInteger.TWO))
        for (e in edges) {
            val refs = requireNotNull(uses[e.number("id", 1, 8000)])
            if (e["pieceB"] ==
                JsonNull
            ) {
                require(refs.size == 1 && refs[0].first == e.number("pieceA", 1, n) && e.text("kind") == "line")
                val a = pointV3(e.getValue("start"))
                val b = pointV3(e.getValue("end"))
                require(
                    (a.first == b.first && a.first in setOf(0L, width)) ||
                        (a.second == b.second && a.second in setOf(0L, height)),
                )
            } else {
                require(
                    refs.size == 2 &&
                        refs.map { it.first }.toSet() ==
                        setOf(e.number("pieceA", 1, n), e.number("pieceB", 1, n)) &&
                        refs[0].second != refs[1].second,
                )
            }
        }
        val normalized = JsonObject(d + mapOf("pieces" to JsonArray(pieces), "sharedEdges" to JsonArray(edges)))
        require(
            d.text("definitionHash") == CoreProtocolV3.hash("definition", JsonObject(normalized - "definitionHash"), 2),
        )
        return normalized
    }

    private fun edge(
        value: JsonElement,
        n: Long,
        w: Long,
        h: Long,
    ): JsonObject {
        val e = value.jsonObject
        if (e.text("kind") ==
            "line"
        ) {
            e.fields("id", "pieceA", "pieceB", "kind", "start", "end")
        } else {
            require(e.text("kind") == "cubic")
            e.fields("id", "pieceA", "pieceB", "kind", "start", "end", "segments")
        }
        e.number("id", 1, 8000)
        e.number("pieceA", 1, n)
        if (e["pieceB"] !=
            JsonNull
        ) {
            require(e.number("pieceB", 1, n) != e.number("pieceA", 1, n))
        }
        val start = pointV3(e.getValue("start"))
        val end = pointV3(e.getValue("end"))
        require(start != end)
        if (e.text("kind") == "cubic") {
            val segments = e.list("segments", 6, 6).map { it.fields("start", "control1", "control2", "end") }
            require(
                segments.first()["start"] == e["start"] && segments.last()["end"] == e["end"] &&
                    segments.zipWithNext().all { (a, b) -> a["end"] == b["start"] },
            )
        }
        require(edgePoints(e).all { it.first in 0..w && it.second in 0..h })
        return e
    }

    private fun edgePoints(e: JsonObject): List<Pair<Long, Long>> =
        if (e.text("kind") ==
            "line"
        ) {
            listOf(pointV3(e.getValue("start")), pointV3(e.getValue("end")))
        } else {
            e.list("segments", 6, 6).flatMap { s ->
                listOf("start", "control1", "control2", "end").map { pointV3(s.jsonObject.getValue(it)) }
            }
        }

    private fun area(e: JsonObject): Fraction {
        if (e.text("kind") ==
            "line"
        ) {
            val a = pointV3(e.getValue("start"))
            val b = pointV3(e.getValue("end"))
            return Fraction(
                BigInteger.valueOf(a.first) * BigInteger.valueOf(b.second) -
                    BigInteger.valueOf(a.second) * BigInteger.valueOf(b.first),
            )
        }
        var result = Fraction(BigInteger.ZERO)
        for (s0 in e.list("segments", 6, 6)) {
            val s = s0.jsonObject

            fun coefficients(axis: String): List<BigInteger> {
                val v =
                    listOf("start", "control1", "control2", "end").map {
                        BigInteger.valueOf(s.getValue(it).jsonObject.number(axis, 0, CoreNumbers.LONG_SIDE))
                    }
                val a = v[0]
                val b = v[1]
                val c = v[2]
                val d = v[3]
                val three = BigInteger.valueOf(3)
                return listOf(
                    a,
                    three * (b - a),
                    three * (c - BigInteger.TWO * b + a),
                    d - three * c + three * b - a,
                )
            }
            val x = coefficients("x")
            val y = coefficients("y")
            for (i in 0..3) {
                for (j in 1..3) {
                    result +=
                        Fraction.normalized(
                            (x[i] * y[j] - y[i] * x[j]) * BigInteger.valueOf(j.toLong()),
                            BigInteger.valueOf((i + j).toLong()),
                        )
                }
            }
        }
        return result
    }

    private fun cross(
        a: Pair<Long, Long>,
        b: Pair<Long, Long>,
        c: Pair<Long, Long>,
    ): Long = (b.first - a.first) * (c.second - a.second) - (b.second - a.second) * (c.first - a.first)
}
