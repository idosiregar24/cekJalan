import 'dart:async';
import 'dart:io';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/report_model.dart';
import 'api_service.dart';

/// Layanan Antrean Offline-First & Auto-Sync
class OfflineQueueService extends ChangeNotifier {
  static final OfflineQueueService _instance = OfflineQueueService._internal();
  factory OfflineQueueService() => _instance;
  OfflineQueueService._internal();

  static const String _keyQueue = 'cekjalan_offline_queue';
  static const String _keyLocalHistory = 'cekjalan_local_history';

  final List<ReportModel> _pendingQueue = [];
  final List<ReportModel> _localReports = [];
  StreamSubscription<List<ConnectivityResult>>? _connectivitySubscription;
  Timer? _connectivityDebounceTimer;
  Timer? _retryTimer;
  bool _isSyncing = false;
  String? _lastSyncError;

  List<ReportModel> get pendingQueue => List.unmodifiable(_pendingQueue);
  List<ReportModel> get localReports => List.unmodifiable(_localReports);
  bool get isSyncing => _isSyncing;
  String? get lastSyncError => _lastSyncError;

  /// Inisialisasi antrean lokal & listener konektivitas
  Future<void> init() async {
    await _loadFromPrefs();

    _connectivitySubscription?.cancel();
    _connectivitySubscription = Connectivity()
        .onConnectivityChanged
        .listen((List<ConnectivityResult> results) {
      final isOnline = results.any((r) => r != ConnectivityResult.none);
      if (isOnline && _pendingQueue.isNotEmpty) {
        // Beri jeda 1.5 detik agar DNS dan rute jaringan Android stabil terlebih dahulu
        _connectivityDebounceTimer?.cancel();
        _connectivityDebounceTimer = Timer(const Duration(milliseconds: 1500), () {
          if (_pendingQueue.isNotEmpty && !_isSyncing) {
            debugPrint('[OFFLINE-QUEUE] Koneksi internet terdeteksi. Memulai auto-sync...');
            syncPendingQueue();
          }
        });
      }
    });

    // Cek konektivitas awal saat aplikasi dibuka jika masih ada antrean tertunda
    if (_pendingQueue.isNotEmpty) {
      _ensureRetryTimer();
      try {
        final current = await Connectivity().checkConnectivity();
        final isOnline = current.any((r) => r != ConnectivityResult.none);
        if (isOnline && !_isSyncing) {
          syncPendingQueue();
        }
      } catch (_) {}
    }
  }

  void _ensureRetryTimer() {
    if (_pendingQueue.isEmpty) {
      _retryTimer?.cancel();
      _retryTimer = null;
      return;
    }
    _retryTimer ??= Timer.periodic(const Duration(seconds: 25), (_) {
      if (_pendingQueue.isEmpty) {
        _retryTimer?.cancel();
        _retryTimer = null;
        return;
      }
      if (!_isSyncing) {
        syncPendingQueue();
      }
    });
  }

  Future<void> _loadFromPrefs() async {
    final prefs = await SharedPreferences.getInstance();
    final queueStr = prefs.getString(_keyQueue);
    if (queueStr != null && queueStr.isNotEmpty) {
      _pendingQueue.clear();
      _pendingQueue.addAll(ReportModel.deserializeList(queueStr));
    }

    final historyStr = prefs.getString(_keyLocalHistory);
    if (historyStr != null && historyStr.isNotEmpty) {
      _localReports.clear();
      _localReports.addAll(ReportModel.deserializeList(historyStr));
    }
    notifyListeners();
  }

