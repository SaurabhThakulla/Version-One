package com.aurax.fit.steptracking

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.fitness.FitnessLocal
import com.google.android.gms.fitness.data.LocalDataType
import com.google.android.gms.fitness.data.LocalField
import com.google.android.gms.fitness.request.LocalDataReadRequest
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.TimeUnit

private const val LOCAL_RECORDING_STEPS_MIN_GMS_VERSION = 241500000

class AuraStepTrackingModule : Module(), SensorEventListener {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val sensorManager: SensorManager?
    get() = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager

  private var isObservingStepCounter = false
  private var isStepCounterRegistered = false
  private var sensorSession = 0L

  override fun definition() = ModuleDefinition {
    Name("AuraStepTracking")

    Events("onRawStepCounter")

    AsyncFunction<Map<String, Any>>("getCapabilitiesAsync") {
      mapOf(
        "apiLevel" to Build.VERSION.SDK_INT,
        "activityRecognitionGranted" to hasActivityRecognitionPermission(),
        "recordingApiAvailable" to isRecordingApiAvailable(),
        "stepCounterAvailable" to (sensorManager?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null),
        "bootState" to getBootState()
      )
    }

    AsyncFunction("ensureRecordingSubscriptionAsync") { promise: Promise ->
      if (!isRecordingApiAvailable() || !hasActivityRecognitionPermission()) {
        promise.resolve(false)
      } else {
        try {
          FitnessLocal.getLocalRecordingClient(context)
            .subscribe(LocalDataType.TYPE_STEP_COUNT_DELTA)
            .addOnSuccessListener { promise.resolve(true) }
            .addOnFailureListener { promise.resolve(false) }
        } catch (_: Exception) {
          promise.resolve(false)
        }
      }
    }

    AsyncFunction("readRecordingStepsAsync") {
        startTimeMs: Double,
        endTimeMs: Double,
        promise: Promise ->
      if (
        !isRecordingApiAvailable()
        || !hasActivityRecognitionPermission()
        || endTimeMs <= startTimeMs
      ) {
        promise.resolve(null)
      } else {
        val request = LocalDataReadRequest.Builder()
          .setTimeRange(
            startTimeMs.toLong(),
            endTimeMs.toLong(),
            TimeUnit.MILLISECONDS
          )
          .bucketByTime(1, TimeUnit.HOURS)
          .aggregate(LocalDataType.TYPE_STEP_COUNT_DELTA)
          .build()

        try {
          FitnessLocal.getLocalRecordingClient(context)
            .readData(request)
            .addOnSuccessListener { response ->
              if (!response.status.isSuccess) {
                promise.resolve(null)
                return@addOnSuccessListener
              }

              val total = response.buckets
                .flatMap { bucket -> bucket.dataSets }
                .flatMap { dataSet -> dataSet.dataPoints }
                .sumOf { point ->
                  point.getValue(LocalField.FIELD_STEPS).asInt().coerceAtLeast(0)
                }

              promise.resolve(total)
            }
            .addOnFailureListener { promise.resolve(null) }
        } catch (_: Exception) {
          promise.resolve(null)
        }
      }
    }

    AsyncFunction("setBackgroundTrackingEnabledAsync") { enabled: Boolean ->
      val intent = android.content.Intent(
        context,
        com.aurax.fit.StepTrackingForegroundService::class.java
      )
      if (enabled) {
        // Android 8+ refuses a foreground service started from the background,
        // so this is only ever called while the app is visible.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          context.startForegroundService(intent)
        } else {
          context.startService(intent)
        }
        true
      } else {
        context.stopService(intent)
        false
      }
    }

    OnStartObserving {
      startStepCounter()
    }

    OnStopObserving {
      stopStepCounter()
    }

    OnActivityEntersForeground {
      if (isObservingStepCounter) {
        registerStepCounterListener()
      }
    }

    // Deliberately no OnActivityEntersBackground teardown.
    //
    // TYPE_STEP_COUNTER is a hardware cumulative counter that keeps counting
    // whether or not the app is listening, so unregistering on background threw
    // away the events for the rest of the day and made step tracking stop the
    // moment the phone was put down. The registration is now held until the
    // module stops being observed, and the listener is re-registered when the app
    // returns to the foreground in case the process was restarted meanwhile.

    OnDestroy {
      stopStepCounter()
    }
  }

  override fun onSensorChanged(event: SensorEvent) {
    if (event.sensor.type != Sensor.TYPE_STEP_COUNTER || event.values.isEmpty()) {
      return
    }

    val rawValue = event.values[0]
    if (!rawValue.isFinite()) {
      return
    }

    sendEvent(
      "onRawStepCounter",
      mapOf(
        "rawValue" to rawValue.toDouble(),
        "bootState" to getBootState(),
        "sensorSession" to "sensor-$sensorSession",
        "timestamp" to System.currentTimeMillis().toDouble()
      )
    )
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  private fun startStepCounter() {
    isObservingStepCounter = true
    registerStepCounterListener()
  }

  private fun stopStepCounter() {
    isObservingStepCounter = false
    unregisterStepCounterListener()
  }

  private fun registerStepCounterListener() {
    if (
      !isObservingStepCounter
      || isStepCounterRegistered
      || !hasActivityRecognitionPermission()
    ) {
      return
    }

    val manager = sensorManager ?: return
    val sensor = manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) ?: return
    if (manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL)) {
      sensorSession += 1
      isStepCounterRegistered = true
    }
  }

  private fun unregisterStepCounterListener() {
    if (isStepCounterRegistered) {
      sensorManager?.unregisterListener(this)
      isStepCounterRegistered = false
    }
  }

  private fun hasActivityRecognitionPermission(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      return true
    }

    return ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.ACTIVITY_RECOGNITION
    ) == PackageManager.PERMISSION_GRANTED
  }

  private fun isRecordingApiAvailable(): Boolean {
    if (Build.VERSION.SDK_INT > Build.VERSION_CODES.TIRAMISU) {
      return false
    }

    return GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(
      context,
      LOCAL_RECORDING_STEPS_MIN_GMS_VERSION
    ) == ConnectionResult.SUCCESS
  }

  private fun getBootState(): String {
    val bootCount = Settings.Global.getInt(
      context.contentResolver,
      Settings.Global.BOOT_COUNT,
      -1
    )

    return if (bootCount >= 0) "boot-$bootCount" else "boot-unknown"
  }
}
