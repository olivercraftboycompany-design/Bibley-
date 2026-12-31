package com.bibley.app

import android.graphics.Color
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/** Phone AI model manager (deep link bibley://native-ai, or BibleyNativeLLM.openManager()). */
class NativeAiActivity : ComponentActivity() {
    private val palette by lazy { AppThemeTokens.current(this) }
    private lateinit var list: LinearLayout
    private lateinit var head: TextView
    private lateinit var big: LinearLayout
    private var showChoices = false
    private var checking = false
    private lateinit var answer: TextView
    private var renderJob: Job? = null

    private val listener: (JSONObject) -> Unit = { o ->
        val mine = o.optString("requestId") == TEST_ID
        when (o.optString("type")) {
            "token" -> if (mine) answer.append(o.optString("text"))
            "done" -> if (mine) answer.append("\n\n(%.1f tokens/s on %s)".format(o.optDouble("tokensPerSec"), o.optString("backend")))
            "error" -> if (mine) answer.append("\n\nError: " + o.optString("message"))
            else -> scheduleRender()
        }
    }

    private fun dp(v: Int) = AppThemeTokens.dpInt(this, v)

    private fun text(s: CharSequence, sizeSp: Float = 14f, color: Int = palette.textSecondary, heading: Boolean = false) = TextView(this).apply {
        text = s
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
        setTextColor(color)
        typeface = if (heading) AppThemeTokens.serifTypeface(bold = true) else AppThemeTokens.sansTypeface()
        setPadding(0, dp(4), 0, dp(4))
    }

