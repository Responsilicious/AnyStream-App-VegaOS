package com.anystream.anystream

import android.app.Activity
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.media.AudioManager
import android.view.WindowManager
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.window.layout.FoldingFeature
import androidx.window.layout.WindowLayoutInfo
import com.facebook.react.ReactApplication
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.ViewManager

/**
 * Window control for the Android app (apps/android/src/platform/display.ts): orientation, immersive mode,
 * keep-screen-on while playing, picture in picture state and fold posture.
 *
 * Events sent to JavaScript:
 * - `AnyStreamPosture` { posture: 'flat' | 'tabletop' | 'book', separating, hingeStart, hingeEnd } (dp)
 * - `AnyStreamPip` { active }
 */
class WindowModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName(): String = "AnyStreamWindow"

  @ReactMethod
  fun setOrientation(mode: String) {
    val activity = reactApplicationContext.currentActivity ?: return
    activity.runOnUiThread {
      activity.requestedOrientation =
          when (mode) {
            "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            else -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
          }
    }
  }

  @ReactMethod
  fun setImmersive(on: Boolean) {
    val activity = reactApplicationContext.currentActivity ?: return
    activity.runOnUiThread {
      (activity as? MainActivity)?.wantsImmersive = on
      val controller = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
      if (on) {
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
      } else {
        controller.show(WindowInsetsCompat.Type.systemBars())
      }
    }
  }

  /** Keeps the screen awake while a video plays. */
  @ReactMethod
  fun setKeepAwake(on: Boolean) {
    val activity = reactApplicationContext.currentActivity ?: return
    activity.runOnUiThread {
      if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }
  }

  /**
   * Screen brightness for the player's left-side swipe: sets the real backlight while the app is in front
   * (the window's own brightness, which Android applies to the whole screen). -1 hands it back to the system.
   */
  @ReactMethod
  fun setBrightness(level: Double) {
    val activity = reactApplicationContext.currentActivity ?: return
    activity.runOnUiThread {
      val params = activity.window.attributes
      params.screenBrightness =
        if (level < 0) WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        else level.toFloat().coerceIn(0.01f, 1f)
      activity.window.attributes = params
    }
  }

  /** The brightness now on screen, 0 to 1: the window's own if set, else the system setting. */
  @ReactMethod
  fun getBrightness(promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    val own = activity?.window?.attributes?.screenBrightness ?: -1f
    if (own >= 0f) {
      promise.resolve(own.toDouble())
      return
    }
    val system = try {
      android.provider.Settings.System.getInt(reactApplicationContext.contentResolver, android.provider.Settings.System.SCREEN_BRIGHTNESS)
    } catch (e: Exception) {
      128
    }
    // Most phones report 0..255; some report a larger range, so clamp.
    promise.resolve((system / 255.0).coerceIn(0.0, 1.0))
  }

  /** Phone media volume for the player's right-side swipe, 0 to 1 (the same volume as the volume keys). */
  @ReactMethod
  fun setMediaVolume(level: Double) {
    val audio = reactApplicationContext.getSystemService(AudioManager::class.java) ?: return
    val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
    val index = Math.round(level.coerceIn(0.0, 1.0) * max).toInt()
    try {
      audio.setStreamVolume(AudioManager.STREAM_MUSIC, index, 0)
    } catch (e: SecurityException) {
      // Do Not Disturb can refuse volume changes; the swipe then does nothing.
    }
  }

  @ReactMethod
  fun getMediaVolume(promise: Promise) {
    val audio = reactApplicationContext.getSystemService(AudioManager::class.java)
    if (audio == null) {
      promise.resolve(1.0)
      return
    }
    val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
    promise.resolve(audio.getStreamVolume(AudioManager.STREAM_MUSIC).toDouble() / max)
  }

  /** The smallest width of the device's screen in dp: under 600 is a phone (the player locks landscape there). */
  @ReactMethod
  fun getSmallestScreenWidth(promise: Promise) {
    val config: Configuration = reactApplicationContext.resources.configuration
    promise.resolve(config.smallestScreenWidthDp)
  }

  /**
   * What this device decodes in hardware or software: the decoder MIME types (video/hevc, video/av01, audio/ac3,
   * ...) and whether the display shows HDR10 or Dolby Vision. The core builds its direct-play profile from it.
   */
  @ReactMethod
  fun getDecoders(promise: Promise) {
    try {
      val types = mutableSetOf<String>()
      for (info in android.media.MediaCodecList(android.media.MediaCodecList.REGULAR_CODECS).codecInfos) {
        if (!info.isEncoder) types.addAll(info.supportedTypes.map { it.lowercase() })
      }
      val result = Arguments.createMap()
      result.putArray("types", Arguments.fromList(types.toList()))
      val display = (reactApplicationContext.getSystemService(android.content.Context.DISPLAY_SERVICE)
          as android.hardware.display.DisplayManager).getDisplay(android.view.Display.DEFAULT_DISPLAY)
      val hdr = display?.hdrCapabilities?.supportedHdrTypes ?: IntArray(0)
      result.putBoolean("hdr10", hdr.contains(android.view.Display.HdrCapabilities.HDR_TYPE_HDR10))
      result.putBoolean("dolbyVision", hdr.contains(android.view.Display.HdrCapabilities.HDR_TYPE_DOLBY_VISION))
      val metrics = reactApplicationContext.resources.displayMetrics
      result.putInt("screenLongPx", maxOf(metrics.widthPixels, metrics.heightPixels))
      promise.resolve(result)
    } catch (e: Throwable) {
      promise.reject("decoders", e)
    }
  }

  /** The last fold posture, for screens that mount after the event fired. */
  @ReactMethod
  fun getPosture(promise: Promise) {
    promise.resolve(lastPosture?.copy() ?: flat())
  }

  @ReactMethod fun addListener(eventName: String) {}

  @ReactMethod fun removeListeners(count: Double) {}

  companion object {
    private var lastPosture: WritableMap? = null

    private fun flat(): WritableMap =
        Arguments.createMap().apply {
          putString("posture", "flat")
          putBoolean("separating", false)
          putDouble("hingeStart", 0.0)
          putDouble("hingeEnd", 0.0)
        }

    fun reportLayout(activity: Activity, info: WindowLayoutInfo) {
      val density = activity.resources.displayMetrics.density
      val fold = info.displayFeatures.filterIsInstance<FoldingFeature>().firstOrNull()
      val map =
          if (fold == null) flat()
          else
              Arguments.createMap().apply {
                val half = fold.state == FoldingFeature.State.HALF_OPENED
                val horizontal = fold.orientation == FoldingFeature.Orientation.HORIZONTAL
                putString("posture", if (!half) "flat" else if (horizontal) "tabletop" else "book")
                putBoolean("separating", fold.isSeparating)
                // Hinge position along the axis it splits, in dp from the window's top (tabletop) or left (book).
                val start = if (horizontal) fold.bounds.top else fold.bounds.left
                val end = if (horizontal) fold.bounds.bottom else fold.bounds.right
                putDouble("hingeStart", (start / density).toDouble())
                putDouble("hingeEnd", (end / density).toDouble())
              }
      lastPosture = map.copy()
      emit(activity, "AnyStreamPosture", map)
    }

    fun reportPip(activity: Activity, active: Boolean) {
      emit(activity, "AnyStreamPip", Arguments.createMap().apply { putBoolean("active", active) })
    }

    private fun emit(activity: Activity, name: String, data: WritableMap) {
      val context = (activity.application as? ReactApplication)?.reactHost?.currentReactContext ?: return
      context.emitDeviceEvent(name, data)
    }
  }
}

class WindowPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
      listOf(WindowModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
