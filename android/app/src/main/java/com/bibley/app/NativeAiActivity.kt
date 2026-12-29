package com.bibley.app

import android.app.AlertDialog
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.core.content.ContextCompat
import org.json.JSONObject

/** Native Phone AI model manager (deep link bibley://native-ai). */
class NativeAiActivity : ComponentActivity() {
    private lateinit var list: LinearLayout
    private lateinit var head: TextView
    private lateinit var out: TextView
    private val listener: (JSONObject) -> Unit = { o ->
        when (o.optString("type")) {
            "token" -> if (o.optString("requestId") == "manager-test") out.append(o.optString("text"))
            "done" -> if (o.optString("requestId") == "manager-test") out.append("\n\n(%.1f tokens/s on %s)".format(o.optDouble("tokensPerSec"), o.optString("backend")))
            "error" -> if (o.optString("requestId") == "manager-test") out.append("\n\nError: " + o.optString("message"))
            else -> render()
        }
    }
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun c(id: Int) = ContextCompat.getColor(this, id)
    private fun text(s: String, size: Float = 14f, color: Int = c(R.color.ink_dim), bold: Boolean = false) = TextView(this).apply {
        text = s; textSize = size; setTextColor(color); if (bold) typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD)
        setPadding(0, dp(4), 0, dp(4))
    }
    private fun btn(s: String, f: () -> Unit) = Button(this, null, android.R.attr.borderlessButtonStyle).apply {
        text = s; isAllCaps = false; setTextColor(c(R.color.navy_dark)); setBackgroundResource(R.drawable.gold_btn)
        setOnClickListener { f() }
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(40)).apply { rightMargin = dp(8); topMargin = dp(6) }
    }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        NativeLLM.init(this)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(36), dp(20), dp(28)) }
        root.addView(text("Phone AI", 24f, c(R.color.gold), true))
        head = text(""); root.addView(head)
        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }; root.addView(list)
        root.addView(text("Try it", 18f, c(R.color.gold), true))
        out = text("", 15f, c(R.color.ink_dim)); root.addView(out)
        root.addView(btn("Ask: What is grace?") {
            out.text = ""
            NativeLLM.generate("manager-test", """[{"role":"system","content":"You are a kind Bible study assistant. Answer briefly."},{"role":"user","content":"What does grace mean in the New Testament?"}]""", "{\"maxTokens\":200}")
        })
        root.addView(btn("Stop") { NativeLLM.stop() })
        root.addView(text("About & licences", 18f, c(R.color.gold), true).apply { setPadding(0, dp(24), 0, dp(4)) })
        root.addView(text(ABOUT, 12f))
        setContentView(ScrollView(this).apply { setBackgroundColor(c(R.color.navy)); addView(root) })
        NativeLLM.listeners.add(listener)
        Thread { NativeLLM.ensureLibs(); runOnUiThread { render() } }.start()
        render()
    }

    override fun onDestroy() { NativeLLM.listeners.remove(listener); super.onDestroy() }

    private fun render() {
        val s = NativeLLM.status()
        head.text = buildString {
            append(if (s.optBoolean("available")) "Engine ready (${s.optString("devices")})." else "Engine: ${s.optString("error").ifBlank { "starting…" }}")
            append("\nPhone: %.1f GB RAM, %s, NPU %s. Free storage %.1f GB.".format(s.optDouble("ramGb"),
                s.optString("soc").ifBlank { "unknown chip" }, if (NativeLLM.htpArch >= 73) "Hexagon v${NativeLLM.htpArch}" else "not supported",
                s.optLong("freeBytes") / 1e9))
            append("\nModels download once and stay on this phone. Everything runs offline.")
        }
        list.removeAllViews()
        val arr = NativeLLM.listModels()
        for (i in 0 until arr.length()) {
            val m = arr.getJSONObject(i)
            if (m.optBoolean("hidden")) continue
            val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(14), 0, dp(6)) }
            box.addView(text(m.getString("name") + if (m.optBoolean("recommended")) "  ★ Recommended" else "", 16f, c(R.color.gold), true))
            box.addView(text(m.getString("description") + "\n" + m.getString("speedNote")))
            val st = m.getString("state")
            val size = m.getLong("sizeBytes") / 1e9; val got = m.getLong("downloadedBytes") / 1e9
            box.addView(text(when (st) {
                "downloading" -> "Downloading %.2f / %.2f GB · %.1f MB/s".format(got, size, m.optLong("speedBps") / 1e6)
                "verifying" -> "Checking file integrity (SHA-256)…"
                "paused" -> "Paused at %.2f / %.2f GB".format(got, size)
                "error" -> "Stopped: " + m.optString("error")
                "installed" -> "Downloaded (%.2f GB)".format(size)
                "loaded" -> "In use"
                else -> "%.2f GB download".format(size)
            } + m.optString("warning").let { if (it.isBlank()) "" else "\n⚠ $it" }, 13f, c(R.color.ink_dim)))
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.START }
            val id = m.getString("id")
            when (st) {
                "downloading", "verifying", "queued" -> { row.addView(btn("Pause") { NativeLLM.pause(id) }); row.addView(btn("Cancel") { NativeLLM.cancel(id) }) }
                "installed", "loaded" -> row.addView(btn("Delete") { confirm("Delete ${m.getString("name")}?") { NativeLLM.delete(id) } })
                else -> {
                    row.addView(btn(if (st == "paused" || st == "error") "Resume" else "Download") { start(id) })
                    if (st == "paused" || st == "error") row.addView(btn("Delete") { NativeLLM.delete(id) })
                }
            }
            box.addView(row); list.addView(box)
        }
    }

    private fun confirm(msg: String, f: () -> Unit) =
        AlertDialog.Builder(this).setMessage(msg).setPositiveButton("Yes") { _, _ -> f() }.setNegativeButton("No", null).show()

    private fun start(id: String) {
        val r = NativeLLM.download(id, false)
        when {
            r == "wifi_required" -> confirm("You're not on Wi-Fi. This is a very large download and may use your mobile data. Download anyway?") {
                NativeLLM.download(id, true).takeIf { it.isNotEmpty() }?.let { AlertDialog.Builder(this).setMessage(it).setPositiveButton("OK", null).show() }
            }
            r.isNotEmpty() -> AlertDialog.Builder(this).setMessage(r).setPositiveButton("OK", null).show()
        }
        render()
    }

    companion object {
        const val ABOUT = "Phone AI uses the MobiInfer engine — MobiInfer © 2026 Erhu Feng, licensed under the Apache License 2.0 " +
            "with additional terms for commercial use. Bibley is free (no ads, no paid features) and uses MobiInfer non-commercially. " +
            "Prebuilt native libraries from MobiInfer-Android v0.5.14 (github.com/IPADS-SAI/Mobiinfer-Android); Bibley's JNI layer is new code (\"Modified for Bibley, 2026\"). " +
            "MobiInfer is built on llama.cpp and ggml © the ggml authors, MIT License. Models: Qwen3.5-35B-A3B and Qwen3-VL-4B by the Qwen team (Apache-2.0), " +
            "downloaded from ModelScope. Full licence texts: assets/licenses in the app and THIRD-PARTY-NOTICES.md in the Bibley repository."
    }
}
