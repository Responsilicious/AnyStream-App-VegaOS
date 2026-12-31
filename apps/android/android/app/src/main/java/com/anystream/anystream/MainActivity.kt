package com.anystream.anystream

import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.window.java.layout.WindowInfoTrackerCallbackAdapter
import androidx.window.layout.WindowInfoTracker
import androidx.window.layout.WindowLayoutInfo
import androidx.core.util.Consumer
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.google.android.gms.cast.framework.CastContext

class MainActivity : ReactActivity() {

  override fun getMainComponentName(): String = "AnyStream"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  private var layoutTracker: WindowInfoTrackerCallbackAdapter? = null
  private val layoutListener = Consumer<WindowLayoutInfo> { info -> WindowModule.reportLayout(this, info) }

  /**
   * Edge to edge on every Android version: the interface pads itself with the safe-area insets and draws
   * behind the status and navigation bars and the camera cutout.
   */
  override fun onCreate(savedInstanceState: Bundle?) {
    // React Native restores screens itself; a saved fragment state would only fight it after a fold.
    super.onCreate(null)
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
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      window.isNavigationBarContrastEnforced = false
    }
    // Cast: start the framework early so the Cast button finds devices by the time the title page shows.
    try {
      CastContext.getSharedInstance(this, ContextCompat.getMainExecutor(this))
    } catch (_: Throwable) {
      // No Google Play services (some tablets and Chromebooks): the Cast button simply stays hidden.
    }
  }

  override fun onStart() {
    super.onStart()
    // Fold posture (tabletop, book) and hinge position for the adaptive layouts and the player.
    val tracker = WindowInfoTrackerCallbackAdapter(WindowInfoTracker.getOrCreate(this))
    tracker.addWindowLayoutInfoListener(this, ContextCompat.getMainExecutor(this), layoutListener)
    layoutTracker = tracker
  }

  override fun onStop() {
    layoutTracker?.removeWindowLayoutInfoListener(layoutListener)
    layoutTracker = null
    super.onStop()
  }

  /** Set by WindowModule. While on, the bars are hidden again whenever the app gets focus back. */
  var wantsImmersive = false

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus && wantsImmersive) {
      val controller = WindowCompat.getInsetsController(window, window.decorView)
      controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      controller.hide(WindowInsetsCompat.Type.systemBars())
    }
  }

  override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
    super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
    WindowModule.reportPip(this, isInPictureInPictureMode)
  }
}
