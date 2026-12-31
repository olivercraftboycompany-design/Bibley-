package com.bibley.feature.account

import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * The password key the web derives before signing in (bibley-server.js `key()`): PBKDF2-HMAC-SHA256 of the password,
 * salt "bibley-v2:" + lowercase username, 100,000 rounds, 32 bytes, base64. The password itself never leaves the device
 * unless the server asks for it once (code "upgrade_needed", accounts from before 10.2.1).
 *
 * Written on javax.crypto.Mac so it runs on every Android version (PBKDF2WithHmacSHA256 needs API 26).
 */
object AccountKey {
    const val ROUNDS = 100_000

    fun derive(username: String, password: String, rounds: Int = ROUNDS): String {
        val salt = ("bibley-v2:" + username.trim().lowercase()).toByteArray(Charsets.UTF_8)
        return base64(pbkdf2Sha256(password.toByteArray(Charsets.UTF_8), salt, rounds, 32))
    }

    private const val B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

    /** Standard base64 with padding, like the web's btoa (java.util.Base64 needs API 26). */
    fun base64(b: ByteArray): String = buildString {
        var i = 0
        while (i < b.size) {
            val n = (b[i].toInt() and 255 shl 16) or ((if (i + 1 < b.size) b[i + 1].toInt() and 255 else 0) shl 8) or (if (i + 2 < b.size) b[i + 2].toInt() and 255 else 0)
            append(B64[n ushr 18 and 63]); append(B64[n ushr 12 and 63])
            append(if (i + 1 < b.size) B64[n ushr 6 and 63] else '=')
            append(if (i + 2 < b.size) B64[n and 63] else '=')
            i += 3
        }
    }

    fun pbkdf2Sha256(password: ByteArray, salt: ByteArray, rounds: Int, length: Int): ByteArray {
        val mac = Mac.getInstance("HmacSHA256")
        // An empty key is legal for HMAC but SecretKeySpec refuses it; a one-zero-byte key gives the same HMAC.
        mac.init(SecretKeySpec(if (password.isEmpty()) ByteArray(1) else password, "HmacSHA256"))
        val out = ByteArray(length)
        var block = 1
        var pos = 0
        while (pos < length) {
            mac.update(salt)
            mac.update(byteArrayOf((block ushr 24).toByte(), (block ushr 16).toByte(), (block ushr 8).toByte(), block.toByte()))
            var u = mac.doFinal()
            val t = u.copyOf()
            repeat(rounds - 1) {
                u = mac.doFinal(u)
                for (i in t.indices) t[i] = (t[i].toInt() xor u[i].toInt()).toByte()
            }
            val n = minOf(t.size, length - pos)
            System.arraycopy(t, 0, out, pos, n)
            pos += n
            block++
        }
        return out
    }
}
