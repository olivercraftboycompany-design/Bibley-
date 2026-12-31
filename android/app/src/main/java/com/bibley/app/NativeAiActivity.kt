package com.bibley.app

import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.graphics.ColorUtils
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

/**
 * Phone AI model manager (deep link bibley://native-ai, or BibleyNativeLLM.openManager()).
 * 2026-12-31 (Oliver): styled like the web app (Fraunces / Source Serif, gold on the page's theme, cards, rounded
 * buttons); Bibley names and plain words only (model and engine credits are in Settings > About); one model list in
 * which the device check marks the recommended model; memory shown the way phones are sold (12 GB, not 10.9 GB).
 */
class NativeAiActivity : ComponentActivity() {
    private val palette by lazy { AppThemeTokens.current(this) }
    private val heading: Typeface by lazy { AppThemeTokens.headingTypeface(this) }
    private val body: Typeface by lazy { AppThemeTokens.bodyTypeface(this) }
    private val bodyBold: Typeface by lazy { AppThemeTokens.bodyTypeface(this, bold = true) }
    private lateinit var list: LinearLayout
    private lateinit var head: LinearLayout
    private lateinit var big: LinearLayout
    private var checking = false
    private lateinit var answer: TextView
    private var renderJob: Job? = null

    private val listener: (JSONObject) -> Unit = { o ->
        val mine = o.optString("requestId") == TEST_ID
        when (o.optString("type")) {
            "token" -> if (mine) answer.append(o.optString("text"))
            "done" -> if (mine) answer.append("\n\n(%.1f tokens a second on the phone's %s)".format(o.optDouble("tokensPerSec"), backendName(o.optString("backend"))))
            "error" -> if (mine) answer.append("\n\nIt stopped: " + o.optString("message"))
            else -> scheduleRender()
        }
    }

    private fun backendName(b: String) = when (b.lowercase()) { "npu" -> "AI chip"; "gpu" -> "graphics chip"; else -> "processor" }

    private fun dp(v: Int) = AppThemeTokens.dpInt(this, v)
    private fun dpf(v: Float) = v * resources.displayMetrics.density

    private fun text(s: CharSequence, sizeSp: Float = 15f, color: Int = palette.textSecondary, face: Typeface = body, lineExtra: Float = 3f) = TextView(this).apply {
        text = s
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
        setTextColor(color)
        typeface = face
        setLineSpacing(dpf(lineExtra), 1f)
        setPadding(0, dp(2), 0, dp(2))
    }

    private fun title(s: CharSequence, sizeSp: Float = 19f, color: Int = palette.textPrimary) = text(s, sizeSp, color, heading, 1f)

    /** Small uppercase gold section label, like the web's "GEMMA PRESETS". */
    private fun label(s: String) = text(s.uppercase(), 12.5f, palette.accent, heading, 0f).apply {
        letterSpacing = 0.14f
        setPadding(dp(4), dp(22), 0, dp(8))
    }

