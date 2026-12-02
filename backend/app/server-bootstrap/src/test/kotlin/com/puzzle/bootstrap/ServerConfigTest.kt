package com.puzzle.bootstrap

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test

class ServerConfigTest {
    @Test
    fun `defaults bind locally and explicit configuration is respected`() {
        assertEquals(ServerConfig("127.0.0.1", 8080), ServerConfig.fromEnvironment(emptyMap()))
        assertEquals(
            ServerConfig("0.0.0.0", 9000),
            ServerConfig.fromEnvironment(mapOf("HOST" to "0.0.0.0", "PORT" to "9000")),
        )
    }

    @Test
    fun `invalid ports fail instead of silently binding elsewhere`() {
        listOf("", "abc", "0", "-1", "65536").forEach { port ->
            assertThrows(IllegalArgumentException::class.java) { ServerConfig.fromEnvironment(mapOf("PORT" to port)) }
        }
        assertThrows(IllegalArgumentException::class.java) { ServerConfig.fromEnvironment(mapOf("HOST" to " ")) }
    }
}
