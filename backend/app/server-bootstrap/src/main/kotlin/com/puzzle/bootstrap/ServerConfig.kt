package com.puzzle.bootstrap

data class ServerConfig(
    val host: String,
    val port: Int,
) {
    companion object {
        fun fromEnvironment(environment: Map<String, String>): ServerConfig {
            val rawPort = environment["PORT"]
            val port =
                if (rawPort == null) {
                    8080
                } else {
                    requireNotNull(rawPort.toIntOrNull()) { "PORT must be an integer" }
                }
            require(port in 1..65535) { "PORT must be between 1 and 65535" }
            val host = environment["HOST"] ?: "127.0.0.1"
            require(host.isNotBlank()) { "HOST must not be blank" }
            return ServerConfig(host, port)
        }
    }
}
