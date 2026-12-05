package ca.instasupply.battery

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Bundle
import android.os.PowerManager
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val ON_CHANGE = "onChange"

/**
 * Reads the battery level and Battery Saver (PLAN.md Section 5.5), using only the Android SDK:
 * the sticky ACTION_BATTERY_CHANGED broadcast for the level, PowerManager for Battery Saver.
 */
class BatteryModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var receiver: BroadcastReceiver? = null

  override fun definition() = ModuleDefinition {
    Name("Battery")

    Events(ON_CHANGE)

    AsyncFunction("getStateAsync") {
      currentState()
    }

    OnStartObserving(ON_CHANGE) {
      startObserving()
    }

    OnStopObserving(ON_CHANGE) {
      stopObserving()
    }

    OnDestroy {
      stopObserving()
    }
  }

  /** `level` is between 0 and 1, or null when the device cannot report it. */
  private fun currentState(batteryIntent: Intent? = null): Bundle {
    val intent = batteryIntent
      ?: context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
    val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
    val present = intent?.getBooleanExtra(BatteryManager.EXTRA_PRESENT, true) ?: false
    val powerManager = context.getSystemService(Context.POWER_SERVICE) as? PowerManager

    return Bundle().apply {
      if (present && level >= 0 && scale > 0) {
        putDouble("level", level.toDouble() / scale.toDouble())
      } else {
        putString("level", null)
      }
      putBoolean("lowPowerMode", powerManager?.isPowerSaveMode ?: false)
    }
  }

  private fun startObserving() {
    stopObserving()
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_BATTERY_CHANGED)
      addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
    }
    val newReceiver = object : BroadcastReceiver() {
      override fun onReceive(context: Context, intent: Intent) {
        val batteryIntent = if (intent.action == Intent.ACTION_BATTERY_CHANGED) intent else null
        sendEvent(ON_CHANGE, currentState(batteryIntent))
      }
    }
    // Both are system broadcasts, so the receiver does not need to be exported.
    ContextCompat.registerReceiver(context, newReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
    receiver = newReceiver
  }

  private fun stopObserving() {
    receiver?.let {
      try {
        context.unregisterReceiver(it)
      } catch (_: Exception) {
        // Already unregistered, or the React context is gone.
      }
    }
    receiver = null
  }
}
