import React, { useState } from 'react';
import {
  Settings,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Radio,
  Server,
  Volume2,
  Layers,
  ShieldCheck,
  RefreshCw,
  Info,
} from 'lucide-react';
import { DEFAULT_CONFIG } from '../services/configService';

export default function SettingsView({ config, onSave, onReset }) {
  const [formData, setFormData] = useState({ ...config });
  const [testResult, setTestResult] = useState(null);
  const [isTesting, setIsTesting] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);

    try {
      const url = formData.apiBaseUrl.replace(/\/+$/, '');
      const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const json = await res.json();
        setTestResult({
          success: true,
          message: `Berhasil terhubung ke Backend API! (Status: ${json.status || 'OK'}, Port: 3000)`,
        });
      } else {
        setTestResult({
          success: false,
          message: `Server merespon dengan status code HTTP ${res.status}`,
        });
      }
    } catch (e) {
      setTestResult({
        success: false,
        message: `Gagal menghubungi API di ${formData.apiBaseUrl}: ${e.message}`,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    onSave(formData);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleResetToDefault = () => {
    if (window.confirm('Kembalikan semua pengaturan ke nilai default sistem?')) {
      onReset();
      setFormData({ ...DEFAULT_CONFIG });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    }
  };

  return (
    <div className="dashboard-content-pad" style={{ padding: '28px 36px', height: '100%', overflowY: 'auto', boxSizing: 'border-box' }}>
      {/* Page Title */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: '800', color: '#111827', letterSpacing: '-0.3px' }}>
            Pengaturan Sistem & Endpoint
          </h2>
          <p style={{ fontSize: '13px', color: '#6B7280', marginTop: '3px' }}>
            Konfigurasi koneksi Broker MQTT, Backend REST API, dan notifikasi untuk home server Anda.
          </p>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={handleResetToDefault}
            style={{
              padding: '9px 16px',
              borderRadius: '8px',
              border: '1px solid #E5E7EB',
              background: '#FFFFFF',
              color: '#4B5563',
              fontSize: '12.5px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <RotateCcw size={14} />
            <span>Reset Default</span>
          </button>

          <button
            onClick={handleSave}
            style={{
              padding: '9px 20px',
              borderRadius: '8px',
              border: 'none',
              background: '#597D20',
              color: '#FFFFFF',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 2px 6px rgba(89, 125, 32, 0.25)',
            }}
          >
            <Save size={14} />
            <span>Simpan Perubahan</span>
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {saveSuccess && (
        <div
          style={{
            background: '#DCFCE7',
            border: '1px solid #BBF7D0',
            color: '#15803D',
            padding: '12px 18px',
            borderRadius: '10px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
            fontWeight: '600',
          }}
        >
          <CheckCircle2 size={16} />
          <span>Pengaturan berhasil disimpan dan langsung diterapkan ke sistem!</span>
        </div>
      )}

      {/* Settings Bento Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '20px' }}>
        {/* CARD 1: BACKEND API */}
        <div className="bento-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: '#EFF6FF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#2563EB',
              }}
            >
              <Server size={17} />
            </div>
            <div>
              <h3 style={{ fontSize: '14.5px', fontWeight: '800', color: '#111827' }}>
                Backend REST API Service
              </h3>
              <span style={{ fontSize: '11.5px', color: '#6B7280' }}>
                Endpoint Node.js Express (Port 3000)
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#374151', marginBottom: '6px' }}>
                Base URL Backend API:
              </label>
              <input
                type="text"
                value={formData.apiBaseUrl}
                onChange={(e) => setFormData({ ...formData, apiBaseUrl: e.target.value })}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  background: '#F9FAFB',
                  fontSize: '13px',
                  color: '#111827',
                  fontFamily: 'monospace',
                  boxSizing: 'border-box',
                }}
                placeholder="http://localhost:3000"
              />
              <span style={{ fontSize: '11px', color: '#9CA3AF', marginTop: '3px', display: 'block' }}>
                Gunakan IP server lokal (contoh: <code>http://192.168.1.100:3000</code>) jika diakses dari luar host.
              </span>
            </div>

            {/* Test Connection Button */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={isTesting}
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: '1px solid #D1D5DB',
                  background: '#FFFFFF',
                  color: '#374151',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: isTesting ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <RefreshCw size={13} className={isTesting ? 'spin-animation' : ''} />
                <span>{isTesting ? 'Menguji Koneksi...' : 'Uji Koneksi Health Check'}</span>
              </button>
            </div>

            {testResult && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: testResult.success ? '#DCFCE7' : '#FFE4E6',
                  color: testResult.success ? '#15803D' : '#BE123C',
                  fontSize: '12px',
                  fontWeight: '600',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                {testResult.success ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                <span>{testResult.message}</span>
              </div>
            )}
          </div>
        </div>

        {/* CARD 2: MQTT BROKER */}
        <div className="bento-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: '#EFF6E0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#597D20',
              }}
            >
              <Radio size={17} />
            </div>
            <div>
              <h3 style={{ fontSize: '14.5px', fontWeight: '800', color: '#111827' }}>
                Broker MQTT over WebSocket
              </h3>
              <span style={{ fontSize: '11.5px', color: '#6B7280' }}>
                Stream real-time untuk browser Leaflet
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#374151', marginBottom: '6px' }}>
                Broker WebSocket URL (Port 9001, Path /mqtt):
              </label>
              <input
                type="text"
                value={formData.mqttBrokerUrl}
                onChange={(e) => setFormData({ ...formData, mqttBrokerUrl: e.target.value })}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  background: '#F9FAFB',
                  fontSize: '13px',
                  color: '#111827',
                  fontFamily: 'monospace',
                  boxSizing: 'border-box',
                }}
                placeholder="ws://160.187.144.142:9001/mqtt"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#374151', marginBottom: '6px' }}>
                  Topik Kerusakan Jalan:
                </label>
                <input
                  type="text"
                  value={formData.topicRoadDamage}
                  onChange={(e) => setFormData({ ...formData, topicRoadDamage: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: '1px solid #D1D5DB',
                    background: '#F9FAFB',
                    fontSize: '12px',
                    color: '#111827',
                    fontFamily: 'monospace',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#374151', marginBottom: '6px' }}>
                  Topik GPS Armada (bs708):
                </label>
                <input
                  type="text"
                  value={formData.topicGps}
                  onChange={(e) => setFormData({ ...formData, topicGps: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: '1px solid #D1D5DB',
                    background: '#F9FAFB',
                    fontSize: '12px',
                    color: '#111827',
                    fontFamily: 'monospace',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* CARD 3: TAMPILAN PETA & AUDIO */}
        <div className="bento-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: '#FEF3C7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#B45309',
              }}
            >
              <Layers size={17} />
            </div>
            <div>
              <h3 style={{ fontSize: '14.5px', fontWeight: '800', color: '#111827' }}>
                Preferensi Tampilan Peta & Notifikasi
              </h3>
              <span style={{ fontSize: '11.5px', color: '#6B7280' }}>
                Lapisan basemap Leaflet dan suara alarm
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#374151', marginBottom: '6px' }}>
                Lapisan Peta Dasar (Basemap):
              </label>
              <select
                value={formData.mapTile}
                onChange={(e) => setFormData({ ...formData, mapTile: e.target.value })}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  background: '#FFFFFF',
                  color: '#111827',
                  fontSize: '13px',
                  fontWeight: '600',
                  outline: 'none',
                }}
              >
                <option value="osm">OpenStreetMap Standar (Clean Minimalist)</option>
                <option value="humanitarian">Humanitarian OSM (Detail Jalur Publik)</option>
                <option value="satellite">Esri World Imagery (Foto Satelit Udara)</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', background: '#F8F9FA', borderRadius: '8px', border: '1px solid #E5E7EB' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Volume2 size={18} color="#597D20" />
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#111827' }}>
                    Sirine Audio Laporan Berat
                  </div>
                  <div style={{ fontSize: '11px', color: '#6B7280' }}>
                    Bunyikan nada peringatan saat ada laporan jalan rusak kritis
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={formData.soundAlerts}
                onChange={(e) => setFormData({ ...formData, soundAlerts: e.target.checked })}
                style={{ width: '18px', height: '18px', accentColor: '#597D20', cursor: 'pointer' }}
              />
            </div>
          </div>
        </div>

        {/* CARD 4: PETUNJUK INTEGRASI MOBILE APP */}
        <div className="bento-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: '#FDF2F8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#BE123C',
                }}
              >
                <Info size={17} />
              </div>
              <div>
                <h3 style={{ fontSize: '14.5px', fontWeight: '800', color: '#111827' }}>
                  Panduan Menghubungkan APK Android
                </h3>
                <span style={{ fontSize: '11.5px', color: '#6B7280' }}>
                  Sinkronisasi HP pelapor dengan Home Server
                </span>
              </div>
            </div>

            <div style={{ fontSize: '12px', color: '#4B5563', lineHeight: 1.6 }}>
              <p style={{ marginBottom: '8px' }}>
                Untuk menguji aplikasi Android di HP Anda:
              </p>
              <ol style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li>Buka aplikasi <strong>CekJalan</strong> di HP Android Anda.</li>
                <li>Pada header <strong>ID Perangkat (misal Warga #A8F12)</strong>, <strong>ketuk sebanyak 5 kali berturut-turut</strong>.</li>
                <li>Menu pengaturan rahasia akan muncul di layar HP.</li>
                <li>Masukkan IP komputer / home server ini (misal <code>http://192.168.x.x:3000</code>).</li>
                <li>Tekan <strong>Tes Koneksi</strong> & <strong>Simpan</strong>.</li>
              </ol>
            </div>
          </div>

          <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid #F1F3F5', fontSize: '11.5px', color: '#15803D', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CheckCircle2 size={13} color="#15803D" strokeWidth={2.5} />
            <span>Terintegrasi dengan Spatial Deduplication (PostGIS 10 meter)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
