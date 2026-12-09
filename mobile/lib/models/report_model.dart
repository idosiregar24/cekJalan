import 'dart:convert';
import '../config/app_config.dart';

/// Model Laporan Jalan Rusak CekJalan
class ReportModel {
  final String id;
  final String shortCode;
  final String deviceId;
  final double latitude;
  final double longitude;
  final String address;
  final String severity; // 'ringan', 'sedang', 'berat'
  final String description;
  final String photoUrl;
  final String? localPhotoPath; // Digunakan jika offline queue
  final String status; // 'menunggu', 'diproses', 'selesai'
  final int reportCount;
  final DateTime createdAt;
  final DateTime updatedAt;
  final bool isSynced;

  ReportModel({
    required this.id,
    required this.shortCode,
    required this.deviceId,
    required this.latitude,
    required this.longitude,
    this.address = '',
    this.severity = 'sedang',
    this.description = '',
    this.photoUrl = '',
    this.localPhotoPath,
    this.status = 'menunggu',
    this.reportCount = 1,
    DateTime? createdAt,
    DateTime? updatedAt,
    this.isSynced = true,
  })  : createdAt = createdAt ?? DateTime.now(),
        updatedAt = updatedAt ?? DateTime.now();

  bool get isPatrolReport => deviceId.toLowerCase().startsWith('raspberrypi');

  String get resolvedPhotoUrl => AppConfig().resolvePhotoUrl(photoUrl);

  ReportModel copyWith({
    String? id,
    String? shortCode,
    String? deviceId,
    double? latitude,
    double? longitude,
    String? address,
    String? severity,
    String? description,
    String? photoUrl,
    String? localPhotoPath,
    String? status,
    int? reportCount,
    DateTime? createdAt,
    DateTime? updatedAt,
    bool? isSynced,
  }) {
    return ReportModel(
      id: id ?? this.id,
      shortCode: shortCode ?? this.shortCode,
      deviceId: deviceId ?? this.deviceId,
      latitude: latitude ?? this.latitude,
      longitude: longitude ?? this.longitude,
      address: address ?? this.address,
      severity: severity ?? this.severity,
      description: description ?? this.description,
      photoUrl: photoUrl ?? this.photoUrl,
      localPhotoPath: localPhotoPath ?? this.localPhotoPath,
      status: status ?? this.status,
      reportCount: reportCount ?? this.reportCount,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      isSynced: isSynced ?? this.isSynced,
    );
  }

  factory ReportModel.fromJson(Map<String, dynamic> json) {
    return ReportModel(
      id: json['id']?.toString() ?? '',
      shortCode: json['short_code']?.toString() ?? '#RPT-UNKNOWN',
      deviceId: json['device_id']?.toString() ?? '',
      latitude: (json['latitude'] as num?)?.toDouble() ?? 0.0,
      longitude: (json['longitude'] as num?)?.toDouble() ?? 0.0,
      address: json['address']?.toString() ?? '',
      severity: json['severity']?.toString().toLowerCase() ?? 'sedang',
      description: json['description']?.toString() ?? '',
      photoUrl: json['photo_url']?.toString() ?? '',
      localPhotoPath: json['local_photo_path']?.toString(),
      status: json['status']?.toString().toLowerCase() ?? 'menunggu',
      reportCount: (json['report_count'] as num?)?.toInt() ?? 1,
      createdAt: json['created_at'] != null
          ? DateTime.tryParse(json['created_at'].toString()) ?? DateTime.now()
          : DateTime.now(),
      updatedAt: json['updated_at'] != null
          ? DateTime.tryParse(json['updated_at'].toString()) ?? DateTime.now()
          : DateTime.now(),
      isSynced: json['is_synced'] == true || json['is_synced'] == null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'short_code': shortCode,
      'device_id': deviceId,
      'latitude': latitude,
      'longitude': longitude,
      'address': address,
      'severity': severity,
      'description': description,
      'photo_url': photoUrl,
      'local_photo_path': localPhotoPath,
      'status': status,
      'report_count': reportCount,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
      'is_synced': isSynced,
    };
  }

  static String serializeList(List<ReportModel> list) {
    return jsonEncode(list.map((e) => e.toJson()).toList());
  }

  static List<ReportModel> deserializeList(String jsonStr) {
    try {
      final List decoded = jsonDecode(jsonStr);
      return decoded.map((e) => ReportModel.fromJson(e)).toList();
    } catch (_) {
      return [];
    }
  }
}
