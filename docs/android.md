# Android development previews

Both packages are signed with a development key and use new package IDs. Do not distribute these APKs to staff or enter real credentials.

## Owner preview over USB

1. Start the local dashboard on the development PC.
2. Use a test Android phone you own. Enable developer options by tapping **Build number** seven times, then enable **USB debugging**. Connect it by a data cable and authorize only your own computer.
3. Open PowerShell in this project folder. With only that test device connected, run the following commands.

```powershell
.\.tools\sdk\platform-tools\adb.exe devices
.\.tools\sdk\platform-tools\adb.exe reverse tcp:5180 tcp:5180
.\.tools\sdk\platform-tools\adb.exe install -r .\mobile\build\app\outputs\flutter-apk\app-owner-debug.apk
```

4. Open **Dripzy Owner**. It displays the same local test workspace as the PC. Anyone using that USB connection has development owner access. Keep the cable connected only during your test.
5. Run `.\.tools\sdk\platform-tools\adb.exe reverse --remove tcp:5180`, unplug the device and disable USB debugging after testing.

## Staff preview

1. The APK is in mobile/build/app/outputs/flutter-apk/app-staff-debug.apk. Use the same adb install command with the staff file. No gallery picker is provided.
2. Away from the configured gateway, check that the app stays locked. For connected testing, the cafe gateway must be configured first. Enter its HTTPS URL on the debug screen. Use a test account only.
3. Connect to the authorized Wi-Fi, enable location services for the Wi-Fi name check and grant location permission. The network name alone cannot log you in. The gateway validates credentials.
4. The owner opens **Employees → Activate → Generate code**. Share the short-lived code privately with the test employee. They enter their staff ID, choose a password of at least ten characters and enter the activation code. Subsequent sign-ins use the staff ID and password. Codes expire in 15 minutes. Sessions also expire after 15 minutes.
5. At the scheduled shift, choose **Check in**. Grant front camera permission. Start with one well-lit neutral face and follow the smile or turn prompt. Check the dashboard for the new attendance and watermark. Repeat with **Check out**. This is a basic client-side movement screen, not recognition or certified liveness. For a failed check or accommodation use **Requests → Verification** and have an authorized person review the case.
6. Try **My shifts**, **Requests**, **Salary** and notifications. Disconnect Wi-Fi and verify that the screen locks. Retest with no internet, denied permissions and a different network before any pilot.

## Building

Use a current Flutter SDK with Java 17 and Android compile SDK 37. From mobile run `flutter pub get`, `flutter analyze`, `flutter test` and the flavor-specific commands.

```
flutter build apk --debug --flavor staff -t lib/staff.dart
flutter build apk --debug --flavor owner -t lib/owner.dart
```

For a future release provision DRIPZY_KEYSTORE, DRIPZY_STORE_PASSWORD, DRIPZY_KEY_ALIAS and DRIPZY_KEY_PASSWORD in a protected build environment. Use --release plus --dart-define=ADMIN_URL=https://... for owner and --dart-define=GATEWAY_URL=https://... with --dart-define=STAFF_WIFI=DRIPZY for staff. Never embed the Wi-Fi password or backend secrets. The current debug-only gateway entry field is omitted in release builds. Validate camera permission handling, reconnect, PDF downloads in Android WebView and the signed release on physical devices before rollout.
