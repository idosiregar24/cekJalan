import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cekjalan_mobile/config/app_config.dart';
import 'package:cekjalan_mobile/main.dart';
import 'package:cekjalan_mobile/models/report_model.dart';
import 'package:cekjalan_mobile/services/device_service.dart';
import 'package:cekjalan_mobile/widgets/floating_pill_nav.dart';

void main() {
  testWidgets('App smoke test', (WidgetTester tester) async {
    await tester.pumpWidget(const CekJalanApp());
    expect(find.byType(CekJalanApp), findsOneWidget);
    // Tunggu timer inisialisasi/timeout GPS di layar utama selesai sebelum teardown
    await tester.pump(const Duration(seconds: 7));
  });

  test('AppConfig.resolvePhotoUrl rewrites localhost and relative paths', () {
    final config = AppConfig();
    expect(
      config.resolvePhotoUrl('/uploads/report_123.jpg'),
      '${config.apiBaseUrl}/uploads/report_123.jpg',
    );
    expect(
      config.resolvePhotoUrl('http://localhost:3001/uploads/test.jpg'),
      '${config.apiBaseUrl}/uploads/test.jpg',
    );
    expect(
      config.resolvePhotoUrl('https://cdn.example.com/a.jpg'),
      'https://cdn.example.com/a.jpg',
    );
  });

  test('ReportModel identifies patrol reports and DeviceService short code', () {
    final patrol = ReportModel(
      id: 'id-1',
      shortCode: DeviceService.generateShortCode(),
      deviceId: 'raspberrypi-gps-bs708',
      latitude: 0.5646,
      longitude: 101.4213,
    );
    expect(patrol.isPatrolReport, isTrue);
    expect(patrol.shortCode, matches(RegExp(r'^#RPT-[2-9A-Z]{4}$')));
  });

  testWidgets('FloatingPillNavBar displays symmetric tabs and Lapor CTA on 360px screen', (WidgetTester tester) async {
    tester.view.physicalSize = const Size(360, 780);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          bottomNavigationBar: FloatingPillNavBar(
            currentIndex: 0,
            onTabSelected: (_) {},
            onCameraTap: () {},
          ),
        ),
      ),
    );

    expect(find.text('Beranda'), findsOneWidget);
    expect(find.text('Lapor'), findsOneWidget);
    expect(find.text('Peta'), findsOneWidget);
  });
}
