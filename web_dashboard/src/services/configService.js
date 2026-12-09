/**
 * Manajemen Konfigurasi Web Dashboard untuk Home Server
 * Mendukung deteksi otomatis HTTPS / WSS agar bebas dari Mixed Content Security Error
 */

const STORAGE_KEY = 'cekjalan_dashboard_config_v2';

const isBrowser = typeof window !== 'undefined';
const isHttps = isBrowser && window.location.protocol === 'https:';

export const getDefaultConfig = () => {
  const origin = isBrowser ? window.location.origin : 'http://localhost:5000';
  const host = isBrowser ? window.location.host : 'localhost:8080';

  // Jika dibuka di HTTPS (seperti domain https://cekjalan.idosiregar.my.id),
  // wajib menggunakan WSS ke reverse proxy Nginx domain tersebut (/mqtt)
  // agar browser tidak memblokir insecure WebSocket (Mixed Content)
  const defaultMqtt = isHttps
    ? `wss://${host}/mqtt`
    : 'ws://160.187.144.142:9001/mqtt';

  return {
    apiBaseUrl: origin,
    mqttBrokerUrl: defaultMqtt,
    topicRoadDamage: 'jalan/rusak/laporan',
    topicGps: 'gps/bs708/data',
    cameraStreamUrl: 'http://192.168.137.105:8081/stream.mjpg',
    soundAlerts: true,
    mapTile: 'osm',
    autoRefreshInterval: 30,
  };
};

export const DEFAULT_CONFIG = getDefaultConfig();

export const ConfigService = {
  load() {
    const defaults = getDefaultConfig();
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);

        // Jika halaman saat ini HTTPS, jangan izinkan nilai lama yang memakai http://localhost atau ws://
        if (isHttps) {
          if (parsed.apiBaseUrl && parsed.apiBaseUrl.startsWith('http://localhost')) {
            parsed.apiBaseUrl = defaults.apiBaseUrl;
          }
          if (parsed.mqttBrokerUrl && parsed.mqttBrokerUrl.startsWith('ws://')) {
            parsed.mqttBrokerUrl = defaults.mqttBrokerUrl;
          }
        }

        return { ...defaults, ...parsed };
      }
    } catch (e) {
      console.warn('Gagal membaca konfigurasi dari localStorage:', e);
    }
    return defaults;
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
      localStorage.removeItem('cekjalan_dashboard_config'); // Bersihkan legacy key
    } catch (e) {
      console.error('Gagal reset konfigurasi:', e);
    }
    return getDefaultConfig();
  },
};
