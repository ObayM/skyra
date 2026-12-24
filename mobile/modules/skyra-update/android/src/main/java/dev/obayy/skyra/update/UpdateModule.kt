package dev.obayy.skyra.update

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class UpdateModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("SkyraUpdate")

    Function("build") { context.packageManager.getPackageInfo(context.packageName, 0).longVersionCode.toInt() }
    Function("version") { context.packageManager.getPackageInfo(context.packageName, 0).versionName }
    Function("onFreeWifi") { onFreeWifi() }
  }

  private fun onFreeWifi(): Boolean {
    val networks = context.getSystemService(ConnectivityManager::class.java)
    val current = networks.getNetworkCapabilities(networks.activeNetwork) ?: return false
    return current.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) && current.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
  }
}
