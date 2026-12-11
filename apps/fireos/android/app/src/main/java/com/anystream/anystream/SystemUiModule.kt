package com.anystream.anystream

import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

/**
 * Window mode and insets for phones and tablets (packages/core/src/touch/device.ts):
 * `setMode("browse" | "tv" | "player")` sets orientation and system bars (MainActivity.applyWindowMode), and
 * `getInsets()` says how much of each edge the status bar, navigation bar and camera cutout cover, in dp.
 */
class SystemUiModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName(): String = "AnyStreamSystemUi"

  @ReactMethod
  fun setMode(mode: String) {
    val activity = reactApplicationContext.currentActivity as? MainActivity ?: run {
      MainActivity.windowMode = mode
      return
    }
    activity.runOnUiThread { activity.applyWindowMode(mode) }
  }

  @ReactMethod
  fun getInsets(promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.resolve(zero())
      return
    }
    activity.runOnUiThread {
      val insets = ViewCompat.getRootWindowInsets(activity.window.decorView)
      if (insets == null) {
        promise.resolve(zero())
        return@runOnUiThread
      }
      // Bars that are hidden report nothing here, so the full-screen modes get zero except for a cutout.
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      val density = activity.resources.displayMetrics.density
      val map = Arguments.createMap()
      map.putDouble("top", (bars.top / density).toDouble())
      map.putDouble("bottom", (bars.bottom / density).toDouble())
      map.putDouble("left", (bars.left / density).toDouble())
      map.putDouble("right", (bars.right / density).toDouble())
      promise.resolve(map)
    }
  }

  private fun zero() =
      Arguments.createMap().apply {
        putDouble("top", 0.0)
        putDouble("bottom", 0.0)
        putDouble("left", 0.0)
        putDouble("right", 0.0)
      }
}

class SystemUiPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
      listOf(SystemUiModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
