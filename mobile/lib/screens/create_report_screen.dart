import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';
import '../models/report_model.dart';
import '../services/api_service.dart';
import '../services/device_service.dart';
import '../services/location_service.dart';
import '../services/offline_queue_service.dart';
import '../theme/app_theme.dart';
import '../widgets/pastel_card.dart';
import '../widgets/slide_to_submit.dart';

/// Halaman Form Pelaporan Jalan Rusak (Validasi Kamera & GPS Otomatis)
class CreateReportScreen extends StatefulWidget {
  final String? initialImagePath;

  const CreateReportScreen({super.key, this.initialImagePath});

  @override
  State<CreateReportScreen> createState() => _CreateReportScreenState();
}

class _CreateReportScreenState extends State<CreateReportScreen> {
  final ImagePicker _picker = ImagePicker();
  final TextEditingController _descController = TextEditingController();

  File? _imageFile;
  Position? _currentPosition;
  String _addressText = 'Mencari lokasi GPS...';
  bool _isLoadingLocation = true;
  String _severity = 'sedang'; // 'ringan', 'sedang', 'berat'
  bool _isSubmitting = false;

  // State Pemrosesan AI di Server setelah Foto Diambil
  bool _isAnalyzingPhoto = false;
  Map<String, dynamic>? _aiAnalysis;
  Uint8List? _annotatedImageBytes;
  bool _showAnnotatedPreview = true;
  String? _aiErrorMessage;
  bool _userOverrodeSeverity = false;
  int _analysisRequestId = 0;

  late final String _reportId;
  late final String _shortCode;

  @override
  void initState() {
    super.initState();
    _reportId = DeviceService.generateReportIdV7();
    _shortCode = DeviceService.generateShortCode();

    if (widget.initialImagePath != null) {
      final initialFile = File(widget.initialImagePath!);
      _imageFile = initialFile;
      _analyzePhotoOnServer(initialFile);
    } else {
      _capturePhotoFromCamera();
    }

    _fetchCurrentLocation();
  }

  @override
  void dispose() {
    _descController.dispose();
    super.dispose();
  }

