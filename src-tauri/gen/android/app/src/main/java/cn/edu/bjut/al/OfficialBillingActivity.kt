package cn.edu.bjut.al

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.Toast
import androidx.annotation.Keep
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/** The school's site runs in its own profile, with no App JavaScript bridge. */
@Keep
class OfficialBillingActivity : Activity() {
    companion object {
        private const val ENTRY = "https://webvpn.bjut.edu.cn/"
        private const val PROFILE = "bjut-al-official-billing"

        @JvmStatic
        fun open(context: Context): Boolean = runCatching {
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) return false
            context.startActivity(Intent(context, OfficialBillingActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
            true
        }.getOrDefault(false)
    }

    private var schoolPage: WebView? = null
    private var hasIsolation = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            openBrowser()
            finish()
            return
        }

        val page = runCatching {
            ProfileStore.getInstance().deleteProfile(PROFILE)
            WebView(this).also {
                schoolPage = it
                WebViewCompat.setProfile(it, PROFILE)
                hasIsolation = true
            }
        }.getOrElse {
            openBrowser()
            finish()
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            page.importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        }
        page.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
        }
        page.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame) return false
                val uri = request.url
                return uri.scheme != "https" || uri.port !in listOf(-1, 443) ||
                    uri.userInfo != null || uri.host !in listOf("webvpn.bjut.edu.cn", "cas.bjut.edu.cn")
            }

            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, error: WebResourceResponse) {
                if (request.isForMainFrame && error.statusCode in listOf(403, 405, 406, 451) &&
                    !isFinishing && openBrowser()) finish()
            }
        }
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(LinearLayout(context).apply {
                addView(Button(context).apply {
                    text = "返回 App"
                    setOnClickListener { finish() }
                })
                addView(Button(context).apply {
                    text = "在浏览器打开"
                    setOnClickListener { if (openBrowser()) finish() }
                })
            })
            addView(page, LinearLayout.LayoutParams(-1, 0, 1f))
        }
        ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        setContentView(content)
        page.loadUrl(ENTRY)
    }

    private fun openBrowser(): Boolean = runCatching {
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(ENTRY)).addCategory(Intent.CATEGORY_BROWSABLE))
        true
    }.getOrElse {
        Toast.makeText(this, "无法打开学校 WebVPN，请检查系统浏览器设置", Toast.LENGTH_LONG).show()
        false
    }

    override fun onDestroy() {
        schoolPage?.let {
            it.stopLoading()
            (it.parent as? LinearLayout)?.removeView(it)
            it.destroy()
        }
        if (hasIsolation) runCatching { ProfileStore.getInstance().deleteProfile(PROFILE) }
        super.onDestroy()
    }
}
