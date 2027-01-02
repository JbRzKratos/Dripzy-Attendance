import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

const String kDripzyChannelId = 'dripzy_alerts';

final FlutterLocalNotificationsPlugin _localNotifs =
    FlutterLocalNotificationsPlugin();
bool _pushInitialized = false;

@pragma('vm:entry-point')
Future<void> _dripzyBackgroundMessageHandler(RemoteMessage message) async {
  try {
    await Firebase.initializeApp();
  } catch (_) {}
}

/// Initializes Firebase Cloud Messaging + high-priority Android local alerts.
/// Returns the current FCM registration token, or null if unavailable.
Future<String?> initDripzyPush({
  void Function(String token)? onTokenRefresh,
}) async {
  try {
    if (!_pushInitialized) {
      await Firebase.initializeApp();
      FirebaseMessaging.onBackgroundMessage(_dripzyBackgroundMessageHandler);

      const settings = InitializationSettings(
        android: AndroidInitializationSettings('@mipmap/ic_launcher'),
      );
      await _localNotifs.initialize(settings: settings);

      // Explicitly create the high-priority heads-up channel BEFORE the first
      // background/killed-app FCM notification arrives on Android 8+.
      final androidPlugin = _localNotifs
          .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin
          >();
      await androidPlugin?.createNotificationChannel(
        const AndroidNotificationChannel(
          kDripzyChannelId,
          'DRIPZY Alerts',
          description: 'Shift, leave, attendance, and payslip notifications',
          importance: Importance.high,
        ),
      );

      await FirebaseMessaging.instance.requestPermission(
        alert: true,
        badge: true,
        sound: true,
      );

      FirebaseMessaging.onMessage.listen((RemoteMessage msg) async {
        final title = msg.notification?.title ?? 'DRIPZY';
        final body = msg.notification?.body ?? '';
        if (body.isEmpty) return;
        try {
          await _localNotifs.show(
            id: msg.hashCode & 0x7fffffff,
            title: title,
            body: body,
            notificationDetails: const NotificationDetails(
              android: AndroidNotificationDetails(
                kDripzyChannelId,
                'DRIPZY Alerts',
                channelDescription:
                    'Shift, leave, attendance, and payslip notifications',
                importance: Importance.high,
                priority: Priority.high,
                color: Color(0xffefb243),
              ),
            ),
          );
        } catch (_) {}
      });

      _pushInitialized = true;
    }

    if (onTokenRefresh != null) {
      FirebaseMessaging.instance.onTokenRefresh.listen(onTokenRefresh);
    }

    return await FirebaseMessaging.instance.getToken();
  } catch (_) {
    // Push is best-effort and must never block app launch or attendance.
    return null;
  }
}
