package com.fetch.app

import android.content.Intent
import android.os.Bundle
import com.fetch.app.plugins.DownloaderPlugin
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Plugins must be registered BEFORE super.onCreate(): onCreate builds
        // the bridge from the registered list, and anything added later is
        // invisible to the WebView ("plugin is not implemented on android").
        registerPlugin(DownloaderPlugin::class.java)
        super.onCreate(savedInstanceState)
    }

    // A share that arrives while the app is backgrounded lands here; keep
    // the activity intent current so the plugin can re-read it (see
    // DownloaderPlugin.getSharedText).
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
    }
}
