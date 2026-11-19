import 'package:flutter_test/flutter_test.dart';
import 'package:cekjalan_mobile/main.dart';

void main() {
  testWidgets('App smoke test', (WidgetTester tester) async {
    await tester.pumpWidget(const CekJalanApp());
    expect(find.byType(CekJalanApp), findsOneWidget);
  });
}
