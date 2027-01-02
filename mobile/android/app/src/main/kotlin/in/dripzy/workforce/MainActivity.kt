package `in`.dripzy.workforce

import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.view.WindowManager
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterFragmentActivity() {
  override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
    super.configureFlutterEngine(flutterEngine)
    MethodChannel(
      flutterEngine.dartExecutor.binaryMessenger,
      "in.dripzy.workforce/settings",
    ).setMethodCallHandler { call, result ->
      when (call.method) {
        "openLocationSettings" -> {
          startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
          result.success(true)
        }
        "openWifiSettings" -> {
          startActivity(Intent(Settings.ACTION_WIFI_SETTINGS))
          result.success(true)
        }
        else -> result.notImplemented()
      }
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // Block screenshots and app-switcher previews in Owner flavor (payroll/IDs).
    if (applicationContext.packageName.endsWith(".owner")) {
      window.setFlags(
        WindowManager.LayoutParams.FLAG_SECURE,
        WindowManager.LayoutParams.FLAG_SECURE,
      )
    }
  }
}
