/**
 * Manajemen Konfigurasi Web Dashboard untuk Home Server
 */

const STORAGE_KEY = 'cekjalan_dashboard_config';

export const DEFAULT_CONFIG = {
  // Base URL REST API Backend
  apiBaseUrl: 'http://localhost:3000',
  // URL WebSocket Broker MQTT
  mqttBrokerUrl: 'ws://160.187.144.142:9001/mqtt',
  // Topik Pelaporan Jalan Rusak
  topicRoadDamage: 'jalan/rusak/laporan',
  // Topik GPS Tracker Existing
  topicGps: 'gps/bs708/data',
  // Audio Alert saat ada laporan kerusakan berat
  soundAlerts: true,
  // Layer Peta default: 'osm' (OpenStreetMap) | 'humanitarian' | 'satellite'
  mapTile: 'osm',
  // Polling data historis otomatis (dalam detik, 0 = mati)
  autoRefreshInterval: 30,
};

export const ConfigService = {
  load() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
      }
    } catch (e) {
      console.warn('Gagal membaca konfigurasi dari localStorage:', e);
    }
    return { ...DEFAULT_CONFIG };
  },

  save(newConfig) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfig));
    } catch (e) {
      console.error('Gagal menyimpan konfigurasi ke localStorage:', e);
    }
  },

  reset() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      console.error('Gagal reset konfigurasi:', e);
    }
    return { ...DEFAULT_CONFIG };
  },
};
