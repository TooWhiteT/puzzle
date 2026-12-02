@file:Suppress("MagicNumber") // Unicode ranges and the protocol's integer/depth/size limits.

package com.puzzle.verifier

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive
import java.math.BigInteger
import java.security.MessageDigest

/** Integer-only RFC8785 subset. Does not normalize Unicode or trust lossy numeric parsing. */
object CanonicalJson {
    fun parse(text: String): JsonElement {
        require(text.length <= 16 * 1024 * 1024) { "JSON input limit" }
        return Parser(text).parse()
    }

    fun encode(value: JsonElement): String = encodeAt(value, 0)

    private fun encodeAt(
        value: JsonElement,
        depth: Int,
    ): String {
        require(depth <= 64) { "JSON nesting limit" }
        return when (value) {
            is JsonObject -> {
                value.keys.sorted().joinToString(",", "{", "}") {
                    validateUnicode(it)
                    JsonPrimitive(it).toString() + ":" + encodeAt(value.getValue(it), depth + 1)
                }
            }

            is JsonArray -> {
                value.joinToString(",", "[", "]") { encodeAt(it, depth + 1) }
            }

            is JsonPrimitive -> {
                when {
                    value.isString -> {
                        validateUnicode(value.content)
                        value.toString()
                    }

                    value == JsonNull || value.content in setOf("true", "false") -> {
                        value.toString()
                    }

                    else -> {
                        exactInteger(value.content).toString()
                    }
                }
            }
        }
    }

    fun hash(
        domain: String,
        payload: JsonElement,
        version: Int = 1,
    ): String {
        require(domain in setOf("definition", "config", "history", "state")) { "Unknown hash domain" }
        require(version == 1 || (version == 2 && domain != "definition")) { "Unsupported hash domain version" }
        val bytes = ("puzzle:$domain:v$version\n" + encode(payload)).toByteArray(Charsets.UTF_8)
        return MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") {
            (it.toInt() and 255).toString(16).padStart(2, '0')
        }
    }

    private fun validateUnicode(value: String) {
        var index = 0
        while (index < value.length) {
            val character = value[index++]
            if (character.isHighSurrogate()) {
                require(index < value.length && value[index++].isLowSurrogate()) { "Unpaired Unicode surrogate" }
            } else {
                require(!character.isLowSurrogate()) { "Unpaired Unicode surrogate" }
            }
        }
    }

    private fun exactInteger(raw: String): BigInteger {
        val match = requireNotNull(Regex("(-?)(0|[1-9][0-9]*)(?:\\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?").matchEntire(raw))
        val fraction = match.groupValues[3]
        var digits = (match.groupValues[2] + fraction).trimStart('0')
        if (digits.isEmpty()) return BigInteger.ZERO
        val exponent = match.groupValues[4].ifEmpty { "0" }.toLong()
        require(exponent in -CoreNumbers.SAFE_INTEGER..CoreNumbers.SAFE_INTEGER) { "Invalid exponent" }
        val scale = exponent - fraction.length
        if (scale >= 0) {
            require(digits.length + scale <= 16) { "Unsafe integer" }
            digits += "0".repeat(scale.toInt())
        } else {
            require(digits.length - digits.trimEnd('0').length >= -scale) { "Non-integer number" }
            digits = digits.take((digits.length + scale).toInt())
        }
        val result = BigInteger(match.groupValues[1] + digits)
        require(result.abs() <= BigInteger.valueOf(CoreNumbers.SAFE_INTEGER)) { "Unsafe integer" }
        return result
    }

    /** Small recursive parser keeps duplicate property detection before constructing JsonObject. */
    private class Parser(
        private val text: String,
    ) {
        private var position = 0

        fun parse(): JsonElement {
            val result = value(0)
            space()
            require(position == text.length) { "Trailing JSON content" }
            return result
        }

        private fun space() {
            while (position < text.length && text[position] in " \t\r\n") position++
        }

        private fun string(): String {
            val start = position++
            while (position < text.length) {
                when (text[position++]) {
                    '\\' -> {
                        position++
                    }

                    '"' -> {
                        val result = Json.parseToJsonElement(text.substring(start, position)).jsonPrimitive
                        require(result.isString)
                        validateUnicode(result.content)
                        return result.content
                    }
                }
            }
            error("Unterminated JSON string")
        }

        private fun value(depth: Int): JsonElement {
            require(depth <= 64) { "JSON nesting limit" }
            space()
            return when (text.getOrNull(position)) {
                '"' -> JsonPrimitive(string())
                '{' -> objectValue(depth)
                '[' -> arrayValue(depth)
                else -> literal()
            }
        }

        private fun objectValue(depth: Int): JsonObject {
            position++
            space()
            val values = linkedMapOf<String, JsonElement>()
            if (text.getOrNull(position) == '}') {
                position++
                return JsonObject(values)
            }
            while (position < text.length) {
                require(text[position] == '"') { "Expected JSON key" }
                val key = string()
                require(key !in values) { "Duplicate JSON key" }
                space()
                require(text.getOrNull(position++) == ':') { "Expected colon" }
                values[key] = value(depth + 1)
                space()
                when (text.getOrNull(position++)) {
                    '}' -> return JsonObject(values)
                    ',' -> space()
                    else -> error("Expected object separator")
                }
            }
            error("Unterminated JSON object")
        }

        private fun arrayValue(depth: Int): JsonArray {
            position++
            space()
            val values = mutableListOf<JsonElement>()
            if (text.getOrNull(position) == ']') {
                position++
                return JsonArray(values)
            }
            while (position < text.length) {
                values += value(depth + 1)
                space()
                when (text.getOrNull(position++)) {
                    ']' -> return JsonArray(values)
                    ',' -> space()
                    else -> error("Expected array separator")
                }
            }
            error("Unterminated JSON array")
        }

        private fun literal(): JsonElement {
            for ((name, value) in listOf(
                "true" to JsonPrimitive(true),
                "false" to JsonPrimitive(false),
                "null" to JsonNull,
            )) {
                if (text.startsWith(name, position)) {
                    position += name.length
                    return value
                }
            }
            val match =
                requireNotNull(Regex("-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?(?:[eE][+-]?[0-9]+)?").find(text, position))
            require(match.range.first == position) { "Invalid JSON token" }
            position += match.value.length
            return JsonPrimitive(exactInteger(match.value).toLong())
        }
    }
}
