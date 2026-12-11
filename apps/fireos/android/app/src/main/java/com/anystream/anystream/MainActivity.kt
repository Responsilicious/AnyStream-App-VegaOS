package com.anystream.anystream

import android.app.UiModeManager
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import android.view.WindowManager
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "AnyStream"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  /**
   * Phones and tablets. The app picks one of three window modes as screens change (SystemUiModule):
   * - "browse": the touch interface, any orientation, status and navigation bars shown (JavaScript pads for
   *   them with the insets SystemUiModule reports);
   * - "tv": the 16:9 TV screens still used for setting up servers, landscape and full screen;
   * - "player": landscape and full screen.
   * All three draw edge to edge and under a camera cutout. TVs keep the system defaults throughout.
   */
  override fun onCreate(savedInstanceState: Bundle?) {
    val tv = isTelevision()
    super.onCreate(savedInstanceState)
    if (!tv) {
      WindowCompat.setDecorFitsSystemWindows(window, false)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        window.attributes =
            window.attributes.apply {
              layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
            }
      } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        window.attributes =
            window.attributes.apply {
              layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
      }
      applyWindowMode(windowMode)
    }
  }

  /** The bars come back after a swipe or a dialog; in the full-screen modes hide them again on focus. */
  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus && !isTelevision() && windowMode != MODE_BROWSE) {
      hideSystemBars()
    }
  }

  /** Called on the UI thread by SystemUiModule. Unknown modes are ignored. */
  fun applyWindowMode(mode: String) {
    if (isTelevision()) {
      return
    }
    windowMode = mode
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    when (mode) {
      MODE_BROWSE -> {
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_FULL_USER
        // Light icons: the app is dark.
        controller.isAppearanceLightStatusBars = false
        controller.isAppearanceLightNavigationBars = false
        controller.show(WindowInsetsCompat.Type.systemBars())
      }
      MODE_TV, MODE_PLAYER -> {
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        hideSystemBars()
      }
    }
  }

  private fun hideSystemBars() {
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(WindowInsetsCompat.Type.systemBars())
  }

  fun isTelevision(): Boolean {
    val uiMode = getSystemService(UI_MODE_SERVICE) as? UiModeManager
    return uiMode?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION ||
        packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)
  }

  /**
   * react-native-tvos 0.83 only turns remote keys into `onHWKeyEvent` (what `useTVEventHandler` listens to)
   * inside the old-architecture ReactRootView; the bridgeless ReactSurfaceView this app uses does not, so
   * play/pause, skip and Menu never reached the player. Emit the same event from the activity instead, with
   * the names and key actions the root view would have used. Back is not in the map and keeps its normal path.
   */
  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    val name = KEY_EVENTS_ACTIONS[event.keyCode]
    if (name != null && (event.action == KeyEvent.ACTION_DOWN || event.action == KeyEvent.ACTION_UP)) {
      val context = (application as ReactApplication).reactHost?.currentReactContext
      if (context != null) {
        val data = Arguments.createMap()
        data.putString("eventType", name)
        data.putInt("eventKeyAction", event.action)
        context.emitDeviceEvent("onHWKeyEvent", data)
      }
    }
    return super.dispatchKeyEvent(event)
  }

  companion object {
    const val MODE_BROWSE = "browse"
    const val MODE_TV = "tv"
    const val MODE_PLAYER = "player"

    /** Kept across activity re-creation (rotation), so the new window comes back in the same mode. */
    @JvmStatic var windowMode: String = MODE_BROWSE

    /** The same table as React Native's ReactAndroidHWInputDeviceHelper. */
    private val KEY_EVENTS_ACTIONS: Map<Int, String> =
        mapOf(
            KeyEvent.KEYCODE_DPAD_CENTER to "select",
            KeyEvent.KEYCODE_ENTER to "select",
            KeyEvent.KEYCODE_SPACE to "select",
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE to "playPause",
            KeyEvent.KEYCODE_MEDIA_PLAY to "play",
            KeyEvent.KEYCODE_MEDIA_PAUSE to "pause",
            KeyEvent.KEYCODE_MEDIA_REWIND to "rewind",
            KeyEvent.KEYCODE_MEDIA_FAST_FORWARD to "fastForward",
            KeyEvent.KEYCODE_MEDIA_STOP to "stop",
            KeyEvent.KEYCODE_MEDIA_NEXT to "next",
            KeyEvent.KEYCODE_MEDIA_PREVIOUS to "previous",
            KeyEvent.KEYCODE_DPAD_UP to "up",
            KeyEvent.KEYCODE_DPAD_RIGHT to "right",
            KeyEvent.KEYCODE_DPAD_DOWN to "down",
            KeyEvent.KEYCODE_DPAD_LEFT to "left",
            KeyEvent.KEYCODE_INFO to "info",
            KeyEvent.KEYCODE_MENU to "menu",
        )
  }
}
