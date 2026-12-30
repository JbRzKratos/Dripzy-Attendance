import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show Clipboard, ClipboardData;
import 'package:http/http.dart' as http;
import 'package:local_auth/local_auth.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'push_service.dart';

const int kOwnerBuild = 5;
const Duration kRelockGrace = Duration(seconds: 60);
const String kOwnerUpdateCheckUrl = String.fromEnvironment(
  'UPDATE_CHECK_URL',
  defaultValue:
      'https://dripzy-workforce.dripzy-attendance.workers.dev/app-version.json',
);

/// Bridges blob:/data: downloads (Payslip PDF, CSV, Excel) from WebView into
/// Android's native Share / Save / Print sheet so downloads work on-device.
const String _kDownloadBridgeJs = r'''
(function() {
  if (window.__dripzyDownloadHooked) return;
  window.__dripzyDownloadHooked = true;
  const blobs = new Map();
  const origCreate = URL.createObjectURL.bind(URL);
  URL.createObjectURL = function(obj) {
    const url = origCreate(obj);
    if (obj && typeof obj === 'object') blobs.set(url, obj);
    return url;
  };
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function() {
    const href = this.getAttribute('href') || this.href || '';
    const name = this.getAttribute('download') || 'dripzy-export';
    if (window.DripzyDownload && (href.startsWith('blob:') || href.startsWith('data:'))) {
      const sendDataUrl = (dataUrl, mime) => {
        const b64 = (dataUrl || '').split(',')[1] || '';
        if (b64) window.DripzyDownload.postMessage(JSON.stringify({ name, mime: mime || 'application/octet-stream', data: b64 }));
      };
      if (href.startsWith('data:')) {
        const mime = (href.match(/^data:([^;,]+)/) || [])[1] || 'application/octet-stream';
        sendDataUrl(href, mime);
        return;
      }
      const blob = blobs.get(href);
      if (blob) {
        const reader = new FileReader();
        reader.onload = () => sendDataUrl(String(reader.result), blob.type || 'application/octet-stream');
        reader.readAsDataURL(blob);
        return;
      }
      fetch(href).then(r => r.blob()).then(b => {
        const reader = new FileReader();
        reader.onload = () => sendDataUrl(String(reader.result), b.type || 'application/octet-stream');
        reader.readAsDataURL(b);
      }).catch(() => {});
      return;
    }
    return origClick.apply(this, arguments);
  };
})();
''';

void main() => runApp(
  MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xffefb243)),
    ),
    home: const Owner(),
  ),
);

class Owner extends StatefulWidget {
  const Owner({super.key});
  @override
  State<Owner> createState() => _OwnerState();
}

class _OwnerState extends State<Owner> with WidgetsBindingObserver {
  final LocalAuthentication _auth = LocalAuthentication();
  WebViewController? view;
  bool failed = false, loading = true, unlocked = false, authenticating = false;
  DateTime? _pausedAt;
  String _lockMessage =
      'Verify with fingerprint, face, or phone PIN to open Dripzy Owner.';
  String _updateVersion = '', _updateUrl = '', _updateNotes = '';
  String? _fcmToken;

