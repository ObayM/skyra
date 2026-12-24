package dev.obayy.skyra.day

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZonedDateTime
import java.time.temporal.ChronoUnit

internal const val remindAction = "dev.obayy.skyra.day.REMIND"
private const val refreshAction = "dev.obayy.skyra.day.REFRESH"
private const val channel = "reminder"
private const val notification = 1
private const val tenMinutes = 600_000L

internal class Day(private val context: Context) {
  private val saved = context.getSharedPreferences("skyra-day", Context.MODE_PRIVATE)
  private val notifications = context.getSystemService(NotificationManager::class.java)
  private val alarms = context.getSystemService(AlarmManager::class.java)

  fun save(days: String?) {
    saved.edit().putString("days", days).apply()
    refresh()
  }

  fun reminder() = saved.getInt("reminder", -1).takeIf { it >= 0 }

  fun remindAt(minutes: Int?) {
    saved.edit().putInt("reminder", minutes ?: -1).apply()
    schedule()
  }

  fun canNotify() = notifications.areNotificationsEnabled()

  fun took(url: String): Boolean {
    val link = Uri.parse(url)
    val drawing = link.lastPathSegment?.toLongOrNull() ?: return false
    if (link.host != "review" || drawing !in saved.getLong("took", 0) + 1..saved.getLong("drawing", 0)) return false
    saved.edit().putLong("took", drawing).apply()
    notifications.cancel(notification)
    draw()
    return true
  }

  fun refresh() {
    if (dueToday() == 0) notifications.cancel(notification)
    draw()
    schedule()
  }

  fun remind() {
    if (dueToday() == 0) return
    val name = days()!!.getString("reminder")
    notifications.createNotificationChannel(NotificationChannel(channel, name, NotificationManager.IMPORTANCE_DEFAULT))
    notifications.notify(
      notification,
      Notification.Builder(context, channel)
        .setSmallIcon(R.drawable.skyra_day_star)
        .setContentTitle(today()!!.getString("text"))
        .setContentIntent(openReviews())
        .setAutoCancel(true)
        .setOnlyAlertOnce(true)
        .setTimeoutAfter(next(0) - System.currentTimeMillis())
        .build()
    )
  }

  private fun days() = saved.getString("days", null)?.let(::JSONObject)

  private fun today(): JSONObject? {
    val known = days() ?: return null
    val counts = known.getJSONArray("days")
    val passed = ChronoUnit.DAYS.between(LocalDate.parse(known.getString("from")), LocalDate.now())
    return counts.getJSONObject(passed.coerceIn(0L, counts.length() - 1L).toInt())
  }

  private fun dueToday() = today()?.getInt("count") ?: 0

  private fun draw() {
    val views = RemoteViews(context.packageName, R.layout.skyra_day_widget)
    today()?.let { show(it, views) }
    views.setOnClickPendingIntent(android.R.id.background, openReviews())
    AppWidgetManager.getInstance(context).updateAppWidget(ComponentName(context, DayReceiver::class.java), views)
  }

  private fun show(today: JSONObject, views: RemoteViews) {
    val count = today.getInt("count")
    val direction = if (days()!!.getBoolean("rtl")) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
    views.setInt(android.R.id.background, "setLayoutDirection", direction)
    views.setContentDescription(android.R.id.background, today.getString("text"))
    views.setViewVisibility(R.id.skyra_day_count, if (count > 0) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.skyra_day_count, count.toString())
    views.setTextViewText(R.id.skyra_day_label, today.getString("label"))
  }

  // Android can start a killed app again with the link it was first opened with, so each link is numbered and works once.
  private fun openReviews(): PendingIntent {
    val drawing = saved.getLong("drawing", 0) + 1
    saved.edit().putLong("drawing", drawing).apply()
    val open = Intent(Intent.ACTION_VIEW, Uri.parse("skyra://review/$drawing"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE)
  }

  private fun schedule() {
    alarms.setWindow(AlarmManager.RTC, next(0), tenMinutes, alarm(0, refreshAction))
    val onTime = alarm(1, remindAction)
    val whileIdle = alarm(2, remindAction)
    alarms.cancel(onTime)
    alarms.cancel(whileIdle)
    val at = next(reminder() ?: return)
    alarms.setWindow(AlarmManager.RTC_WAKEUP, at, tenMinutes, onTime)
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, whileIdle)
  }

  private fun next(minutes: Int): Long {
    val now = ZonedDateTime.now()
    val today = now.with(LocalTime.of(minutes / 60, minutes % 60))
    return (if (today.isAfter(now)) today else today.plusDays(1)).toInstant().toEpochMilli()
  }

  private fun alarm(code: Int, action: String) =
    PendingIntent.getBroadcast(context, code, Intent(action).setClass(context, DayReceiver::class.java), PendingIntent.FLAG_IMMUTABLE)
}