    private fun card() = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        background = AppThemeTokens.panelDrawable(this@NativeAiActivity, palette, 16f)
        setPadding(dp(18), dp(16), dp(18), dp(16))
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(12) }
    }

    /** Rounded pill chip (Recommended, On / Off, Ready). */
    private fun chip(s: String, filled: Boolean) = TextView(this).apply {
        text = s
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
        typeface = bodyBold
        setTextColor(if (filled) palette.onAccent else palette.accent)
        background = GradientDrawable().apply {
            cornerRadius = dpf(999f)
            if (filled) setColor(palette.accent) else { setColor(Color.TRANSPARENT); setStroke(dp(1), palette.accent) }
        }
        setPadding(dp(10), dp(3), dp(10), dp(4))
    }

    private fun row(vararg views: View, top: Int = 10) = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        views.forEach { addView(it) }
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(top) }
    }

    /** Buttons wrap onto a second line instead of running off the edge. */
    private fun buttons(vararg bs: Button) = FlowRow(this, dp(8)).apply {
        bs.forEach { addView(it) }
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(12) }
    }

    private fun button(label: String, primary: Boolean = true, onClick: () -> Unit) = Button(this, null, android.R.attr.borderlessButtonStyle).apply {
        text = label
        isAllCaps = false
        typeface = bodyBold
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        setTextColor(if (primary) palette.onAccent else palette.accent)
        background = if (primary) AppThemeTokens.buttonDrawable(this@NativeAiActivity, palette.accent, radiusDp = 999f)
            else AppThemeTokens.buttonDrawable(this@NativeAiActivity, ColorUtils.setAlphaComponent(palette.accent, 22), ColorUtils.setAlphaComponent(palette.accent, 140), radiusDp = 999f)
        minWidth = 0; minimumWidth = 0; minHeight = 0; minimumHeight = 0
        stateListAnimator = null
        setPadding(dp(20), 0, dp(20), 0)
        setOnClickListener { onClick() }
        layoutParams = ViewGroup.MarginLayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(44))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        val bars = if (palette.isDarkBars) SystemBarStyle.dark(Color.TRANSPARENT) else SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        enableEdgeToEdge(bars, bars)
        super.onCreate(savedInstanceState)
        NativeLLM.init(this)

        val column = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        column.addView(text("Phone AI", 32f, palette.accent, heading, 0f))
        column.addView(text("Bibley's AI, right on this phone. Models download once, then answer offline. Nothing you ask leaves the phone.", 15.5f).apply { setPadding(0, dp(4), 0, dp(16)) })
        head = card().also(column::addView)
        head.addView(text("Checking this phone\u2026"))
        big = card().also(column::addView)
        column.addView(label("Models"))
        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }.also(column::addView)

        column.addView(label("Try it"))
        val tryCard = card().also(column::addView)
        tryCard.addView(text("Ask the model you have downloaded a short question to see how it answers on this phone."))
        answer = text("", 16f, palette.textPrimary).also(tryCard::addView)
        tryCard.addView(buttons(
            button("Ask: What is grace?") {
                answer.text = ""
                NativeLLM.generate(TEST_ID, TEST_PROMPT, "{\"maxTokens\":200}")
            },
            button("Stop", primary = false) { NativeLLM.stop() },
        ))
        column.addView(text("Credits and licences for Phone AI are in Settings \u203a About.", 13f).apply {
            gravity = Gravity.CENTER; setPadding(0, dp(18), 0, 0)
        })

        val scroll = ScrollView(this).apply {
            setBackgroundColor(palette.background)
            clipToPadding = false
            addView(column)
        }
        ViewCompat.setOnApplyWindowInsetsListener(scroll) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(b.left + dp(20), b.top + dp(24), b.right + dp(20), b.bottom + dp(28))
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
        head.removeAllViews()
        val ready = s.optBoolean("available")
        head.addView(row(title("This phone", 18f).apply { layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f) },
            chip(if (ready) "Ready" else "Not ready", ready), top = 0))
        head.addView(text("%d GB memory \u00b7 %.1f GB free storage%s".format(s.optInt("ramClassGb"), s.optLong("freeBytes") / 1e9,
            if (s.optBoolean("npu")) " \u00b7 AI chip supported" else "")).apply { setPadding(0, dp(6), 0, 0) })
        if (!ready) head.addView(text(friendlyError(s.optString("error")), 14f, palette.textPrimary).apply { setPadding(0, dp(6), 0, 0) })
        renderBig()
        list.removeAllViews()
        for (i in 0 until models.length()) {
            val m = models.getJSONObject(i)
            if (!m.optBoolean("hidden")) list.addView(modelCard(m))
        }
    }

    private fun friendlyError(e: String) = when {
        e.isBlank() -> "Starting\u2026"
        e.contains("64-bit") -> "Phone AI needs a newer (64-bit) phone. Bibley Cloud works on every phone."
        else -> "Phone AI couldn't start on this phone. Bibley Cloud works on every phone."
    }

    /** "Big model" card: opt-in switch and the device check's result. Picking another model happens in the one list below. */
    private fun renderBig() {
        big.removeAllViews()
        val on = Shepherd.enabled(this)
        big.addView(row(title("Big model").apply { layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f) },
            chip(if (on) "On" else "Off", on), top = 0))
        if (!on) {
            big.addView(text("Run a much larger study model right on this phone. Bibley checks your phone first and recommends the best model for it. Off unless you turn it on.").apply { setPadding(0, dp(6), 0, 0) })
            big.addView(buttons(button("Turn on Big model") { Shepherd.setEnabled(this, true); runCheck() }))
            return
        }
        val check = Shepherd.lastCheck(this)
        if (check == null || checking) {
            big.addView(text("Checking this phone\u2026 (memory, storage speed, AI chip)").apply { setPadding(0, dp(6), 0, 0) })
            if (check == null && !checking) runCheck()
            return
        }
        val picked = Shepherd.pickedPreset(this)
        val overridden = Prefs.of(this).getString(Shepherd.KEY_PICK, "").orEmpty().isNotBlank()
        big.addView(text(check.optString("title"), 16.5f, palette.textPrimary, bodyBold).apply { setPadding(0, dp(8), 0, 0) })
        big.addView(text(check.optString("detail")))
        big.addView(text("%d GB memory \u00b7 %.1f GB free storage \u00b7 storage reads %.1f GB a second%s \u00b7 phone is %s".format(
            check.optDouble("ramGb").toInt(), check.optDouble("freeStorageGb"), check.optDouble("readGbps"),
            if (check.optBoolean("readMeasured")) "" else " (estimate)",
            when (check.optInt("thermal")) { 0, 1 -> "cool"; 2 -> "warm"; else -> "hot right now" }), 13f).apply { setPadding(0, dp(6), 0, 0) })
        if (picked.isBlank()) {
            big.addView(text("Tip: Bibley Cloud works on every phone. Choose it in the Study Assistant.", 14f, palette.textPrimary))
        } else {
            val name = NativeLLM.preset(picked)?.name ?: picked
            big.addView(text((if (overridden) "Your choice: " else "Recommended for this phone: ") + name + ". It's marked in the list below.", 14.5f, palette.textPrimary).apply { setPadding(0, dp(8), 0, 0) })
        }
        val bs = mutableListOf(button("Check again", primary = false) { runCheck() })
        if (overridden) bs.add(button("Use Bibley's pick", primary = false) { Shepherd.setOverride(this, null); scheduleRender(0) })
        bs.add(button("Turn off", primary = false) { Shepherd.setEnabled(this@NativeAiActivity, false); NativeLLM.unload(); scheduleRender(0) })
        big.addView(buttons(*bs.toTypedArray()))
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

    private fun modelCard(m: JSONObject) = card().apply {
        val id = m.getString("id")
        val name = m.getString("name")
        val state = m.getString("state")
        val size = m.getLong("sizeBytes") / 1e9
        val got = m.getLong("downloadedBytes") / 1e9
        val rec = m.optBoolean("recommended")
        if (rec) {
            background = AppThemeTokens.panelDrawable(this@NativeAiActivity, palette, 16f).apply { setStroke(dp(1), palette.accent) }
            addView(row(chip("\u2605 Recommended for this phone", true), top = 0).apply { setPadding(0, 0, 0, dp(8)) })
        }
        addView(title(name).apply { ellipsize = TextUtils.TruncateAt.END })
        addView(text(m.getString("description"), 15f, palette.textPrimary).apply { setPadding(0, dp(4), 0, 0) })
        addView(text(m.getString("speedNote"), 13.5f).apply { setPadding(0, dp(4), 0, 0) })
        val line = when (state) {
            "downloading" -> "Downloading %.2f of %.2f GB \u00b7 %.1f MB a second".format(got, size, m.optLong("speedBps") / 1e6)
            "verifying" -> "Checking the files\u2026"
            "paused" -> "Paused at %.2f of %.2f GB".format(got, size)
            "error" -> "Stopped: " + m.optString("error")
            "installed" -> "Downloaded \u00b7 %.2f GB".format(size)
            "loaded" -> "In use"
            else -> "%.2f GB download".format(size)
        }
        addView(text(line, 13.5f, palette.textSecondary, bodyBold).apply { setPadding(0, dp(10), 0, 0) })
        if ((state == "downloading" || state == "paused") && size > 0) {
            addView(ProgressBar(this@NativeAiActivity, null, android.R.attr.progressBarStyleHorizontal).apply {
                max = 1000; progress = ((got / size) * 1000).toInt().coerceIn(0, 1000)
                progressTintList = ColorStateList.valueOf(palette.accent)
                progressBackgroundTintList = ColorStateList.valueOf(palette.border)
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(6)).apply { topMargin = dp(6) }
            })
        }
        m.optString("warning").takeIf { it.isNotBlank() }?.let { addView(text("\u26a0 $it", 13.5f, palette.danger).apply { setPadding(0, dp(6), 0, 0) }) }
        val bs = mutableListOf<Button>()
        when (state) {
            "downloading", "verifying", "queued" -> {
                bs.add(button("Pause") { NativeLLM.pause(id) })
                bs.add(button("Cancel", primary = false) { NativeLLM.cancel(id) })
            }
            "installed", "loaded" -> bs.add(button("Delete", primary = false) {
                BibleyDialog.confirm(this@NativeAiActivity, "Delete $name from this phone? You can download it again later.", yes = "Delete") {
                    lifecycleScope.launch(Dispatchers.IO) { NativeLLM.delete(id) }
                }
            })
            else -> {
                val resumable = state == "paused" || state == "error"
                bs.add(button(if (resumable) "Resume" else "Download \u00b7 %.1f GB".format(size), primary = rec || resumable) { startDownload(id) })
                if (resumable) bs.add(button("Delete", primary = false) { lifecycleScope.launch(Dispatchers.IO) { NativeLLM.delete(id) } })
            }
        }
        // with Big model on, any model the device check could pick can be chosen here instead of in a second list
        if (Shepherd.enabled(this@NativeAiActivity) && !rec && id in BIG_CHOICES && m.optBoolean("runnable", true)) {
            bs.add(button("Use for Big model", primary = false) { Shepherd.setOverride(this@NativeAiActivity, id); scheduleRender(0) })
        }
        addView(buttons(*bs.toTypedArray()))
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

    /** Lays children left to right and wraps them onto new rows, with [gap] between them. */
    private class FlowRow(ctx: android.content.Context, private val gap: Int) : ViewGroup(ctx) {
        override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
            val maxW = MeasureSpec.getSize(widthMeasureSpec) - paddingLeft - paddingRight
            var x = 0; var y = 0; var rowH = 0
            for (i in 0 until childCount) {
                val c = getChildAt(i)
                if (c.visibility == GONE) continue
                measureChild(c, MeasureSpec.makeMeasureSpec(maxW, MeasureSpec.AT_MOST), heightMeasureSpec)
                if (x > 0 && x + c.measuredWidth > maxW) { x = 0; y += rowH + gap; rowH = 0 }
                x += c.measuredWidth + gap
                rowH = maxOf(rowH, c.measuredHeight)
            }
            setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), y + rowH + paddingTop + paddingBottom)
        }

        override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
            val maxW = r - l - paddingLeft - paddingRight
            var x = 0; var y = 0; var rowH = 0
            for (i in 0 until childCount) {
                val c = getChildAt(i)
                if (c.visibility == GONE) continue
                if (x > 0 && x + c.measuredWidth > maxW) { x = 0; y += rowH + gap; rowH = 0 }
                c.layout(paddingLeft + x, paddingTop + y, paddingLeft + x + c.measuredWidth, paddingTop + y + c.measuredHeight)
                x += c.measuredWidth + gap
                rowH = maxOf(rowH, c.measuredHeight)
            }
        }
    }

    companion object {
        private const val TEST_ID = "manager-test"
        private const val TEST_PROMPT = """[{"role":"system","content":"You are a kind Bible study assistant. Answer briefly."},{"role":"user","content":"What does grace mean in the New Testament?"}]"""
        private val BIG_CHOICES = setOf("bibley-big", "bibley-big-lite", "bibley-compact", "qwen35-35b-npu")
        /** Credits for Phone AI and Big model; shown in Settings > About (web), kept here for the record. */
        const val ABOUT = "Phone AI uses the MobiInfer engine \u2014 MobiInfer \u00a9 2026 Erhu Feng, licensed under the Apache License 2.0 " +
            "with additional terms for commercial use. Bibley is free (no ads, no paid features) and uses MobiInfer non-commercially. " +
            "Prebuilt native libraries from MobiInfer-Android v0.5.14 (github.com/IPADS-SAI/Mobiinfer-Android); Bibley's JNI layer is new code (\"Modified for Bibley, 2026\"). " +
            "MobiInfer is built on llama.cpp and ggml \u00a9 the ggml authors, MIT License. Models: Qwen3.5-35B-A3B and Qwen3-VL-4B by the Qwen team (Apache-2.0), " +
            "downloaded from ModelScope. Full licence texts: assets/licenses in the app and THIRD-PARTY-NOTICES.md in the Bibley repository."
    }
}
