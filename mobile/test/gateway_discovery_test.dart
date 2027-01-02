import 'package:flutter_test/flutter_test.dart';
import 'package:workforce/gateway_discovery.dart';

void main() {
  test('isPrivateIpv4 accepts only RFC1918 private addresses', () {
    expect(isPrivateIpv4('192.168.1.3'), isTrue);
    expect(isPrivateIpv4('10.0.0.5'), isTrue);
    expect(isPrivateIpv4('172.16.4.20'), isTrue);
    expect(isPrivateIpv4('8.8.8.8'), isFalse);
    expect(isPrivateIpv4('172.32.0.1'), isFalse);
    expect(isPrivateIpv4('not-an-ip'), isFalse);
  });

  test('candidateSubnetIps skips self host and stays on /24', () {
    final ips = candidateSubnetIps('192.168.1.42');
    expect(ips.length, 253);
    expect(ips.contains('192.168.1.42'), isFalse);
    expect(ips.contains('192.168.1.3'), isTrue);
    expect(ips.contains('192.168.1.254'), isTrue);
  });

  test('discoverGatewayUrl prefers cached URL, then default, then scan', () async {
    final foundCached = await discoverGatewayUrl(
      cachedUrl: 'https://192.168.1.9:8443',
      defaultUrl: 'https://192.168.1.3:8443',
      wifiIp: null,
      probe: (u) async => u == 'https://192.168.1.9:8443',
    );
    expect(foundCached, 'https://192.168.1.9:8443');

    final foundDefault = await discoverGatewayUrl(
      cachedUrl: 'https://192.168.1.99:8443',
      defaultUrl: 'https://192.168.1.3:8443',
      wifiIp: null,
      probe: (u) async => u == 'https://192.168.1.3:8443',
    );
    expect(foundDefault, 'https://192.168.1.3:8443');
  });
}
