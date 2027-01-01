package com.bibley.feature.notebook.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * The web's passcode lock, byte for byte (bibley-study-notebook.js passVerifier / lockKey / sealBody / openBody), so a note
 * locked on the web opens here and the other way round:
 * - v2: PBKDF2-HMAC-SHA-256, 310,000 rounds, 16-byte random salt (base64) -> AES-GCM 256, 12-byte IV, the note id as
 *   associated data, plaintext `{"body": "..."}`. Stored as `lock: {v:2, kdf, iter, salt, iv, ct, links}`; `body` stays "".
 * - v1 (older): `lock: {hash, salt}` where hash = hex(PBKDF2-SHA-256(pin, utf8(salt), 220,000, 32 bytes)) and the body is
 *   still plain. Opening one upgrades it to v2, like the web.
 * JVM crypto only (javax.crypto, java.util.Base64): works on Android and on Compose Desktop; PBKDF2 is done by hand on
 * HmacSHA256 so the passcode is always UTF-8 on every platform (Android's PBKDF2 providers differ by API level).
 */
object NoteLock {
    const val ITER = 310_000
    const val LEGACY_ITER = 220_000
    private val rnd = SecureRandom()

    /** A derived AES key, kept only in memory while the note is open (the web's lockKeys map). */
    class Key internal constructor(internal val bytes: ByteArray, val salt: String)

    fun b64(b: ByteArray): String = Base64.getEncoder().encodeToString(b)
    fun unb64(s: String): ByteArray = Base64.getDecoder().decode(s)
    fun newSalt(): String = ByteArray(16).also { rnd.nextBytes(it) }.let(::b64)

    /** PBKDF2-HMAC-SHA-256 with a 32-byte output (one block). */
    fun pbkdf2(pin: String, salt: ByteArray, iter: Int): ByteArray {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(pin.toByteArray(Charsets.UTF_8), "HmacSHA256")) // passcodes are 4+ characters, never empty
        mac.update(salt)
        mac.update(byteArrayOf(0, 0, 0, 1))
        var u = mac.doFinal()
        val out = u.copyOf()
        for (i in 1 until iter) {
            u = mac.doFinal(u)
            for (j in out.indices) out[j] = (out[j].toInt() xor u[j].toInt()).toByte()
        }
        return out
    }

    /** The web's lockKey(pin, salt): the AES key from a passcode and a base64 salt. */
    fun key(pin: String, salt: String): Key = Key(pbkdf2(pin, unb64(salt), ITER), salt)

    /** The web's passVerifier (v1 locks). */
    fun legacyHash(pin: String, salt: String): String = pbkdf2(pin, salt.toByteArray(Charsets.UTF_8), LEGACY_ITER).joinToString("") { "%02x".format(it) }

    /** The web's sealBody(): the lock object for [body]. [links] are the ids of notes it links to (no words). */
    fun seal(key: Key, body: String, id: String, links: Collection<String>): JsonObject {
        val iv = ByteArray(12).also { rnd.nextBytes(it) }
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key.bytes, "AES"), GCMParameterSpec(128, iv))
        c.updateAAD(id.toByteArray(Charsets.UTF_8))
        val plain = JsonObject(mapOf("body" to JsonPrimitive(body))).enc()
        val ct = c.doFinal(plain.toByteArray(Charsets.UTF_8))
        return JsonObject(linkedMapOf(
            "v" to JsonPrimitive(2), "kdf" to JsonPrimitive("PBKDF2-SHA256"), "iter" to JsonPrimitive(ITER), "salt" to JsonPrimitive(key.salt),
            "iv" to JsonPrimitive(b64(iv)), "ct" to JsonPrimitive(b64(ct)), "links" to JsonArray(links.map { JsonPrimitive(it) }),
        ))
    }

    /** The web's openBody(); throws when the passcode (key) is wrong. */
    fun open(key: Key, lock: JsonObject, id: String): String {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, SecretKeySpec(key.bytes, "AES"), GCMParameterSpec(128, unb64(lock.str("iv") ?: error("no iv"))))
        c.updateAAD(id.toByteArray(Charsets.UTF_8))
        val pt = String(c.doFinal(unb64(lock.str("ct") ?: error("no ct"))), Charsets.UTF_8)
        return obj(pt).str("body") ?: ""
    }

    sealed interface Unlocked {
        val key: Key
        val body: String
        /** A v2 lock opened with the right passcode. */
        data class Opened(override val key: Key, override val body: String) : Unlocked
        /** A v1 lock: passcode right, the note must be sealed as v2 now (the web's r.upgrade). */
        data class Upgrade(override val key: Key, override val body: String) : Unlocked
    }

    /** The web's passcodeBox check: null when the passcode is wrong. Slow (PBKDF2): call off the main thread. */
    fun unlock(pin: String, lock: JsonObject, id: String, plainBody: String): Unlocked? {
        if (lock.int("v") == 2) {
            val salt = lock.str("salt") ?: return null
            val k = key(pin, salt)
            return runCatching { Unlocked.Opened(k, open(k, lock, id)) }.getOrNull()
        }
        val salt = lock.str("salt") ?: return null
        if (legacyHash(pin, salt) != lock.str("hash")) return null
        return Unlocked.Upgrade(key(pin, newSalt()), plainBody)
    }

    /** The web's linkIds(body): ids of the notes a body links to. */
    fun linkIds(body: String, s: NotebookState?, purged: Set<String> = emptySet()): List<String> {
        val out = LinkedHashSet<String>()
        for (m in NoteLinks.RX.findAll(body)) {
            val label = m.groups[2]?.value
            val r = if (s != null) NoteLinks.resolve(s, purged, m.groupValues[1], label) else null
            val id = r?.id ?: if (label != null) m.groupValues[1].trim() else null
            if (id != null) out += id
        }
        return out.toList().take(200)
    }
}
