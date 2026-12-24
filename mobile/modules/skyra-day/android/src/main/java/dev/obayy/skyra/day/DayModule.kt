package dev.obayy.skyra.day

import android.app.TimePickerDialog
import android.text.format.DateFormat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DayModule : Module() {
  private val day
    get() = Day(appContext.reactContext ?: throw Exceptions.ReactContextLost())

  override fun definition() = ModuleDefinition {
    Name("SkyraDay")

    Function("save") { days: String? -> day.save(days) }
    Function("reminder") { day.reminder() }
    Function("remindAt") { minutes: Int? -> day.remindAt(minutes) }
    Function("canNotify") { day.canNotify() }
    Function("took") { url: String -> day.took(url) }

    AsyncFunction("pickTime") { minutes: Int, promise: Promise ->
      val activity = appContext.throwingActivity
      val picked = TimePickerDialog.OnTimeSetListener { _, hour, minute -> promise.resolve(hour * 60 + minute) }
      TimePickerDialog(activity, picked, minutes / 60, minutes % 60, DateFormat.is24HourFormat(activity)).apply {
        setOnCancelListener { promise.resolve(null) }
        show()
      }
    }.runOnQueue(Queues.MAIN)
  }
}
