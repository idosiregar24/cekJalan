import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:cekjalan_mobile/config/app_config.dart';
import 'package:cekjalan_mobile/main.dart';
import 'package:cekjalan_mobile/models/report_model.dart';
import 'package:cekjalan_mobile/services/device_service.dart';
import 'package:cekjalan_mobile/services/offline_queue_service.dart';
import 'package:cekjalan_mobile/widgets/floating_pill_nav.dart';
import 'package:cekjalan_mobile/widgets/slide_to_submit.dart';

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

  test('AppConfig.normalizeBaseUrl handles missing scheme and trailing slashes', () {
    expect(AppConfig.normalizeBaseUrl('192.168.1.33:8080/'), 'http://192.168.1.33:8080');
    expect(AppConfig.normalizeBaseUrl('https://cekjalan.idosiregar.my.id///'), 'https://cekjalan.idosiregar.my.id');
    expect(AppConfig.normalizeBaseUrl('   '), AppConfig.defaultApiBaseUrl);
  });

  test('ReportModel serialization and OfflineQueueService batch upsert', () async {
    SharedPreferences.setMockInitialValues({});
    final queue = OfflineQueueService();
    final sample = ReportModel(
      id: 'rep-offline-1',
      shortCode: '#RPT-7H2K',
      deviceId: 'dev-1',
      latitude: 0.5646,
      longitude: 101.4213,
      address: 'Jl. Umban Sari',
      severity: 'berat',
      localPhotoPath: '/tmp/local.jpg',
      isSynced: false,
    );

    await queue.enqueue(sample);
    expect(queue.pendingQueue.any((r) => r.id == 'rep-offline-1'), isTrue);
    expect(queue.localReports.any((r) => r.id == 'rep-offline-1'), isTrue);

    final serialized = ReportModel.serializeList([sample]);
    final deserialized = ReportModel.deserializeList(serialized);
    expect(deserialized.length, 1);
    expect(deserialized.first.shortCode, '#RPT-7H2K');

    // Simulasi server mengirim data tanpa localPhotoPath: localPhotoPath tetap terjaga
    await queue.saveAllToLocalHistory([
      ReportModel.fromJson({
        'id': 'rep-offline-1',
        'short_code': '#RPT-7H2K',
        'device_id': 'dev-1',
        'latitude': 0.5646,
        'longitude': 101.4213,
        'address': 'Jl. Umban Sari, Pekanbaru',
        'severity': 'berat',
        'status': 'diproses',
        'report_count': 2,
      }),
    ]);

    final saved = queue.localReports.firstWhere((r) => r.id == 'rep-offline-1');
    expect(saved.status, 'diproses');
    expect(saved.localPhotoPath, '/tmp/local.jpg');
  });

  testWidgets('SlideToSubmitButton renders label and interactive knob', (WidgetTester tester) async {
    bool submitted = false;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Padding(
            padding: const EdgeInsets.all(20),
            child: SlideToSubmitButton(
              onSubmit: () => submitted = true,
              label: 'Geser untuk Kirim Laporan',
            ),
          ),
        ),
      ),
    );

    expect(find.text('Geser untuk Kirim Laporan'), findsOneWidget);
    expect(submitted, isFalse);
  });
}
