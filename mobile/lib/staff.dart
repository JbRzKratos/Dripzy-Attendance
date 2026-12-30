import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show Clipboard, ClipboardData, rootBundle;
import 'package:material_ui/material_ui.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:network_info_plus/network_info_plus.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:http/http.dart' as http;
import 'package:http/io_client.dart';
import 'package:url_launcher/url_launcher.dart';

import 'selfie.dart';

void main() => runApp(
  MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xffb57512)),
      scaffoldBackgroundColor: const Color(0xfffaf8f4),
    ),
    home: const Staff(),
  ),
);

const blocked =
    'Please connect to the authorized DRIPZY Wi-Fi network to access the staff application.';
const int kStaffBuild = 5;
const String _kDeviceKey = 'dripzy_staff_device';
const String _kTokenKey = 'dripzy_staff_token';
const String _kCodeKey = 'dripzy_staff_code';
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
  String token = '', message = '', kind = 'Week off';
  String updateVersion = '', updateUrl = '', updateNotes = '';
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    sub = Connectivity().onConnectivityChanged.listen((v) {
      if (!v.contains(ConnectivityResult.wifi)) lock();
    });
    timer = Timer.periodic(const Duration(seconds: 4), (_) => check());
    _checkForUpdate();
    _restoreSession();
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
      final savedToken = await _storage.read(key: _kTokenKey);
      if (savedToken != null && savedToken.isNotEmpty) {
        token = savedToken;
        // Auto-unlock only if currently on authorized DRIPZY Wi-Fi.
        if (await Permission.locationWhenInUse.isGranted && await network()) {
          final ping = await send('ping');
          if (ping['wifi'] == wifi.text && mounted) {
            setState(() => verified = true);
            await refresh();
          }
        }
      }
    } catch (_) {
      // Never block launch on storage/network errors; user can verify manually.
    }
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

  Future<void> _checkForUpdate() async {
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
      }
    } catch (_) {
      // Update check is strictly best-effort and never blocks staff access.
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s == AppLifecycleState.resumed) {
      // Keep saved login token; simply re-verify authorized DRIPZY Wi-Fi.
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

  Future<bool> network() async {
    final target = Uri.tryParse(endpoint.text.trim());
    return target != null &&
        target.scheme == 'https' &&
        target.host.isNotEmpty &&
        target.userInfo.isEmpty &&
        wifi.text.isNotEmpty &&
        (await Connectivity().checkConnectivity()).contains(
          ConnectivityResult.wifi,
        ) &&
        (await NetworkInfo().getWifiName())?.replaceAll('"', '') == wifi.text;
  }

  Future<http.Client> _httpClient() async {
    if (_client != null) return _client!;
    try {
      final certBytes = await rootBundle.load('assets/cafe_ca.crt');
      final ctx = SecurityContext(withTrustedRoots: true);
      ctx.setTrustedCertificatesBytes(certBytes.buffer.asUint8List());
      _client = IOClient(HttpClient(context: ctx));
      return _client!;
    } catch (_) {
      // Fall through to default strict system CA client.
    }
    _client = http.Client();
    return _client!;
  }

  Future<Json> send(String op, [Json p = const {}]) async {
    final version = epoch;
    if (!await network()) {
      lock();
      throw blocked;
    }
    final client = await _httpClient();
    final r = await client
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

  Future<void> refresh() async {
    final value = await send('snapshot', {'day': date(-31), 'until': date(31)});
    if (mounted) setState(() => data = value);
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

  Widget field(TextEditingController c, String name, {bool secret = false}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: TextField(
          controller: c,
          obscureText: secret,
          enableSuggestions: !secret,
          autocorrect: false,
          decoration: InputDecoration(
            labelText: name,
            border: const OutlineInputBorder(),
          ),
        ),
      );
  Widget button(String label, Future<void> Function() fn) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: FilledButton(
      style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
      onPressed: busy ? null : () => run(fn),
      child: Text(label, style: const TextStyle(fontSize: 17)),
    ),
  );
  Widget tile(String name, String text) => Card(
    child: ListTile(title: Text(name), subtitle: Text(text)),
  );
  List<Widget> home() {
    final db = data!, e = db['employees'][0], rows = db['days'] as List;
    final today = rows.where((r) => r['day'] == db['today']).firstOrNull;
    final now = DateTime.parse(db['now'])
        .toUtc()
        .add(const Duration(minutes: 330));
    final shift = (db['shifts'] as List)
        .where((s) => s['id'] == today?['shift'])
        .firstOrNull;
    return [
      Text(e['name'], style: Theme.of(context).textTheme.headlineMedium),
      Text(
        "${e['code']} · ${db['today']} · ${now.toIso8601String().substring(11, 16)} IST",
      ),
      tile(
        today?['shift_name'] ?? 'No shift today',
        shift == null
            ? 'Check with your manager'
            : "${shift['starts']} – ${shift['ends']} · ${today['status']}",
      ),
      button('Check in', () => punch('In')),
      button('Check out', () => punch('Out')),
      const Text(
        'If a camera check fails, submit a verification request for manual review.',
      ),
      const Divider(),
      const Text('Notifications'),
      for (final n in db['notices'])
        tile(n['body'], n['created'].toString().substring(0, 10)),
      tile('Profile', "${e['position']} · ${e['phone']}"),
    ];
  }

  List<Widget> request() => [
    DropdownButtonFormField<String>(
      initialValue: kind,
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
    const SizedBox(height: 20),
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
    }),
    for (final r in data!['requests'])
      tile(r['kind'], " ${r['first_day']} · ${r['status']}"),
  ];
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      backgroundColor: const Color(0xff211e19),
      foregroundColor: Colors.white,
      title: Image.asset('assets/wordmark.png', width: 108),
      actions: [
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
        padding: const EdgeInsets.all(22),
        children: [
          if (updateUrl.isNotEmpty)
            Card(
              color: const Color(0xfffff2d8),
              child: ListTile(
                leading: const Icon(
                  Icons.system_update,
                  color: Color(0xff8c5509),
                ),
                title: Text(
                  'Update available (v$updateVersion)',
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
                subtitle: Text(
                  updateNotes.isEmpty
                      ? 'Tap Copy to open the new Dripzy Staff APK link in your browser.'
                      : updateNotes,
                ),
                trailing: FilledButton.tonal(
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
          if (busy) const LinearProgressIndicator(),
          if (message.isNotEmpty)
            Padding(padding: const EdgeInsets.all(8), child: Text(message)),
          if (!verified) ...[
            const SizedBox(height: 40),
            const Icon(Icons.wifi_lock, size: 64),
            const SizedBox(height: 20),
            const Text(
              blocked,
              style: TextStyle(fontSize: 19),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 24),
            if (kDebugMode) ...[
              const Text('Development setup · use only test credentials.'),
              const SizedBox(height: 16),
              field(wifi, 'Cafe Wi-Fi name'),
              field(endpoint, 'HTTPS gateway URL'),
            ],
            button('Verify connection', () async {
              if (!await Permission.locationWhenInUse.request().isGranted) throw 'Location permission is required to check the Wi-Fi name.';
              final r = await send('ping');
              if (r['wifi'] != wifi.text) throw blocked;
              verified = true;
              if (token.isNotEmpty) {
                try {
                  await refresh();
                } catch (_) {
                  await _clearStoredToken();
                }
              }
            }),
          ] else ...[
            const ListTile(
              leading: Icon(Icons.wifi, color: Colors.green),
              title: Text('Cafe Wi-Fi verified'),
            ),
            if (data == null) ...[
              field(code, 'Staff ID'),
              field(password, 'Password', secret: true),
              field(
                activation,
                'Activation code (leave blank after first login)',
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
                await refresh();
              }),
            ] else if (tab == 0)
              ...home()
            else if (tab == 1) ...[
              for (final r in data!['days'])
                tile(
                  "${r['day']} · ${r['shift_name']}",
                  "${r['status']} · ${r['minutes']} min",
                ),
            ] else if (tab == 2)
              ...request()
            else ...[
              if (data!['employees'][0]['salary'] != null)
                tile(
                  'Contract rate',
                  money(data!['employees'][0]['salary']['base']),
                ),
              for (final a in data!['advances'])
                tile('Advance', "Outstanding ${money(a['outstanding'])}"),
              for (final p in data!['payroll'])
                tile(
                  "${p['start']} · ${p['stage']}",
                  "Base ${money(p['details']['gross'])} · Attendance deduction ${money(p['details']['deduction'])} · Advance ${money(p['details']['advance'])} · Net ${money(p['net'])}",
                ),
              if ((data!['payroll'] as List).isEmpty)
                const Text('No salary calculations yet.'),
            ],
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
