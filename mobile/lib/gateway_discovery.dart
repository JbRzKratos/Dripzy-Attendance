import 'dart:async';
import 'dart:convert';
import 'dart:io';

const int kDiscoveryPort = 8444;
const int kGatewayHttpsPort = 8443;

bool isPrivateIpv4(String ip) {
  final parts = ip.split('.');
  if (parts.length != 4) return false;
  final nums = parts.map(int.tryParse).toList();
  if (nums.any((n) => n == null || n < 0 || n > 255)) return false;
  final a = nums[0]!, b = nums[1]!;
  if (a == 10) return true;
  if (a == 192 && b == 168) return true;
  if (a == 172 && b >= 16 && b <= 31) return true;
  return false;
}

List<String> candidateSubnetIps(String wifiIp) {
  if (!isPrivateIpv4(wifiIp)) return const [];
  final parts = wifiIp.split('.');
  final prefix = '${parts[0]}.${parts[1]}.${parts[2]}';
  final selfHost = int.tryParse(parts[3]) ?? -1;
  final ips = <String>[];
  for (var i = 1; i <= 254; i++) {
    if (i == selfHost) continue;
    ips.add('$prefix.$i');
  }
  return ips;
}

/// Broadcasts a tiny DRIPZY_DISCOVER packet on the local Wi-Fi subnet (UDP 8444)
/// to find the cafe PC gateway regardless of Ethernet vs Wi-Fi DHCP IP.
Future<String?> udpDiscoverGateway({
  String? wifiIp,
  Duration timeout = const Duration(milliseconds: 1200),
}) async {
  RawDatagramSocket? socket;
  final completer = Completer<String?>();
  try {
    socket = await RawDatagramSocket.bind(InternetAddress.anyIPv4, 0);
    socket.broadcastEnabled = true;
    final msg = utf8.encode('DRIPZY_DISCOVER');
    socket.listen((event) {
      if (event != RawSocketEvent.read) return;
      final dg = socket?.receive();
      if (dg == null || completer.isCompleted) return;
      try {
        final data = jsonDecode(utf8.decode(dg.data)) as Map<String, dynamic>;
        final ip = (data['ip'] ?? dg.address.address).toString();
        final port = (data['port'] as num?)?.toInt() ?? kGatewayHttpsPort;
        if (data['service'] == 'dripzy-gateway' &&
            isPrivateIpv4(ip) &&
            port > 0 &&
            port < 65536) {
          completer.complete('https://$ip:$port');
        }
      } catch (_) {}
    });

    final targets = <String>['255.255.255.255'];
    if (wifiIp != null && isPrivateIpv4(wifiIp)) {
      final p = wifiIp.split('.');
      targets.add('${p[0]}.${p[1]}.${p[2]}.255');
    }
    for (final t in targets) {
      try {
        socket.send(msg, InternetAddress(t), kDiscoveryPort);
      } catch (_) {}
    }

    return await completer.future.timeout(timeout, onTimeout: () => null);
  } catch (_) {
    return null;
  } finally {
    try {
      socket?.close();
    } catch (_) {}
  }
}

/// Fast parallel /24 fallback if a router blocks UDP broadcast (AP isolation).
/// Every candidate must still pass strict private CA TLS pinning & Wi-Fi check.
Future<String?> scanSubnetForGateway({
  required String wifiIp,
  required Future<bool> Function(String url) probe,
  int batchSize = 32,
}) async {
  final ips = candidateSubnetIps(wifiIp);
  if (ips.isEmpty) return null;
  for (var i = 0; i < ips.length; i += batchSize) {
    final batch = ips.sublist(i, (i + batchSize).clamp(0, ips.length));
    String? found;
    await Future.wait(
      batch.map((ip) async {
        final url = 'https://$ip:$kGatewayHttpsPort';
        if (found != null) return;
        final ok = await probe(url);
        if (ok) found ??= url;
      }),
    );
    if (found != null) return found;
  }
  return null;
}

/// 4-layer discovery: cached URL -> compiled default -> UDP 8444 -> /24 scan.
Future<String?> discoverGatewayUrl({
  required String? cachedUrl,
  required String defaultUrl,
  required String? wifiIp,
  required Future<bool> Function(String url) probe,
}) async {
  final tried = <String>{};
  for (final candidate in [cachedUrl, defaultUrl]) {
    final url = candidate?.trim() ?? '';
    if (url.isEmpty || tried.contains(url)) continue;
    tried.add(url);
    if (await probe(url)) return url;
  }
  final udpUrl = await udpDiscoverGateway(wifiIp: wifiIp);
  if (udpUrl != null && !tried.contains(udpUrl)) {
    tried.add(udpUrl);
    if (await probe(udpUrl)) return udpUrl;
  }
  if (wifiIp != null && isPrivateIpv4(wifiIp)) {
    return await scanSubnetForGateway(wifiIp: wifiIp, probe: probe);
  }
  return null;
}
