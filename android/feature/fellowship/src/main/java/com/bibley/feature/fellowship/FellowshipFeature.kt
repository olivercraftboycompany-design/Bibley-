package com.bibley.feature.fellowship

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleStartEffect
import com.bibley.core.data.BibleyData
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.nav.CallGuard
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/**
 * Native Fellowship: chats, servers, channels and live messages; message actions; friends; shared notes (live);
 * Discover; new chats and servers; invites; server settings, roles and members; account setup; and voice / video calls
 * over the web's signalling with WebRTC. Since round 3 the Bibley account's own settings (password, devices, Cloud Sync)
 * open feature:account's native Account & Cloud Sync screen, the profile picture picker is native, and the call notebook
 * opens in the native Study Notebook (Routes.NOTEBOOK + shared=<id>).
 */
/** Routes Fellowship opens in other modules, without depending on them. */
object FellowshipRoutes {
    /** feature:account's Account & Cloud Sync (password, signing out other devices, Cloud Sync): AccountFeature.ACCOUNT. */
    val ACCOUNT = Routes.web("account")
    /** feature:notebook's Study Notebook; [ARG_SHARED] opens a Fellowship shared note (NotebookRoutes.ARG_SHARED). */
    val NOTEBOOK = Routes.NOTEBOOK
    const val ARG_SHARED = "shared"
}

object FellowshipFeature : Feature {
    override val screens: List<NativeScreen> = listOf(
        NativeScreen(Routes.FELLOWSHIP) { nav, _ -> FellowshipRoute(nav) },
    )

    /**
     * The Fellowship tab's red count, as the web dock shows it. It reads the web's own cache (which the web's
     * background poll keeps fresh on every screen) plus the @mention counts native Fellowship last heard, so it costs
     * no extra requests.
     */
    override fun tabBadges(context: Context): Flow<Map<String, Int>> {
        val data = BibleyData.get(context)
        return combine(data.kv.observe(FsKeys.CACHE), data.kv.observe(WebKeys.ACCOUNT), FellowshipHolder.mentions) { cache, acct, m ->
            mapOf(Routes.FELLOWSHIP to tabBadge(cache, acct, m))
        }.distinctUntilChanged()
    }
}

/*
 * The Android seam of this feature (Kotlin Multiplatform rule): Context, BibleyData, the system back button, the
 * lifecycle, runtime permissions, the clipboard / share sheet, the ring, the call's foreground service and WebRTC
 * (WebRtcMedia.kt) live here. Everything else (FsApi, FsStore, the controllers, the screens, LiveRooms, LiveDoc) has
 * no android.* imports; the live socket and HTTP are OkHttp, which run on desktop JVM too.
 */

/** One controller for the app's life, so the open chat and a running call survive a trip to a web screen. */
internal object FellowshipHolder {
    @Volatile private var instance: FellowshipController? = null
    /** The Worker's @mention counts as native Fellowship last heard them (for the tab badge). */
    val mentions = MutableStateFlow<Mentions?>(null)
    fun get(context: Context): FellowshipController = instance ?: synchronized(this) {
        instance ?: run {
            val data = BibleyData.get(context)
            FellowshipController(CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate), FsApi(FsHttp(), data.kv), data.kv, OkHttpLiveRooms(),
                mentionsFlow = mentions, media = WebRtcMedia(context))
        }.also {
            instance = it
            // Calling Bibley hangs up a Fellowship call (bibley-call.js: only one that is running, not one still ringing).
            CallGuard.endFellowshipCall = { if (it.calls.active) it.calls.end() }
        }
    }
}

/** Clipboard, share sheet, haptics, permissions, the ring and the call's keep-alive, for the shared code. */
internal class AndroidFsPlatform(private val ctx: Context, private val nav: Navigator, private val ask: suspend (String) -> Boolean) : FsPlatform {
    private val app = ctx.applicationContext

