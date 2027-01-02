package com.bibley.feature.account

import org.junit.Assert.assertEquals
import org.junit.Test

class AccountKeyTest {
    private fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }

    @Test fun pbkdf2MatchesRfc7914Vector() {
        assertEquals("55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc49ca9cccf179b645991664b39d77ef317c71b845b1e30bd509112041d3a19783",
            hex(AccountKey.pbkdf2Sha256("passwd".toByteArray(), "salt".toByteArray(), 1, 64)))
    }

    /** Same bytes as the web's crypto.subtle PBKDF2 (and the Worker's clientKeyFor); expected values from Python hashlib. */
    @Test fun keyMatchesTheWeb() {
        assertEquals("LX+28+rUmW8CHqKh8DFYbXXX1dDZeevVh5Jtz2MGUJM=", AccountKey.derive("  Oliver_Reads ", "secret123"))
        assertEquals("xjjdv2/4bkn31srlawncZFlci+kEd2ap/XanQSw07UA=", AccountKey.derive("A", "pässwörd"))
    }

    @Test fun base64LikeBtoa() {
        assertEquals(listOf("", "Zg==", "Zm8=", "Zm9v", "Zm9vYg=="), listOf("", "f", "fo", "foo", "foob").map { AccountKey.base64(it.toByteArray()) })
        // The Worker accepts only keys shaped like this (CKEY_RE).
        check(Regex("^[A-Za-z0-9+/]{43}=$").matches(AccountKey.derive("x_y", "123456")))
    }
}
