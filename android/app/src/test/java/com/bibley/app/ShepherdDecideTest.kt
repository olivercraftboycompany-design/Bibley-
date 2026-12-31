package com.bibley.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Device check: which method and model tier the Big model picks. */
class ShepherdDecideTest {
    private fun dev(ram: Double, freeRam: Double = ram / 2, storage: Double = 64.0, read: Double = 1.5, htp: Int = 0,
                    android: Int = 34, thermal: Int = 0, is64: Boolean = true) =
        Shepherd.Device("test", htp, true, ram, freeRam, storage, read, true, android, thermal, is64, 8, true)

    @Test fun flagshipSnapdragonUsesNpu() = assertEquals("npu", Shepherd.decide(dev(16.0, htp = 79)).method)
    @Test fun hotFlagshipFallsBackToStreaming() = assertEquals("stream", Shepherd.decide(dev(16.0, htp = 79, thermal = 3)).method.let { if (it == "stream-lite") "stream" else it })
    @Test fun goodPhoneStreamsBigModel() = assertEquals("bibley-big", Shepherd.decide(dev(8.0)).preset)
    @Test fun slowStorageGetsLitePack() = assertEquals("bibley-big-lite", Shepherd.decide(dev(8.0, read = 0.5)).preset)
    @Test fun oldPhoneGetsLiteWithSmallCache() {
        val p = Shepherd.decide(dev(4.0, freeRam = 1.5, read = 0.6))
        assertEquals("bibley-big-lite", p.preset)
        assert(p.cacheGb <= 1.5)
    }
    @Test fun lowStorageGetsCompact() = assertEquals("bibley-compact", Shepherd.decide(dev(6.0, storage = 5.0)).preset)
    @Test fun tooWeakSuggestsCloud() {
        val p = Shepherd.decide(dev(2.0))
        assertEquals("cloud", p.method); assertNull(p.preset)
    }
    @Test fun thirtyTwoBitSuggestsCloud() = assertEquals("cloud", Shepherd.decide(dev(4.0, is64 = false)).method)
}
