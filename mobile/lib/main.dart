import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'config/app_config.dart';
import 'screens/create_report_screen.dart';
import 'screens/home_screen.dart';
import 'screens/map_screen.dart';
import 'services/device_service.dart';
import 'services/offline_queue_service.dart';
import 'theme/app_theme.dart';
import 'widgets/floating_pill_nav.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Inisialisasi format tanggal lokal (Bahasa Indonesia)
  try {
    await initializeDateFormatting('id_ID', null);
  } catch (e) {
    debugPrint('[INIT] Gagal memuat locale id_ID: $e');
  }

  // Atur status bar transparan dan ikon gelap
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
    ),
  );

  // Inisialisasi Konfigurasi & Layanan Offline-First
  await AppConfig().load();
  await DeviceService.getDeviceId();
  await OfflineQueueService().init();

  runApp(const CekJalanApp());
}

class CekJalanApp extends StatelessWidget {
  const CekJalanApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'CekJalan',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      home: const MainNavigationScreen(),
    );
  }
}

/// Kontroler Navigasi Utama dengan Floating Black Pill Navigation
class MainNavigationScreen extends StatefulWidget {
  const MainNavigationScreen({super.key});

  @override
  State<MainNavigationScreen> createState() => _MainNavigationScreenState();
}

class _MainNavigationScreenState extends State<MainNavigationScreen> {
  int _currentTabIndex = 0;
  final ValueNotifier<int> _refreshTrigger = ValueNotifier<int>(0);

  @override
  void dispose() {
    _refreshTrigger.dispose();
    super.dispose();
  }

  void _onCameraPressed() async {
    final result = await Navigator.of(context).push(
      MaterialPageRoute(builder: (context) => const CreateReportScreen()),
    );
    if (result == true && mounted) {
      _refreshTrigger.value++;
      setState(() {});
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      extendBody: true,
      body: IndexedStack(
        index: _currentTabIndex,
        children: [
          HomeScreen(
            onNavigateToMap: () => setState(() => _currentTabIndex = 1),
            refreshTrigger: _refreshTrigger,
          ),
          MapScreen(refreshTrigger: _refreshTrigger),
        ],
      ),
      bottomNavigationBar: FloatingPillNavBar(
        currentIndex: _currentTabIndex,
        onTabSelected: (index) {
          setState(() => _currentTabIndex = index);
          if (index == 1) {
            _refreshTrigger.value++;
          }
        },
        onCameraTap: _onCameraPressed,
      ),
    );
  }
}
