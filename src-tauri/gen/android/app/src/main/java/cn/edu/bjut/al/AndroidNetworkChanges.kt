package cn.edu.bjut.al

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Handler
import android.os.Looper
import android.os.SystemClock

internal data class ObservedLink(
    val handle: Long,
    val interfaceName: String,
    val addresses: List<String>,
    val routes: List<String>,
    val dns: List<String>,
    val validated: Boolean,
    val captive: Boolean,
)

internal data class ObservedNetwork(val default: ObservedLink?, val physical: ObservedLink?) {
    val waitingForAddress: Boolean
        get() = physical != null && physical.addresses.isEmpty()
}

internal class NetworkChangeDebounce {
    private var last: ObservedNetwork? = null
    private var foregroundLink: ObservedNetwork? = null
    private var burstStarted: Long? = null
    val pending: Boolean get() = burstStarted != null

    fun seed(snapshot: ObservedNetwork?) {
        if (last == null) last = snapshot
    }

    fun pauseForeground() {
        foregroundLink = last
    }

    // While paused, the service can consume changes without updating the UI.
    // Reconcile once against the last link actually seen by the Activity.
    fun resumeForeground() {
        foregroundLink?.let { last = it }
        foregroundLink = null
    }

    fun hasChanged(snapshot: ObservedNetwork?): Boolean = snapshot != null && snapshot != last

    fun signal(now: Long): Long {
        val start = burstStarted ?: now.also { burstStarted = it }
        return (minOf(start + 1500L, now + 500L) - now).coerceAtLeast(0L)
    }

    fun addressWait(snapshot: ObservedNetwork?, now: Long): Long =
        if (snapshot?.waitingForAddress == true) {
            minOf(500L, ((burstStarted ?: now) + 1500L - now).coerceAtLeast(0L))
        } else 0L

    fun commit(snapshot: ObservedNetwork?): Boolean {
        cancel()
        if (!hasChanged(snapshot)) return false
        last = snapshot
        return true
    }

    fun cancel() {
        burstStarted = null
    }
}

// The Activity and service exchange ownership on the main looper. Network callbacks
// only post signals; the coherent snapshot is read after Android delivers its updates.
internal object AndroidNetworkChanges {
    private val handler = Handler(Looper.getMainLooper())
    private val debounce = NetworkChangeDebounce()
    @Volatile private var foreground: (() -> Unit)? = null
    @Volatile private var background: (() -> Unit)? = null

    // Read by the Rust scheduler as well as by main-looper callbacks.
    val backgroundOwnsChecks: Boolean
        get() = background != null && foreground == null

    private var context: Context? = null
    private var manager: ConnectivityManager? = null
    private val callbacks = mutableListOf<ConnectivityManager.NetworkCallback>()
    private val settle = object : Runnable {
        override fun run() {
            if (!debounce.pending) return
            val snapshot = readSnapshot()
            val wait = debounce.addressWait(snapshot, SystemClock.elapsedRealtime())
            if (wait > 0) {
                handler.postDelayed(this, wait)
                return
            }
            if (debounce.commit(snapshot)) {
                (foreground ?: background)?.invoke()
            }
        }
    }
    private val poll = object : Runnable {
        override fun run() {
            pollForChanges()
            if (manager != null) handler.postDelayed(this, 15_000L)
        }
    }

    fun observeForeground(owner: Context, listener: (() -> Unit)?) {
        if (listener == null && foreground != null) debounce.pauseForeground()
        if (listener != null && foreground == null) debounce.resumeForeground()
        foreground = listener
        reconcile(owner)
        if (listener != null) pollForChanges()
    }

    fun observeBackground(owner: Context, listener: (() -> Unit)?) {
        background = listener
        reconcile(owner)
    }

    private fun reconcile(owner: Context) {
        if (foreground == null && background == null) {
            callbacks.forEach { callback -> runCatching { manager?.unregisterNetworkCallback(callback) } }
            callbacks.clear()
            manager = null
            context = null
            debounce.cancel()
            handler.removeCallbacks(settle)
            handler.removeCallbacks(poll)
            return
        }
        if (manager != null) return
        context = owner.applicationContext
        val connectivity = owner.getSystemService(ConnectivityManager::class.java) ?: return
        manager = connectivity
        val initial = readSnapshot()
        debounce.seed(initial)
        if (debounce.hasChanged(initial)) signal()
        runCatching {
            val callback = callback()
            connectivity.registerDefaultNetworkCallback(callback)
            callbacks.add(callback)
        }
        runCatching {
            val callback = callback()
            val request = NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .addTransportType(NetworkCapabilities.TRANSPORT_ETHERNET).build()
            connectivity.registerNetworkCallback(request, callback)
            callbacks.add(callback)
        }
        handler.postDelayed(poll, 15_000L)
    }

    private fun callback() = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) { handler.post { signal() } }
        override fun onLost(network: Network) { handler.post { signal() } }
        override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
            handler.post { signal() }
        }
        override fun onLinkPropertiesChanged(network: Network, link: LinkProperties) {
            handler.post { signal() }
        }
    }

    fun pollForChanges() {
        if (!debounce.pending && debounce.hasChanged(readSnapshot())) signal()
    }

    private fun signal() {
        if (manager == null) return
        handler.removeCallbacks(settle)
        handler.postDelayed(settle, debounce.signal(SystemClock.elapsedRealtime()))
    }

    private fun readSnapshot(): ObservedNetwork? {
        val owner = context ?: return null
        val connectivity = manager ?: return null
        return runCatching { NetworkHelper.networkChangeSnapshot(owner, connectivity) }.getOrNull()
    }
}
