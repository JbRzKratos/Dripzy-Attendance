import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show Clipboard, ClipboardData;
import 'package:http/http.dart' as http;
import 'package:local_auth/local_auth.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';

const int kOwnerBuild = 3;
const Duration kRelockGrace = Duration(seconds: 60);
const String kOwnerUpdateCheckUrl = String.fromEnvironment(
  'UPDATE_CHECK_URL',
  defaultValue:
      'https://dripzy-workforce.dripzy-attendance.workers.dev/app-version.json',
);

void main() => runApp(
  MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xffb57512)),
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
          onPageFinished: (_) {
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
    });
  }

  Future<void> _checkForUpdate() async {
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
      }
    } catch (_) {
      // Best-effort update check; never blocks access.
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused) {
      _pausedAt ??= DateTime.now();
    } else if (state == AppLifecycleState.resumed && _pausedAt != null) {
      final away = DateTime.now().difference(_pausedAt!);
      _pausedAt = null;
      // Only re-lock after the grace window (so switching to Authenticator app
      // or glancing at a notification never interrupts your form).
      // Even when locked, WebView stays mounted underneath so form state is preserved.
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
    body: SafeArea(
      child: failed
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Image.asset('assets/wordmark.png', width: 180),
                    const SizedBox(height: 24),
                    const Text(
                      'Dripzy Owner',
                      style: TextStyle(
                        fontSize: 26,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      kDebugMode
                          ? 'Connect this phone by USB and start the local Dripzy dashboard on the PC.'
                          : 'Unable to reach your workspace.',
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 18),
                    FilledButton(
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
                // Keep WebView permanently mounted so minimizing/unlocking NEVER
                // reloads the page or wipes typed form inputs.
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
                                ? 'Copy link to download the latest Dripzy Owner APK.'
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
                if (loading) const LinearProgressIndicator(),
                if (!unlocked)
                  Positioned.fill(
                    child: ColoredBox(
                      color: const Color(0xfff6f5f1),
                      child: Center(
                        child: Padding(
                          padding: const EdgeInsets.all(28),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Image.asset('assets/wordmark.png', width: 180),
                              const SizedBox(height: 24),
                              const Icon(
                                Icons.fingerprint,
                                size: 56,
                                color: Color(0xffb57512),
                              ),
                              const SizedBox(height: 16),
                              const Text(
                                'Dripzy Owner Locked',
                                style: TextStyle(
                                  fontSize: 22,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(_lockMessage, textAlign: TextAlign.center),
                              const SizedBox(height: 20),
                              FilledButton.icon(
                                onPressed: _unlock,
                                icon: const Icon(Icons.lock_open),
                                label: const Text('Unlock'),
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