    override fun copy(text: String): Boolean = runCatching {
        (app.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Bibley", text)); true
    }.getOrDefault(false)

    override fun share(title: String, text: String, url: String): Boolean = runCatching {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, "$text $url")
        ctx.startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
    }.getOrDefault(false)

    override fun openUrl(url: String) { runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }

    override fun vibrate(ms: Long) { Ring.buzz(app, longArrayOf(0, ms)) }

    override suspend fun permission(kind: String): Boolean {
        val p = if (kind == "camera") Manifest.permission.CAMERA else Manifest.permission.RECORD_AUDIO
        if (app.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) return true
        return ask(p)
    }

    override fun runWeb(script: String) = nav.runWeb(script)
    override fun openWeb(script: String) = nav.openWeb(script)
    override fun open(route: String, args: Map<String, String>) = nav.open(route, args)
    override fun ring(on: Boolean, sound: Boolean) { if (on) Ring.start(app, sound) else Ring.stop(app) }

    override fun callOngoing(on: Boolean, title: String) {
        if (!on) { runCatching { app.stopService(Intent(app, CallService::class.java)) }; return }
        if (app.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return
        val i = Intent(app, CallService::class.java).putExtra("title", title)
        runCatching { if (Build.VERSION.SDK_INT >= 26) app.startForegroundService(i) else app.startService(i) }
    }
}

/** The web's ringStart: E5 G#5 B5, twice, soft sine chime (when Ringtone is on) and a buzz, every 3.2 s. */
internal object Ring {
    private val h = Handler(Looper.getMainLooper())
    private var on = false
    private var track: AudioTrack? = null
    private var beat: Runnable? = null

    fun start(ctx: Context, sound: Boolean) {
        if (on) return
        on = true
        val pcm = if (sound) chime() else null
        val r = object : Runnable {
            override fun run() {
                if (!on) return
                if (pcm != null) play(pcm)
                buzz(ctx, longArrayOf(0, 250, 120, 250))
                h.postDelayed(this, 3200)
            }
        }
        beat = r; r.run()
    }

    fun stop(ctx: Context) {
        if (!on) return
        on = false
        beat?.let(h::removeCallbacks); beat = null
        runCatching { track?.stop(); track?.release() }; track = null
        runCatching { vibrator(ctx)?.cancel() }
    }

    private fun chime(): ShortArray {
        val rate = 22050; val len = (rate * 2.0).toInt(); val out = FloatArray(len)
        listOf(659.25 to 0.0, 830.61 to 0.18, 987.77 to 0.36, 659.25 to 0.9, 830.61 to 1.08, 987.77 to 1.26).forEach { (f, at) ->
            val s0 = ((at + 0.03) * rate).toInt()
            for (i in 0 until (0.75 * rate).toInt()) {
                val t = i.toDouble() / rate; val k = s0 + i; if (k >= len) break
                val env = if (t < 0.02) 0.11 * t / 0.02 else 0.11 * exp(-(t - 0.02) * 9.0)
                out[k] += (sin(2 * PI * f * t) * env).toFloat()
            }
        }
        return ShortArray(len) { (out[it].coerceIn(-1f, 1f) * 32767).toInt().toShort() }
    }

    private fun play(pcm: ShortArray) {
        runCatching { track?.release() }
        track = runCatching {
            AudioTrack.Builder()
                .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(22050).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(pcm.size * 2).build()
                .also { it.write(pcm, 0, pcm.size); it.play() }
        }.getOrNull()
    }

    @Suppress("DEPRECATION")
    private fun vibrator(ctx: Context): Vibrator? = ctx.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator

    @Suppress("DEPRECATION")
    fun buzz(ctx: Context, pattern: LongArray) {
        val v = vibrator(ctx) ?: return
        runCatching { if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(pattern, -1)) else v.vibrate(pattern, -1) }
    }
}