  /// Validasi Kamera: Wajibkan pengambilan foto langsung dari kamera (blokir galeri)
  Future<void> _capturePhotoFromCamera() async {
    try {
      final XFile? photo = await _picker.pickImage(
        source: ImageSource.camera, // HANYA KAMERA, GALERI DIBLOKIR
        maxWidth: 1080,
        maxHeight: 1080,
        imageQuality: 80,
      );

      if (photo != null) {
        if (!mounted) return;
        final capturedFile = File(photo.path);
        setState(() {
          _imageFile = capturedFile;
          _aiAnalysis = null;
          _annotatedImageBytes = null;
          _aiErrorMessage = null;
          _userOverrodeSeverity = false;
        });
        _analyzePhotoOnServer(capturedFile);
      } else if (_imageFile == null) {
        if (mounted) Navigator.of(context).pop();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Gagal membuka kamera: ${e.toString()}'),
            backgroundColor: AppTheme.accentPink,
          ),
        );
      }
    }
  }

  /// Kirim foto ke API Home Server (/api/analyze) tepat setelah diambil untuk deteksi & klasifikasi AI
  Future<void> _analyzePhotoOnServer(File photoFile) async {
    final reqId = ++_analysisRequestId;
    if (mounted) {
      setState(() {
        _isAnalyzingPhoto = true;
        _aiErrorMessage = null;
      });
    }

    final result = await ApiService().analyzePhoto(photoFile, annotate: true);
    if (!mounted || reqId != _analysisRequestId) return;

    if (result['success'] == true) {
      Uint8List? annotatedBytes;
      final rawAnnotated = result['annotated_base64']?.toString();
      if (rawAnnotated != null && rawAnnotated.isNotEmpty) {
        try {
          annotatedBytes = base64Decode(rawAnnotated);
        } catch (_) {}
      }

      final detected = result['detected'] == true;
      final aiSeverity = result['severity']?.toString().toLowerCase();
      final validSeverity = aiSeverity != null && const ['ringan', 'sedang', 'berat'].contains(aiSeverity);

      setState(() {
        _isAnalyzingPhoto = false;
        _aiAnalysis = result;
        _annotatedImageBytes = annotatedBytes;
        _showAnnotatedPreview = annotatedBytes != null;
        _aiErrorMessage = null;
        if (detected && validSeverity && !_userOverrodeSeverity) {
          _severity = aiSeverity;
        }
      });
    } else {
      setState(() {
        _isAnalyzingPhoto = false;
        _aiAnalysis = null;
        _annotatedImageBytes = null;
        _aiErrorMessage = result['message']?.toString() ?? 'Server AI tidak dapat dihubungi.';
      });
    }
  }

  /// Ambil Koordinat GPS Akurat (dengan fallback posisi terakhir) & Reverse Geocoding
  Future<void> _fetchCurrentLocation() async {
    setState(() => _isLoadingLocation = true);

    try {
      final result = await LocationService.getCurrentOrLastPosition(
        accuracy: LocationAccuracy.high,
        timeLimit: const Duration(seconds: 8),
      );

      if (result.position != null) {
        _currentPosition = result.position;
        _addressText = await LocationService.resolveReadableAddress(
          result.position!.latitude,
          result.position!.longitude,
        );
      } else {
        _addressText = result.message ?? 'Gagal mendeteksi lokasi otomatis.';
        if (result.status == LocationFetchStatus.permissionDeniedForever && mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: const Text('Izin lokasi ditolak permanen. Buka Pengaturan untuk mengaktifkan.'),
              action: SnackBarAction(
                label: 'Pengaturan',
                onPressed: () => Geolocator.openAppSettings(),
              ),
            ),
          );
        }
      }
    } catch (_) {
      _addressText = 'Gagal mendeteksi lokasi otomatis.';
    } finally {
      if (mounted) {
        setState(() => _isLoadingLocation = false);
      }
    }
  }

  /// Eksekusi Pengiriman Laporan (Mendukung Offline Queue & Spatial Dedup)
  Future<void> _handleSubmitReport() async {
    if (_imageFile == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Foto jalan rusak wajib disertakan! Ambil foto via kamera.'),
          backgroundColor: AppTheme.accentPink,
        ),
      );
      return;
    }

    if (_currentPosition == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Menunggu koordinat GPS... Mohon pastikan GPS aktif.'),
          backgroundColor: AppTheme.accentAmber,
        ),
      );
      return;
    }

    if (_isAnalyzingPhoto) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Sedang memproses foto di server AI, tunggu sebentar...'),
          backgroundColor: AppTheme.accentBlue,
        ),
      );
      return;
    }

    setState(() => _isSubmitting = true);

    final deviceId = await DeviceService.getDeviceId();
    final lat = _currentPosition!.latitude;
    final lon = _currentPosition!.longitude;
    final desc = _descController.text.trim();

    // 1. Coba kirim langsung ke server
    final apiResult = await ApiService().submitReport(
      deviceId: deviceId,
      latitude: lat,
      longitude: lon,
      severity: _severity,
      description: desc,
      address: _addressText,
      clientReportId: _reportId,
      photoFile: _imageFile,
      severityOverridden: _userOverrodeSeverity,
    );

    if (!mounted) return;

    if (apiResult['success'] == true) {
      final ReportModel? remoteData = apiResult['data'] as ReportModel?;
      final ReportModel submittedReport = remoteData?.copyWith(
            localPhotoPath: _imageFile?.path,
            isSynced: true,
          ) ??
          ReportModel(
            id: _reportId,
            shortCode: _shortCode,
            deviceId: deviceId,
            latitude: lat,
            longitude: lon,
            address: _addressText,
            severity: _severity,
            description: desc,
            localPhotoPath: _imageFile?.path,
            status: 'menunggu',
            isSynced: true,
          );

      await OfflineQueueService().saveToLocalHistory(submittedReport);

      setState(() => _isSubmitting = false);

      final isDuplicate = apiResult['is_duplicate'] == true;
      final msg = isDuplicate
          ? '📍 Laporan serupa terdeteksi dalam radius 10m! Dukungan Anda ditambahkan ke laporan ini.'
          : '✅ Laporan baru berhasil dikirim dan dipublikasikan ke peta pemantau!';

      _showSuccessDialog(msg, submittedReport);
    } else if (apiResult['is_client_error'] == true) {
      setState(() => _isSubmitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(apiResult['message']?.toString() ?? 'Data laporan tidak valid.'),
          backgroundColor: AppTheme.accentPink,
        ),
      );
    } else {
      // Gagal koneksi / Offline / Rate limit -> Masukkan ke Antrean Offline Lokal
      final offlineReport = ReportModel(
        id: _reportId,
        shortCode: _shortCode,
        deviceId: deviceId,
        latitude: lat,
        longitude: lon,
        address: _addressText,
        severity: _severity,
        description: desc,
        localPhotoPath: _imageFile?.path,
        status: 'menunggu',
        isSynced: false,
      );

      await OfflineQueueService().enqueue(offlineReport);

      setState(() => _isSubmitting = false);

      final isRateLimited = apiResult['is_rate_limited'] == true;
      _showSuccessDialog(
        isRateLimited
            ? '⏳ Batas pelaporan per jam sementara tercapai. Laporan disimpan aman di antrean lokal dan akan dikirim otomatis nanti.'
            : '💾 Mode Offline: Tidak ada koneksi internet. Laporan telah disimpan di HP dan akan otomatis dikirim saat online.',
        offlineReport,
      );
    }
  }

  void _showSuccessDialog(String message, ReportModel report) {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: AppTheme.cardRadius),
        backgroundColor: Colors.white,
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.all(16),
              decoration: const BoxDecoration(
                color: AppTheme.pastelGreen,
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.check_circle_rounded, color: AppTheme.accentGreen, size: 42),
            ),
            const SizedBox(height: 16),
            Text(
              report.shortCode,
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
            ),
            const SizedBox(height: 10),
            Text(
              message,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 13, color: AppTheme.textSecondary, height: 1.4),
            ),
            const SizedBox(height: 20),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () {
                  Navigator.of(context).pop();
                  Navigator.of(context).pop(true);
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.darkPill,
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  padding: const EdgeInsets.symmetric(vertical: 12),
                ),
                child: const Text('Kembali ke Beranda', style: TextStyle(fontWeight: FontWeight.w700)),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.scaffoldBackground,
      appBar: AppBar(
        title: const Text('Lapor Kerusakan Jalan'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new_rounded, size: 20),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ),
      body: SafeArea(
        top: false,
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Preview Foto Kamera & Tombol Foto Ulang
            PastelCard(
              colorType: PastelColorType.pink,
              padding: const EdgeInsets.all(12),
              child: Column(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(16),
                    child: AspectRatio(
                      aspectRatio: 16 / 10,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          if (_annotatedImageBytes != null && _showAnnotatedPreview)
                            Image.memory(_annotatedImageBytes!, fit: BoxFit.cover)
                          else if (_imageFile != null)
                            Image.file(_imageFile!, fit: BoxFit.cover)
                          else
                            Container(
                              color: Colors.white,
                              child: const Center(
                                child: Icon(Icons.camera_alt_rounded, size: 40, color: AppTheme.accentPink),
                              ),
                            ),
                          if (_annotatedImageBytes != null && !_isAnalyzingPhoto)
                            Positioned(
                              top: 10,
                              right: 10,
                              child: GestureDetector(
                                onTap: () => setState(() => _showAnnotatedPreview = !_showAnnotatedPreview),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                                  decoration: BoxDecoration(
                                    color: AppTheme.darkPill.withValues(alpha: 0.82),
                                    borderRadius: BorderRadius.circular(20),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        _showAnnotatedPreview ? Icons.auto_awesome_rounded : Icons.image_outlined,
                                        color: Colors.white,
                                        size: 13,
                                      ),
                                      const SizedBox(width: 5),
                                      Text(
                                        _showAnnotatedPreview ? 'Hasil AI' : 'Foto Asli',
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 11,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          if (_isAnalyzingPhoto)
                            Container(
                              color: Colors.black.withValues(alpha: 0.48),
                              child: const Center(
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    SizedBox(
                                      width: 28,
                                      height: 28,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 3,
                                        valueColor: AlwaysStoppedAnimation<Color>(Colors.white),
                                      ),
                                    ),
                                    SizedBox(height: 10),
                                    Text(
                                      'Memproses foto di server AI...',
                                      style: TextStyle(
                                        color: Colors.white,
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        _shortCode,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.accentPink,
                        ),
                      ),
                      TextButton.icon(
                        onPressed: _capturePhotoFromCamera,
                        icon: const Icon(Icons.refresh_rounded, size: 18, color: AppTheme.accentPink),
                        label: const Text(
                          'Foto Ulang',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: AppTheme.accentPink,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Status Hasil Analisis AI Server
            if (_imageFile != null) ...[
              _buildAiAnalysisCard(),
              const SizedBox(height: 18),
            ],

            // Lokasi GPS Otomatis
            const Text(
              'Lokasi Terdeteksi',
              style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: AppTheme.textPrimary),
            ),
            const SizedBox(height: 8),
            PastelCard(
              colorType: PastelColorType.white,
              padding: const EdgeInsets.all(14),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppTheme.pastelGreen,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.my_location_rounded, color: AppTheme.accentGreen, size: 20),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _addressText,
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppTheme.textPrimary),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                        const SizedBox(height: 2),
                        Text(
                          _currentPosition != null
                              ? 'Lat: ${_currentPosition!.latitude.toStringAsFixed(5)}, Lon: ${_currentPosition!.longitude.toStringAsFixed(5)}'
                              : 'Mencari koordinat...',
                          style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: _isLoadingLocation
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.refresh_rounded, size: 20, color: AppTheme.textSecondary),
                    onPressed: _isLoadingLocation ? null : _fetchCurrentLocation,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 18),

            // Pilihan Tingkat Kerusakan (Pastel Chips)
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Tingkat Kerusakan',
                  style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: AppTheme.textPrimary),
                ),
                if (_aiAnalysis?['detected'] == true)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: _userOverrodeSeverity ? AppTheme.pastelAmber : AppTheme.pastelBlue,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      _userOverrodeSeverity ? 'Diubah Manual' : 'Ditentukan AI Server',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        color: _userOverrodeSeverity ? AppTheme.accentAmber : AppTheme.accentBlue,
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                _buildSeverityChip('ringan', 'Ringan', AppTheme.pastelGreen, AppTheme.accentGreen),
                const SizedBox(width: 10),
                _buildSeverityChip('sedang', 'Sedang', AppTheme.pastelAmber, AppTheme.accentAmber),
                const SizedBox(width: 10),
                _buildSeverityChip('berat', 'Berat', AppTheme.pastelPink, AppTheme.accentPink),
              ],
            ),
            const SizedBox(height: 18),

            // Catatan Tambahan (Opsional)
            const Text(
              'Deskripsi Tambahan (Opsional)',
              style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: AppTheme.textPrimary),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _descController,
              maxLines: 3,
              style: const TextStyle(fontSize: 13.5),
              decoration: const InputDecoration(
                hintText: 'Contoh: Lubang di lajur kiri cukup dalam, rawan membuat pengendara motor terjatuh saat hujan.',
              ),
            ),
            const SizedBox(height: 28),

            // Komponen Interaktif: "Geser untuk Kirim Laporan" (Slide to Submit Button)
            SlideToSubmitButton(
              isLoading: _isSubmitting || _isAnalyzingPhoto,
              onSubmit: _handleSubmitReport,
              label: _isAnalyzingPhoto ? 'Memproses AI di server...' : 'Geser untuk Kirim Laporan',
            ),
            const SizedBox(height: 30),
          ],
        ),
        ),
      ),
    );
  }

  Widget _buildAiAnalysisCard() {
    if (_isAnalyzingPhoto) {
      return PastelCard(
        colorType: PastelColorType.blue,
        padding: const EdgeInsets.all(14),
        child: const Row(
          children: [
            SizedBox(
              width: 18,
              height: 18,
              child: CircularProgressIndicator(strokeWidth: 2.2, color: AppTheme.accentBlue),
            ),
            SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Analisis AI Home Server Berjalan',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: AppTheme.accentBlue),
                  ),
                  SizedBox(height: 2),
                  Text(
                    'Mendeteksi lubang & kondisi jalan dengan model YOLO server...',
                    style: TextStyle(fontSize: 11.5, color: AppTheme.textSecondary),
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    }

    if (_aiErrorMessage != null) {
      return PastelCard(
        colorType: PastelColorType.amber,
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            const Icon(Icons.cloud_off_rounded, color: AppTheme.accentAmber, size: 20),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Analisis AI Server Tertunda',
                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: AppTheme.accentAmber),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '$_aiErrorMessage Laporan tetap dapat dikirim — server akan memproses ulang saat terhubung.',
                    style: const TextStyle(fontSize: 11.5, color: AppTheme.textSecondary, height: 1.35),
                  ),
                ],
              ),
            ),
            TextButton(
              onPressed: _imageFile != null ? () => _analyzePhotoOnServer(_imageFile!) : null,
              child: const Text('Coba Lagi', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
            ),
          ],
        ),
      );
    }

    final analysis = _aiAnalysis;
    if (analysis == null) return const SizedBox.shrink();

    final detected = analysis['detected'] == true;
    final count = (analysis['detection_count'] as num?)?.toInt() ?? 0;
    final inferenceMs = (analysis['inference_ms'] as num?)?.toDouble();
    final detections = analysis['detections'] is List ? analysis['detections'] as List : const [];
    final description = analysis['description']?.toString() ?? '';

    final colorType = detected ? PastelColorType.blue : PastelColorType.white;
    final accent = detected ? AppTheme.accentBlue : AppTheme.textSecondary;

    return PastelCard(
      colorType: colorType,
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                detected ? Icons.smart_toy_rounded : Icons.search_off_rounded,
                color: accent,
                size: 19,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  detected
                      ? 'AI Server Mendeteksi $count Kerusakan'
                      : 'Tidak Terdeteksi Kerusakan Dominan',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: accent),
                ),
              ),
              if (inferenceMs != null)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.85),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    '${inferenceMs.round()} ms',
                    style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppTheme.textSecondary),
                  ),
                ),
            ],
          ),
          if (description.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              description,
              style: const TextStyle(fontSize: 12, color: AppTheme.textPrimary, height: 1.35),
            ),
          ],
          if (detected && detections.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: detections.take(4).map((raw) {
                final item = raw is Map ? raw : const {};
                final label = item['label']?.toString() ?? item['class_name']?.toString() ?? 'Objek';
                final conf = ((item['confidence'] as num?)?.toDouble() ?? 0.0) * 100;
                return Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    '$label • ${conf.round()}%',
                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppTheme.textPrimary),
                  ),
                );
              }).toList(),
            ),
          ] else ...[
            const SizedBox(height: 6),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Expanded(
                  child: Text(
                    'Pilih tingkat kerusakan secara manual di bawah.',
                    style: TextStyle(fontSize: 11.5, color: AppTheme.textSecondary),
                  ),
                ),
                TextButton(
                  onPressed: _imageFile != null ? () => _analyzePhotoOnServer(_imageFile!) : null,
                  style: TextButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  child: const Text('Analisis Ulang', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildSeverityChip(String key, String label, Color bgColor, Color accentColor) {
    final isSelected = _severity == key;

    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() {
          _severity = key;
          if (_aiAnalysis?['detected'] == true) {
            _userOverrodeSeverity = true;
          }
        }),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 200),
          padding: const EdgeInsets.symmetric(vertical: 14),
          decoration: BoxDecoration(
            color: isSelected ? bgColor : Colors.white,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: isSelected ? accentColor : const Color(0xFFE4E4E7),
              width: isSelected ? 2 : 1.2,
            ),
          ),
          child: Column(
            children: [
              Icon(
                isSelected ? Icons.check_circle_rounded : Icons.radio_button_unchecked_rounded,
                color: isSelected ? accentColor : const Color(0xFFA1A1AA),
                size: 20,
              ),
              const SizedBox(height: 6),
              Text(
                label,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: isSelected ? FontWeight.w800 : FontWeight.w600,
                  color: isSelected ? accentColor : AppTheme.textPrimary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
