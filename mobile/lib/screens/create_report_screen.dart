import 'dart:io';
import 'package:flutter/material.dart';
import 'package:geocoding/geocoding.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';
import '../models/report_model.dart';
import '../services/api_service.dart';
import '../services/device_service.dart';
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

  late final String _reportId;
  late final String _shortCode;

  @override
  void initState() {
    super.initState();
    _reportId = DeviceService.generateReportIdV7();
    _shortCode = DeviceService.generateShortCode();

    if (widget.initialImagePath != null) {
      _imageFile = File(widget.initialImagePath!);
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
        setState(() {
          _imageFile = File(photo.path);
        });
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

  /// Ambil Koordinat GPS Akurat & Reverse Geocoding
  Future<void> _fetchCurrentLocation() async {
    setState(() => _isLoadingLocation = true);

    try {
      bool serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        setState(() {
          _addressText = 'GPS tidak aktif. Mohon aktifkan GPS perangkat.';
          _isLoadingLocation = false;
        });
        return;
      }

      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
        if (permission == LocationPermission.denied) {
          setState(() {
            _addressText = 'Izin lokasi ditolak.';
            _isLoadingLocation = false;
          });
          return;
        }
      }

      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 10),
        ),
      );

      _currentPosition = position;

      // Reverse geocoding untuk mendapatkan nama jalan
      try {
        final placemarks = await Geocoding().placemarkFromCoordinates(
          position.latitude,
          position.longitude,
        );

        if (placemarks.isNotEmpty) {
          final place = placemarks.first;
          final street = place.street ?? place.name ?? '';
          final subLocality = place.subLocality ?? place.locality ?? '';
          final city = place.subAdministrativeArea ?? '';
          final parts = [street, subLocality, city].where((s) => s.isNotEmpty).toList();
          _addressText = parts.isNotEmpty
              ? parts.join(', ')
              : '${position.latitude.toStringAsFixed(6)}, ${position.longitude.toStringAsFixed(6)}';
        } else {
          _addressText = '${position.latitude.toStringAsFixed(6)}, ${position.longitude.toStringAsFixed(6)}';
        }
      } catch (_) {
        _addressText = '${position.latitude.toStringAsFixed(6)}, ${position.longitude.toStringAsFixed(6)}';
      }
    } catch (e) {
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
                      child: _imageFile != null
                          ? Image.file(_imageFile!, fit: BoxFit.cover)
                          : Container(
                              color: Colors.white,
                              child: const Center(
                                child: Icon(Icons.camera_alt_rounded, size: 40, color: AppTheme.accentPink),
                              ),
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
            const SizedBox(height: 18),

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
            const Text(
              'Tingkat Kerusakan',
              style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: AppTheme.textPrimary),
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
              isLoading: _isSubmitting,
              onSubmit: _handleSubmitReport,
              label: 'Geser untuk Kirim Laporan',
            ),
            const SizedBox(height: 30),
          ],
        ),
        ),
      ),
    );
  }

  Widget _buildSeverityChip(String key, String label, Color bgColor, Color accentColor) {
    final isSelected = _severity == key;

    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _severity = key),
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
