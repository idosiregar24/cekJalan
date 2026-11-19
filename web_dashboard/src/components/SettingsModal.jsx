import React, { useState } from 'react';
import { Settings, Save, RotateCcw, Network, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { DEFAULT_CONFIG } from '../services/configService';

export default function SettingsModal({ config, onClose, onSave, onReset }) {
  const [formData, setFormData] = useState({ ...config });
  const [testResult, setTestResult] = useState(null);
  const [isTesting, setIsTesting] = useState(false);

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
          message: `Berhasil terhubung ke Backend API! (Status: ${json.status || 'OK'})`,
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
        message: `Gagal menghubungi API: ${e.message}`,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    onSave(formData);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: '540px',
          maxWidth: '100%',
          padding: '24px',
          background: '#1E293B',
          borderRadius: '20px',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          boxShadow: '0 25px 50px rgba(0, 0, 0, 0.5)',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'rgba(232, 61, 96, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Settings size={20} color="#E83D60" />
            </div>
            <div>
              <h2 style={{ fontSize: '17px', fontWeight: '800', color: '#F8FAFC', margin: 0 }}>
                Pengaturan Home Server & Endpoint
              </h2>
              <span style={{ fontSize: '11.5px', color: '#94A3B8' }}>
                Konfigurasi IP Host & Broker MQTT untuk Server Lokal Anda
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94A3B8',
              cursor: 'pointer',
              padding: '4px',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Inputs */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '20px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#CBD5E1', marginBottom: '6px' }}>
              Base URL REST API Backend:
            </label>
            <input
              type="text"
              value={formData.apiBaseUrl}
              onChange={(e) => setFormData({ ...formData, apiBaseUrl: e.target.value })}
              placeholder="http://localhost:3000 atau http://192.168.1.100:3000"
              style={{
                width: '100%',
                padding: '9px 12px',
                background: 'rgba(15, 23, 42, 0.8)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '10px',
                color: '#F8FAFC',
                fontSize: '13px',
                outline: 'none',
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#CBD5E1', marginBottom: '6px' }}>
              URL WebSocket Broker MQTT:
            </label>
            <input
              type="text"
              value={formData.mqttBrokerUrl}
              onChange={(e) => setFormData({ ...formData, mqttBrokerUrl: e.target.value })}
              placeholder="ws://160.187.144.142:9001/mqtt atau ws://localhost:9001/mqtt"
              style={{
                width: '100%',
                padding: '9px 12px',
                background: 'rgba(15, 23, 42, 0.8)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '10px',
                color: '#F8FAFC',
                fontSize: '13px',
                outline: 'none',
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#CBD5E1', marginBottom: '6px' }}>
                Topik Jalan Rusak:
              </label>
              <input
                type="text"
                value={formData.topicRoadDamage}
                onChange={(e) => setFormData({ ...formData, topicRoadDamage: e.target.value })}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  background: 'rgba(15, 23, 42, 0.8)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '10px',
                  color: '#F8FAFC',
                  fontSize: '13px',
                  outline: 'none',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#CBD5E1', marginBottom: '6px' }}>
                Topik GPS Tracker:
              </label>
              <input
                type="text"
                value={formData.topicGps}
                onChange={(e) => setFormData({ ...formData, topicGps: e.target.value })}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  background: 'rgba(15, 23, 42, 0.8)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '10px',
                  color: '#F8FAFC',
                  fontSize: '13px',
                  outline: 'none',
                }}
              />
            </div>
          </div>
        </div>

        {/* Test Result Box */}
        {testResult && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '10px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '12px',
              fontWeight: '600',
              background: testResult.success ? 'rgba(16, 185, 129, 0.15)' : 'rgba(232, 61, 96, 0.15)',
              color: testResult.success ? '#34D399' : '#FF5277',
              border: `1px solid ${testResult.success ? '#10B981' : '#E83D60'}`,
            }}
          >
            {testResult.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{testResult.message}</span>
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={handleTestConnection}
              disabled={isTesting}
              className="btn-secondary"
              style={{ fontSize: '12px' }}
            >
              <Network size={14} color="#38BDF8" />
              <span>{isTesting ? 'Menguji...' : 'Tes Koneksi'}</span>
            </button>

            <button
              onClick={() => {
                setFormData({ ...DEFAULT_CONFIG });
                onReset();
              }}
              className="btn-secondary"
              style={{ fontSize: '12px' }}
            >
              <RotateCcw size={14} />
              <span>Reset Default</span>
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button onClick={onClose} className="btn-secondary" style={{ fontSize: '12px' }}>
              Batal
            </button>
            <button onClick={handleSave} className="btn-primary" style={{ fontSize: '12px' }}>
              <Save size={14} />
              <span>Simpan Pengaturan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
