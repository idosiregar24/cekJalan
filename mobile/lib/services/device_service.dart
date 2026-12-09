import 'dart:math';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

/// Layanan Identitas Perangkat Anonim & Generator ID
class DeviceService {
  static const String _keyDeviceId = 'anon_device_id';
  static const Uuid _uuid = Uuid();
  static final Random _random = Random.secure();

  static String? _cachedDeviceId;

  /// Ambil atau buat UUIDv4 unik perangkat saat pertama kali aplikasi dibuka
  static Future<String> getDeviceId() async {
    if (_cachedDeviceId != null) return _cachedDeviceId!;

    final prefs = await SharedPreferences.getInstance();
    String? id = prefs.getString(_keyDeviceId);

    if (id == null || id.isEmpty) {
      id = _uuid.v4();
      await prefs.setString(_keyDeviceId, id);
    }

    _cachedDeviceId = id;
    return id;
  }

  /// Format nama publik ramah warga, contoh: "Warga #A8F12"
  static String formatCitizenName(String deviceId) {
    if (deviceId.isEmpty) return 'Warga #00000';
    final clean = deviceId.replaceAll('-', '').toUpperCase();
    final suffix = clean.length >= 5 ? clean.substring(0, 5) : clean;
    return 'Warga #$suffix';
  }

  /// Buat ID Laporan UUIDv7 (Time-Ordered Primary Key Offline-First)
  static String generateReportIdV7() {
    return _uuid.v7();
  }

  /// Buat Short Code publik yang mudah dibaca, contoh: "#RPT-8B3E"
  static String generateShortCode() {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    final randomStr = List.generate(
      4,
      (_) => chars[_random.nextInt(chars.length)],
    ).join();
    return '#RPT-$randomStr';
  }
}
