import 'package:flutter/material.dart';
import '../config/app_config.dart';
import '../services/update_service.dart';
import '../theme/app_theme.dart';

/// Modal Pengaturan Server & Broker (Mode Pengujian Tersembunyi)
class SettingsDialog extends StatefulWidget {
  const SettingsDialog({super.key});

  static Future<void> show(BuildContext context) {
    return showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) => const SettingsDialog(),
    );
  }

  @override
  State<SettingsDialog> createState() => _SettingsDialogState();
}

class _SettingsDialogState extends State<SettingsDialog> {
  final AppConfig _config = AppConfig();

  late final TextEditingController _apiController;
  late final TextEditingController _brokerController;
  late final TextEditingController _portController;
  late final TextEditingController _topicController;

  bool _isTesting = false;
  String? _testResultText;
  bool _testSuccess = false;

  @override
  void initState() {
    super.initState();
    _apiController = TextEditingController(text: _config.apiBaseUrl);
    _brokerController = TextEditingController(text: _config.mqttBroker);
    _portController = TextEditingController(text: _config.mqttPort.toString());
    _topicController = TextEditingController(text: _config.mqttTopic);
  }

  @override
  void dispose() {
    _apiController.dispose();
    _brokerController.dispose();
    _portController.dispose();
    _topicController.dispose();
    super.dispose();
  }

  Future<void> _handleTestConnection() async {
    setState(() {
      _isTesting = true;
      _testResultText = null;
    });

    final res = await _config.testConnection(_apiController.text);

    if (mounted) {
      setState(() {
        _isTesting = false;
        _testSuccess = res['success'] == true;
        _testResultText = res['message'] ?? 'Selesai';
      });
    }
  }

  Future<void> _handleReset() async {
    await _config.resetToDefault();
    setState(() {
      _apiController.text = _config.apiBaseUrl;
      _brokerController.text = _config.mqttBroker;
      _portController.text = _config.mqttPort.toString();
      _topicController.text = _config.mqttTopic;
      _testResultText = 'Pengaturan berhasil dikembalikan ke default!';
      _testSuccess = true;
    });
  }

