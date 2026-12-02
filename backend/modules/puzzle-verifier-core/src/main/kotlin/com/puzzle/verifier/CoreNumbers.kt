package com.puzzle.verifier

import java.math.BigInteger

object CoreNumbers {
    const val COORDINATE_LIMIT = 16777216L
    const val SEQUENCE_LIMIT = 2147483647L
    const val SAFE_INTEGER = 9007199254740991L
    const val LONG_SIDE = 1048576L
    const val UNDO_LIMIT = 50

    fun roundRatio(
        numerator: BigInteger,
        denominator: BigInteger,
    ): BigInteger {
        require(denominator.signum() > 0) { "Denominator must be positive" }
        val result = (numerator.abs() * BigInteger.TWO + denominator) / (denominator * BigInteger.TWO)
        return if (numerator.signum() < 0) -result else result
    }
}

/** xoshiro128** 1.1, words and rotations are explicit 32-bit operations. */
@Suppress("MagicNumber") // Algorithm constants are fixed by the published PRNG reference.
class Xoshiro128(
    seed: String,
) {
    private val state: IntArray

    init {
        require(seed.matches(Regex("[0-9a-f]{32}")) && seed.any { it != '0' }) { "Invalid seed" }
        state = IntArray(4) { seed.substring(it * 8, it * 8 + 8).toLong(16).toInt() }
    }

    fun nextUint32(): Long {
        val result = Integer.rotateLeft(state[1] * 5, 7) * 9
        val temporary = state[1] shl 9
        state[2] = state[2] xor state[0]
        state[3] = state[3] xor state[1]
        state[1] = state[1] xor state[2]
        state[0] = state[0] xor state[3]
        state[2] = state[2] xor temporary
        state[3] = Integer.rotateLeft(state[3], 11)
        return result.toLong() and 0xffffffffL
    }

    fun nextInt(bound: Long): Long {
        require(bound in 1..0x100000000L) { "Invalid random bound" }
        val limit = 0x100000000L - 0x100000000L % bound
        while (true) {
            val value = nextUint32()
            if (value < limit) return value % bound
        }
    }

    fun stateHex(): String = state.joinToString("") { it.toUInt().toString(16).padStart(8, '0') }
}
