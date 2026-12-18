import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import '../config/app_config.dart';
import '../models/report_model.dart';

/// Layanan Komunikasi HTTP REST API
class ApiService {
  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;
  ApiService._internal();

  final AppConfig _config = AppConfig();

  MediaType _imageMediaType(String filePath) {
    final lower = filePath.toLowerCase();
    if (lower.endsWith('.png')) return MediaType('image', 'png');
    if (lower.endsWith('.webp')) return MediaType('image', 'webp');
    return MediaType('image', 'jpeg');
  }

  /// Ambil daftar laporan dari server
  Future<List<ReportModel>> fetchReports({String? deviceId, String? status}) async {
    final queryParams = <String, String>{};
    if (deviceId != null && deviceId.isNotEmpty) {
      queryParams['device_id'] = deviceId;
    }
    if (status != null && status.isNotEmpty && status != 'semua') {
      queryParams['status'] = status;
    }

    final uri = Uri.parse('${_config.apiBaseUrl}/api/reports').replace(
      queryParameters: queryParams.isNotEmpty ? queryParams : null,
    );

    try {
      final res = await http.get(uri).timeout(const Duration(seconds: 6));
      if (res.statusCode == 200) {
        final json = jsonDecode(res.body);
        if (json['success'] == true && json['data'] is List) {
          return (json['data'] as List)
              .map((item) => ReportModel.fromJson(item))
              .toList();
        }
      }
      return [];
    } catch (e) {
      // Return empty list if connection error occurs
      return [];
    }
  }

  /// Proses & deteksi kondisi jalan pada foto langsung di server (model NCNN YOLO)
  Future<Map<String, dynamic>> analyzePhoto(
    File photoFile, {
    bool annotate = true,
  }) async {
    if (!await photoFile.exists()) {
      return {
        'success': false,
        'message': 'File foto tidak ditemukan di perangkat.',
      };
    }

    final uri = Uri.parse('${_config.apiBaseUrl}/api/analyze');
    final request = http.MultipartRequest('POST', uri);
    request.fields['annotate'] = annotate ? 'true' : 'false';
    request.files.add(
      await http.MultipartFile.fromPath(
        'photo',
        photoFile.path,
        contentType: _imageMediaType(photoFile.path),
      ),
    );

    try {
      final streamedResponse = await request.send().timeout(const Duration(seconds: 25));
      final response = await http.Response.fromStream(streamedResponse);

      Map<String, dynamic> json = {};
      try {
        final decoded = jsonDecode(response.body);
        if (decoded is Map<String, dynamic>) {
          json = decoded;
        }
      } catch (_) {}

      if (response.statusCode == 200 && json['success'] == true) {
        return {
          'success': true,
          'detected': json['detected'] == true,
          'detection_count': (json['detection_count'] as num?)?.toInt() ?? 0,
          'severity': json['severity']?.toString(),
          'description': json['description']?.toString() ?? '',
          'detections': json['detections'] is List ? json['detections'] : const [],
          'inference_ms': (json['inference_ms'] as num?)?.toDouble(),
          'model': json['model']?.toString() ?? '',
          'annotated_base64': json['annotated_base64']?.toString(),
        };
      }

      return {
        'success': false,
        'status_code': response.statusCode,
        'message': json['message']?.toString() ??
            'Server merespons kode ${response.statusCode} saat memproses AI.',
      };
    } catch (e) {
      return {
        'success': false,
        'is_network_error': true,
        'message': 'Gagal menghubungi server AI: ${e.toString()}',
      };
    }
  }

  /// Kirim laporan baru atau dukung laporan dalam radius (multipart/form-data)
  Future<Map<String, dynamic>> submitReport({
    required String deviceId,
    required double latitude,
    required double longitude,
    required String severity,
    required String description,
    required String address,
    required String clientReportId,
    File? photoFile,
    bool severityOverridden = false,
  }) async {
    final uri = Uri.parse('${_config.apiBaseUrl}/api/reports');
    final request = http.MultipartRequest('POST', uri);

    // Tambahkan Form Fields
    request.fields['device_id'] = deviceId;
    request.fields['latitude'] = latitude.toString();
    request.fields['longitude'] = longitude.toString();
    request.fields['severity'] = severity;
    request.fields['description'] = description;
    request.fields['address'] = address;
    request.fields['client_report_id'] = clientReportId;
    if (severityOverridden) {
      request.fields['severity_override'] = 'true';
    }

    // Tambahkan File Foto jika ada
    if (photoFile != null && await photoFile.exists()) {
      request.files.add(
        await http.MultipartFile.fromPath(
          'photo',
          photoFile.path,
          contentType: _imageMediaType(photoFile.path),
        ),
      );
    }

    try {
      final streamedResponse = await request.send().timeout(const Duration(seconds: 25));
      final response = await http.Response.fromStream(streamedResponse);

      Map<String, dynamic> json = {};
      try {
        final decoded = jsonDecode(response.body);
        if (decoded is Map<String, dynamic>) {
          json = decoded;
        }
      } catch (_) {}

      if (response.statusCode == 200 || response.statusCode == 201) {
        return {
          'success': true,
          'is_duplicate': json['is_duplicate'] ?? false,
          'message': json['message'] ?? 'Laporan berhasil diproses',
          'ai_detection': json['ai_detection'],
          'data': json['data'] != null ? ReportModel.fromJson(json['data']) : null,
        };
      } else if (response.statusCode == 429) {
        return {
          'success': false,
          'is_rate_limited': true,
          'message': json['message'] ?? 'Batas maksimal 5 laporan per jam tercapai.',
        };
      } else if (response.statusCode >= 400 && response.statusCode < 500) {
        return {
          'success': false,
          'is_client_error': true,
          'message': json['message'] ?? 'Permintaan ditolak (kode ${response.statusCode})',
        };
      } else {
        return {
          'success': false,
          'is_network_error': true,
          'message': json['message'] ?? 'Server merespons kode ${response.statusCode}',
        };
      }
    } catch (e) {
      return {
        'success': false,
        'is_network_error': true,
        'message': 'Gagal terhubung ke server: ${e.toString()}',
      };
    }
  }
}
