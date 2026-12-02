package com.puzzle.protocol

import kotlinx.serialization.Serializable

/** Bootstrap process health only; infrastructure readiness is introduced in M5. */
@Serializable
data class HealthResponse(
    val status: String = "UP",
    val service: String = "puzzle-api",
    val scope: String = "bootstrap",
)
