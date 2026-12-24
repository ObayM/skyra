package dev.obayy.skyra.day

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class DayReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val day = Day(context)
    if (intent.action == remindAction) day.remind()
    day.refresh()
  }
}