    private fun button(label: String, primary: Boolean = true, onClick: () -> Unit) = Button(this, null, android.R.attr.borderlessButtonStyle).apply {
        text = label
        isAllCaps = false
        setTextColor(if (primary) palette.onAccent else palette.textPrimary)
        background = if (primary) AppThemeTokens.buttonDrawable(this@NativeAiActivity, palette.accent)
            else AppThemeTokens.buttonDrawable(this@NativeAiActivity, palette.surface, palette.border)
        setPadding(dp(16), 0, dp(16), 0)
        setOnClickListener { onClick() }
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(40)).apply { marginEnd = dp(8); topMargin = dp(6) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        val bars = if (palette.isDarkBars) SystemBarStyle.dark(Color.TRANSPARENT) else SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        enableEdgeToEdge(bars, bars)
        super.onCreate(savedInstanceState)
        NativeLLM.init(this)

        val column = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        column.addView(text("Phone AI", 24f, palette.accent, heading = true))
        head = text("Checking this phone\u2026").also(column::addView)
        big = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(10), 0, dp(6)) }.also(column::addView)
        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }.also(column::addView)
        column.addView(text("Try it", 18f, palette.accent, heading = true))
        answer = text("", 15f, palette.textPrimary).also(column::addView)
        column.addView(LinearLayout(this).apply {
            addView(button("Ask: What is grace?") {
                answer.text = ""
                NativeLLM.generate(TEST_ID, TEST_PROMPT, "{\"maxTokens\":200}")
            })
            addView(button("Stop", primary = false) { NativeLLM.stop() })
        })
        column.addView(text("About & licences", 18f, palette.accent, heading = true).apply { setPadding(0, dp(24), 0, dp(4)) })
        column.addView(text(ABOUT + "\n\n" + Shepherd.ABOUT, 12f))

        val scroll = ScrollView(this).apply {
            setBackgroundColor(palette.background)
            clipToPadding = false
            addView(column)
        }
        ViewCompat.setOnApplyWindowInsetsListener(scroll) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(b.left + dp(20), b.top + dp(20), b.right + dp(20), b.bottom + dp(28))
            insets
        }
        setContentView(scroll)
        NativeLLM.listeners.add(listener)
        scheduleRender(0)
    }

    override fun onDestroy() {
        NativeLLM.listeners.remove(listener)
        super.onDestroy()
    }

    /** Download progress arrives several times a second; redraw at most every 300 ms, reading status off the main thread. */
    private fun scheduleRender(wait: Long = 300) {
        if (renderJob?.isActive == true) return
        renderJob = lifecycleScope.launch {
            delay(wait)
            val (status, models) = withContext(Dispatchers.IO) {
                NativeLLM.ensureLibs()
                NativeLLM.status() to NativeLLM.listModels()
            }
            render(status, models)
        }
    }

    private fun render(s: JSONObject, models: JSONArray) {
        head.text = buildString {
            append(if (s.optBoolean("available")) "Engine ready (${s.optString("devices")})." else "Engine: ${s.optString("error").ifBlank { "starting\u2026" }}")
            append("\nPhone: %.1f GB RAM, %s, NPU %s. Free storage %.1f GB.".format(s.optDouble("ramGb"),
                s.optString("soc").ifBlank { "unknown chip" },
                if (s.optInt("htpArch") >= 73) "Hexagon v${s.optInt("htpArch")}" else "not supported",
                s.optLong("freeBytes") / 1e9))
            append("\nModels download once and stay on this phone. Everything runs offline.")
        }
        renderBig()
        list.removeAllViews()
        for (i in 0 until models.length()) {
            val m = models.getJSONObject(i)
            if (!m.optBoolean("hidden")) list.addView(modelCard(m))
        }
    }

    /** "Big model" section: opt-in toggle, device check result, re-run and override. */
    private fun renderBig() {
        big.removeAllViews()
        big.addView(text("Big model", 18f, palette.accent, heading = true))
        if (!Shepherd.enabled(this)) {
            big.addView(text("Run a much larger study model right on this phone. Bibley checks your phone first and picks the best way to run it. Off unless you turn it on."))
            big.addView(button("Turn on Big model") { Shepherd.setEnabled(this, true); runCheck() })
            return
        }
        val check = Shepherd.lastCheck(this)
        if (check == null || checking) {
            big.addView(text("Checking this phone\u2026 (memory, storage speed, chip)"))
            if (check == null && !checking) runCheck()
            return
        }
        val picked = Shepherd.pickedPreset(this)
        val overridden = Prefs.of(this).getString(Shepherd.KEY_PICK, "").orEmpty().isNotBlank()
        big.addView(text(check.optString("title") + if (overridden) " (your choice)" else "", 16f, palette.textPrimary, heading = true))
        big.addView(text(check.optString("detail")))
        big.addView(text("%s \u00b7 AI chip: %s \u00b7 graphics: %s\n%.1f GB memory (%.1f GB free) \u00b7 %.1f GB storage free \u00b7 storage reads %.2f GB/s%s\nAndroid API %d \u00b7 %s".format(
            check.optString("soc").ifBlank { "Unknown chip" }, check.optString("npu"), if (check.optBoolean("vulkan")) "Vulkan" else "basic",
            check.optDouble("ramGb"), check.optDouble("freeRamGb"), check.optDouble("freeStorageGb"), check.optDouble("readGbps"),
            if (check.optBoolean("readMeasured")) "" else " (estimate)", check.optInt("android"),
            when (check.optInt("thermal")) { 0, 1 -> "cool"; 2 -> "warm"; else -> "hot right now" }), 12f))
        if (picked.isBlank()) {
            big.addView(text("Tip: Bibley Cloud works on every phone. Choose it in the Study Assistant's settings.", 13f, palette.textPrimary))
        } else {
            val name = NativeLLM.preset(picked)?.name ?: picked
            big.addView(text("Model for this phone: $name. Download it below.", 13f, palette.textPrimary))
        }
        big.addView(LinearLayout(this).apply {
            addView(button("Re-run check", primary = false) { runCheck() })
            addView(button(if (showChoices) "Hide choices" else "Choose another", primary = false) { showChoices = !showChoices; renderBig() })
            addView(button("Turn off", primary = false) { Shepherd.setEnabled(this@NativeAiActivity, false); NativeLLM.unload(); scheduleRender(0) })
        })
        if (showChoices) {
            val options = listOf("bibley-big", "bibley-big-lite", "bibley-compact") +
                (if (NativeLLM.htpArch >= 73) listOf("qwen35-35b-npu") else emptyList())
            big.addView(text("Pick the model Big model should use:", 13f))
            val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            options.forEach { id ->
                val label = (NativeLLM.preset(id)?.name ?: id).let { if (id == "qwen35-35b-npu") "AI-chip model" else it }
                col.addView(button(label + if (id == picked) "  \u2713" else "", primary = id == picked) {
                    Shepherd.setOverride(this, id); showChoices = false; scheduleRender(0)
                })
            }
            col.addView(button("Use the automatic pick", primary = false) { Shepherd.setOverride(this, null); showChoices = false; scheduleRender(0) })
            big.addView(col)
        }
    }

    private fun runCheck() {
        if (checking) return
        checking = true
        renderBig()
        lifecycleScope.launch {
            withContext(Dispatchers.IO) { Shepherd.runCheck(this@NativeAiActivity) }
            checking = false
            scheduleRender(0)
        }
    }

    private fun modelCard(m: JSONObject) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(0, dp(14), 0, dp(6))
        val id = m.getString("id")
        val name = m.getString("name")
        val state = m.getString("state")
        val size = m.getLong("sizeBytes") / 1e9
        val got = m.getLong("downloadedBytes") / 1e9
        addView(text(name + if (m.optBoolean("recommended")) "  \u2605 Recommended" else "", 16f, palette.textPrimary, heading = true))
        addView(text(m.getString("description") + "\n" + m.getString("speedNote")))
        val line = when (state) {
            "downloading" -> "Downloading %.2f / %.2f GB \u00b7 %.1f MB/s".format(got, size, m.optLong("speedBps") / 1e6)
            "verifying" -> "Checking the files\u2026"
            "paused" -> "Paused at %.2f / %.2f GB".format(got, size)
            "error" -> "Stopped: " + m.optString("error")
            "installed" -> "Downloaded (%.2f GB)".format(size)
            "loaded" -> "In use"
            else -> "%.2f GB download".format(size)
        }
        val warning = m.optString("warning").let { if (it.isBlank()) "" else "\n\u26a0 $it" }
        addView(text(line + warning, 13f))
        addView(LinearLayout(this@NativeAiActivity).apply {
            gravity = Gravity.START
            when (state) {
                "downloading", "verifying", "queued" -> {
                    addView(button("Pause") { NativeLLM.pause(id) })
                    addView(button("Cancel", primary = false) { NativeLLM.cancel(id) })
                }
                "installed", "loaded" -> addView(button("Delete", primary = false) {
                    BibleyDialog.confirm(this@NativeAiActivity, "Delete $name from this phone? You can download it again later.", yes = "Delete") {
                        lifecycleScope.launch(Dispatchers.IO) { NativeLLM.delete(id) }
                    }
                })
                else -> {
                    val resumable = state == "paused" || state == "error"
                    addView(button(if (resumable) "Resume" else "Download") { startDownload(id) })
                    if (resumable) addView(button("Delete", primary = false) { lifecycleScope.launch(Dispatchers.IO) { NativeLLM.delete(id) } })
                }
            }
        })
    }

    private fun startDownload(id: String, allowCellular: Boolean = false) {
        lifecycleScope.launch {
            val result = withContext(Dispatchers.IO) { NativeLLM.download(id, allowCellular) }
            when {
                result == "wifi_required" -> BibleyDialog.confirm(this@NativeAiActivity,
                    "You're not on Wi-Fi. This is a very large download and may use your mobile data. Download anyway?",
                    yes = "Download") { startDownload(id, allowCellular = true) }
                result.isNotEmpty() -> BibleyDialog.alert(this@NativeAiActivity, result)
            }
            scheduleRender(0)
        }
    }

    companion object {
        private const val TEST_ID = "manager-test"
        private const val TEST_PROMPT = """[{"role":"system","content":"You are a kind Bible study assistant. Answer briefly."},{"role":"user","content":"What does grace mean in the New Testament?"}]"""
        const val ABOUT = "Phone AI uses the MobiInfer engine \u2014 MobiInfer \u00a9 2026 Erhu Feng, licensed under the Apache License 2.0 " +
            "with additional terms for commercial use. Bibley is free (no ads, no paid features) and uses MobiInfer non-commercially. " +
            "Prebuilt native libraries from MobiInfer-Android v0.5.14 (github.com/IPADS-SAI/Mobiinfer-Android); Bibley's JNI layer is new code (\"Modified for Bibley, 2026\"). " +
            "MobiInfer is built on llama.cpp and ggml \u00a9 the ggml authors, MIT License. Models: Qwen3.5-35B-A3B and Qwen3-VL-4B by the Qwen team (Apache-2.0), " +
            "downloaded from ModelScope. Full licence texts: assets/licenses in the app and THIRD-PARTY-NOTICES.md in the Bibley repository."
    }
}
