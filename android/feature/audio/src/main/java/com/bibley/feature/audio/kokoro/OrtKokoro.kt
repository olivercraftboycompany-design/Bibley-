package com.bibley.feature.audio.kokoro

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import java.io.File
import java.nio.FloatBuffer
import java.nio.LongBuffer

/**
 * Kokoro on ONNX Runtime (the same model file the web runs with onnxruntime-web). The Java API is the same on Android
 * and desktop, so this file works on every Bibley platform that has ONNX Runtime.
 */
class OrtKokoroRuntime(model: File) : KokoroRuntime {
    private val env = OrtEnvironment.getEnvironment()
    private val session: OrtSession = env.createSession(model.path, OrtSession.SessionOptions().apply {
        setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT)
        setIntraOpNumThreads(Runtime.getRuntime().availableProcessors().coerceIn(1, 4))
    })

    override fun run(ids: LongArray, style: FloatArray, speed: Float): FloatArray =
        OnnxTensor.createTensor(env, LongBuffer.wrap(ids), longArrayOf(1, ids.size.toLong())).use { input ->
            OnnxTensor.createTensor(env, FloatBuffer.wrap(style), longArrayOf(1, 256)).use { st ->
                OnnxTensor.createTensor(env, FloatBuffer.wrap(floatArrayOf(speed)), longArrayOf(1)).use { sp ->
                    session.run(mapOf("input_ids" to input, "style" to st, "speed" to sp)).use { r ->
                        val fb = (r.get(0) as OnnxTensor).floatBuffer
                        FloatArray(fb.remaining()).also { fb.get(it) }
                    }
                }
            }
        }

    override fun close() { runCatching { session.close() } }
}
