package cn.edu.bjut.al

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NetworkChangeDebounceTest {
    private fun snapshot(handle: Long, address: String? = "2001:db8::1/64"): ObservedNetwork {
        val link = ObservedLink(handle, "wlan0", listOfNotNull(address), emptyList(), emptyList(), true, false)
        return ObservedNetwork(link, link)
    }

    @Test
    fun callbacksCoalesceAndStableNetworksAreNotDispatchedAgain() {
        val debounce = NetworkChangeDebounce()
        debounce.seed(snapshot(1))
        assertEquals(500L, debounce.signal(0))
        assertEquals(500L, debounce.signal(800))
        assertEquals(100L, debounce.signal(1400))
        assertFalse(debounce.commit(snapshot(1)))
        assertFalse(debounce.pending)

        assertEquals(500L, debounce.signal(1600))
        assertTrue(debounce.commit(snapshot(2)))
        assertFalse(debounce.commit(snapshot(2)))
    }

    @Test
    fun returningFromDozeOnlySignalsAChangeStillPresentOnResume() {
        val debounce = NetworkChangeDebounce()
        debounce.seed(snapshot(1))
        repeat(100) {
            debounce.pauseForeground()
            debounce.resumeForeground()
            assertFalse(debounce.hasChanged(snapshot(1)))
        }
        debounce.pauseForeground()
        assertTrue(debounce.commit(snapshot(2)))
        assertTrue(debounce.commit(snapshot(1)))
        debounce.resumeForeground()
        assertFalse(debounce.hasChanged(snapshot(1)))
        debounce.pauseForeground()
        assertTrue(debounce.commit(snapshot(2)))
        debounce.resumeForeground()
        assertTrue(debounce.commit(snapshot(2)))
        assertFalse(debounce.commit(snapshot(2)))
    }

    @Test
    fun ipv6OnlyIsReadyAndMissingAddressesHaveABoundedWait() {
        val debounce = NetworkChangeDebounce()
        debounce.seed(snapshot(1))
        debounce.signal(0)
        assertEquals(500L, debounce.addressWait(snapshot(2, null), 500))
        assertEquals(0L, debounce.addressWait(snapshot(2), 700))
        assertEquals(0L, debounce.addressWait(snapshot(2, null), 1500))
        assertTrue(debounce.commit(snapshot(2)))
    }
}
