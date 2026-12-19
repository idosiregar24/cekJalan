import React, { useState, useEffect } from 'react';
import {
  Volume2,
  VolumeX,
  Settings,
  Clock,
  Radio,
  Video,
  Layers,
  LayoutGrid,
  Globe,
  AlertTriangle,
  Truck,
  Activity,
  FileText,
  LogOut,
  Menu,
} from 'lucide-react';

const VIEW_TITLES = {
  dashboard: {
    title: 'Ringkasan Utama',
    subtitle: 'Pemantauan Geospasial & Analitik Real-time',
    icon: LayoutGrid,
  },
  map: {
    title: 'Peta Interaktif GIS',
    subtitle: 'Deteksi Sebaran & Radius Kerusakan Jalan',
    icon: Globe,
  },
  table: {
    title: 'Daftar Laporan Warga',
    subtitle: 'Database Validasi & Tindak Lanjut Lapangan',
    icon: AlertTriangle,
  },
  fleet: {
    title: 'Armada Patroli GPS',
    subtitle: 'Pelacakan Posisi Unit Kendaraan Patroli (bs708)',
    icon: Truck,
  },
  camera: {
    title: 'Live Kamera Pi',
    subtitle: 'Siaran Langsung Webcam Raspberry Pi & Deteksi YOLO',
    icon: Video,
  },
  analytics: {
    title: 'Analisis & Statistik',
    subtitle: 'Agregasi Tingkat Keparahan & Metrik Kinerja',
    icon: Activity,
  },
  mqtt: {
    title: 'Live Log MQTT',
    subtitle: 'Inspeksi Data WebSocket Real-time (160.187.144.142)',
    icon: Radio,
  },
  settings: {
    title: 'Pengaturan Sistem',
    subtitle: 'Konfigurasi Broker MQTT, Backend & Notifikasi',
    icon: Settings,
  },
};

export default function TopHeader({
  activeNav = 'dashboard',
  mqttConnected,
  brokerHost,
  soundAlerts,
  onToggleSound,
  onOpenSettings,
  stats = {},
  onToggleMobileSidebar,
  authUser = null,
  onLogout,
}) {
  const [timeStr, setTimeStr] = useState('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }) + ' WIB'
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const currentView = VIEW_TITLES[activeNav] || VIEW_TITLES.dashboard;
  const ViewIcon = currentView.icon;

  return (
    <header className="app-top-header">
      {/* Left: Mobile Menu & Active Page Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <button
          className="mobile-menu-btn"
          onClick={onToggleMobileSidebar}
          aria-label="Menu Navigasi"
          title="Buka Navigasi"
        >
          <Menu size={18} />
        </button>
        <div
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '8px',
            background: '#F3F4F6',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#111827',
            flexShrink: 0,
          }}
        >
          <ViewIcon size={16} strokeWidth={2.2} />
        </div>
        <div>
          <div style={{ fontSize: '15px', fontWeight: '800', color: '#111827', letterSpacing: '-0.3px', whiteSpace: 'nowrap' }}>
            {currentView.title}
          </div>
          <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '1px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }}>
            {currentView.subtitle}
          </div>
        </div>
      </div>

      {/* Center: Live Quick Metrics Pill (Hidden on mobile) */}
      <div className="header-quick-stats">
        <div className="stat-pill">
          <span style={{ color: '#6B7280' }}>Total Titik:</span>
          <strong style={{ color: '#111827' }}>{stats.total || 0}</strong>
        </div>
        <div className="stat-divider" />
        <div className="stat-pill">
          <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#D97706' }} />
          <span style={{ color: '#6B7280' }}>Menunggu:</span>
          <strong style={{ color: '#B45309' }}>{stats.menunggu || 0}</strong>
        </div>
        <div className="stat-divider" />
        <div className="stat-pill">
          <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#2563EB' }} />
          <span style={{ color: '#6B7280' }}>Diproses:</span>
          <strong style={{ color: '#1D4ED8' }}>{stats.diproses || 0}</strong>
        </div>
        <div className="stat-divider" />
        <div className="stat-pill">
          <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#15803D' }} />
          <span style={{ color: '#6B7280' }}>Selesai:</span>
          <strong style={{ color: '#15803D' }}>{stats.selesai || 0}</strong>
        </div>
      </div>

      {/* Right: Real-time Indicators & Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {/* Real-time Clock */}
        <div
          className="header-clock-pill"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 12px',
            background: '#F8F9FA',
            borderRadius: '9999px',
            border: '1px solid #E5E7EB',
            fontSize: '11.5px',
            fontWeight: '600',
            color: '#4B5563',
          }}
        >
          <Clock size={13} color="#6B7280" />
          <span>{timeStr || '11:25:00 WIB'}</span>
        </div>

        {/* MQTT Status Badge */}
        <div
          className="header-mqtt-badge"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 10px',
            borderRadius: '9999px',
            background: mqttConnected ? '#DCFCE7' : '#FFE4E6',
            color: mqttConnected ? '#15803D' : '#BE123C',
            fontSize: '11.5px',
            fontWeight: '700',
            border: `1px solid ${mqttConnected ? '#BBF7D0' : '#FECDD3'}`,
          }}
          title={`MQTT Broker: ${brokerHost}:9001/mqtt`}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              backgroundColor: mqttConnected ? '#16A34A' : '#E11D48',
              flexShrink: 0,
            }}
          />
          <span className="header-mqtt-text">
            {mqttConnected ? `Broker Online (${brokerHost})` : 'Broker Offline'}
          </span>
          <span className="header-mqtt-text-mobile" style={{ display: 'none' }}>
            {mqttConnected ? 'Online' : 'Offline'}
          </span>
        </div>

        {/* Audio Alert Toggle */}
        <button
          onClick={onToggleSound}
          className="header-icon-btn"
          title={soundAlerts ? 'Sirine Audio Aktif' : 'Sirine Audio Mute'}
        >
          {soundAlerts ? <Volume2 size={15} color="#597D20" /> : <VolumeX size={15} color="#9CA3AF" />}
        </button>

        {/* Settings Button */}
        <button
          onClick={onOpenSettings}
          className="header-icon-btn"
          title="Buka Pengaturan Sistem"
        >
          <Settings size={15} color="#4B5563" />
        </button>

        {/* Logout Button */}
        {onLogout && (
          <button
            onClick={onLogout}
            className="header-icon-btn"
            title={authUser?.email ? `Keluar (${authUser.email})` : 'Keluar Sesi'}
            aria-label="Keluar Sesi"
          >
            <LogOut size={15} color="#BE123C" />
          </button>
        )}
      </div>
    </header>
  );
}
