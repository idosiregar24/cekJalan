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
  bool _isSyncing = false;

  List<ReportModel> get pendingQueue => List.unmodifiable(_pendingQueue);
  List<ReportModel> get localReports => List.unmodifiable(_localReports);
  bool get isSyncing => _isSyncing;

  /// Inisialisasi antrean lokal & listener konektivitas
  Future<void> init() async {
    await _loadFromPrefs();

    _connectivitySubscription = Connectivity()
        .onConnectivityChanged
        .listen((List<ConnectivityResult> results) {
      final isOnline = results.any((r) => r != ConnectivityResult.none);
      if (isOnline && _pendingQueue.isNotEmpty && !_isSyncing) {
        debugPrint('[OFFLINE-QUEUE] Koneksi internet terdeteksi. Memulai auto-sync...');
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
  }

  /// Update atau simpan laporan sukses ke riwayat lokal
  Future<void> saveToLocalHistory(ReportModel report) async {
    final idx = _localReports.indexWhere((r) => r.id == report.id);
    if (idx >= 0) {
      _localReports[idx] = report;
    } else {
      _localReports.insert(0, report);
    }
    await _saveToPrefs();
  }

  /// Sinkronisasikan antrean offline ke server saat internet kembali aktif
  Future<void> syncPendingQueue() async {
    if (_isSyncing || _pendingQueue.isEmpty) return;

    _isSyncing = true;
    notifyListeners();

    final toRemove = <ReportModel>[];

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
        toRemove.add(report);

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
        debugPrint('[OFFLINE-QUEUE] Rate limit server tercapai, menunda sisa sinkronisasi.');
        break;
      } else if (result['is_client_error'] == true) {
        // Payload tidak valid secara permanen; keluarkan dari antrean kirim ulang
        toRemove.add(report);
      }
    }

    _pendingQueue.removeWhere((item) => toRemove.contains(item));
    _isSyncing = false;
    await _saveToPrefs();
  }

  @override
  void dispose() {
    _connectivitySubscription?.cancel();
    super.dispose();
  }
}
