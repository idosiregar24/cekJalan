import 'package:flutter/material.dart';
import '../services/update_service.dart';
import '../theme/app_theme.dart';

/// Modal Dialog Pembaruan Aplikasi Mobile (In-App Auto Update)
class UpdateDialog extends StatefulWidget {
  final AppUpdateInfo info;

  const UpdateDialog({super.key, required this.info});

  static Future<void> show(BuildContext context, AppUpdateInfo info) {
    return showDialog(
      context: context,
      barrierDismissible: !info.isMandatory,
      builder: (context) => UpdateDialog(info: info),
    );
  }

  @override
  State<UpdateDialog> createState() => _UpdateDialogState();
}

class _UpdateDialogState extends State<UpdateDialog> {
  bool _isDownloading = false;
  double _progress = 0.0;
  String _statusText = '';
  String? _errorMessage;

  Future<void> _handleStartDownload() async {
    setState(() {
      _isDownloading = true;
      _progress = 0.0;
      _statusText = 'Memulai proses pengunduhan...';
      _errorMessage = null;
    });

    final primaryUrl = widget.info.directApkUrl.isNotEmpty
        ? widget.info.directApkUrl
        : widget.info.downloadUrl;
    final fallbackUrl = widget.info.downloadUrl;

    try {
      Future<String> runDownload(String url) {
        return UpdateService.downloadApk(
          url: url,
          onProgress: (p, received, total) {
            if (mounted) {
              final recMb = (received / (1024 * 1024)).toStringAsFixed(1);
              final totMb = (total / (1024 * 1024)).toStringAsFixed(1);
              final pct = (p * 100).toInt();
              setState(() {
                _progress = p;
                _statusText = 'Mengunduh APK: $pct% ($recMb / $totMb MB)';
              });
            }
          },
        );
      }

      String filePath;
      try {
        filePath = await runDownload(primaryUrl);
      } catch (e) {
        if (fallbackUrl.isNotEmpty && fallbackUrl != primaryUrl) {
          if (mounted) {
            setState(() => _statusText = 'Mencoba server cadangan...');
          }
          filePath = await runDownload(fallbackUrl);
        } else {
          rethrow;
        }
      }

      if (mounted) {
        setState(() {
          _statusText = 'Pengunduhan selesai! Membuka installer...';
        });
      }

      // Panggil Native Installer
      final success = await UpdateService.installApk(filePath);
      if (!success && mounted) {
        setState(() {
          _isDownloading = false;
          _errorMessage = 'Gagal membuka installer otomatis. Silakan pilih "Unduh via Browser".';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isDownloading = false;
          _errorMessage = 'Gagal mengunduh: ${e.toString()}';
        });
      }
    }
  }

  void _handleOpenBrowser() {
    final url = widget.info.downloadUrl.isNotEmpty
        ? widget.info.downloadUrl
        : widget.info.directApkUrl;
    UpdateService.openBrowser(url);
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      backgroundColor: Colors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      child: Padding(
        padding: const EdgeInsets.all(22.0),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Header: Icon + Version Tag
            Row(
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: AppTheme.pastelGreen,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Icon(
                    Icons.system_update_rounded,
                    color: AppTheme.accentGreen,
                    size: 24,
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const Text(
                            'Pembaruan Tersedia',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w900,
                              color: AppTheme.textPrimary,
                              letterSpacing: -0.3,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                            decoration: BoxDecoration(
                              color: const Color(0xFFDCFCE7),
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Text(
                              'v${widget.info.latestVersion}',
                              style: const TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w800,
                                color: Color(0xFF15803D),
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'Ukuran: ${widget.info.formattedFileSize} • Saat ini: v${widget.info.currentVersion}',
                        style: const TextStyle(
                          fontSize: 11.5,
                          color: AppTheme.textSecondary,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 18),

            // Catatan Rilis (Release Notes)
            const Text(
              'Apa yang baru di versi ini:',
              style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppTheme.textPrimary),
            ),
            const SizedBox(height: 6),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFF9FAFB),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFE5E7EB)),
              ),
              child: Text(
                widget.info.releaseNotes,
                style: const TextStyle(
                  fontSize: 12,
                  color: Color(0xFF374151),
                  height: 1.45,
                ),
              ),
            ),
            const SizedBox(height: 18),

            // Progress Bar saat Unduh
            if (_isDownloading) ...[
              ClipRRect(
                borderRadius: BorderRadius.circular(9999),
                child: LinearProgressIndicator(
                  value: _progress > 0 ? _progress : null,
                  backgroundColor: const Color(0xFFE5E7EB),
                  valueColor: const AlwaysStoppedAnimation<Color>(AppTheme.accentGreen),
                  minHeight: 8,
                ),
              ),
              const SizedBox(height: 8),
              Center(
                child: Text(
                  _statusText,
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: Color(0xFF4B5563),
                  ),
                ),
              ),
              const SizedBox(height: 14),
            ],

            // Pesan Error jika ada
            if (_errorMessage != null) ...[
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFE4E6),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: const Color(0xFFFECDD3)),
                ),
                child: Text(
                  _errorMessage!,
                  style: const TextStyle(fontSize: 11.5, color: Color(0xFFBE123C), fontWeight: FontWeight.w600),
                ),
              ),
              const SizedBox(height: 14),
            ],

            // Action Buttons
            if (!_isDownloading) ...[
              // Tombol Utama: Perbarui Otomatis
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  onPressed: _handleStartDownload,
                  icon: const Icon(Icons.download_rounded, size: 18),
                  label: const Text(
                    'Perbarui Aplikasi Sekarang',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF15803D),
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    elevation: 0,
                  ),
                ),
              ),
              const SizedBox(height: 8),

              // Tombol Cadangan: Unduh via Browser
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _handleOpenBrowser,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: const Color(0xFF4B5563),
                        side: const BorderSide(color: Color(0xFFD1D5DB)),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        padding: const EdgeInsets.symmetric(vertical: 10),
                      ),
                      child: const Text('Unduh via Browser', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                    ),
                  ),
                  if (!widget.info.isMandatory) ...[
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextButton(
                        onPressed: () => Navigator.of(context).pop(),
                        style: TextButton.styleFrom(
                          foregroundColor: const Color(0xFF6B7280),
                          padding: const EdgeInsets.symmetric(vertical: 10),
                        ),
                        child: const Text('Nanti Saja', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                      ),
                    ),
                  ],
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
