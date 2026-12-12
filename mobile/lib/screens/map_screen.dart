import 'dart:async';
import 'dart:io';
import 'dart:math' as math;
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import '../config/app_config.dart';
import '../models/report_model.dart';
import '../services/api_service.dart';
import '../services/location_service.dart';
import '../services/offline_queue_service.dart';
import '../theme/app_theme.dart';
import '../widgets/pastel_card.dart';
import 'report_detail_sheet.dart';

/// Halaman Peta Interaktif (Full-Screen Map View)
class MapScreen extends StatefulWidget {
  final ValueListenable<int>? refreshTrigger;

  const MapScreen({super.key, this.refreshTrigger});

  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> with WidgetsBindingObserver {
  final MapController _mapController = MapController();
  final OfflineQueueService _queueService = OfflineQueueService();

  LatLng _currentLocation = const LatLng(-6.2088, 106.8456); // Default Jakarta
  bool _hasLocation = false;
  List<ReportModel> _allReports = [];
  ReportModel? _selectedReport;
  String _activeFilter = 'semua'; // 'semua', 'menunggu', 'diproses', 'selesai'

  String _nearestStreetName = 'Memindai area sekitar...';
  double? _nearestDistanceMeters;

  StreamSubscription<List<ConnectivityResult>>? _connectivitySubscription;
  Timer? _reconnectTimer;
  int _tileEpoch = 0;
  bool _isOnline = true;
  bool _needsTileReload = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _initConnectivity();
    _loadLocationAndReports();
    _queueService.addListener(_onDataSourceChanged);
    AppConfig().addListener(_onDataSourceChanged);
    widget.refreshTrigger?.addListener(_onExternalRefresh);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _connectivitySubscription?.cancel();
    _reconnectTimer?.cancel();
    _queueService.removeListener(_onDataSourceChanged);
    AppConfig().removeListener(_onDataSourceChanged);
    widget.refreshTrigger?.removeListener(_onExternalRefresh);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _checkAndReloadIfOnline();
    }
  }

  Future<void> _initConnectivity() async {
    try {
      final initial = await Connectivity().checkConnectivity();
      final online = initial.any((r) => r != ConnectivityResult.none);
      if (mounted) {
        setState(() {
          _isOnline = online;
          if (!online) _needsTileReload = true;
        });
      }
    } catch (_) {}

    _connectivitySubscription = Connectivity()
        .onConnectivityChanged
        .listen((List<ConnectivityResult> results) {
      final online = results.any((r) => r != ConnectivityResult.none);
      if (!mounted) return;
      if (!online) {
        setState(() {
          _isOnline = false;
          _needsTileReload = true;
        });
        return;
      }

      final shouldReload = !_isOnline || _needsTileReload || _allReports.isEmpty;
      setState(() => _isOnline = true);
      if (shouldReload) {
        _reconnectTimer?.cancel();
        _reconnectTimer = Timer(const Duration(milliseconds: 1200), () {
          if (mounted) _reloadMapAndReports();
        });
      }
    });
  }

  Future<void> _checkAndReloadIfOnline() async {
    try {
      final current = await Connectivity().checkConnectivity();
      final online = current.any((r) => r != ConnectivityResult.none);
      if (!mounted) return;
      setState(() {
        _isOnline = online;
        if (!online) _needsTileReload = true;
      });
      if (online && (_needsTileReload || _allReports.isEmpty || !_hasLocation)) {
        await _reloadMapAndReports();
      }
    } catch (_) {}
  }

  Future<void> _reloadMapAndReports() async {
    if (!mounted) return;
    setState(() {
      _tileEpoch++;
      _needsTileReload = false;
    });
    if (!_hasLocation) {
      await _loadLocationAndReports();
    } else {
      await _fetchRemoteReports();
    }
  }

  void _onExternalRefresh() {
    _checkAndReloadIfOnline();
    _fetchRemoteReports();
  }

  void _onDataSourceChanged() {
    _fetchRemoteReports();
  }

  Future<void> _loadLocationAndReports() async {
    final res = await LocationService.getCurrentOrLastPosition(
      accuracy: LocationAccuracy.high,
      timeLimit: const Duration(seconds: 6),
    );
    if (res.position != null && mounted) {
      setState(() {
        _currentLocation = LatLng(res.position!.latitude, res.position!.longitude);
        _hasLocation = true;
      });
      _mapController.move(_currentLocation, 15.0);
    }

    await _fetchRemoteReports();
  }

  Future<void> _fetchRemoteReports() async {
    final remoteList = await ApiService().fetchReports();
    final mergedById = <String, ReportModel>{};
    for (final r in remoteList) {
      mergedById[r.id] = r;
    }
    for (final pending in _queueService.pendingQueue) {
      mergedById.putIfAbsent(pending.id, () => pending);
    }
    if (mergedById.isEmpty) {
      for (final local in _queueService.localReports) {
        mergedById[local.id] = local;
      }
    }

    if (mounted) {
      setState(() {
        _allReports = mergedById.values
            .where((r) => r.latitude.abs() > 0.0001 || r.longitude.abs() > 0.0001)
            .toList();
        _calculateNearestDamage();
      });
    }
  }

  void _calculateNearestDamage() {
    if (_allReports.isEmpty) {
      _nearestStreetName = 'Belum ada titik kerusakan';
      _nearestDistanceMeters = null;
      return;
    }

    ReportModel? nearest;
    double minDistance = double.infinity;

    for (final r in _allReports) {
      if (r.status != 'selesai') {
        final dist = _computeDistance(
          _currentLocation.latitude,
          _currentLocation.longitude,
          r.latitude,
          r.longitude,
        );
        if (dist < minDistance) {
          minDistance = dist;
          nearest = r;
        }
      }
    }

    if (nearest != null) {
      _nearestStreetName = nearest.address.isNotEmpty
          ? nearest.address.split(',').first
          : 'Jalan terdekat';
      _nearestDistanceMeters = minDistance;
    } else {
      _nearestStreetName = 'Tidak ada laporan aktif';
      _nearestDistanceMeters = null;
    }
  }

  double _computeDistance(double lat1, double lon1, double lat2, double lon2) {
    const p = 0.017453292519943295;
    final a = 0.5 -
        math.cos((lat2 - lat1) * p) / 2 +
        math.cos(lat1 * p) * math.cos(lat2 * p) * (1 - math.cos((lon2 - lon1) * p)) / 2;
    return 12742000 * math.asin(math.sqrt(a)); // Meter
  }

  List<ReportModel> get _filteredReports {
    if (_activeFilter == 'semua') return _allReports;
    return _allReports.where((r) => r.status.toLowerCase() == _activeFilter).toList();
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      body: Stack(
        children: [
          // 1. Peta Bersih Terang (CartoDB Positron / OSM)
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: _currentLocation,
              initialZoom: 14.5,
              onTap: (tapPosition, point) {
                if (_selectedReport != null) {
                  setState(() => _selectedReport = null);
                }
              },
            ),
            children: [
              TileLayer(
                key: ValueKey('osm_$_tileEpoch'),
                urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'com.cekjalan.app.cekjalan_mobile',
                evictErrorTileStrategy: EvictErrorTileStrategy.dispose,
              ),

              // Marker Lokasi Pengguna
              if (_hasLocation)
                MarkerLayer(
                  markers: [
                    Marker(
                      point: _currentLocation,
                      width: 22,
                      height: 22,
                      child: Container(
                        decoration: BoxDecoration(
                          color: AppTheme.accentBlue,
                          shape: BoxShape.circle,
                          border: Border.all(color: Colors.white, width: 3),
                          boxShadow: [
                            BoxShadow(
                              color: AppTheme.accentBlue.withValues(alpha: 0.4),
                              blurRadius: 10,
                              spreadRadius: 2,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),

              // Marker Jalan Rusak
              MarkerLayer(
                markers: _filteredReports.map((report) {
                  final isSelected = _selectedReport?.id == report.id;
                  final isSevere = report.severity == 'berat';

                  return Marker(
                    point: LatLng(report.latitude, report.longitude),
                    width: isSelected ? 52 : 42,
                    height: isSelected ? 52 : 42,
                    child: GestureDetector(
                      onTap: () {
                        setState(() => _selectedReport = report);
                        _mapController.animateTo(
                          LatLng(report.latitude, report.longitude),
                        );
                      },
                      child: _buildPinMarker(report, isSelected, isSevere),
                    ),
                  );
                }).toList(),
              ),
            ],
          ),

          // 2. Kartu Mengambang Kiri Atas: Nama Jalan & Jarak Titik Terdekat
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Kartu Info Jarak
                  Expanded(
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.95),
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: const Color(0xFFF1F2F4)),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.08),
                            blurRadius: 16,
                            offset: const Offset(0, 4),
                          ),
                        ],
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: AppTheme.pastelPink,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: const Icon(Icons.warning_amber_rounded, color: AppTheme.accentPink, size: 18),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  _nearestStreetName,
                                  style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  _nearestDistanceMeters != null
                                      ? '${_nearestDistanceMeters!.round()} m ke lubang terdekat'
                                      : 'Memindai...',
                                  style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary, fontWeight: FontWeight.w600),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),

                  // 3. Tombol Pil Hitam Kanan Atas: Filter Status
                  _buildFilterPill(),
                ],
              ),
            ),
          ),

          if (!_isOnline)
            SafeArea(
              child: Align(
                alignment: Alignment.topCenter,
                child: Container(
                  margin: const EdgeInsets.only(top: 76),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: AppTheme.darkPill.withValues(alpha: 0.9),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.wifi_off_rounded, color: Colors.white, size: 14),
                      SizedBox(width: 6),
                      Text(
                        'Offline — menunggu jaringan untuk muat peta',
                        style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w600),
                      ),
                    ],
                  ),
                ),
              ),
            ),

          // Tombol Kontrol Peta (Refresh & Lokasi Saya)
          Positioned(
            right: 20,
            bottom: (_selectedReport != null ? 248.0 : 106.0) + bottomInset,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                FloatingActionButton.small(
                  heroTag: 'refresh_map_btn',
                  tooltip: 'Muat ulang peta & laporan',
                  onPressed: _reloadMapAndReports,
                  backgroundColor: Colors.white,
                  foregroundColor: AppTheme.textPrimary,
                  elevation: 4,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  child: const Icon(Icons.refresh_rounded, size: 20),
                ),
                const SizedBox(height: 8),
                FloatingActionButton.small(
                  heroTag: 'my_loc_btn',
                  onPressed: () {
                    _mapController.animateTo(_currentLocation);
                  },
                  backgroundColor: Colors.white,
                  foregroundColor: AppTheme.textPrimary,
                  elevation: 4,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  child: const Icon(Icons.my_location_rounded, size: 20),
                ),
              ],
            ),
          ),

          // 4. Kartu Ringkasan Mengambang di Bagian Bawah
          if (_selectedReport != null)
            Positioned(
              left: 20,
              right: 20,
              bottom: 102.0 + bottomInset,
              child: _buildBottomSummaryCard(_selectedReport!),
            ),
        ],
      ),
    );
  }

  Widget _buildPinMarker(ReportModel report, bool isSelected, bool isSevere) {
    final statusLower = report.status.toLowerCase();
    final Color pinColor;
    final IconData pinIcon;

    if (statusLower == 'selesai') {
      pinColor = AppTheme.accentGreen;
      pinIcon = Icons.check_rounded;
    } else if (statusLower == 'diproses') {
      pinColor = AppTheme.accentAmber;
      pinIcon = Icons.construction_rounded;
    } else if (isSevere) {
      pinColor = AppTheme.accentPink;
      pinIcon = Icons.warning_amber_rounded;
    } else if (report.isPatrolReport) {
      pinColor = AppTheme.accentBlue;
      pinIcon = Icons.smart_toy_rounded;
    } else {
      pinColor = AppTheme.darkPill;
      pinIcon = Icons.warning_amber_rounded;
    }

    return Stack(
      alignment: Alignment.center,
      children: [
        // Pin Base Shape
        Container(
          decoration: BoxDecoration(
            color: pinColor,
            shape: BoxShape.circle,
            border: Border.all(color: Colors.white, width: isSelected ? 3 : 2),
            boxShadow: [
              BoxShadow(
                color: pinColor.withValues(alpha: 0.35),
                blurRadius: 8,
                offset: const Offset(0, 3),
              ),
            ],
          ),
          child: Center(
            child: Icon(
              pinIcon,
              color: Colors.white,
              size: isSelected ? 22 : 18,
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildFilterPill() {
    return PopupMenuButton<String>(
      onSelected: (val) => setState(() => _activeFilter = val),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      elevation: 6,
      itemBuilder: (context) => [
        _buildFilterItem('semua', 'Semua'),
        _buildFilterItem('menunggu', 'Menunggu'),
        _buildFilterItem('diproses', 'Diproses'),
        _buildFilterItem('selesai', 'Selesai'),
      ],
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: AppTheme.darkPill,
          borderRadius: BorderRadius.circular(30),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.2),
              blurRadius: 12,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              _activeFilter.toUpperCase(),
              style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w800, letterSpacing: 0.5),
            ),
            const SizedBox(width: 4),
            const Icon(Icons.keyboard_arrow_down_rounded, color: Colors.white, size: 16),
          ],
        ),
      ),
    );
  }

  PopupMenuItem<String> _buildFilterItem(String value, String label) {
    final isCurrent = _activeFilter == value;
    return PopupMenuItem(
      value: value,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: TextStyle(fontWeight: isCurrent ? FontWeight.w800 : FontWeight.w500, fontSize: 13)),
          if (isCurrent) const Icon(Icons.check_rounded, color: AppTheme.accentPink, size: 18),
        ],
      ),
    );
  }

  Widget _buildBottomSummaryCard(ReportModel report) {
    final statusLower = report.status.toLowerCase();
    final Color badgeBg;
    final Color badgeFg;
    if (statusLower == 'selesai') {
      badgeBg = AppTheme.pastelGreen;
      badgeFg = AppTheme.accentGreen;
    } else if (statusLower == 'diproses') {
      badgeBg = AppTheme.pastelAmber;
      badgeFg = AppTheme.accentAmber;
    } else {
      badgeBg = AppTheme.pastelPink;
      badgeFg = AppTheme.accentPink;
    }

    return PastelCard(
      colorType: PastelColorType.white,
      padding: const EdgeInsets.all(14),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              // Thumbnail Foto
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: SizedBox(
                  width: 64,
                  height: 64,
                  child: _buildThumbnail(report),
                ),
              ),
              const SizedBox(width: 12),

              // Rincian
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          report.shortCode,
                          style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: badgeBg,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            report.status.toUpperCase(),
                            style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: badgeFg),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 3),
                    Text(
                      report.address.isNotEmpty ? report.address : 'Lokasi kerusakan jalan',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppTheme.textSecondary),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      report.isPatrolReport
                          ? 'AI Patroli Pi • ${report.severity.toUpperCase()} • ${report.reportCount} deteksi'
                          : 'Tingkat: ${report.severity.toUpperCase()} • ${report.reportCount} Warga',
                      style: const TextStyle(fontSize: 11, color: AppTheme.textPrimary, fontWeight: FontWeight.w700),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Tombol Aksi Detail
          SizedBox(
            width: double.infinity,
            height: 38,
            child: ElevatedButton(
              onPressed: () => ReportDetailSheet.show(context, report),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.darkPill,
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
              child: const Text('Lihat Detail Selengkapnya', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildThumbnail(ReportModel report) {
    final resolvedUrl = report.resolvedPhotoUrl;
    if (report.localPhotoPath != null && File(report.localPhotoPath!).existsSync()) {
      return Image.file(File(report.localPhotoPath!), fit: BoxFit.cover);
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

extension MapControllerAnimate on MapController {
  void animateTo(LatLng dest, [double zoom = 15.5]) {
    move(dest, zoom);
  }
}
