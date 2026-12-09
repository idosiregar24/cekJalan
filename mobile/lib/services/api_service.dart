import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import '../models/report_model.dart';

/// Layanan Komunikasi HTTP REST API
class ApiService {
  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;
  ApiService._internal();

  final AppConfig _config = AppConfig();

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

    // Tambahkan File Foto jika ada
    if (photoFile != null && await photoFile.exists()) {
      request.files.add(
        await http.MultipartFile.fromPath('photo', photoFile.path),
      );
    }

    try {
      final streamedResponse = await request.send().timeout(const Duration(seconds: 15));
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
