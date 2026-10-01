package com.aurax.fit.steptracking

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

/**
 * Keeps step counting alive while the app is not in front.
 *
 * Holding the sensor listener open is not by itself enough: Android is free to
 * kill a backgrounded process, and the step counter would then stop for the rest
 * of the day with no error anywhere. A foreground service is the only thing that
 * makes the system treat this process as user-visible.
 *
 * Deliberately does no step arithmetic of its own. It exists to hold the
 * process; the `AuraStepTracking` module and the JS service remain the only
 * things that count, so there is still one place where a step total is decided.
 */
class StepTrackingForegroundService : Service() {

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                buildNotification(),
                ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH
            )
        } else {
            startForeground(NOTIFICATION_ID, buildNotification())
        }
        // Restart if the system reclaims us: the counter is hardware and keeps
        // counting, so the only thing lost by a kill is the listening.
        return START_STICKY
    }

    private fun buildNotification(): Notification {
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Step tracking",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Counts your steps while the app is closed"
                setShowBadge(false)
            }
            manager?.createNotificationChannel(channel)
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Tracking your steps")
            .setContentText("Aurax Fit is counting your steps")
            .setSmallIcon(android.R.drawable.ic_menu_compass)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .setSilent(true)
            .build()
    }

    companion object {
        private const val CHANNEL_ID = "aurax-step-tracking"
        private const val NOTIFICATION_ID = 4201
    }
}