  Future<void> _saveToPrefs() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_keyQueue, ReportModel.serializeList(_pendingQueue));
    await prefs.setString(_keyLocalHistory, ReportModel.serializeList(_localReports));
    notifyListeners();
  }

  /// Tambah laporan baru ke antrean (baik saat offline maupun fallback error)
  Future<void> enqueue(ReportModel report) async {
    // Tambah ke daftar riwayat lokal perangkat
    final existingIdx = _localReports.indexWhere((r) => r.id == report.id);
    if (existingIdx >= 0) {
      _localReports[existingIdx] = report;
    } else {
      _localReports.insert(0, report);
    }

    // Jika belum tersinkronisasi, tambahkan ke pending queue
    if (!report.isSynced) {
      final qIdx = _pendingQueue.indexWhere((r) => r.id == report.id);
      if (qIdx < 0) {
        _pendingQueue.add(report);
      }
    }

    await _saveToPrefs();
    _ensureRetryTimer();
  }

  /// Update atau simpan laporan sukses ke riwayat lokal
  Future<void> saveToLocalHistory(ReportModel report) async {
    _upsertLocalReport(report);
    await _saveToPrefs();
  }

  /// Simpan daftar laporan sekaligus agar penyimpanan lokal hanya berjalan 1x
  Future<void> saveAllToLocalHistory(List<ReportModel> reports) async {
    if (reports.isEmpty) return;
    for (final report in reports) {
      _upsertLocalReport(report);
    }
    await _saveToPrefs();
  }

  void _upsertLocalReport(ReportModel report) {
    final idx = _localReports.indexWhere((r) => r.id == report.id);
    if (idx >= 0) {
      final existing = _localReports[idx];
      _localReports[idx] = report.copyWith(
        localPhotoPath: report.localPhotoPath ?? existing.localPhotoPath,
      );
    } else {
      _localReports.insert(0, report);
    }
  }

  /// Sinkronisasikan antrean offline ke server saat internet kembali aktif
  Future<Map<String, dynamic>> syncPendingQueue() async {
    if (_isSyncing) {
      return {
        'synced': 0,
        'failed': 0,
        'remaining': _pendingQueue.length,
        'error': 'Sinkronisasi sedang berjalan...',
      };
    }
    if (_pendingQueue.isEmpty) {
      _lastSyncError = null;
      _ensureRetryTimer();
      return {
        'synced': 0,
        'failed': 0,
        'remaining': 0,
        'error': null,
      };
    }

    try {
      final connectivity = await Connectivity().checkConnectivity();
      final isOnline = connectivity.any((r) => r != ConnectivityResult.none);
      if (!isOnline) {
        _lastSyncError = 'Perangkat sedang offline. Menunggu koneksi internet...';
        notifyListeners();
        return {
          'synced': 0,
          'failed': 0,
          'remaining': _pendingQueue.length,
          'error': _lastSyncError,
        };
      }
    } catch (_) {}

    _isSyncing = true;
    notifyListeners();

    final toRemoveIds = <String>{};
    int syncedCount = 0;
    int failedCount = 0;
    String? latestError;

    for (final report in List<ReportModel>.from(_pendingQueue)) {
      File? photoFile;
      if (report.localPhotoPath != null) {
        final f = File(report.localPhotoPath!);
        if (await f.exists()) {
          photoFile = f;
        }
      }

      final result = await ApiService().submitReport(
        deviceId: report.deviceId,
        latitude: report.latitude,
        longitude: report.longitude,
        severity: report.severity,
        description: report.description,
        address: report.address,
        clientReportId: report.id,
        photoFile: photoFile,
      );

      if (result['success'] == true) {
        toRemoveIds.add(report.id);
        syncedCount++;

        // Update laporan di histori lokal menjadi tersinkronisasi sambil pertahankan foto lokal
        final remoteReport = result['data'] as ReportModel?;
        final updated = (remoteReport ?? report).copyWith(
          localPhotoPath: report.localPhotoPath,
          isSynced: true,
        );
        final histIdx = _localReports.indexWhere((r) => r.id == report.id);
        if (histIdx >= 0) {
          _localReports[histIdx] = updated;
        }
      } else if (result['is_rate_limited'] == true) {
        // Berhenti sementara jika server membatasi 429 agar item tidak terus ditolak
        failedCount++;
        latestError = result['message']?.toString() ?? 'Batas pengiriman 5 laporan/jam tercapai.';
        debugPrint('[OFFLINE-QUEUE] Rate limit server tercapai, menunda sisa sinkronisasi.');
        break;
      } else if (result['is_client_error'] == true) {
        // Payload tidak valid secara permanen; keluarkan dari antrean kirim ulang
        toRemoveIds.add(report.id);
        failedCount++;
        latestError = result['message']?.toString() ?? 'Data laporan ditolak server.';
      } else {
        failedCount++;
        latestError = result['message']?.toString() ?? 'Gagal menghubungi server.';
      }
    }

    _pendingQueue.removeWhere((item) => toRemoveIds.contains(item.id));
    _lastSyncError = _pendingQueue.isEmpty ? null : latestError;
    _isSyncing = false;
    await _saveToPrefs();
    _ensureRetryTimer();

    return {
      'synced': syncedCount,
      'failed': failedCount,
      'remaining': _pendingQueue.length,
      'error': latestError,
    };
  }

  @override
  void dispose() {
    _connectivitySubscription?.cancel();
    _connectivityDebounceTimer?.cancel();
    _retryTimer?.cancel();
    super.dispose();
  }
}
