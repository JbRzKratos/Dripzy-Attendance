import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show Clipboard, ClipboardData, MethodChannel, rootBundle;
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:material_ui/material_ui.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:network_info_plus/network_info_plus.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:http/http.dart' as http;
import 'package:http/io_client.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'gateway_discovery.dart';
import 'payslip_pdf.dart';
import 'push_service.dart';
import 'selfie.dart';

const Color kEspresso = Color(0xff181410);
const Color kEspresso2 = Color(0xff251c13);
const Color kGold = Color(0xffefb243);
const Color kGoldDeep = Color(0xff8c5509);
const Color kGoldSoft = Color(0xfffff2d6);
const Color kCream = Color(0xfff7f3eb);
const Color kMint = Color(0xff0f8f63);
const Color kMintSoft = Color(0xffe0f6ed);
const Color kRose = Color(0xffc93b2e);
const Color kRoseSoft = Color(0xffffece8);
const Color kMuted = Color(0xff6f6557);

void main() => runApp(
  MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: kGold,
        primary: kGold,
        surface: const Color(0xfffffdf9),
      ),
      scaffoldBackgroundColor: kCream,
      cardTheme: CardThemeData(
        color: const Color(0xfffffdf9),
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: Color(0xffe9e1d2)),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: kEspresso,
        indicatorColor: const Color(0x38efb243),
        iconTheme: WidgetStateProperty.resolveWith(
          (states) => IconThemeData(
            color: states.contains(WidgetState.selected)
                ? const Color(0xffffc85f)
                : const Color(0xffbcae98),
          ),
        ),
        labelTextStyle: WidgetStateProperty.resolveWith(
          (states) => TextStyle(
            fontSize: 11,
            fontWeight: states.contains(WidgetState.selected)
                ? FontWeight.w700
                : FontWeight.w500,
            color: states.contains(WidgetState.selected)
                ? const Color(0xffffc85f)
                : const Color(0xffbcae98),
          ),
        ),
      ),
    ),
    home: const Staff(),
  ),
);

const blocked =
    'Please connect to the authorized DRIPZY Wi-Fi network to access the staff application.';
const int kStaffBuild = 11;
const MethodChannel _settingsChannel = MethodChannel(
  'in.dripzy.workforce/settings',
);
const String _kDeviceKey = 'dripzy_staff_device';
const String _kTokenKey = 'dripzy_staff_token';
const String _kCodeKey = 'dripzy_staff_code';
const String _kGatewayUrlKey = 'dripzy_staff_gateway_url';
const String _kSeenNoticeKey = 'dripzy_staff_last_notice';
const String kUpdateCheckUrl = String.fromEnvironment(
  'UPDATE_CHECK_URL',
  defaultValue:
      'https://dripzy-workforce.dripzy-attendance.workers.dev/app-version.json',
);

String date(int n) => DateTime.now()
    .toUtc()
    .add(Duration(days: n, minutes: 330))
    .toIso8601String()
    .substring(0, 10);

String money(num n) => '₹${(n / 100).toStringAsFixed(2)}';

String fmtIstTime(dynamic iso) {
  if (iso == null) return '—';
  final dt = DateTime.tryParse(iso.toString());
  if (dt == null) return '—';
  final ist = dt.toUtc().add(const Duration(minutes: 330));
  final h = ist.hour % 12 == 0 ? 12 : ist.hour % 12;
  final m = ist.minute.toString().padLeft(2, '0');
  final ap = ist.hour >= 12 ? 'PM' : 'AM';
  return '$h:$m $ap';
}

typedef Json = Map<String, dynamic>;

class Staff extends StatefulWidget {
  const Staff({super.key});
  @override
  State<Staff> createState() => _StaffState();
}

class _StaffState extends State<Staff> with WidgetsBindingObserver {
  final wifi = TextEditingController(
    text: const String.fromEnvironment('STAFF_WIFI', defaultValue: 'DRIPZY'),
  );
  final endpoint = TextEditingController(
    text: const String.fromEnvironment('GATEWAY_URL'),
  );
  final code = TextEditingController(),
      password = TextEditingController(),
      activation = TextEditingController(),
      reason = TextEditingController(),
      amount = TextEditingController(),
      preference = TextEditingController(),
      start = TextEditingController(text: date(0)),
      end = TextEditingController(text: date(0));
  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  final FlutterLocalNotificationsPlugin _notifs =
      FlutterLocalNotificationsPlugin();
  int _lastNoticeId = 0;
  bool _notifsReady = false;

