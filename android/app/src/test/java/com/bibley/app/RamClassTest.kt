package com.bibley.app

import org.junit.Assert.assertEquals
import org.junit.Test

/** Phone memory is shown and compared the way phones are sold, so a 12 GB phone never gets "has 11 GB; 11 GB+ recommended". */
class RamClassTest {
    @Test fun twelveGbPhone() = assertEquals(12, phoneRamClassGb(11_700_000_000L))   // reports 10.9 GiB
    @Test fun eightGbPhone() = assertEquals(8, phoneRamClassGb(7_600_000_000L))
    @Test fun sixteenGbPhone() = assertEquals(16, phoneRamClassGb(15_300_000_000L))
    @Test fun sixGbPhone() = assertEquals(6, phoneRamClassGb(5_600_000_000L))
    @Test fun exactClassStays() = assertEquals(8, phoneRamClassGb(8_000_000_000L))
    @Test fun tinyPhone() = assertEquals(2, phoneRamClassGb(1_900_000_000L))
}
