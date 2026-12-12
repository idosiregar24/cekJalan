import 'dart:io';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../models/report_model.dart';
import '../services/offline_queue_service.dart';
import '../theme/app_theme.dart';
import '../widgets/pastel_card.dart';

/// Halaman Bottom Sheet Detail Laporan Jalan Rusak
class ReportDetailSheet extends StatelessWidget {
  final ReportModel report;

  const ReportDetailSheet({super.key, required this.report});

  static Future<void> show(BuildContext context, ReportModel report) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) => ReportDetailSheet(report: report),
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

  @override
  Widget build(BuildContext context) {
    final formattedTime = _formatDateTime(report.createdAt);

    PastelColorType headerColorType;
    Color statusBadgeColor;
    Color statusTextColor;

    switch (report.status.toLowerCase()) {
      case 'selesai':
        headerColorType = PastelColorType.green;
        statusBadgeColor = AppTheme.pastelGreen;
        statusTextColor = AppTheme.accentGreen;
        break;
      case 'diproses':
        headerColorType = PastelColorType.amber;
        statusBadgeColor = AppTheme.pastelAmber;
        statusTextColor = AppTheme.accentAmber;
        break;
      case 'menunggu':
      default:
        headerColorType = PastelColorType.pink;
        statusBadgeColor = AppTheme.pastelPink;
        statusTextColor = AppTheme.accentPink;
        break;
    }

    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      padding: EdgeInsets.only(
        top: 12,
        bottom: MediaQuery.of(context).padding.bottom + 24,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // Drag Handle
          Container(
            width: 44,
            height: 5,
            decoration: BoxDecoration(
              color: const Color(0xFFE4E4E7),
              borderRadius: BorderRadius.circular(10),
            ),
          ),
          const SizedBox(height: 16),

          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Kartu Header Berwarna Pastel dengan Preview Foto & Kode Laporan
                  PastelCard(
                    colorType: headerColorType,
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Foto Preview
                        ClipRRect(
                          borderRadius: BorderRadius.circular(16),
                          child: AspectRatio(
                            aspectRatio: 16 / 9,
                            child: _buildImagePreview(),
                          ),
                        ),
                        const SizedBox(height: 14),

                        // Kode Laporan & Status Badge
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              report.shortCode,
                              style: const TextStyle(
                                fontSize: 19,
                                fontWeight: FontWeight.w800,
                                color: AppTheme.textPrimary,
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                              decoration: BoxDecoration(
                                color: statusBadgeColor,
                                borderRadius: BorderRadius.circular(20),
                                border: Border.all(color: statusTextColor.withValues(alpha: 0.3)),
                              ),
                              child: Text(
                                report.status.toUpperCase(),
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                  color: statusTextColor,
                                  letterSpacing: 0.5,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),

                        // Jumlah Pelapor Warga / Deteksi Patroli AI
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.7),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                report.isPatrolReport ? Icons.smart_toy_rounded : Icons.people_alt_rounded,
                                size: 14,
                                color: report.isPatrolReport ? AppTheme.accentBlue : AppTheme.textPrimary,
                              ),
                              const SizedBox(width: 6),
                              Text(
                                report.isPatrolReport
                                    ? 'AI Patroli Pi • ${report.reportCount} deteksi'
                                    : '${report.reportCount} Warga telah melaporkan titik ini',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AppTheme.textPrimary,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),

                  // Daftar Rincian Rapi
                  const Text(
                    'Rincian Laporan',
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: AppTheme.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 12),

                  _buildDetailItem(
                    icon: Icons.warning_amber_rounded,
                    label: 'Tingkat Kerusakan',
                    value: report.severity.toUpperCase(),
                    valueColor: _getSeverityColor(report.severity),
                  ),
                  _buildDetailItem(
                    icon: Icons.location_on_rounded,
                    label: 'Koordinat GPS',
                    value: '${report.latitude.toStringAsFixed(6)}, ${report.longitude.toStringAsFixed(6)}',
                    subValue: report.address.isNotEmpty ? report.address : null,
                  ),
                  _buildDetailItem(
                    icon: Icons.access_time_rounded,
                    label: 'Waktu Pelaporan',
                    value: formattedTime,
                  ),
                  _buildDetailItem(
                    icon: Icons.fingerprint_rounded,
                    label: 'ID Laporan Sistem (UUIDv7)',
                    value: report.id,
                  ),
                  _buildDetailItem(
                    icon: Icons.cloud_sync_rounded,
                    label: 'Status Sinkronisasi',
                    value: report.isSynced ? 'Terkirim ke Server & MQTT' : 'Tersimpan di Antrean Lokal (Offline)',
                    valueColor: report.isSynced ? AppTheme.accentGreen : AppTheme.accentAmber,
                  ),

                  if (report.description.isNotEmpty) ...[
                    const SizedBox(height: 14),
                    const Text(
                      'Catatan Warga',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppTheme.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF4F4F6),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Text(
                        report.description,
                        style: const TextStyle(fontSize: 13, color: AppTheme.textPrimary, height: 1.4),
                      ),
                    ),
                  ],

                  const SizedBox(height: 24),

                  if (!report.isSynced) ...[
                    SizedBox(
                      width: double.infinity,
                      height: 46,
                      child: ElevatedButton.icon(
                        onPressed: () async {
                          final summary = await OfflineQueueService().syncPendingQueue();
                          if (!context.mounted) return;
                          final synced = (summary['synced'] as num?)?.toInt() ?? 0;
                          final err = summary['error']?.toString();
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(
                                synced > 0
                                    ? 'Laporan berhasil disinkronkan!'
                                    : (err ?? 'Sinkronisasi tertunda.'),
                              ),
                              backgroundColor: synced > 0 ? AppTheme.accentGreen : AppTheme.accentPink,
                              behavior: SnackBarBehavior.floating,
                            ),
                          );
                          if (synced > 0) {
                            Navigator.of(context).pop();
                          }
                        },
                        icon: const Icon(Icons.cloud_upload_rounded, size: 18),
                        label: const Text('Kirim ke Server Sekarang', style: TextStyle(fontWeight: FontWeight.w700)),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.accentAmber,
                          foregroundColor: Colors.white,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],

                  // Tombol Tutup
                  SizedBox(
                    width: double.infinity,
                    height: 50,
                    child: ElevatedButton(
                      onPressed: () => Navigator.of(context).pop(),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.darkPill,
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      ),
                      child: const Text('Tutup', style: TextStyle(fontWeight: FontWeight.w700)),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildImagePreview() {
    final resolvedUrl = report.resolvedPhotoUrl;
    if (report.localPhotoPath != null && File(report.localPhotoPath!).existsSync()) {
      return Image.file(
        File(report.localPhotoPath!),
        fit: BoxFit.cover,
      );
    } else if (resolvedUrl.isNotEmpty) {
      return Image.network(
        resolvedUrl,
        fit: BoxFit.cover,
        errorBuilder: (context, error, stackTrace) {
          return _buildFallbackImage();
        },
      );
    } else {
      return _buildFallbackImage();
    }
  }

  Widget _buildFallbackImage() {
    return Container(
      color: const Color(0xFFE4E4E7),
      child: const Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.camera_alt_outlined, color: Color(0xFF71717A), size: 36),
            SizedBox(height: 6),
            Text(
              'Foto Jalan Rusak',
              style: TextStyle(color: Color(0xFF71717A), fontSize: 12, fontWeight: FontWeight.w600),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildDetailItem({
    required IconData icon,
    required String label,
    required String value,
    String? subValue,
    Color? valueColor,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 14.0),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: const Color(0xFFF4F4F6),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 18, color: AppTheme.textSecondary),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(fontSize: 11.5, color: AppTheme.textSecondary, fontWeight: FontWeight.w500),
                ),
                const SizedBox(height: 2),
                Text(
                  value,
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    color: valueColor ?? AppTheme.textPrimary,
                  ),
                ),
                if (subValue != null) ...[
                  const SizedBox(height: 2),
                  Text(
                    subValue,
                    style: const TextStyle(fontSize: 12, color: AppTheme.textSecondary),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  Color _getSeverityColor(String sev) {
    switch (sev.toLowerCase()) {
      case 'berat':
        return AppTheme.accentPink;
      case 'sedang':
        return AppTheme.accentAmber;
      case 'ringan':
      default:
        return AppTheme.accentGreen;
    }
  }
}
