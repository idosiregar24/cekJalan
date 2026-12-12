import 'dart:async';
import 'dart:io';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:intl/intl.dart';
import '../config/app_config.dart';
import '../models/report_model.dart';
import '../services/api_service.dart';
import '../services/device_service.dart';
import '../services/location_service.dart';
import '../services/offline_queue_service.dart';
import '../services/update_service.dart';
import '../theme/app_theme.dart';
import '../widgets/pastel_card.dart';
import '../widgets/settings_dialog.dart';
import 'create_report_screen.dart';
import 'report_detail_sheet.dart';

/// Halaman Beranda & Riwayat ("Laporan Saya")
class HomeScreen extends StatefulWidget {
  final VoidCallback onNavigateToMap;
  final ValueListenable<int>? refreshTrigger;

  const HomeScreen({
    super.key,
    required this.onNavigateToMap,
    this.refreshTrigger,
  });

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> with WidgetsBindingObserver {
  final OfflineQueueService _queueService = OfflineQueueService();
  final TextEditingController _searchController = TextEditingController();

  String _deviceId = '';
  String _citizenName = 'Memuat...';
  String _currentAddress = 'Mencari lokasi GPS...';

  // Deteksi 5 Ketukan Rahasia untuk Membuka Mode Testing
  int _secretTapCount = 0;
  DateTime? _lastTapTime;

  String _searchQuery = '';
  Timer? _updateCheckTimer;
  Timer? _reconnectTimer;
  StreamSubscription<List<ConnectivityResult>>? _connectivitySubscription;
  bool _wasOffline = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _initDeviceAndLocation();
    _initConnectivityWatcher();
    _queueService.addListener(_onQueueChanged);
    AppConfig().addListener(_onConfigChanged);
    widget.refreshTrigger?.addListener(_onExternalRefresh);

    // Auto-check pembaruan aplikasi langsung setelah beranda dimuat
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _updateCheckTimer = Timer(const Duration(milliseconds: 1500), () {
        if (mounted) {
          UpdateService.checkAndShowUpdate(context, silent: true);
        }
      });
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _updateCheckTimer?.cancel();
    _reconnectTimer?.cancel();
    _connectivitySubscription?.cancel();
    _searchController.dispose();
    _queueService.removeListener(_onQueueChanged);
    AppConfig().removeListener(_onConfigChanged);
    widget.refreshTrigger?.removeListener(_onExternalRefresh);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _refreshReports();
      if (_queueService.pendingQueue.isNotEmpty && !_queueService.isSyncing) {
        _queueService.syncPendingQueue();
      }
    }
  }

  Future<void> _initConnectivityWatcher() async {
    try {
      final initial = await Connectivity().checkConnectivity();
      _wasOffline = !initial.any((r) => r != ConnectivityResult.none);
    } catch (_) {}

    _connectivitySubscription = Connectivity()
        .onConnectivityChanged
        .listen((List<ConnectivityResult> results) {
      final isOnline = results.any((r) => r != ConnectivityResult.none);
      if (!isOnline) {
        _wasOffline = true;
        return;
      }
      if (_wasOffline) {
        _wasOffline = false;
        _reconnectTimer?.cancel();
        _reconnectTimer = Timer(const Duration(milliseconds: 1500), () {
          if (!mounted) return;
          _refreshReports();
          _fetchLocationName();
        });
      }
    });
  }

  void _onConfigChanged() {
    _refreshReports();
  }

  void _onExternalRefresh() {
    _refreshReports();
  }

  void _onQueueChanged() {
    if (mounted) setState(() {});
  }

  Future<void> _initDeviceAndLocation() async {
    final devId = await DeviceService.getDeviceId();
    final name = DeviceService.formatCitizenName(devId);

    if (mounted) {
      setState(() {
        _deviceId = devId;
        _citizenName = name;
      });
    }

    _fetchLocationName();
    _refreshReports();
  }

  Future<void> _fetchLocationName() async {
    final res = await LocationService.getCurrentOrLastPosition(
      accuracy: LocationAccuracy.medium,
      timeLimit: const Duration(seconds: 6),
    );
    if (res.position != null) {
      final addr = await LocationService.resolveReadableAddress(
        res.position!.latitude,
        res.position!.longitude,
        includeCity: false,
        fallbackText: 'Indonesia (GPS Aktif)',
      );
      if (mounted) {
        setState(() => _currentAddress = addr);
      }
    } else if (mounted) {
      setState(() {
        _currentAddress = res.message ?? 'Indonesia (GPS Aktif)';
      });
    }
  }

  Future<void> _refreshReports() async {
    if (_deviceId.isNotEmpty) {
      final remoteList = await ApiService().fetchReports(deviceId: _deviceId);
      await _queueService.saveAllToLocalHistory(remoteList);
    }
    if (mounted) {
      setState(() {});
    }
  }

  /// Hidden Endpoint Configuration Trigger: 5 Ketukan dalam 3 Detik
  void _handleSecretHeaderTap() {
    final now = DateTime.now();
    if (_lastTapTime == null || now.difference(_lastTapTime!) > const Duration(seconds: 3)) {
      _secretTapCount = 1;
    } else {
      _secretTapCount++;
    }
    _lastTapTime = now;

    if (_secretTapCount == 5) {
      _secretTapCount = 0;
      SettingsDialog.show(context);
    } else if (_secretTapCount >= 3) {
      ScaffoldMessenger.of(context).hideCurrentSnackBar();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Ketuk ${5 - _secretTapCount}x lagi untuk membuka Pengaturan Pengujian'),
          duration: const Duration(milliseconds: 900),
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  void _openCameraReport() async {
    final result = await Navigator.of(context).push(
      MaterialPageRoute(builder: (context) => const CreateReportScreen()),
    );
    if (result == true) {
      _refreshReports();
    }
  }

  void _showStatsModal() {
    final reports = _queueService.localReports;
    final total = reports.length;
    final pending = reports.where((r) => r.status == 'menunggu').length;
    final inProgress = reports.where((r) => r.status == 'diproses').length;
    final resolved = reports.where((r) => r.status == 'selesai').length;

    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (context) => Container(
        padding: const EdgeInsets.all(24),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Statistik Laporan Anda',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                _buildStatTile('Total Laporan', total.toString(), AppTheme.pastelBlue, AppTheme.accentBlue),
                const SizedBox(width: 10),
                _buildStatTile('Menunggu', pending.toString(), AppTheme.pastelPink, AppTheme.accentPink),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                _buildStatTile('Diproses', inProgress.toString(), AppTheme.pastelAmber, AppTheme.accentAmber),
                const SizedBox(width: 10),
                _buildStatTile('Selesai Diperbaiki', resolved.toString(), AppTheme.pastelGreen, AppTheme.accentGreen),
              ],
            ),
            const SizedBox(height: 20),
          ],
        ),
      ),
    );
  }

  Widget _buildStatTile(String label, String value, Color bg, Color accent) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(16),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(value, style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: accent)),
            const SizedBox(height: 4),
            Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: accent.withValues(alpha: 0.8))),
          ],
        ),
      ),
    );
  }

  void _showGuideModal() {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (context) => Container(
        padding: const EdgeInsets.all(24),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Panduan Lapor Jalan Rusak',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
              ),
              const SizedBox(height: 14),
              _buildGuideItem('1. Foto Langsung di Lokasi', 'Gunakan kamera bawaan aplikasi saat Anda berada dekat jalan yang rusak agar koordinat GPS akurat.'),
              _buildGuideItem('2. Deteksi Duplikat Otomatis', 'Jika warga lain sudah melaporkan lubang dalam jarak 10 meter, laporan Anda akan otomatis menambah jumlah dukungan suara.'),
              _buildGuideItem('3. Dukungan Offline-First', 'Tidak ada sinyal saat di jalan? Tenang, laporan tetap tersimpan aman di HP dan akan otomatis terkirim saat tersambung internet.'),
              _buildGuideItem('4. Integrasi Real-time MQTT', 'Laporan yang masuk langsung muncul di layar pantau petugas via protokol MQTT broker tanpa perlu refresh.'),
              const SizedBox(height: 16),
              const Divider(color: Color(0xFFE5E7EB)),
              const SizedBox(height: 8),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Versi Terpasang: v${AppConfig.appVersion}',
                    style: TextStyle(fontSize: 12, color: AppTheme.textSecondary, fontWeight: FontWeight.w600),
                  ),
                  TextButton.icon(
                    onPressed: () {
                      Navigator.pop(context);
                      UpdateService.checkAndShowUpdate(context, silent: false);
                    },
                    icon: const Icon(Icons.refresh_rounded, size: 16, color: AppTheme.accentGreen),
                    label: const Text(
                      'Cek Pembaruan',
                      style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12, color: AppTheme.accentGreen),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildGuideItem(String title, String desc) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12.0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: AppTheme.textPrimary)),
          const SizedBox(height: 2),
          Text(desc, style: const TextStyle(fontSize: 12.5, color: AppTheme.textSecondary, height: 1.35)),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final allReports = _queueService.localReports;
    final filtered = _searchQuery.isEmpty
        ? allReports
        : allReports.where((r) {
            final q = _searchQuery.toLowerCase();
            return r.shortCode.toLowerCase().contains(q) ||
                r.address.toLowerCase().contains(q) ||
                r.description.toLowerCase().contains(q);
          }).toList();

    final activeReports = filtered.where((r) => r.status != 'selesai').toList();
    final resolvedReports = filtered.where((r) => r.status == 'selesai').toList();

    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      backgroundColor: AppTheme.scaffoldBackground,
      body: SafeArea(
        bottom: false,
        child: RefreshIndicator(
          onRefresh: _refreshReports,
          color: AppTheme.accentPink,
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: EdgeInsets.fromLTRB(20, 16, 20, 114 + bottomInset),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // 1. Header: Anonymous Device ID + GPS Location + Notification Icon
                _buildHeader(),
                const SizedBox(height: 18),

                // 2. Kolom Pencarian / Lacak ID Laporan (#RPT-XXXX)
                _buildSearchBar(),
                const SizedBox(height: 18),

                // 2b. Banner Antrean Offline jika ada laporan menunggu sync
                if (_queueService.pendingQueue.isNotEmpty) ...[
                  _buildPendingSyncBanner(),
                  const SizedBox(height: 18),
                ],

                // 3. Kartu Laporan Aktif (Pastel Pink)
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Laporan Berjalan',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
                    ),
                    if (activeReports.isNotEmpty)
                      Text(
                        '${activeReports.length} Aktif',
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppTheme.accentPink),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                if (activeReports.isNotEmpty)
                  ...activeReports.take(3).map(
                        (r) => Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: _buildActiveReportCard(r),
                        ),
                      )
                else
                  _buildEmptyActiveCard(),
                const SizedBox(height: 20),

                // 4. 4 Tombol Menu Cepat (Ikon Kotak Minimalis)
                _buildQuickActionButtons(),
                const SizedBox(height: 26),

                // 5. Riwayat Laporan Selesai (Kartu Pastel Hijau/Kuning)
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Riwayat Laporan Selesai',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
                    ),
                    Text(
                      '${resolvedReports.length} Selesai',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppTheme.textSecondary),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (resolvedReports.isNotEmpty)
                  ...resolvedReports.map((r) => _buildResolvedReportCard(r))
                else
                  _buildEmptyResolvedCard(),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildHeader() {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        // ID Anonim (Tap 5x untuk Pengujian)
        Expanded(
          child: GestureDetector(
            onTap: _handleSecretHeaderTap,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(
                      _citizenName,
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w900,
                        color: AppTheme.textPrimary,
                        letterSpacing: -0.3,
                      ),
                    ),
                    const SizedBox(width: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: const Color(0xFFE4E4E7),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: const Text('Anonim', style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w700, color: Color(0xFF52525B))),
                    ),
                  ],
                ),
                const SizedBox(height: 3),
                Row(
                  children: [
                    const Icon(Icons.location_on_rounded, size: 13, color: AppTheme.accentPink),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        _currentAddress,
                        style: const TextStyle(fontSize: 11.5, color: AppTheme.textSecondary, fontWeight: FontWeight.w500),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),

        // Tombol Cek Pembaruan / Status Sistem (Langsung Cek)
        GestureDetector(
          onTap: () => UpdateService.checkAndShowUpdate(context, silent: false),
          child: Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0xFFF1F2F4)),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.03),
                  blurRadius: 10,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: const Stack(
              alignment: Alignment.center,
              children: [
                Icon(Icons.system_update_alt_rounded, color: AppTheme.textPrimary, size: 21),
                Positioned(
                  top: 9,
                  right: 9,
                  child: CircleAvatar(radius: 4, backgroundColor: AppTheme.accentGreen),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildSearchBar() {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.02),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: TextField(
        controller: _searchController,
        onChanged: (val) => setState(() => _searchQuery = val.trim()),
        style: const TextStyle(fontSize: 13.5),
        decoration: InputDecoration(
          hintText: 'Lacak ID Laporan (#RPT-XXXX) atau jalan...',
          prefixIcon: const Icon(Icons.search_rounded, size: 20, color: AppTheme.textMuted),
          suffixIcon: _searchQuery.isNotEmpty
              ? IconButton(
                  icon: const Icon(Icons.close_rounded, size: 18, color: AppTheme.textMuted),
                  onPressed: () {
                    _searchController.clear();
                    setState(() => _searchQuery = '');
                  },
                )
              : null,
        ),
      ),
    );
  }

  String _formatDateTime(DateTime dt) {
    try {
      return DateFormat('dd MMM yyyy, HH:mm', 'id_ID').format(dt);
    } catch (_) {
      try {
        return DateFormat('dd MMM yyyy, HH:mm').format(dt);
      } catch (_) {
        return '${dt.day}/${dt.month}/${dt.year} ${dt.hour.toString().padLeft(2, '0')}:${dt.minute.toString().padLeft(2, '0')}';
      }
    }
  }

  Widget _buildActiveReportCard(ReportModel report) {
    final formattedTime = _formatDateTime(report.createdAt);

    return PastelCard(
      colorType: PastelColorType.pink,
      onTap: () => ReportDetailSheet.show(context, report),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Thumbnail Foto
          ClipRRect(
            borderRadius: BorderRadius.circular(14),
            child: SizedBox(
              width: 80,
              height: 80,
              child: _buildThumbnail(report),
            ),
          ),
          const SizedBox(width: 14),

          // Detail Info
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Flexible(
                      child: Text(
                        report.shortCode,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
                      ),
                    ),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (!report.isSynced) ...[
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                            decoration: BoxDecoration(
                              color: AppTheme.pastelAmber,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: const Text(
                              'OFFLINE',
                              style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: AppTheme.accentAmber),
                            ),
                          ),
                          const SizedBox(width: 6),
                        ],
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Text(
                            report.status.toUpperCase(),
                            style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppTheme.accentPink),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  report.address.isNotEmpty ? report.address : 'Lokasi GPS terdeteksi',
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppTheme.textSecondary),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 6),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      formattedTime,
                      style: const TextStyle(fontSize: 11, color: AppTheme.textMuted),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFD1D8),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        '👥 ${report.reportCount} Warga',
                        style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppTheme.accentPink),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildEmptyActiveCard() {
    return PastelCard(
      colorType: PastelColorType.pink,
      child: Center(
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12.0),
          child: Column(
            children: [
              const Icon(Icons.check_circle_outline_rounded, color: AppTheme.accentPink, size: 36),
              const SizedBox(height: 8),
              const Text(
                'Tidak Ada Laporan Aktif',
                style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppTheme.accentPink),
              ),
              const SizedBox(height: 4),
              const Text(
                'Temukan jalan berlubang? Ketuk tombol "Foto Jalan" di bawah untuk melapor.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 11.5, color: AppTheme.textSecondary),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildQuickActionButtons() {
    return Row(
      children: [
        _buildActionTile(
          icon: Icons.camera_alt_rounded,
          label: 'Foto Jalan',
          bg: AppTheme.pastelPink,
          accent: AppTheme.accentPink,
          onTap: _openCameraReport,
        ),
        const SizedBox(width: 10),
        _buildActionTile(
          icon: Icons.map_rounded,
          label: 'Peta Sekitar',
          bg: AppTheme.pastelBlue,
          accent: AppTheme.accentBlue,
          onTap: widget.onNavigateToMap,
        ),
        const SizedBox(width: 10),
        _buildActionTile(
          icon: Icons.bar_chart_rounded,
          label: 'Statistik',
          bg: AppTheme.pastelAmber,
          accent: AppTheme.accentAmber,
          onTap: _showStatsModal,
        ),
        const SizedBox(width: 10),
        _buildActionTile(
          icon: Icons.menu_book_rounded,
          label: 'Panduan',
          bg: AppTheme.pastelGreen,
          accent: AppTheme.accentGreen,
          onTap: _showGuideModal,
        ),
      ],
    );
  }

  Widget _buildActionTile({
    required IconData icon,
    required String label,
    required Color bg,
    required Color accent,
    required VoidCallback onTap,
  }) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: const Color(0xFFF1F2F4)),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.02),
                blurRadius: 8,
                offset: const Offset(0, 3),
              ),
            ],
          ),
          child: Column(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: bg,
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Icon(icon, color: accent, size: 22),
              ),
              const SizedBox(height: 8),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppTheme.textPrimary),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildResolvedReportCard(ReportModel report) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10.0),
      child: PastelCard(
        colorType: PastelColorType.green,
        padding: const EdgeInsets.all(14),
        onTap: () => ReportDetailSheet.show(context, report),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Icon(Icons.task_alt_rounded, color: AppTheme.accentGreen, size: 20),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    report.shortCode,
                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    report.address.isNotEmpty ? report.address : 'Perbaikan jalan selesai',
                    style: const TextStyle(fontSize: 11.5, color: AppTheme.textSecondary),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(10),
              ),
              child: const Text('SELESAI', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppTheme.accentGreen)),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildEmptyResolvedCard() {
    return PastelCard(
      colorType: PastelColorType.green,
      padding: const EdgeInsets.all(16),
      child: const Center(
        child: Text(
          'Belum ada riwayat perbaikan yang terselesaikan.',
          style: TextStyle(fontSize: 12, color: AppTheme.accentGreen, fontWeight: FontWeight.w600),
        ),
      ),
    );
  }

  Widget _buildPendingSyncBanner() {
    final pendingCount = _queueService.pendingQueue.length;
    final isSyncing = _queueService.isSyncing;
    final lastError = _queueService.lastSyncError;

    return PastelCard(
      colorType: PastelColorType.amber,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(10),
            ),
            child: const Icon(Icons.cloud_upload_rounded, color: AppTheme.accentAmber, size: 18),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '$pendingCount Laporan Menunggu Sync',
                  style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
                ),
                Text(
                  lastError != null && lastError.isNotEmpty
                      ? lastError
                      : 'Akan terkirim otomatis saat terhubung ke server.',
                  style: TextStyle(
                    fontSize: 11,
                    color: lastError != null && lastError.isNotEmpty ? AppTheme.accentPink : AppTheme.textSecondary,
                    fontWeight: lastError != null && lastError.isNotEmpty ? FontWeight.w600 : FontWeight.w400,
                  ),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
          TextButton(
            onPressed: isSyncing ? null : _handleManualSync,
            child: isSyncing
                ? const SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text(
                    'Sync',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppTheme.accentAmber),
                  ),
          ),
        ],
      ),
    );
  }

  Future<void> _handleManualSync() async {
    final summary = await _queueService.syncPendingQueue();
    if (!mounted) return;
    final synced = (summary['synced'] as num?)?.toInt() ?? 0;
    final error = summary['error']?.toString();

    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    if (synced > 0) {
      _refreshReports();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('$synced laporan berhasil disinkronkan ke server!'),
          backgroundColor: AppTheme.accentGreen,
          behavior: SnackBarBehavior.floating,
        ),
      );
    } else if (error != null && error.isNotEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Sync tertunda: $error'),
          backgroundColor: AppTheme.accentPink,
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  Widget _buildThumbnail(ReportModel report) {
    final resolvedUrl = report.resolvedPhotoUrl;
    if (report.localPhotoPath != null && File(report.localPhotoPath!).existsSync()) {
      return Image.file(
        File(report.localPhotoPath!),
        fit: BoxFit.cover,
        errorBuilder: (context, error, stackTrace) => Container(
          color: const Color(0xFFFFD1D8),
          child: const Icon(Icons.image_outlined, color: AppTheme.accentPink),
        ),
      );
    } else if (resolvedUrl.isNotEmpty) {
      return Image.network(
        resolvedUrl,
        fit: BoxFit.cover,
        errorBuilder: (context, error, stackTrace) => Container(
          color: const Color(0xFFFFD1D8),
          child: const Icon(Icons.broken_image_rounded, color: AppTheme.accentPink),
        ),
      );
    } else {
      return Container(
        color: const Color(0xFFFFD1D8),
        child: const Icon(Icons.image_outlined, color: AppTheme.accentPink),
      );
    }
  }
}
