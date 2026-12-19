import React, { useState, useEffect, useRef, useCallback } from 'react';
import mqtt from 'mqtt';
import { Loader2 } from 'lucide-react';
import TopHeader from './components/TopHeader';
import Sidebar from './components/Sidebar';
import DashboardOverview from './components/DashboardOverview';
import MapView from './components/MapView';
import AnalyticsView from './components/AnalyticsView';
import ReportsTableView from './components/ReportsTableView';
import MqttInspectorView from './components/MqttInspectorView';
import LiveCameraView from './components/LiveCameraView';
import SettingsView from './components/SettingsView';
import ImageModal from './components/ImageModal';
import LoginView from './components/LoginView';
import { ConfigService } from './services/configService';
import { AuthService } from './services/authService';
import { audioAlert } from './services/audioAlertService';
import './styles/dashboard.css';

// Curated Initial Reports di DKI Jakarta
const INITIAL_DEMO_REPORTS = [
  {
    id: 'RPT-7C21',
    short_code: '#RPT-7C21',
    device_id: 'Warga #A8F12',
    latitude: -6.1754,
    longitude: 106.8272,
    address: 'Jl. Medan Merdeka Barat No. 12',
    severity: 'berat',
    description:
      'Kerusakan aspal amblas sedalam 15cm dengan diameter 1.2m di lajur kiri. Mengakibatkan potensi bahaya fatal bagi kendaraan bermotor roda dua, perlu disposisi unit penambalan jalan segera.',
    photo_url: '',
    report_count: 4,
    status: 'menunggu',
    timestamp: new Date().toISOString(),
  },
  {
    id: 'RPT-3B94',
    short_code: '#RPT-3B94',
    device_id: 'Warga #B2290',
    latitude: -6.1895,
    longitude: 106.8236,
    address: 'Jl. MH Thamrin (Depan Sarinah)',
    severity: 'sedang',
    description: 'Retak buaya memanjang 8 meter di lajur tengah, permukaan bergelombang.',
    photo_url: '',
    report_count: 2,
    status: 'diproses',
    timestamp: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    id: 'RPT-1A08',
    short_code: '#RPT-1A08',
    device_id: 'Warga #C9914',
    latitude: -6.2088,
    longitude: 106.8227,
    address: 'Jl. Jenderal Sudirman Kav. 21',
    severity: 'ringan',
    description: 'Lubang kecil sedalam 4cm dekat trotoar jalur pejalan kaki.',
    photo_url: '',
    report_count: 1,
    status: 'selesai',
    timestamp: new Date(Date.now() - 7200000).toISOString(),
  },
  {
    id: 'RPT-8D52',
    short_code: '#RPT-8D52',
    device_id: 'Warga #D5102',
    latitude: -6.2301,
    longitude: 106.8188,
    address: 'Jl. Gatot Subroto (Arah Cawang)',
    severity: 'berat',
    description: 'Lubang dalam akibat genangan air pipa bocor, mengikis pondasi jalan.',
    photo_url: '',
    report_count: 3,
    status: 'menunggu',
    timestamp: new Date(Date.now() - 1800000).toISOString(),
  },
  {
    id: 'RPT-6E19',
    short_code: '#RPT-6E19',
    device_id: 'Warga #E7743',
    latitude: -6.2235,
    longitude: 106.8315,
    address: 'Jl. HR Rasuna Said (Kuningan)',
    severity: 'sedang',
    description: 'Amblesan sambungan gorong-gorong drainase selebar 60cm.',
    photo_url: '',
    report_count: 2,
    status: 'menunggu',
    timestamp: new Date(Date.now() - 5400000).toISOString(),
  },
];

