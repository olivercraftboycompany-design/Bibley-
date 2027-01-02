package com.bibley.app

import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat

/** The launch splash and the "can't reach the internet" screen drawn over the WebView. */
class ShellOverlays(private val activity: MainActivity, root: FrameLayout, private val content: FrameLayout) {
    private val splash: View = FrameLayout(activity).apply {
        setBackgroundColor(color(R.color.navy))
        isClickable = true
        addView(ImageView(activity).apply { setImageResource(R.drawable.splash_logo) },
            FrameLayout.LayoutParams(dp(132), dp(132), Gravity.CENTER))
    }
    private var error: View? = null

    init {
        root.addView(splash, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }

    private fun dp(v: Int) = (v * activity.resources.displayMetrics.density).toInt()
    private fun color(id: Int) = ContextCompat.getColor(activity, id)

    fun hideSplash() {
        if (splash.visibility != View.VISIBLE || splash.alpha < 1f) return
        splash.animate().alpha(0f).setDuration(220).withEndAction { splash.visibility = View.GONE }.start()
    }

    fun showError(onRetry: () -> Unit) {
        hideSplash()
        if (error != null) return
        val v = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(color(R.color.navy))
            setPadding(dp(32), dp(32), dp(32), dp(32))
            isClickable = true
            addView(ImageView(activity).apply { setImageResource(R.drawable.splash_logo) }, LinearLayout.LayoutParams(dp(96), dp(96)))
            addView(TextView(activity).apply {
                text = "Bibley can't reach the internet"
                setTextColor(color(R.color.gold))
                textSize = 19f
                gravity = Gravity.CENTER
                typeface = Typeface.SERIF
                setPadding(0, dp(20), 0, dp(8))
            })
            addView(TextView(activity).apply {
                text = "The first launch needs a connection. After that, chapters you've read work offline."
                setTextColor(color(R.color.ink_dim))
                textSize = 14f
                gravity = Gravity.CENTER
            })
            addView(Button(activity, null, android.R.attr.borderlessButtonStyle).apply {
                text = "Try again"
                isAllCaps = false
                textSize = 15f
                setTextColor(color(R.color.navy_dark))
                setBackgroundResource(R.drawable.gold_btn)
                setPadding(dp(28), 0, dp(28), 0)
                setOnClickListener { hideError(); onRetry() }
            }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(46)).apply { topMargin = dp(24) })
        }
        error = v
        content.addView(v, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }

    fun hideError() {
        error?.let { content.removeView(it) }
        error = null
    }
}