  String device = base64Url.encode(
    List.generate(24, (_) => Random.secure().nextInt(256)),
  );
  final VerificationProvider provider = MovementScreen();
  http.Client? _client;
  Timer? timer;
  StreamSubscription<List<ConnectivityResult>>? sub;
  bool verified = false, busy = false, checking = false;
  int tab = 0, epoch = 0;
  Json? data;
  String token = '', message = '', kind = 'Week off', _wifiFixAction = '';
  String updateVersion = '', updateUrl = '', updateNotes = '';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    sub = Connectivity().onConnectivityChanged.listen((v) {
      if (!v.contains(ConnectivityResult.wifi)) lock();
    });
    timer = Timer.periodic(const Duration(seconds: 6), (_) => check());
    _initNotifications();
    _checkForUpdate();
    _restoreSession();
  }

  Future<void> _initNotifications() async {
    try {
      const settings = InitializationSettings(
        android: AndroidInitializationSettings('@mipmap/ic_launcher'),
      );
      await _notifs.initialize(settings: settings);
      final saved = await _storage.read(key: _kSeenNoticeKey);
      _lastNoticeId = int.tryParse(saved ?? '') ?? 0;
      _notifsReady = true;
    } catch (_) {
      // Notifications are strictly best-effort and never block attendance.
    }
  }

  Future<void> _notifyNewNotices(List notices) async {
    if (!_notifsReady || notices.isEmpty) return;
    int maxId = _lastNoticeId;
    final fresh = <Json>[];
    for (final raw in notices) {
      final n = raw as Json;
      final id = (n['id'] as num?)?.toInt() ?? 0;
      if (id > _lastNoticeId) {
        if (_lastNoticeId > 0) fresh.add(n);
        if (id > maxId) maxId = id;
      }
    }
    if (maxId > _lastNoticeId) {
      _lastNoticeId = maxId;
      try {
        await _storage.write(key: _kSeenNoticeKey, value: '$maxId');
      } catch (_) {}
    }
    for (final n in fresh.take(3)) {
      try {
        await _notifs.show(
          id: (n['id'] as num?)?.toInt() ?? 0,
          title: 'DRIPZY Staff',
          body: n['body'].toString(),
          notificationDetails: const NotificationDetails(
            android: AndroidNotificationDetails(
              'dripzy_alerts',
              'DRIPZY Alerts',
              channelDescription: 'Shift, leave, and payslip notifications',
              importance: Importance.high,
              priority: Priority.high,
              color: kGold,
            ),
          ),
        );
      } catch (_) {}
    }
  }

  Future<void> _restoreSession() async {
    try {
      final savedDevice = await _storage.read(key: _kDeviceKey);
      if (savedDevice != null && savedDevice.length >= 20) {
        device = savedDevice;
      } else {
        await _storage.write(key: _kDeviceKey, value: device);
      }
      final savedCode = await _storage.read(key: _kCodeKey);
      if (savedCode != null && savedCode.isNotEmpty && mounted) {
        code.text = savedCode;
      }
      final savedUrl = await _storage.read(key: _kGatewayUrlKey);
      if (savedUrl != null && savedUrl.startsWith('https://') && mounted) {
        endpoint.text = savedUrl;
      }
      final savedToken = await _storage.read(key: _kTokenKey);
      if (savedToken != null && savedToken.isNotEmpty) {
        token = savedToken;
        if (await Permission.locationWhenInUse.isGranted && await network()) {
          final okUrl = await _resolveGateway();
          if (okUrl != null && mounted) {
            setState(() => verified = true);
            await refresh();
          }
        }
      }
    } catch (_) {}
  }

  Future<void> _saveSession(String newToken, String staffCode) async {
    token = newToken;
    try {
      await _storage.write(key: _kDeviceKey, value: device);
      await _storage.write(key: _kTokenKey, value: newToken);
      await _storage.write(key: _kCodeKey, value: staffCode);
    } catch (_) {}
  }

  Future<void> _clearStoredToken() async {
    token = '';
    try {
      await _storage.delete(key: _kTokenKey);
    } catch (_) {}
  }

  Future<void> signOut() async {
    await _clearStoredToken();
    lock(clearToken: true);
  }

  Future<void> _checkForUpdate({bool manual = false}) async {
    final uri = Uri.tryParse(kUpdateCheckUrl);
    if (uri == null || uri.scheme != 'https') return;
    try {
      final res = await http.get(uri).timeout(const Duration(seconds: 6));
      if (res.statusCode != 200) return;
      final body = jsonDecode(res.body) as Json;
      final info = body['staff'] as Json?;
      if (info == null) return;
      final remoteBuild = (info['build'] as num?)?.toInt() ?? 0;
      final url = (info['downloadUrl'] as String? ?? '').trim();
      final urlUri = Uri.tryParse(url);
      if (remoteBuild > kStaffBuild &&
          urlUri != null &&
          urlUri.scheme == 'https' &&
          mounted) {
        setState(() {
          updateVersion = (info['version'] as String? ?? 'new').trim();
          updateUrl = url;
          updateNotes = (info['notes'] as String? ?? '').trim();
        });
      } else if (manual && mounted) {
        setState(() => message = 'Dripzy Staff is up to date.');
      }
    } catch (_) {
      if (manual && mounted) {
        setState(() => message = 'Unable to check updates right now.');
      }
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s == AppLifecycleState.resumed) {
      if (verified) {
        check();
      } else if (token.isNotEmpty) {
        _restoreSession();
      }
    }
  }

  @override
  void dispose() {
    timer?.cancel();
    sub?.cancel();
    _client?.close();
    WidgetsBinding.instance.removeObserver(this);
    for (final c in [
      wifi,
      endpoint,
      code,
      password,
      activation,
      reason,
      amount,
      preference,
      start,
      end,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  void lock({bool clearToken = false}) {
    if (!mounted) return;
    epoch++;
    if (clearToken) {
      token = '';
      code.clear();
    }
    password.clear();
    activation.clear();
    Navigator.of(context).popUntil((r) => r.isFirst);
    setState(() {
      verified = false;
      tab = 0;
      data = null;
      message = '';
    });
  }

  Future<bool> network() async => (await _diagnoseNetwork()) == null;

  /// Returns null when the phone is strictly verified on the authorized cafe Wi-Fi.
  /// Otherwise returns a plain-English reason and sets [_wifiFixAction].
  Future<String?> _diagnoseNetwork() async {
    final target = Uri.tryParse(endpoint.text.trim());
    if (target == null ||
        target.scheme != 'https' ||
        target.host.isEmpty ||
        target.userInfo.isNotEmpty ||
        wifi.text.trim().isEmpty) {
      _wifiFixAction = '';
      return 'Gateway address is missing. Contact the owner.';
    }
    final conn = await Connectivity().checkConnectivity();
    if (!conn.contains(ConnectivityResult.wifi)) {
      _wifiFixAction = 'wifi';
      return 'Not connected to Wi-Fi. Connect to "${wifi.text.trim()}" Wi-Fi first.';
    }
    final perm = await Permission.locationWhenInUse.status;
    if (!perm.isGranted) {
      _wifiFixAction = 'app';
      return 'Allow Location permission (with Precise location ON) so Android can verify "${wifi.text.trim()}" Wi-Fi.';
    }
    final svc = await Permission.locationWhenInUse.serviceStatus;
    if (svc != ServiceStatus.enabled) {
      _wifiFixAction = 'gps';
      return 'Location (GPS) is turned OFF. Turn it ON so Android can read the "${wifi.text.trim()}" Wi-Fi name.';
    }
    final rawName = await NetworkInfo().getWifiName();
    final detected = (rawName ?? '').replaceAll('"', '').trim();
    if (detected.isEmpty || detected.toLowerCase() == '<unknown ssid>') {
      _wifiFixAction = 'app';
      return 'Android hid the Wi-Fi name. Enable "Use precise location" for Dripzy Staff and make sure Location (GPS) is ON.';
    }
    if (detected.toLowerCase() != wifi.text.trim().toLowerCase()) {
      _wifiFixAction = 'wifi';
      return 'Connected to "$detected". Please switch to "${wifi.text.trim()}" Wi-Fi.';
    }
    _wifiFixAction = '';
    return null;
  }

  Future<void> _openFixSetting() async {
    try {
      if (_wifiFixAction == 'gps') {
        await _settingsChannel.invokeMethod('openLocationSettings');
      } else if (_wifiFixAction == 'wifi') {
        await _settingsChannel.invokeMethod('openWifiSettings');
      } else if (_wifiFixAction == 'app') {
        await openAppSettings();
      }
    } catch (_) {
      await openAppSettings();
    }
  }

  Future<http.Client> _httpClient() async {
    if (_client != null) return _client!;
    try {
      final certBytes = await rootBundle.load('assets/cafe_ca.crt');
      final ctx = SecurityContext(withTrustedRoots: true);
      ctx.setTrustedCertificatesBytes(certBytes.buffer.asUint8List());
      _client = IOClient(HttpClient(context: ctx));
      return _client!;
    } catch (_) {}
    _client = http.Client();
    return _client!;
  }

  Future<bool> _probeUrl(String url) async {
    try {
      final client = await _httpClient();
      final res = await client
          .post(
            Uri.parse(url),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({'op': 'ping', 'device': device}),
          )
          .timeout(const Duration(milliseconds: 900));
      if (res.statusCode != 200) return false;
      final body = jsonDecode(res.body) as Json;
      return body['wifi'] == wifi.text;
    } catch (_) {
      return false;
    }
  }

  /// Auto-discovers the cafe PC gateway across Ethernet <-> Wi-Fi or DHCP changes
  /// while keeping strict private CA certificate pinning (assets/cafe_ca.crt).
  Future<String?> _resolveGateway() async {
    final savedUrl = await _storage.read(key: _kGatewayUrlKey);
    final wifiIp = await NetworkInfo().getWifiIP();
    final found = await discoverGatewayUrl(
      cachedUrl: savedUrl,
      defaultUrl: endpoint.text.trim().isNotEmpty
          ? endpoint.text.trim()
          : const String.fromEnvironment('GATEWAY_URL'),
      wifiIp: wifiIp,
      probe: _probeUrl,
    );
    if (found != null) {
      endpoint.text = found;
      try {
        await _storage.write(key: _kGatewayUrlKey, value: found);
      } catch (_) {}
    }
    return found;
  }

  Future<Json> send(String op, [Json p = const {}, bool retried = false]) async {
    final version = epoch;
    if (!await network()) {
      lock();
      throw blocked;
    }
    final client = await _httpClient();
    http.Response r;
    try {
      r = await client
          .post(
            Uri.parse(endpoint.text.trim()),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({
              'op': op,
              'p': p,
              'device': device,
              'token': token,
            }),
          )
          .timeout(Duration(seconds: op == 'punch' ? 25 : 6));
    } catch (e) {
      // If cafe PC switched Ethernet <-> Wi-Fi mid-shift, auto-rediscover once.
      if (!retried && op != 'ping') {
        final nextUrl = await _resolveGateway();
        if (nextUrl != null && mounted && version == epoch) {
          return send(op, p, true);
        }
      }
      rethrow;
    }
    if (version != epoch || !await network()) {
      lock();
      throw blocked;
    }
    final result = jsonDecode(r.body) as Json;
    if (r.statusCode == 401) {
      await _clearStoredToken();
      lock(clearToken: true);
    }
    if (r.statusCode != 200 || result['error'] != null) {
      throw result['error'] ?? 'Gateway unavailable';
    }
    return result;
  }

  Future<void> check() async {
    if (!verified || checking || busy) return;
    checking = true;
    try {
      if (token.isNotEmpty) {
        await refresh();
      } else {
        await send('ping');
      }
    } catch (_) {
      lock();
    } finally {
      checking = false;
    }
  }

  bool _fcmRegistered = false;

  Future<void> _syncPushToken() async {
    if (_fcmRegistered || token.isEmpty) return;
    try {
      final fcmToken = await initDripzyPush(
        onTokenRefresh: (nextToken) async {
          if (token.isNotEmpty) {
            try {
              await send('register_push_token', {
                'token': nextToken,
                'platform': 'android',
              });
            } catch (_) {}
          }
        },
      );
      if (fcmToken != null && fcmToken.length >= 20 && token.isNotEmpty) {
        await send('register_push_token', {
          'token': fcmToken,
          'platform': 'android',
        });
        _fcmRegistered = true;
      }
    } catch (_) {}
  }

  Future<void> refresh() async {
    final value = await send('snapshot', {'day': date(-31), 'until': date(31)});
    if (mounted) {
      setState(() => data = value);
      await _notifyNewNotices((value['notices'] as List?) ?? []);
      unawaited(_syncPushToken());
    }
  }

  Future<void> run(Future<void> Function() work) async {
    if (busy) return;
    setState(() {
      busy = true;
      message = '';
    });
    try {
      await work();
    } catch (e) {
      if (mounted) {
        setState(
          () => message = e is String
              ? e
              : kDebugMode
              ? 'Debug error: $e'
              : 'Unable to reach the cafe gateway. Check your network.',
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _downloadPayslip(Json p) async {
    final db = data!;
    final e = db['employees'][0] as Json;
    final branch = db['branch'] as Json;
    final details = (p['details'] as Json?) ?? {};
    final startStr = p['start'].toString();
    final endStr = (p['end'] ?? startStr).toString();
    final startDt = DateTime.tryParse(startStr);
    final endDt = DateTime.tryParse(endStr);
    final cycleDays = (details['days'] as num?)?.toInt() ??
        (startDt != null && endDt != null
            ? endDt.difference(startDt).inDays + 1
            : null);
    final empDays = (db['days'] as List)
        .where(
          (d) =>
              d['day'].toString().compareTo(startStr) >= 0 &&
              d['day'].toString().compareTo(endStr) <= 0,
        )
        .toList();
    final savedLeave =
        details['paid'] != null || details['unpaid'] != null
        ? ((details['paid'] as num?)?.toInt() ?? 0) +
              ((details['unpaid'] as num?)?.toInt() ?? 0)
        : null;
    final outstandingAdv = (db['advances'] as List).fold<num>(
      0,
      (sum, a) => sum + ((a['outstanding'] as num?) ?? 0),
    );
    final bytes = await buildOfficialDripzyPayslipPdf(
      OfficialPayslipData(
        employeeName: e['name'].toString(),
        code: e['code'].toString(),
        position: (details['position'] ?? e['position'] ?? 'Staff').toString(),
        joined: (e['joined'] ?? '').toString(),
        basis: (details['basis'] ?? e['salary']?['basis'] ?? 'Monthly')
            .toString(),
        branch: (branch['name'] ?? 'Dripzy_Kitchen').toString(),
        address: (branch['address'] ?? 'Tiruvallur, Tamil Nadu, India')
            .toString(),
        periodStart: startStr,
        periodEnd: endStr,
        stage: (p['stage'] ?? 'Draft').toString(),
        cycleDays: cycleDays,
        scheduled:
            (details['scheduled'] as num?)?.toInt() ??
            (empDays.isEmpty
                ? null
                : empDays.where((d) => d['off_kind'] == null).length),
        present:
            (details['present'] as num?)?.toInt() ??
            (empDays.isEmpty
                ? null
                : empDays
                      .where(
                        (d) => RegExp(
                          r'Present|Late|Early|Manual',
                        ).hasMatch(d['status'].toString()),
                      )
                      .length),
        weekOff:
            (details['offs'] as num?)?.toInt() ??
            (empDays.isEmpty
                ? null
                : empDays.where((d) => d['off_kind'] == 'Week off').length),
        leave:
            savedLeave ??
            (empDays.isEmpty
                ? null
                : empDays
                      .where((d) => d['status'].toString().contains('leave'))
                      .length),
        absent:
            (details['absent'] as num?)?.toInt() ??
            (empDays.isEmpty
                ? null
                : empDays
                      .where((d) => d['status'].toString().contains('bsen'))
                      .length),
        contract: (details['contract'] as num?) ??
            (details['gross'] as num?) ??
            0,
        gross: (details['gross'] as num?) ?? 0,
        allowance: (details['allowance'] as num?) ?? 0,
        ot: (details['ot'] as num?) ?? 0,
        bonus: (details['bonus'] as num?) ?? 0,
        deduction: (details['deduction'] as num?) ?? 0,
        advance: (details['advance'] as num?) ?? 0,
        statutory: (details['statutory'] as num?) ?? 0,
        adjustment: (details['adjustment'] as num?) ?? 0,
        outstandingAdvance: outstandingAdv,
        net: (p['net'] as num?) ?? 0,
      ),
    );
    final dir = await getTemporaryDirectory();
    final fileName = 'DRIPZY-Payslip-${e['code']}-$startStr.pdf';
    final file = File('${dir.path}/$fileName');
    await file.writeAsBytes(bytes, flush: true);
    await SharePlus.instance.share(
      ShareParams(
        files: [XFile(file.path, mimeType: 'application/pdf', name: fileName)],
        subject: 'DRIPZY Payslip $startStr',
        text: 'Official DRIPZY salary payslip for $startStr to $endStr.',
      ),
    );
  }

  Future<void> _showChangePasswordDialog() async {
    final currentCtrl = TextEditingController();
    final newCtrl = TextEditingController();
    final confirmCtrl = TextEditingController();
    final e = data!['employees'][0] as Json;
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Change password'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: currentCtrl,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Current password'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: newCtrl,
              obscureText: true,
              decoration: const InputDecoration(
                labelText: 'New password (min 10 chars)',
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: confirmCtrl,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Confirm new password'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: kGold,
              foregroundColor: kEspresso,
            ),
            onPressed: () async {
              final cur = currentCtrl.text;
              final nw = newCtrl.text;
              final cf = confirmCtrl.text;
              Navigator.pop(ctx);
              await run(() async {
                if (nw.length < 10) throw 'New password must be at least 10 characters.';
                if (nw != cf) throw 'New passwords do not match.';
                final res = await send('change_password', {
                  'code': e['code'].toString(),
                  'currentPassword': cur,
                  'newPassword': nw,
                });
                if (res['token'] is String) {
                  await _saveSession(
                    res['token'] as String,
                    e['code'].toString(),
                  );
                }
                message = 'Password updated successfully.';
              });
            },
            child: const Text('Update'),
          ),
        ],
      ),
    );
    currentCtrl.dispose();
    newCtrl.dispose();
    confirmCtrl.dispose();
  }

  Future<void> punch(String action) async {
    final ticket = await send('challenge', {'kind': action});
    if (!mounted) return;
    final jpeg = await provider.capture(context, ticket['challenge']);
    if (jpeg == null) return;
    await send('punch', {
      'ticket': ticket['ticket'],
      'jpeg': jpeg,
      'kind': action,
    });
    await refresh();
    message = 'Attendance recorded.';
  }

  Widget _badge(String text, {Color bg = kGoldSoft, Color fg = kGoldDeep}) =>
      Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(99),
        ),
        child: Text(
          text,
          style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: fg),
        ),
      );

  Widget _statusBadge(String status) {
    if (RegExp(r'Present|Manual|Approved|Paid|Week off').hasMatch(status)) {
      return _badge(status, bg: kMintSoft, fg: kMint);
    }
    if (RegExp(r'Absent|Rejected|Missing|Provisional|Early|Unpaid')
        .hasMatch(status)) {
      return _badge(status, bg: kRoseSoft, fg: kRose);
    }
    return _badge(status);
  }

  Widget field(TextEditingController c, String name, {bool secret = false}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 13),
        child: TextField(
          controller: c,
          obscureText: secret,
          enableSuggestions: !secret,
          autocorrect: false,
          decoration: InputDecoration(
            labelText: name,
            filled: true,
            fillColor: const Color(0xfffffdf9),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
        ),
      );

  Widget button(
    String label,
    Future<void> Function() fn, {
    IconData? icon,
    Color bg = kGold,
    Color fg = kEspresso,
  }) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: FilledButton.icon(
      style: FilledButton.styleFrom(
        backgroundColor: bg,
        foregroundColor: fg,
        minimumSize: const Size.fromHeight(52),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(13)),
      ),
      onPressed: busy ? null : () => run(fn),
      icon: Icon(icon ?? Icons.arrow_forward, size: 20),
      label: Text(
        label,
        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
      ),
    ),
  );

  Widget tile(String name, String text, {Widget? trailing, IconData? icon}) =>
      Card(
        child: ListTile(
          leading: icon == null
              ? null
              : CircleAvatar(
                  backgroundColor: kGoldSoft,
                  foregroundColor: kGoldDeep,
                  child: Icon(icon, size: 20),
                ),
          title: Text(
            name,
            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
          ),
          subtitle: Text(text, style: const TextStyle(color: kMuted)),
          trailing: trailing,
        ),
      );

  List<Widget> home() {
    final db = data!, e = db['employees'][0] as Json, rows = db['days'] as List;
    final today = rows.where((r) => r['day'] == db['today']).firstOrNull;
    final now = DateTime.parse(db['now'])
        .toUtc()
        .add(const Duration(minutes: 330));
    final shift = (db['shifts'] as List)
        .where((s) => s['id'] == today?['shift'])
        .firstOrNull;
    final nameStr = e['name'].toString();
    final init = nameStr
        .trim()
        .split(RegExp(r'\s+'))
        .take(2)
        .map((s) => s.isEmpty ? '' : s[0].toUpperCase())
        .join();
    return [
      Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(20),
          gradient: const LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [kEspresso, kEspresso2],
          ),
          border: Border.all(color: const Color(0x44efb243)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                CircleAvatar(
                  radius: 24,
                  backgroundColor: kGold,
                  foregroundColor: kEspresso,
                  child: Text(
                    init.isEmpty ? 'D' : init,
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 16,
                    ),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        nameStr,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 20,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      Text(
                        "${e['code']} · ${e['position']}",
                        style: const TextStyle(
                          color: Color(0xffd6cbb7),
                          fontSize: 12.5,
                        ),
                      ),
                    ],
                  ),
                ),
                _badge(
                  '${now.toIso8601String().substring(11, 16)} IST',
                  bg: const Color(0x28efb243),
                  fg: const Color(0xffffc85f),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: const Color(0x14ffffff),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      today?['shift_name'] ?? 'No shift today',
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  Text(
                    shift == null
                        ? 'Check roster'
                        : "${shift['starts'].toString().substring(0, 5)} – ${shift['ends'].toString().substring(0, 5)}",
                    style: const TextStyle(
                      color: Color(0xffffc85f),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
      const SizedBox(height: 12),
      if (today != null)
        tile(
          "Today's Status",
          "In: ${fmtIstTime(today['arrival'])}  ·  Out: ${fmtIstTime(today['departure'])}",
          icon: Icons.schedule,
          trailing: _statusBadge(today['status'].toString()),
        ),
      const SizedBox(height: 6),
      Row(
        children: [
          Expanded(
            child: button(
              'Check in',
              () => punch('In'),
              icon: Icons.login,
              bg: kMint,
              fg: Colors.white,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: button(
              'Check out',
              () => punch('Out'),
              icon: Icons.logout,
              bg: kEspresso,
              fg: kGold,
            ),
          ),
        ],
      ),
      const Padding(
        padding: EdgeInsets.symmetric(vertical: 6),
        child: Text(
          'If a selfie check fails, submit a Verification request under Requests for manual review.',
          style: TextStyle(fontSize: 12, color: kMuted),
          textAlign: TextAlign.center,
        ),
      ),
      const Divider(height: 24),
      const Text(
        'Recent Notifications',
        style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
      ),
      const SizedBox(height: 6),
      for (final n in (db['notices'] as List).take(8))
        tile(
          n['body'].toString(),
          n['created'].toString().substring(0, 10),
          icon: Icons.notifications_outlined,
        ),
      if ((db['notices'] as List).isEmpty)
        const Padding(
          padding: EdgeInsets.all(10),
          child: Text('No notifications yet.', style: TextStyle(color: kMuted)),
        ),
      const SizedBox(height: 10),
      Card(
        child: ListTile(
          leading: const CircleAvatar(
            backgroundColor: kGoldSoft,
            foregroundColor: kGoldDeep,
            child: Icon(Icons.lock_reset, size: 20),
          ),
          title: const Text(
            'Account & Security',
            style: TextStyle(fontWeight: FontWeight.w700),
          ),
          subtitle: Text(
            "${e['phone']} · Change your password anytime",
            style: const TextStyle(color: kMuted),
          ),
          trailing: TextButton(
            onPressed: busy ? null : _showChangePasswordDialog,
            child: const Text('Change password'),
          ),
        ),
      ),
    ];
  }

  List<Widget> request() => [
    DropdownButtonFormField<String>(
      initialValue: kind,
      decoration: InputDecoration(
        labelText: 'Request type',
        filled: true,
        fillColor: const Color(0xfffffdf9),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      ),
      items: [
        for (final k in [
          'Week off',
          'Planned leave',
          'Unplanned leave',
          'Advance',
          'Verification',
          'Dispute',
          'Swap',
        ])
          DropdownMenuItem(value: k, child: Text(k)),
      ],
      onChanged: (v) => setState(() => kind = v!),
    ),
    const SizedBox(height: 14),
    field(
      start,
      kind == 'Advance' ? 'First repayment date YYYY-MM-DD' : 'From YYYY-MM-DD',
    ),
    if (kind.contains('leave')) field(end, 'Through YYYY-MM-DD'),
    if (kind == 'Advance') ...[
      field(amount, 'Amount in whole rupees'),
      field(preference, 'Repayment preference'),
    ],
    field(reason, kind == 'Swap' ? 'Requested shift and reason' : 'Reason'),
    button('Send request', () async {
      if (reason.text.trim().isEmpty) throw 'Enter a reason.';
      if (kind == 'Advance' &&
          ((int.tryParse(amount.text) ?? 0) <= 0 ||
              preference.text.trim().isEmpty)) {
        throw 'Enter amount and repayment preference.';
      }
      await send('request', {
        'day': start.text,
        'until': kind.contains('leave') ? end.text : start.text,
        'kind': kind,
        'reason': reason.text,
        if (kind == 'Advance') 'amount': int.parse(amount.text) * 100,
        'preference': preference.text,
      });
      reason.clear();
      await refresh();
      message = 'Request sent.';
    }, icon: Icons.send),
    const SizedBox(height: 12),
    const Text(
      'My Requests',
      style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
    ),
    const SizedBox(height: 6),
    for (final r in data!['requests'])
      tile(
        r['kind'].toString(),
        "${r['first_day']} · ${r['reason'] ?? ''}",
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            _statusBadge(r['status'].toString()),
            if (r['status'] == 'Pending') ...[
              const SizedBox(width: 6),
              TextButton(
                style: TextButton.styleFrom(foregroundColor: kRose),
                onPressed: busy
                    ? null
                    : () => run(() async {
                        await send('cancel_request', {'id': r['id']});
                        await refresh();
                        message = 'Request canceled.';
                      }),
                child: const Text('Cancel'),
              ),
            ],
          ],
        ),
      ),
  ];

  List<Widget> salaryTab() {
    final e = data!['employees'][0] as Json;
    final payrollList = (data!['payroll'] as List)
        .where((p) => p['stage'] == 'Approved' || p['stage'] == 'Paid')
        .toList();
    final ledgerList = (data!['ledger'] as List?) ?? [];
    return [
      if (e['salary'] != null)
        tile(
          'Contract rate (${e['salary']['basis']})',
          money(e['salary']['base']),
          icon: Icons.payments_outlined,
        ),
      for (final a in data!['advances'])
        tile(
          'Salary Advance',
          "Principal ${money(a['principal'])} · Outstanding ${money(a['outstanding'])}",
          icon: Icons.account_balance_wallet_outlined,
        ),
      if (ledgerList.isNotEmpty) ...[
        const SizedBox(height: 10),
        const Text(
          'Advance Repayment History',
          style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
        ),
        const SizedBox(height: 6),
        for (final l in ledgerList)
          tile(
            "${l['kind']} · ${money((l['amount'] as num).abs())}",
            "${l['day']} · ${l['reason']}",
            icon: Icons.receipt_long_outlined,
          ),
      ],
      const SizedBox(height: 12),
      const Text(
        'Official Payslips',
        style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
      ),
      const SizedBox(height: 6),
      for (final p in payrollList)
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Text(
                          "${p['start']}",
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 15,
                          ),
                        ),
                        const SizedBox(width: 8),
                        _statusBadge(p['stage'].toString()),
                      ],
                    ),
                    FilledButton.tonalIcon(
                      style: FilledButton.styleFrom(
                        backgroundColor: kGoldSoft,
                        foregroundColor: kGoldDeep,
                      ),
                      onPressed: busy
                          ? null
                          : () => run(() => _downloadPayslip(p)),
                      icon: const Icon(Icons.picture_as_pdf, size: 18),
                      label: const Text('PDF'),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                if (p['details']['position'] != null)
                  Text(
                    "Role: ${p['details']['position']}  ·  Week off: ${p['details']['offs'] ?? 0}  ·  Unpaid leave: ${p['details']['unpaid'] ?? 0}  ·  Absent: ${p['details']['absent'] ?? 0}",
                    style: const TextStyle(fontSize: 12, color: kMuted),
                  ),
                const SizedBox(height: 4),
                Text(
                  "Base ${money(p['details']['gross'])} · Ded ${money(p['details']['deduction'])} · Advance ${money(p['details']['advance'])}",
                  style: const TextStyle(fontSize: 12.5, color: kMuted),
                ),
                const SizedBox(height: 4),
                Text(
                  "Net Payable: ${money(p['net'])}",
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                    color: kEspresso,
                  ),
                ),
              ],
            ),
          ),
        ),
      if (payrollList.isEmpty)
        const Padding(
          padding: EdgeInsets.all(12),
          child: Text(
            'No approved payslips yet. Payslips appear here once approved by the owner.',
            style: TextStyle(color: kMuted),
          ),
        ),
    ];
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      backgroundColor: kEspresso,
      foregroundColor: Colors.white,
      title: Image.asset('assets/wordmark.png', width: 112),
      actions: [
        IconButton(
          onPressed: () => _checkForUpdate(manual: true),
          tooltip: 'Check for updates',
          icon: const Icon(Icons.system_update_alt, size: 21),
        ),
        if (verified)
          IconButton(
            onPressed: signOut,
            tooltip: 'Log out',
            icon: const Icon(Icons.logout),
          ),
      ],
    ),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          if (updateUrl.isNotEmpty)
            Card(
              color: kGoldSoft,
              child: ListTile(
                leading: const Icon(Icons.system_update, color: kGoldDeep),
                title: Text(
                  'Update available (v$updateVersion)',
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
                subtitle: Text(
                  updateNotes.isEmpty
                      ? 'Tap Update to download the new Dripzy Staff APK.'
                      : updateNotes,
                ),
                trailing: FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: kGold,
                    foregroundColor: kEspresso,
                  ),
                  onPressed: () async {
                    final uri = Uri.tryParse(updateUrl);
                    if (uri != null &&
                        uri.scheme == 'https' &&
                        await launchUrl(
                          uri,
                          mode: LaunchMode.externalApplication,
                        )) {
                      return;
                    }
                    await Clipboard.setData(ClipboardData(text: updateUrl));
                    if (mounted) {
                      setState(
                        () => message =
                            'Update link copied! Paste it in your browser to download.',
                      );
                    }
                  },
                  child: const Text('Update'),
                ),
              ),
            ),
          if (busy) const LinearProgressIndicator(color: kGold),
          if (message.isNotEmpty)
            Card(
              color: kGoldSoft,
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Text(
                  message,
                  style: const TextStyle(
                    color: kGoldDeep,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ),
          if (!verified) ...[
            const SizedBox(height: 24),
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(22),
                gradient: const LinearGradient(
                  colors: [kEspresso, kEspresso2],
                ),
              ),
              child: const Column(
                children: [
                  Icon(Icons.wifi_lock, size: 58, color: kGold),
                  SizedBox(height: 16),
                  Text(
                    blocked,
                    style: TextStyle(
                      fontSize: 17,
                      color: Colors.white,
                      fontWeight: FontWeight.w600,
                    ),
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            if (kDebugMode) ...[
              const Text('Development setup · use only test credentials.'),
              const SizedBox(height: 12),
              field(wifi, 'Cafe Wi-Fi name'),
              field(endpoint, 'HTTPS gateway URL'),
            ],
            button('Verify connection', () async {
              final perm = await Permission.locationWhenInUse.request();
              if (!perm.isGranted) {
                if (mounted) setState(() => _wifiFixAction = 'app');
                throw perm.isPermanentlyDenied
                    ? 'Location permission is blocked. Tap "Open App Permissions" below and allow Location (Precise).'
                    : 'Allow Location permission (Precise) so Android can verify the ${wifi.text.trim()} Wi-Fi name.';
              }
              await Permission.notification.request();
              final reason = await _diagnoseNetwork();
              if (reason != null) throw reason;
              final foundUrl = await _resolveGateway();
              if (foundUrl == null) {
                if (mounted) setState(() => _wifiFixAction = '');
                throw 'DRIPZY Wi-Fi verified, but could not reach the Cafe PC Gateway. Make sure the cafe PC is on and connected to the same DRIPZY router.';
              }
              verified = true;
              _wifiFixAction = '';
              if (token.isNotEmpty) {
                try {
                  await refresh();
                } catch (_) {
                  await _clearStoredToken();
                }
              }
            }, icon: Icons.wifi),
            if (_wifiFixAction.isNotEmpty) ...[
              const SizedBox(height: 10),
              OutlinedButton.icon(
                onPressed: _openFixSetting,
                icon: Icon(
                  _wifiFixAction == 'gps'
                      ? Icons.location_on
                      : _wifiFixAction == 'wifi'
                      ? Icons.wifi
                      : Icons.settings,
                ),
                label: Text(
                  _wifiFixAction == 'gps'
                      ? 'Turn on Location (GPS)'
                      : _wifiFixAction == 'wifi'
                      ? 'Open Wi-Fi Settings'
                      : 'Open App Permissions',
                ),
              ),
            ],
          ] else ...[
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Row(
                children: [
                  _badge('Cafe Wi-Fi Verified', bg: kMintSoft, fg: kMint),
                ],
              ),
            ),
            if (data == null) ...[
              field(code, 'Staff ID (e.g. DZ1001)'),
              field(password, 'Password (min 10 chars)', secret: true),
              field(
                activation,
                'Activation code (first login only)',
                secret: true,
              ),
              button('Sign in', () async {
                final staffCode = code.text.trim().toUpperCase();
                final result = await send('login', {
                  'code': staffCode,
                  'password': password.text,
                  'activation': activation.text,
                });
                password.clear();
                activation.clear();
                await _saveSession(result['token'] as String, staffCode);
                await Permission.notification.request();
                await refresh();
              }, icon: Icons.login),
            ] else if (tab == 0)
              ...home()
            else if (tab == 1) ...[
              for (final r in data!['days'])
                tile(
                  "${r['day']} · ${r['shift_name']}",
                  "In: ${fmtIstTime(r['arrival'])} · Out: ${fmtIstTime(r['departure'])} · ${r['minutes'] ?? 0} min",
                  icon: Icons.calendar_today_outlined,
                  trailing: _statusBadge(r['status'].toString()),
                ),
            ] else if (tab == 2)
              ...request()
            else
              ...salaryTab(),
          ],
        ],
      ),
    ),
    bottomNavigationBar: data == null
        ? null
        : NavigationBar(
            selectedIndex: tab,
            onDestinationSelected: (n) => setState(() => tab = n),
            destinations: const [
              NavigationDestination(
                icon: Icon(Icons.home_outlined),
                label: 'Home',
              ),
              NavigationDestination(
                icon: Icon(Icons.calendar_month),
                label: 'My shifts',
              ),
              NavigationDestination(
                icon: Icon(Icons.inbox_outlined),
                label: 'Requests',
              ),
              NavigationDestination(
                icon: Icon(Icons.wallet_outlined),
                label: 'Salary',
              ),
            ],
          ),
  );
}