export default function App() {
  const [config, setConfig] = useState(ConfigService.load);
  const [authStatus, setAuthStatus] = useState('checking'); // 'checking' | 'authenticated' | 'unauthenticated'
  const [authUser, setAuthUser] = useState(null);
  const [authNotice, setAuthNotice] = useState('');
  const [reports, setReports] = useState(INITIAL_DEMO_REPORTS);
  const [selectedReport, setSelectedReport] = useState(INITIAL_DEMO_REPORTS[0]);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [gpsDevices, setGpsDevices] = useState({
    'BS708-PATROL-1': {
      device_id: 'BS708-PATROL-1',
      latitude: -6.1802,
      longitude: 106.8255,
      altitude: 18,
      satellites: 9,
      gps_quality: 1,
      speed: 28,
      timestamp: new Date().toISOString(),
    },
  });
  const [logs, setLogs] = useState([]);
  const [mqttConnected, setMqttConnected] = useState(false);
  const [activeNav, setActiveNav] = useState('dashboard');
  const [selectedImage, setSelectedImage] = useState(null);

  const mqttClientRef = useRef(null);
  const demoIdsRef = useRef(new Set(INITIAL_DEMO_REPORTS.map((r) => r.id)));

  // 0. Verifikasi Sesi Login Dashboard Saat Awal Dibuka
  useEffect(() => {
    let mounted = true;
    const verify = async () => {
      const result = await AuthService.verifySession(config.apiBaseUrl);
      if (!mounted) return;
      if (result.authenticated && result.user) {
        setAuthUser(result.user);
        setAuthStatus('authenticated');
        setAuthNotice('');
      } else {
        setAuthUser(null);
        setAuthStatus('unauthenticated');
        if (result.expired) {
          setAuthNotice('Sesi login Anda telah berakhir. Silakan masuk kembali.');
        }
      }
    };
    verify();
    return () => {
      mounted = false;
    };
  }, [config.apiBaseUrl]);

  const handleLoginSuccess = (user) => {
    setAuthUser(user);
    setAuthNotice('');
    setAuthStatus('authenticated');
  };

  const handleLogout = async () => {
    await AuthService.logout(config.apiBaseUrl);
    if (mqttClientRef.current) {
      mqttClientRef.current.end(true);
      mqttClientRef.current = null;
    }
    setMqttConnected(false);
    setAuthUser(null);
    setAuthNotice('');
    setAuthStatus('unauthenticated');
    setIsMobileSidebarOpen(false);
  };

  // 1. Muat Data Historis dari REST API Backend
  const loadHistoricalReports = useCallback(async (baseUrl) => {
    const isBrowser = typeof window !== 'undefined';
    const fallbackOrigin = isBrowser && window.location.protocol.startsWith('http') ? window.location.origin : config.apiBaseUrl;
    const targetUrl = baseUrl || fallbackOrigin;
    const url = targetUrl.replace(/\/+$/, '');
    try {
      const res = await fetch(`${url}/api/reports`, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          const normalizedBackend = json.data.map((item) => ({
            ...item,
            report_count: item.report_count || 1,
            status: item.status || 'menunggu',
            timestamp: item.timestamp || item.created_at,
          }));

          setReports((prev) => {
            const map = new Map();
            // Prioritaskan laporan asli dari backend di urutan teratas
            normalizedBackend.forEach((item) => map.set(item.id, item));
            prev.forEach((item) => {
              if (!map.has(item.id)) {
                map.set(item.id, item);
              }
            });
            return Array.from(map.values());
          });

          setSelectedReport((prev) => {
            if (!prev || demoIdsRef.current.has(prev.id)) {
              return normalizedBackend[0];
            }
            const refreshed = normalizedBackend.find((r) => r.id === prev.id);
            return refreshed || prev;
          });
        }
      }
    } catch (e) {
      console.warn(`[REST] Menggunakan cache data lokal (${url}):`, e.message);
    }
  }, [config.apiBaseUrl]);

  // 2. Hubungkan ke Broker MQTT over WebSocket (Hanya saat sudah terautentikasi)
  useEffect(() => {
    if (authStatus !== 'authenticated') {
      return undefined;
    }

    loadHistoricalReports();

    console.log(`[MQTT] Menghubungkan ke ${config.mqttBrokerUrl}...`);
    const clientId = `cekjalan_cc_${Math.random().toString(16).substring(2, 8)}`;

    let client = null;
    try {
      client = mqtt.connect(config.mqttBrokerUrl, {
        clientId,
        reconnectPeriod: 4000,
        connectTimeout: 8000,
      });
    } catch (err) {
      console.warn('[MQTT] Tidak dapat membuka koneksi WebSocket langsung:', err.message);
      return;
    }

    client.on('connect', () => {
      setMqttConnected(true);
      console.log('[MQTT] Berhasil tersambung ke broker.');

      client.subscribe(config.topicRoadDamage, (err) => {
        if (!err) console.log(`[MQTT] Subscribe: ${config.topicRoadDamage}`);
      });

      client.subscribe(config.topicGps, (err) => {
        if (!err) console.log(`[MQTT] Subscribe: ${config.topicGps}`);
      });
    });

    client.on('message', (topic, message) => {
      try {
        const payloadStr = message.toString();
        const parsed = JSON.parse(payloadStr);

        const logEntry = {
          id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          time: new Date().toLocaleTimeString('id-ID'),
          topic,
          payload: parsed,
        };

        setLogs((prev) => [logEntry, ...prev.slice(0, 99)]);

        if (topic === config.topicRoadDamage || parsed.report_id || parsed.severity) {
          const reportId = parsed.report_id || parsed.id || `RPT-${Date.now()}`;
          const normalized = {
            id: reportId,
            short_code: parsed.short_code || `#RPT-${reportId.substring(0, 4).toUpperCase()}`,
            device_id: parsed.device_id || 'Anonim',
            latitude: parseFloat(parsed.latitude),
            longitude: parseFloat(parsed.longitude),
            address: parsed.address || 'Lokasi jalan publik',
            severity: parsed.severity || 'sedang',
            description: parsed.description || '',
            photo_url: parsed.photo_url || '',
            report_count: parsed.report_count || 1,
            status: parsed.status || 'menunggu',
            timestamp: parsed.timestamp || new Date().toISOString(),
          };

          if (config.soundAlerts && normalized.severity === 'berat') {
            audioAlert.playEmergencyChime();
          }

          setReports((prev) => {
            const idx = prev.findIndex((r) => r.id === normalized.id);
            let updated;
            if (idx >= 0) {
              updated = [...prev];
              updated[idx] = { ...updated[idx], ...normalized };
            } else {
              updated = [normalized, ...prev];
            }
            setSelectedReport(normalized);
            return updated;
          });
        } else if (topic === config.topicGps || parsed.gps_quality !== undefined || parsed.gps_qual !== undefined) {
          const devId = parsed.device_id || 'GPS-BS708';
          const lat = parseFloat(parsed.latitude);
          const lon = parseFloat(parsed.longitude);
          if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
            setGpsDevices((prev) => ({
              ...prev,
              [devId]: {
                device_id: devId,
                latitude: lat,
                longitude: lon,
                altitude: parsed.altitude ?? 0,
                altitude_unit: parsed.altitude_unit || 'm',
                satellites: parsed.satellites ?? parsed.num_sats ?? 0,
                gps_quality: parsed.gps_quality ?? parsed.gps_qual ?? 1,
                speed: parsed.speed || 0,
                stream_url: parsed.stream_url || prev[devId]?.stream_url || '',
                timestamp: parsed.timestamp || new Date().toISOString(),
              },
            }));
          }
        }
      } catch (err) {
        console.error('[MQTT] Gagal parse paket:', err);
      }
    });

    client.on('error', (err) => {
      console.warn('[MQTT] Error koneksi:', err.message);
      setMqttConnected(false);
    });

    client.on('offline', () => {
      setMqttConnected(false);
    });

    mqttClientRef.current = client;

    const refreshMs = Math.max(5, Number(config.autoRefreshInterval) || 15) * 1000;
    const pollTimer = setInterval(() => {
      loadHistoricalReports();
    }, refreshMs);

    return () => {
      clearInterval(pollTimer);
      if (client) {
        client.end(true);
      }
    };
  }, [authStatus, config.mqttBrokerUrl, config.topicRoadDamage, config.topicGps, config.soundAlerts, config.autoRefreshInterval, loadHistoricalReports]);

  // 3. Update Status Laporan (Tugaskan / Selesai)
  const handleUpdateStatus = async (reportId, newStatus) => {
    try {
      const url = config.apiBaseUrl.replace(/\/+$/, '');
      const res = await fetch(`${url}/api/reports/${reportId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...AuthService.getAuthHeaders(),
        },
        body: JSON.stringify({ status: newStatus }),
      });

      if (res.status === 401) {
        AuthService.clearSession();
        setAuthUser(null);
        setAuthNotice('Sesi Anda telah berakhir. Silakan login kembali untuk memperbarui status.');
        setAuthStatus('unauthenticated');
        return;
      }
    } catch (e) {
      console.warn('Fallback status update lokal:', e);
    }

    setReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, status: newStatus } : r))
    );
    if (selectedReport && selectedReport.id === reportId) {
      setSelectedReport((prev) => ({ ...prev, status: newStatus }));
    }
  };

  const handleFocusOnMap = (rpt) => {
    setSelectedReport(rpt);
    setActiveNav('dashboard');
  };

  const stats = {
    total: reports.length,
    menunggu: reports.filter((r) => r.status === 'menunggu').length,
    diproses: reports.filter((r) => r.status === 'diproses').length,
    selesai: reports.filter((r) => r.status === 'selesai').length,
    gps: Object.keys(gpsDevices).length,
  };

  const brokerHost = config.mqttBrokerUrl.replace(/^wss?:\/\//, '').split(':')[0];

  if (authStatus === 'checking') {
    return (
      <div className="auth-loading-screen">
        <Loader2 size={28} color="#597D20" className="spin-animation" />
        <span>Memverifikasi sesi CekJalan Command Center...</span>
      </div>
    );
  }

  if (authStatus !== 'authenticated') {
    return (
      <LoginView
        apiBaseUrl={config.apiBaseUrl}
        noticeMessage={authNotice}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  return (
    <div style={{ width: '100vw', height: '100vh', display: 'flex', flexDirection: 'row', overflow: 'hidden' }}>
      {/* 1. Full-Height Left Sidebar (100vh) - ONLY ONE CEKJALAN LOGO */}
      <Sidebar
        activeNav={activeNav}
        onSelectNav={(navId) => {
          setActiveNav(navId);
          setIsMobileSidebarOpen(false);
        }}
        unreadCount={logs.length}
        pendingReportsCount={stats.menunggu}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        authUser={authUser}
        onLogout={handleLogout}
      />

      {/* 2. Main Workspace (Header on top of content, NEVER above the sidebar) */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
        {/* Top Header - Shows active breadcrumbs & live indicators, NO duplicate brand */}
        <TopHeader
          activeNav={activeNav}
          mqttConnected={mqttConnected}
          brokerHost={brokerHost}
          soundAlerts={config.soundAlerts}
          onToggleSound={() => {
            const updated = { ...config, soundAlerts: !config.soundAlerts };
            ConfigService.save(updated);
            setConfig(updated);
          }}
          onOpenSettings={() => {
            setActiveNav('settings');
            setIsMobileSidebarOpen(false);
          }}
          stats={stats}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
          authUser={authUser}
          onLogout={handleLogout}
        />

        {/* Dynamic Main Workspace Content */}
        <main style={{ flex: 1, overflow: 'hidden', position: 'relative', background: '#F5F6F8' }}>
          {/* A. Halaman Ringkasan Utama (Peta Dominan 65% + Detail & Antrean 35%) */}
          {activeNav === 'dashboard' && (
            <DashboardOverview
              reports={reports}
              selectedReport={selectedReport}
              onSelectReport={setSelectedReport}
              gpsDevices={gpsDevices}
              stats={stats}
              onUpdateStatus={handleUpdateStatus}
              onViewImage={setSelectedImage}
              mapTile={config.mapTile}
              onChangeMapTile={(tile) => {
                const updated = { ...config, mapTile: tile };
                ConfigService.save(updated);
                setConfig(updated);
              }}
            />
          )}

          {/* B. Halaman Peta Interaktif GIS (Full Map View) */}
          {activeNav === 'map' && (
            <MapView
              reports={reports}
              gpsDevices={gpsDevices}
              mapTile={config.mapTile}
              isHeatmapActive={false}
              onUpdateStatus={handleUpdateStatus}
              onViewImage={setSelectedImage}
            />
          )}

          {/* C. Halaman Daftar Laporan Warga */}
          {activeNav === 'table' && (
            <ReportsTableView
              reports={reports}
              onUpdateStatus={handleUpdateStatus}
              onViewImage={setSelectedImage}
              onFocusOnMap={handleFocusOnMap}
            />
          )}

          {/* D. Halaman Analisis & Statistik */}
          {activeNav === 'analytics' && <AnalyticsView reports={reports} />}

          {/* E. Halaman Live Log MQTT Inspector */}
          {activeNav === 'mqtt' && (
            <MqttInspectorView
              logs={logs}
              onClearLogs={() => setLogs([])}
              mqttConnected={mqttConnected}
            />
          )}

          {/* F. Halaman Armada Patroli GPS */}
          {activeNav === 'fleet' && (
            <MapView
              reports={reports}
              gpsDevices={gpsDevices}
              mapTile={config.mapTile}
              isHeatmapActive={false}
              onUpdateStatus={handleUpdateStatus}
              onViewImage={setSelectedImage}
            />
          )}

          {/* F2. Halaman Live Kamera Raspberry Pi */}
          {activeNav === 'camera' && (
            <LiveCameraView
              apiBaseUrl={config.apiBaseUrl}
              cameraStreamUrl={
                Object.values(gpsDevices).find((d) => d.stream_url)?.stream_url ||
                config.cameraStreamUrl
              }
              onViewImage={setSelectedImage}
            />
          )}

          {/* G. Halaman Pengaturan Sistem (Dedicated View, NO MODAL) */}
          {activeNav === 'settings' && (
            <SettingsView
              config={config}
              onSave={(newCfg) => {
                ConfigService.save(newCfg);
                setConfig(newCfg);
              }}
              onReset={() => {
                const def = ConfigService.reset();
                setConfig(def);
              }}
            />
          )}
        </main>
      </div>

      {/* Modal Hanya untuk Preview Foto Bukti Kamera */}
      {selectedImage && (
        <ImageModal imageUrl={selectedImage} onClose={() => setSelectedImage(null)} />
      )}
    </div>
  );
}
