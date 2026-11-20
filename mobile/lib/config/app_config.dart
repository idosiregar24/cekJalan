import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// Manajemen Konfigurasi Dinamis (Testing Mode & Production)
class AppConfig extends ChangeNotifier {
  static final AppConfig _instance = AppConfig._internal();
  factory AppConfig() => _instance;
  AppConfig._internal();

  // Versi Aplikasi Terpasang
  static const String appVersion = '1.0.1';
  static const int appVersionCode = 2;

  // Nilai Default Sistem (Domain Produksi Cloudflare)
  static const String defaultApiBaseUrl = 'https://cekjalan.idosiregar.my.id';
  static const String defaultMqttBroker = '160.187.144.142';
  static const int defaultMqttPort = 9001;
  static const String defaultMqttTopic = 'jalan/rusak/laporan';

  // Keys SharedPreferences
  static const String keyApiBaseUrl = 'cfg_api_base_url';
  static const String keyMqttBroker = 'cfg_mqtt_broker';
  static const String keyMqttPort = 'cfg_mqtt_port';
  static const String keyMqttTopic = 'cfg_mqtt_topic';

  String _apiBaseUrl = defaultApiBaseUrl;
  String _mqttBroker = defaultMqttBroker;
  int _mqttPort = defaultMqttPort;
  String _mqttTopic = defaultMqttTopic;

  String get apiBaseUrl => _apiBaseUrl;
  String get mqttBroker => _mqttBroker;
  int get mqttPort => _mqttPort;
  String get mqttTopic => _mqttTopic;

  /// Muat konfigurasi dari penyimpanan lokal
  Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    _apiBaseUrl = prefs.getString(keyApiBaseUrl) ?? defaultApiBaseUrl;
    _mqttBroker = prefs.getString(keyMqttBroker) ?? defaultMqttBroker;
    _mqttPort = prefs.getInt(keyMqttPort) ?? defaultMqttPort;
    _mqttTopic = prefs.getString(keyMqttTopic) ?? defaultMqttTopic;
    notifyListeners();
  }

  /// Simpan konfigurasi baru
  Future<void> save({
    required String apiBaseUrl,
    required String mqttBroker,
    required int mqttPort,
    required String mqttTopic,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    _apiBaseUrl = apiBaseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    _mqttBroker = mqttBroker.trim();
    _mqttPort = mqttPort;
    _mqttTopic = mqttTopic.trim();

    await prefs.setString(keyApiBaseUrl, _apiBaseUrl);
    await prefs.setString(keyMqttBroker, _mqttBroker);
    await prefs.setInt(keyMqttPort, _mqttPort);
    await prefs.setString(keyMqttTopic, _mqttTopic);

    notifyListeners();
  }

  /// Kembalikan ke pengaturan default
  Future<void> resetToDefault() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(keyApiBaseUrl);
    await prefs.remove(keyMqttBroker);
    await prefs.remove(keyMqttPort);
    await prefs.remove(keyMqttTopic);

    _apiBaseUrl = defaultApiBaseUrl;
    _mqttBroker = defaultMqttBroker;
    _mqttPort = defaultMqttPort;
    _mqttTopic = defaultMqttTopic;

    notifyListeners();
  }

  /// Tes koneksi ke API Backend
  Future<Map<String, dynamic>> testConnection([String? testUrl]) async {
    final url = (testUrl ?? _apiBaseUrl).trim().replaceAll(RegExp(r'/+$'), '');
    try {
      final response = await http
          .get(Uri.parse('$url/api/health'))
          .timeout(const Duration(seconds: 4));

      if (response.statusCode == 200) {
        final body = jsonDecode(response.body);
        return {
          'success': true,
          'message': 'Berhasil terhubung ke Server Backend!',
          'data': body,
        };
      } else {
        return {
          'success': false,
          'message': 'Server merespons kode HTTP ${response.statusCode}',
        };
      }
    } catch (e) {
      return {
        'success': false,
        'message': 'Gagal menghubungi server: ${e.toString()}',
      };
    }
  }
}