/** Keeps a running call's microphone (and camera) alive with the screen off or Bibley in the background. */
class CallService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val title = intent?.getStringExtra("title").orEmpty().ifEmpty { "Call" }
        val nm = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null)
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Calls", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        val icon = resources.getIdentifier("ic_notify", "drawable", packageName).takeIf { it != 0 } ?: android.R.drawable.stat_sys_phone_call
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else Notification.Builder(this)
        b.setSmallIcon(icon).setColor(0xFFC9A867.toInt()).setOngoing(true).setContentTitle("On a Bibley call").setContentText(title).setCategory(Notification.CATEGORY_CALL)
        packageManager.getLaunchIntentForPackage(packageName)?.let { li ->
            b.setContentIntent(PendingIntent.getActivity(this, 0, li, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        }
        val n = b.build()
        runCatching { if (Build.VERSION.SDK_INT >= 30) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(NID, n) }
            .onFailure { stopSelf() }
        return START_NOT_STICKY
    }

    companion object {
        private const val CHANNEL = "bibley_calls"
        private const val NID = 4127
    }
}

/** Gives the controller its Android platform, with a permission launcher that lives as long as this composition. */
@Composable
private fun AttachPlatform(c: FellowshipController, nav: Navigator) {
    val ctx = LocalContext.current
    val pending = remember { arrayOfNulls<CompletableDeferred<Boolean>>(1) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> pending[0]?.complete(ok); pending[0] = null }
    DisposableEffect(c) {
        c.platform = AndroidFsPlatform(ctx, nav) { perm ->
            val d = CompletableDeferred<Boolean>()
            pending[0]?.complete(false); pending[0] = d
            runCatching { launcher.launch(perm) }.onFailure { d.complete(false) }
            d.await()
        }
        onDispose { }
    }
}

/**
 * Calls on the other native screens: the shell draws this over them, so a friend's call rings there with the same
 * card as on the Fellowship tab, and a running call keeps its pill.
 */
@Composable
fun FellowshipCallOverlay(nav: Navigator) {
    val ctx = LocalContext.current
    val c = remember { FellowshipHolder.get(ctx) }
    AttachPlatform(c, nav)
    LifecycleStartEffect(c) {
        c.watch()
        onStopOrDispose { c.unwatch() }
    }
    // Answering or tapping the pill asks for the call room, which lives on the Fellowship tab.
    LaunchedEffect(c) {
        c.calls.minimize()
        snapshotFlow { c.ui.page }.collect { if (it == Page.Call) nav.open(Routes.FELLOWSHIP) }
    }
    CallOverlayContent(c)
}

@Composable
fun FellowshipRoute(nav: Navigator) {
    val ctx = LocalContext.current
    val c = remember { FellowshipHolder.get(ctx) }
    val data = remember { BibleyData.get(ctx) }
    val scope = rememberCoroutineScope()
    AttachPlatform(c, nav)
    DisposableEffect(c) {
        scope.launch { c.social.loadPrefs() }
        onDispose { }
    }
    BackHandler(enabled = c.ui.sheet != null || c.ui.dialog != null || c.ui.page != null || c.room != null) {
        when {
            c.ui.dialog != null -> c.ui.dialog = null
            c.ui.sheet != null -> c.ui.sheet = null
            c.ui.page is Page.Note -> { c.social.closeNote(); c.ui.pop() }
            c.ui.page == Page.Call -> c.calls.minimize()
            c.ui.page != null -> c.ui.pop()
            c.compose != null -> c.cancelCompose()
            else -> c.closeRoom()
        }
    }
    LifecycleStartEffect(c) {
        c.resume()
        onStopOrDispose { c.pause() }
    }
    FellowshipScreen(c, nav, onOpenPassage = { v ->
        val b = v.b ?: return@FellowshipScreen
        scope.launch {
            val version = v.version?.lowercase()?.takeIf { it.isNotBlank() } ?: data.position.get()?.version ?: data.position.versionA() ?: "kjv"
            data.position.save(b, v.c ?: 1, version, v.v, System.currentTimeMillis())
            nav.open(Routes.READER)
        }
    })
}
