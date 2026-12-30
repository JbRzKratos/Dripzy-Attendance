import 'package:flutter/foundation.dart';
import 'package:local_auth/local_auth.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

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
  bool _wasPaused = false;
  String _lockMessage = 'Verify with fingerprint, face, or phone PIN to open Dripzy Owner.';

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
    WidgetsBinding.instance.addPostFrameCallback((_) => _unlock());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused) {
      _wasPaused = true;
      if (mounted && unlocked) {
        setState(() => unlocked = false);
      }
    } else if (state == AppLifecycleState.resumed && _wasPaused) {
      _wasPaused = false;
      if (!unlocked) _unlock();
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
          : !unlocked
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Image.asset('assets/wordmark.png', width: 180),
                    const SizedBox(height: 24),
                    const Icon(Icons.fingerprint, size: 56, color: Color(0xffb57512)),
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
            )
          : Stack(
              children: [
                WebViewWidget(controller: view!),
                if (loading) const LinearProgressIndicator(),
              ],
            ),
    ),
  );
}
