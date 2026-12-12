import 'package:geocoding/geocoding.dart';
import 'package:geolocator/geolocator.dart';

enum LocationFetchStatus {
  success,
  serviceDisabled,
  permissionDenied,
  permissionDeniedForever,
  failed,
}

class LocationFetchResult {
  final LocationFetchStatus status;
  final Position? position;
  final String? message;

  const LocationFetchResult({
    required this.status,
    this.position,
    this.message,
  });

  bool get hasPosition => position != null;
}

/// Helper Lokasi Terpusat (Cek Izin, Fallback LastKnownPosition, & Reverse Geocoding)
class LocationService {
  static Future<LocationPermission>? _pendingPermissionRequest;

  static Future<LocationPermission> _safeCheckAndRequestPermission(bool requestIfDenied) async {
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied && requestIfDenied) {
      _pendingPermissionRequest ??= Geolocator.requestPermission().whenComplete(() {
        _pendingPermissionRequest = null;
      });
      permission = await _pendingPermissionRequest!;
    }
    return permission;
  }

  /// Ambil posisi GPS terbaik dengan pengecekan izin dan fallback posisi terakhir
  /// agar pelaporan tetap bisa dilakukan saat GPS cold-start atau di dalam ruangan.
  static Future<LocationFetchResult> getCurrentOrLastPosition({
    LocationAccuracy accuracy = LocationAccuracy.high,
    Duration timeLimit = const Duration(seconds: 10),
    bool requestPermissionIfDenied = true,
  }) async {
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        final lastKnown = await _safeLastKnown();
        return LocationFetchResult(
          status: LocationFetchStatus.serviceDisabled,
          position: lastKnown,
          message: 'GPS tidak aktif. Mohon aktifkan GPS perangkat.',
        );
      }

      final permission = await _safeCheckAndRequestPermission(requestPermissionIfDenied);

      if (permission == LocationPermission.denied) {
        return const LocationFetchResult(
          status: LocationFetchStatus.permissionDenied,
          message: 'Izin lokasi ditolak.',
        );
      }

      if (permission == LocationPermission.deniedForever) {
        return const LocationFetchResult(
          status: LocationFetchStatus.permissionDeniedForever,
          message: 'Izin lokasi ditolak permanen. Aktifkan lewat Pengaturan Aplikasi.',
        );
      }

      try {
        final pos = await Geolocator.getCurrentPosition(
          locationSettings: LocationSettings(
            accuracy: accuracy,
            timeLimit: timeLimit,
          ),
        );
        return LocationFetchResult(
          status: LocationFetchStatus.success,
          position: pos,
        );
      } catch (_) {
        final fallback = await _safeLastKnown();
        if (fallback != null) {
          return LocationFetchResult(
            status: LocationFetchStatus.success,
            position: fallback,
          );
        }
        return const LocationFetchResult(
          status: LocationFetchStatus.failed,
          message: 'Gagal mendeteksi koordinat GPS saat ini.',
        );
      }
    } catch (_) {
      return const LocationFetchResult(
        status: LocationFetchStatus.failed,
        message: 'Layanan lokasi belum siap.',
      );
    }
  }

  static Future<Position?> _safeLastKnown() async {
    try {
      return await Geolocator.getLastKnownPosition();
    } catch (_) {
      return null;
    }
  }

  /// Ubah koordinat menjadi alamat jalan singkat atau fallback teks koordinat
  static Future<String> resolveReadableAddress(
    double latitude,
    double longitude, {
    bool includeCity = true,
    String? fallbackText,
  }) async {
    try {
      final placemarks = await Geocoding().placemarkFromCoordinates(latitude, longitude);
      if (placemarks.isNotEmpty) {
        final p = placemarks.first;
        final street = p.street ?? p.name ?? '';
        final area = p.subLocality ?? p.locality ?? '';
        final city = includeCity ? (p.subAdministrativeArea ?? '') : '';
        final parts = [street, area, city].where((s) => s.trim().isNotEmpty).toList();
        if (parts.isNotEmpty) {
          return parts.join(', ');
        }
      }
    } catch (_) {}

    return fallbackText ?? '${latitude.toStringAsFixed(6)}, ${longitude.toStringAsFixed(6)}';
  }
}
