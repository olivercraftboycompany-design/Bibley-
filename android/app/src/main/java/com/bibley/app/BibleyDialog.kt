package com.bibley.app

import android.app.Activity
import android.app.Dialog
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.ClipDrawable
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.LayerDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView

/**
 * Bibley's own dialog for the few native screens (app update, Phone AI), drawn with the same
 * Editorial palette the page is using so it never looks like a stock Android popup.
 */
class BibleyDialog(private val activity: Activity) {
    val palette: EditorialPalette = AppThemeTokens.current(activity)
    private val dialog = Dialog(activity).apply {
        requestWindowFeature(Window.FEATURE_NO_TITLE)
        window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
    }
    private val body = LinearLayout(activity).apply {
        orientation = LinearLayout.VERTICAL
        background = AppThemeTokens.panelDrawable(activity, palette)
        setPadding(dp(20), dp(18), dp(20), dp(18))
    }
    private val actions = LinearLayout(activity).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
    }

    val isShowing: Boolean get() = dialog.isShowing

    private fun dp(v: Int) = AppThemeTokens.dpInt(activity, v)

    private fun label(text: CharSequence, sizeSp: Float, color: Int, serif: Boolean = false, bold: Boolean = false) =
        TextView(activity).apply {
            this.text = text
            setTextColor(color)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
            typeface = if (serif) AppThemeTokens.bodyTypeface(activity, bold) else AppThemeTokens.sansTypeface(bold)
        }

    fun eyebrow(text: String) = apply {
        body.addView(label(text.uppercase(), 11f, palette.accent, bold = true).apply { letterSpacing = 0.08f })
    }

    fun title(text: String) = apply {
        body.addView(label(text, 21f, palette.textPrimary, serif = true, bold = true).apply { setPadding(0, dp(4), 0, dp(8)) })
    }

    fun message(text: CharSequence): TextView =
        label(text, 14f, palette.textPrimary).apply { setLineSpacing(0f, 1.25f) }.also { body.addView(it) }

    /** Small grey line that can be changed later (download progress, errors). */
    fun status(): TextView = label("", 12.5f, palette.textSecondary).apply {
        visibility = View.GONE
        setPadding(0, dp(12), 0, 0)
    }.also { body.addView(it) }

    /** Long text in a bordered box with its own scroll, such as release notes. */
    fun scrollText(text: String, heightDp: Int = 120) = apply {
        val box = ScrollView(activity).apply {
            background = AppThemeTokens.buttonDrawable(activity, palette.surface, palette.border, radiusDp = 18f)
            setPadding(dp(14), dp(12), dp(14), dp(12))
            clipToPadding = true
            addView(label(text, 12.5f, palette.textSecondary).apply { setLineSpacing(0f, 1.2f) })
        }
        body.addView(box, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(heightDp)).apply { topMargin = dp(12) })
    }

    /** A pill-shaped progress bar, hidden until the caller shows it. */
    fun progress(): ProgressBar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
        visibility = View.GONE
        max = 100
        progressDrawable = LayerDrawable(arrayOf(
            AppThemeTokens.buttonDrawable(activity, palette.surface, palette.border),
            ClipDrawable(AppThemeTokens.buttonDrawable(activity, palette.accent), Gravity.START, ClipDrawable.HORIZONTAL),
        )).apply {
            setId(0, android.R.id.background)
            setId(1, android.R.id.progress)
        }
        indeterminateTintList = ColorStateList.valueOf(palette.accent)
    }.also { body.addView(it, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(10)).apply { topMargin = dp(12) }) }

    fun add(view: View, params: LinearLayout.LayoutParams? = null) = apply {
        if (params != null) body.addView(view, params) else body.addView(view)
    }

    fun button(text: String, primary: Boolean = false, onClick: (BibleyDialog) -> Unit = { it.dismiss() }): Button {
        val b = Button(activity, null, android.R.attr.borderlessButtonStyle).apply {
            this.text = text
            isAllCaps = false
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            typeface = AppThemeTokens.sansTypeface(bold = primary)
            setTextColor(if (primary) palette.onAccent else palette.textPrimary)
            background = if (primary) AppThemeTokens.buttonDrawable(activity, palette.accent)
                else AppThemeTokens.buttonDrawable(activity, palette.surface, palette.border)
            minHeight = dp(44)
            minimumHeight = dp(44)
            setPadding(dp(16), 0, dp(16), 0)
            setOnClickListener { onClick(this@BibleyDialog) }
        }
        // Side by side pills of equal width.
        val lp = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        if (actions.childCount > 0) lp.marginStart = dp(8)
        actions.addView(b, lp)
        return b
    }

    fun cancelable(on: Boolean) = apply {
        dialog.setCancelable(on)
        dialog.setCanceledOnTouchOutside(on)
    }

    fun onDismiss(block: () -> Unit) = apply { dialog.setOnDismissListener { block() } }

    fun show(): BibleyDialog {
        if (activity.isFinishing || activity.isDestroyed) return this
        if (actions.childCount > 0) {
            body.addView(actions, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(16) })
        }
        dialog.setContentView(body)
        dialog.show()
        val width = (activity.resources.displayMetrics.widthPixels * 0.9).toInt().coerceAtMost(dp(520))
        dialog.window?.setLayout(width, ViewGroup.LayoutParams.WRAP_CONTENT)
        return this
    }

    fun dismiss() {
        if (dialog.isShowing) runCatching { dialog.dismiss() }
    }

    companion object {
        fun alert(activity: Activity, message: String, title: String? = null) {
            BibleyDialog(activity).apply {
                if (title != null) title(title)
                message(message)
                button("OK", primary = true)
            }.show()
        }

        fun confirm(activity: Activity, message: String, yes: String = "Yes", no: String = "Cancel", title: String? = null, onYes: () -> Unit) {
            BibleyDialog(activity).apply {
                if (title != null) title(title)
                message(message)
                button(no)
                button(yes, primary = true) { it.dismiss(); onYes() }
            }.show()
        }
    }
}
