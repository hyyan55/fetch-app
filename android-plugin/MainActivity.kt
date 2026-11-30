package com.fetch.app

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
}