  Future<void> _initPush() async {
    final token = await initDripzyPush(
      onTokenRefresh: (nextToken) {
        _fcmToken = nextToken;
        view?.runJavaScript(
          'window.__dripzyFcmToken=${jsonEncode(nextToken)};window.dispatchEvent(new Event("dripzy-fcm-ready"));',
        );
      },
    );
    if (token != null) {
      _fcmToken = token;
      try {
        await view?.runJavaScript(
          'window.__dripzyFcmToken=${jsonEncode(token)};window.dispatchEvent(new Event("dripzy-fcm-ready"));',
        );
      } catch (_) {}
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    const url = String.fromEnvironment(
      'ADMIN_URL',
      defaultValue: kDebugMode ? 'http://127.0.0.1:5180' : '',
    );
    final target = Uri.tryParse(url);
    if (target == null ||
        target.host.isEmpty ||
        target.scheme != 'https' &&
            !(kDebugMode && target.host == '127.0.0.1')) {
      failed = true;
      unlocked = true;
      return;
    }
    view = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel(
        'DripzyDownload',
        onMessageReceived: _handleDownload,
      )
      ..setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (r) {
            final u = Uri.tryParse(r.url);
            return u?.scheme == target.scheme &&
                    u?.host == target.host &&
                    u?.port == target.port
                ? NavigationDecision.navigate
                : NavigationDecision.prevent;
          },
          onPageFinished: (_) async {
            await view?.runJavaScript(_kDownloadBridgeJs);
            if (_fcmToken != null) {
              await view?.runJavaScript(
                'window.__dripzyFcmToken=${jsonEncode(_fcmToken)};window.dispatchEvent(new Event("dripzy-fcm-ready"));',
              );
            }
            if (mounted) setState(() => loading = false);
          },
          onWebResourceError: (e) {
            if (e.isForMainFrame == true && mounted) {
              setState(() => failed = true);
            }
          },
        ),
      )
      ..loadRequest(target);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _unlock();
      _checkForUpdate();
      _initPush();
    });
  }

  Future<void> _handleDownload(JavaScriptMessage msg) async {
    try {
      final payload = jsonDecode(msg.message) as Map<String, dynamic>;
      final rawName = (payload['name'] as String? ?? 'dripzy-export')
          .replaceAll(RegExp(r'[^a-zA-Z0-9._ -]'), '_');
      final mime = payload['mime'] as String? ?? 'application/octet-stream';
      final b64 = payload['data'] as String? ?? '';
      if (b64.isEmpty) return;
      final bytes = base64Decode(b64);
      final dir = await getTemporaryDirectory();
      final file = File('${dir.path}/$rawName');
      await file.writeAsBytes(bytes, flush: true);
      await SharePlus.instance.share(
        ShareParams(
          files: [XFile(file.path, mimeType: mime, name: rawName)],
          subject: rawName,
        ),
      );
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Unable to export file on this device.')),
        );
      }
    }
  }

  Future<void> _checkForUpdate({bool manual = false}) async {
    final uri = Uri.tryParse(kOwnerUpdateCheckUrl);
    if (uri == null || uri.scheme != 'https') return;
    try {
      final res = await http.get(uri).timeout(const Duration(seconds: 6));
      if (res.statusCode != 200) return;
      final body = jsonDecode(res.body) as Map<String, dynamic>;
      final info = body['owner'] as Map<String, dynamic>?;
      if (info == null) return;
      final remoteBuild = (info['build'] as num?)?.toInt() ?? 0;
      final url = (info['downloadUrl'] as String? ?? '').trim();
      final urlUri = Uri.tryParse(url);
      if (remoteBuild > kOwnerBuild &&
          urlUri != null &&
          urlUri.scheme == 'https' &&
          mounted) {
        setState(() {
          _updateVersion = (info['version'] as String? ?? 'new').trim();
          _updateUrl = url;
          _updateNotes = (info['notes'] as String? ?? '').trim();
        });
      } else if (manual && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Dripzy Owner is up to date.')),
        );
      }
    } catch (_) {
      if (manual && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Unable to check updates right now.')),
        );
      }
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused) {
      _pausedAt ??= DateTime.now();
    } else if (state == AppLifecycleState.resumed && _pausedAt != null) {
      final away = DateTime.now().difference(_pausedAt!);
      _pausedAt = null;
      if (away >= kRelockGrace && mounted) {
        setState(() => unlocked = false);
        _unlock();
      }
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  Future<void> _unlock() async {
    if (authenticating || unlocked) return;
    authenticating = true;
    try {
      final supported = await _auth.isDeviceSupported();
      if (!supported) {
        if (mounted) setState(() => unlocked = true);
        return;
      }
      final ok = await _auth.authenticate(
        localizedReason: 'Unlock Dripzy Owner dashboard',
        biometricOnly: false,
        persistAcrossBackgrounding: true,
      );
      if (mounted) {
        setState(() {
          unlocked = ok;
          if (!ok) {
            _lockMessage = 'Unlock canceled. Tap below to try again.';
          }
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          unlocked = false;
          _lockMessage = 'Unable to verify right now. Tap below to try again.';
        });
      }
    } finally {
      authenticating = false;
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xff181410),
    body: SafeArea(
      child: failed
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Image.asset('assets/wordmark.png', width: 186),
                    const SizedBox(height: 12),
                    const Text(
                      'DRIP INTO DELICIOUS',
                      style: TextStyle(
                        fontSize: 11,
                        letterSpacing: 2.2,
                        fontWeight: FontWeight.w700,
                        color: Color(0xffefb243),
                      ),
                    ),
                    const SizedBox(height: 24),
                    const Text(
                      'Dripzy Owner',
                      style: TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.bold,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 10),
                    const Text(
                      kDebugMode
                          ? 'Connect this phone by USB and start the local Dripzy dashboard on the PC.'
                          : 'Unable to reach your workspace.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Color(0xffc9bfae)),
                    ),
                    const SizedBox(height: 20),
                    FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: const Color(0xffefb243),
                        foregroundColor: const Color(0xff181410),
                      ),
                      onPressed: () {
                        if (view != null) {
                          setState(() {
                            failed = false;
                            loading = true;
                          });
                          view!.reload();
                        }
                      },
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            )
          : Stack(
              children: [
                Column(
                  children: [
                    if (_updateUrl.isNotEmpty)
                      Material(
                        color: const Color(0xfffff2d8),
                        child: ListTile(
                          dense: true,
                          leading: const Icon(
                            Icons.system_update,
                            color: Color(0xff8c5509),
                          ),
                          title: Text(
                            'Update available (v$_updateVersion)',
                            style: const TextStyle(fontWeight: FontWeight.bold),
                          ),
                          subtitle: Text(
                            _updateNotes.isEmpty
                                ? 'Tap Update to download the latest Dripzy Owner APK.'
                                : _updateNotes,
                          ),
                          trailing: FilledButton.tonal(
                            onPressed: () async {
                              final uri = Uri.tryParse(_updateUrl);
                              if (uri != null &&
                                  uri.scheme == 'https' &&
                                  await launchUrl(
                                    uri,
                                    mode: LaunchMode.externalApplication,
                                  )) {
                                return;
                              }
                              await Clipboard.setData(
                                ClipboardData(text: _updateUrl),
                              );
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text(
                                      'Update link copied! Paste in browser to download.',
                                    ),
                                  ),
                                );
                              }
                            },
                            child: const Text('Update'),
                          ),
                        ),
                      ),
                    Expanded(
                      child: WebViewWidget(controller: view!),
                    ),
                  ],
                ),
                if (loading) const LinearProgressIndicator(color: Color(0xffefb243)),
                if (!unlocked)
                  Positioned.fill(
                    child: Container(
                      decoration: const BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [
                            Color(0xff14110e),
                            Color(0xff241c13),
                            Color(0xff16120e),
                          ],
                        ),
                      ),
                      child: Center(
                        child: Padding(
                          padding: const EdgeInsets.all(28),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Image.asset('assets/wordmark.png', width: 196),
                              const SizedBox(height: 8),
                              const Text(
                                'DRIP INTO DELICIOUS',
                                style: TextStyle(
                                  fontSize: 11,
                                  letterSpacing: 2.2,
                                  fontWeight: FontWeight.w700,
                                  color: Color(0xffefb243),
                                ),
                              ),
                              const SizedBox(height: 36),
                              Container(
                                width: 88,
                                height: 88,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: const Color(0x28efb243),
                                  border: Border.all(
                                    color: const Color(0xffefb243),
                                    width: 2,
                                  ),
                                ),
                                child: const Icon(
                                  Icons.fingerprint,
                                  size: 48,
                                  color: Color(0xffffc85f),
                                ),
                              ),
                              const SizedBox(height: 22),
                              const Text(
                                'Dripzy Owner Locked',
                                style: TextStyle(
                                  fontSize: 22,
                                  fontWeight: FontWeight.bold,
                                  color: Colors.white,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                _lockMessage,
                                textAlign: TextAlign.center,
                                style: const TextStyle(color: Color(0xffc9bfae)),
                              ),
                              const SizedBox(height: 24),
                              FilledButton.icon(
                                style: FilledButton.styleFrom(
                                  backgroundColor: const Color(0xffefb243),
                                  foregroundColor: const Color(0xff181410),
                                  minimumSize: const Size(200, 50),
                                ),
                                onPressed: _unlock,
                                icon: const Icon(Icons.lock_open),
                                label: const Text(
                                  'Unlock',
                                  style: TextStyle(fontWeight: FontWeight.bold),
                                ),
                              ),
                              const SizedBox(height: 10),
                              TextButton.icon(
                                onPressed: () => _checkForUpdate(manual: true),
                                icon: const Icon(
                                  Icons.system_update_alt,
                                  size: 16,
                                  color: Color(0xffd6cbb7),
                                ),
                                label: const Text(
                                  'Check for updates',
                                  style: TextStyle(color: Color(0xffd6cbb7)),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
    ),
  );
}
