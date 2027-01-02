import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:workforce/selfie.dart';
import 'package:workforce/staff.dart';

void main() {
  test('no face, multiple faces, tiny face and invalid width are blocked', () {
    expect(faceProblem(0, 0), isNotNull);
    expect(faceProblem(2, 350), isNotNull);
    expect(faceProblem(1, 119.9), isNotNull);
    expect(faceProblem(1, double.nan), isNotNull);
    expect(faceProblem(1, 120), isNull);
  });
  test('dark and washed-out frames require recapture', () {
    for (final v in [0.0, 34.99, 225.01, 255.0, double.nan]) {
      expect(goodLight(v), isFalse);
    }
    expect(goodLight(40), isTrue);
    expect(goodLight(120), isTrue);
  });
  test('static neutral frame cannot satisfy either movement prompt', () {
    expect(isNeutral(0, .1), isTrue);
    expect(isNeutral(22, .1), isFalse);
    expect(isNeutral(0, .8), isFalse);
    expect(isNeutral(null, null), isFalse);
    for (final prompt in ['Turn', 'Smile', 'Unknown']) {
      expect(meetsChallenge(prompt, .1, 0), isFalse);
    }
  });
  test('movement thresholds', () {
    expect(meetsChallenge('Smile', null, null), false);
    expect(meetsChallenge('Smile', 0.82, null), true);
    expect(meetsChallenge('Turn', 0.88, 2), false);
    expect(meetsChallenge('Turn', 0, -24), true);
  });
  testWidgets('offline blocks staff', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Staff()));
    expect(find.text(blocked), findsOneWidget);
    expect(find.text('Password'), findsNothing);
    expect(find.text('Check in'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });
}
