import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import '../theme/app_theme.dart';
import '../widgets/update_dialog.dart';

/// Data Model Informasi Pembaruan Aplikasi
class AppUpdateInfo {
  final bool hasUpdate;
  final String latestVersion;
  final int versionCode;
  final String currentVersion;
  final String releaseNotes;
  final String downloadUrl;
  final String directApkUrl;
  final int fileSizeBytes;
  final bool isMandatory;

  AppUpdateInfo({
    required this.hasUpdate,
    required this.latestVersion,
    required this.versionCode,
    required this.currentVersion,
    required this.releaseNotes,
    required this.downloadUrl,
    required this.directApkUrl,
    required this.fileSizeBytes,
    required this.isMandatory,
  });

  factory AppUpdateInfo.fromJson(Map<String, dynamic> json) {
    return AppUpdateInfo(
      hasUpdate: json['has_update'] == true,
      latestVersion: json['latest_version']?.toString() ?? AppConfig.appVersion,
      versionCode: (json['version_code'] as num?)?.toInt() ?? AppConfig.appVersionCode,
      currentVersion: json['current_version']?.toString() ?? AppConfig.appVersion,
      releaseNotes: json['release_notes']?.toString() ?? 'Pembaruan stabilitas dan fitur baru.',
      downloadUrl: json['download_url']?.toString() ?? '',
      directApkUrl: json['direct_apk_url']?.toString() ?? '',
      fileSizeBytes: (json['file_size_bytes'] as num?)?.toInt() ?? 0,
      isMandatory: json['is_mandatory'] == true,
    );
  }

  String get formattedFileSize {
    if (fileSizeBytes <= 0) return '±52 MB';
    final mb = fileSizeBytes / (1024 * 1024);
    return '${mb.toStringAsFixed(1)} MB';
  }
}

/// Layanan In-App Auto Update & Package Installer
class UpdateService {
  static const MethodChannel _channel = MethodChannel('com.cekjalan.app/updater');
  static bool _isChecking = false;

  /// Periksa info pembaruan ke server
  static Future<AppUpdateInfo?> fetchUpdateInfo([String? customBaseUrl]) async {
    final baseUrl = (customBaseUrl ?? AppConfig().apiBaseUrl).trim().replaceAll(RegExp(r'/+$'), '');
    final uri = Uri.parse('$baseUrl/api/app-update?version=${AppConfig.appVersion}&version_code=${AppConfig.appVersionCode}');

    try {
      final response = await http.get(uri).timeout(const Duration(seconds: 5));
      if (response.statusCode == 200) {
        final json = jsonDecode(response.body);
        if (json['success'] == true) {
          return AppUpdateInfo.fromJson(json);
        }
      }
      return null;
    } catch (e) {
      debugPrint('[UPDATE-SERVICE] Gagal cek pembaruan: $e');
      return null;
    }
  }

  /// Periksa dan tampilkan dialog pembaruan
  static Future<void> checkAndShowUpdate(BuildContext context, {bool silent = false}) async {
    if (_isChecking) return;
    _isChecking = true;

    try {
      final info = await fetchUpdateInfo();

      if (!context.mounted) return;

      if (info != null && info.hasUpdate) {
        UpdateDialog.show(context, info);
      } else if (!silent) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Aplikasi sudah dalam versi terbaru (v${AppConfig.appVersion}) ✓'),
            backgroundColor: AppTheme.accentGreen,
            behavior: SnackBarBehavior.floating,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
        );
      }
    } finally {
      _isChecking = false;
    }
  }

  /// Unduh APK langsung dan kirim stream progress ke UI
  static Future<String> downloadApk({
    required String url,
    required Function(double progress, int received, int total) onProgress,
  }) async {
    // 1. Dapatkan folder cache via Native MethodChannel
    String dirPath;
    try {
      dirPath = await _channel.invokeMethod<String>('getDownloadDir') ?? '/sdcard/Download';
    } catch (_) {
      dirPath = '/sdcard/Download';
    }

    final targetFile = File('$dirPath/cekjalan-update.apk');
    if (await targetFile.exists()) {
      try {
        await targetFile.delete();
      } catch (_) {}
    }

    // 2. Stream HTTP GET Download
    final client = http.Client();
    IOSink? sink;
    try {
      final request = http.Request('GET', Uri.parse(url));
      final response = await client.send(request).timeout(const Duration(seconds: 20));

      if (response.statusCode != 200) {
        throw Exception('Gagal mengunduh berkas (HTTP ${response.statusCode})');
      }

      final totalBytes = response.contentLength ?? 54000000;
      int receivedBytes = 0;

      sink = targetFile.openWrite();

      await for (final chunk in response.stream) {
        sink.add(chunk);
        receivedBytes += chunk.length;
        final progress = totalBytes > 0 ? (receivedBytes / totalBytes).clamp(0.0, 1.0) : 0.0;
        onProgress(progress, receivedBytes, totalBytes);
      }

      await sink.flush();
    } finally {
      await sink?.close();
      client.close();
    }

    return targetFile.path;
  }

  /// Panggil installer APK bawaan Android
  static Future<bool> installApk(String filePath) async {
    try {
      final res = await _channel.invokeMethod<bool>('installApk', {'filePath': filePath});
      return res ?? false;
    } on PlatformException catch (e) {
      debugPrint('[UPDATE-SERVICE] Error install APK: ${e.message}');
      return false;
    }
  }

  /// Buka tautan unduhan langsung di browser eksternal
  static Future<bool> openBrowser(String url) async {
    try {
      final res = await _channel.invokeMethod<bool>('openBrowser', {'url': url});
      return res ?? false;
    } catch (e) {
      debugPrint('[UPDATE-SERVICE] Error buka browser: $e');
      return false;
    }
  }
}