  Future<void> _handleSave() async {
    final port = int.tryParse(_portController.text.trim()) ?? 9001;
    await _config.save(
      apiBaseUrl: _apiController.text,
      mqttBroker: _brokerController.text,
      mqttPort: port,
      mqttTopic: _topicController.text,
    );

    if (mounted) {
      Navigator.of(context).pop();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: const Text('Pengaturan endpoint berhasil disimpan!'),
          backgroundColor: AppTheme.accentGreen,
          behavior: SnackBarBehavior.floating,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: AppTheme.cardRadius),
      backgroundColor: Colors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      child: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.all(22.0),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Header
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppTheme.pastelAmber,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.tune_rounded, color: AppTheme.accentAmber, size: 22),
                  ),
                  const SizedBox(width: 12),
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Mode Pengujian Endpoint',
                          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
                        ),
                        Text(
                          'Konfigurasi dinamis tanpa build ulang APK',
                          style: TextStyle(fontSize: 11.5, color: AppTheme.textSecondary),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),

              // Preset Endpoint Cepat
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  _buildPresetChip('Domain Publik', 'https://cekjalan.idosiregar.my.id'),
                  _buildPresetChip('Home Server LAN', 'http://192.168.1.33:8080'),
                  _buildPresetChip('Lokal Laptop', 'http://192.168.137.1:5000'),
                ],
              ),
              const SizedBox(height: 12),

              // Form Input
              _buildFieldLabel('Base URL Backend API:'),
              TextField(
                controller: _apiController,
                style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600),
                decoration: const InputDecoration(
                  hintText: 'http://160.187.144.142:3000',
                  prefixIcon: Icon(Icons.http_rounded, size: 20, color: AppTheme.textSecondary),
                ),
              ),
              const SizedBox(height: 14),

              _buildFieldLabel('IP Broker MQTT:'),
              TextField(
                controller: _brokerController,
                style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600),
                decoration: const InputDecoration(
                  hintText: '160.187.144.142',
                  prefixIcon: Icon(Icons.router_rounded, size: 20, color: AppTheme.textSecondary),
                ),
              ),
              const SizedBox(height: 14),

              Row(
                children: [
                  Expanded(
                    flex: 2,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _buildFieldLabel('Port Broker:'),
                        TextField(
                          controller: _portController,
                          keyboardType: TextInputType.number,
                          style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600),
                          decoration: const InputDecoration(
                            hintText: '9001',
                            prefixIcon: Icon(Icons.numbers_rounded, size: 18, color: AppTheme.textSecondary),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    flex: 3,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _buildFieldLabel('Topik MQTT:'),
                        TextField(
                          controller: _topicController,
                          style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600),
                          decoration: const InputDecoration(
                            hintText: 'jalan/rusak/laporan',
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              // Hasil Tes Koneksi
              if (_testResultText != null)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 14),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: _testSuccess ? AppTheme.pastelGreen : AppTheme.pastelPink,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: _testSuccess ? AppTheme.accentGreen : AppTheme.accentPink,
                      width: 1,
                    ),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        _testSuccess ? Icons.check_circle_rounded : Icons.error_outline_rounded,
                        color: _testSuccess ? AppTheme.accentGreen : AppTheme.accentPink,
                        size: 18,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _testResultText!,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: _testSuccess ? AppTheme.accentGreen : AppTheme.accentPink,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

              // Tombol Tes Koneksi, Cek Update & Reset (Wrap agar aman di layar sempit)
              Wrap(
                spacing: 8,
                runSpacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  OutlinedButton.icon(
                    onPressed: _isTesting ? null : _handleTestConnection,
                    icon: _isTesting
                        ? const SizedBox(
                            width: 14,
                            height: 14,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.network_check_rounded, size: 16),
                    label: Text(_isTesting ? 'Menguji...' : 'Tes Koneksi'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.textPrimary,
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                  OutlinedButton.icon(
                    onPressed: () {
                      Navigator.of(context).pop();
                      UpdateService.checkAndShowUpdate(context, silent: false);
                    },
                    icon: const Icon(Icons.system_update_rounded, size: 14),
                    label: const Text('Cek Update', style: TextStyle(fontSize: 12)),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.accentGreen,
                      side: const BorderSide(color: AppTheme.accentGreen),
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                  TextButton(
                    onPressed: _handleReset,
                    style: TextButton.styleFrom(
                      foregroundColor: AppTheme.textSecondary,
                    ),
                    child: const Text('Reset Default', style: TextStyle(fontSize: 12.5)),
                  ),
                ],
              ),
              const SizedBox(height: 18),

              // Tombol Batal & Simpan
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  TextButton(
                    onPressed: () => Navigator.of(context).pop(),
                    child: const Text('Batal', style: TextStyle(color: AppTheme.textSecondary)),
                  ),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    onPressed: _handleSave,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.darkPill,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    child: const Text('Simpan Pengaturan', style: TextStyle(fontWeight: FontWeight.w700)),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildPresetChip(String label, String url) {
    final isSelected = _apiController.text.trim() == url;
    return ActionChip(
      label: Text(
        label,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          color: isSelected ? AppTheme.accentBlue : AppTheme.textSecondary,
        ),
      ),
      backgroundColor: isSelected ? AppTheme.pastelBlue : const Color(0xFFF4F4F6),
      side: BorderSide(
        color: isSelected ? AppTheme.accentBlue.withValues(alpha: 0.4) : Colors.transparent,
      ),
      onPressed: () {
        setState(() {
          _apiController.text = url;
          _testResultText = null;
        });
      },
    );
  }

  Widget _buildFieldLabel(String label) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6.0),
      child: Text(
        label,
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w700,
          color: AppTheme.textSecondary,
        ),
      ),
    );
  }
}
