import React, { useState, useEffect, useCallback } from 'react';
import {
  Video,
  VideoOff,
  RefreshCw,
  Camera,
  Pause,
  Play,
  Gauge,
  Satellite,
  Cpu,
  Radio,
} from 'lucide-react';

export default function LiveCameraView({ apiBaseUrl = '', cameraStreamUrl = '', onViewImage }) {
  const [status, setStatus] = useState({ online: false, stats: null, streamUrl: '' });
  const [isPlaying, setIsPlaying] = useState(true);
  const [streamError, setStreamError] = useState(false);
  const [streamNonce, setStreamNonce] = useState(() => Date.now());
  const [customUrl, setCustomUrl] = useState(cameraStreamUrl || '');
  const [useDirectPi, setUseDirectPi] = useState(false);

  const normalizedApi = (
    typeof window !== 'undefined' && window.location.protocol.startsWith('http')
      ? window.location.origin
      : apiBaseUrl
  ).replace(/\/+$/, '');

  const queryParam = customUrl.trim() ? `?url=${encodeURIComponent(customUrl.trim())}` : '';
  const proxyStreamSrc = `${normalizedApi}/api/camera/stream${queryParam}${queryParam ? '&' : '?'}t=${streamNonce}`;
  const directStreamSrc = `${(customUrl.trim() || status.streamUrl || 'http://192.168.137.105:8081/stream.mjpg')}?t=${streamNonce}`;
  const activeStreamSrc = useDirectPi ? directStreamSrc : proxyStreamSrc;

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch(`${normalizedApi}/api/camera/status${queryParam}`, {
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const json = await res.json();
        setStatus(json);
        if (json.online) {
          setStreamError(false);
        }
      }
    } catch (_e) {
      setStatus((prev) => ({ ...prev, online: false }));
    }
  }, [normalizedApi, queryParam]);

  useEffect(() => {
    fetchStatus();
    const timer = setInterval(fetchStatus, 3000);
    return () => clearInterval(timer);
  }, [fetchStatus]);

  const handleReconnect = () => {
    setStreamError(false);
    setIsPlaying(true);
    setStreamNonce(Date.now());
    fetchStatus();
  };

  const handleSnapshot = () => {
    const snapUrl = `${normalizedApi}/api/camera/snapshot${queryParam}${queryParam ? '&' : '?'}t=${Date.now()}`;
    if (onViewImage) {
      onViewImage(snapUrl);
    }
  };

  const stats = status.stats || {};
  const gps = stats.gps || {};

  return (
    <div
      className="dashboard-content-pad"
      style={{
        padding: '20px 24px',
        height: '100%',
        overflowY: 'auto',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
      }}
    >
      {/* Baris KPI Kamera & Telemetry */}
      <div className="dashboard-kpi-grid">
        <div className="bento-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '9px',
              background: status.online ? '#DCFCE7' : '#FFE4E6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: status.online ? '#15803D' : '#BE123C',
            }}
          >
            {status.online ? <Video size={18} /> : <VideoOff size={18} />}
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#6B7280', fontWeight: '600' }}>Status Stream</div>
            <div style={{ fontSize: '18px', fontWeight: '800', color: status.online ? '#15803D' : '#BE123C' }}>
              {status.online ? 'LIVE AKTIF' : 'OFFLINE'}
            </div>
            <div style={{ fontSize: '10.5px', color: '#6B7280' }}>
              {stats.device_id || 'raspberrypi-gps-bs708'}
            </div>
          </div>
        </div>

        <div className="bento-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '9px',
              background: '#EFF6E0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#597D20',
            }}
          >
            <Gauge size={18} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#6B7280', fontWeight: '600' }}>Kecepatan Kamera (MJPG)</div>
            <div style={{ fontSize: '20px', fontWeight: '800', color: '#111827' }}>
              {stats.camera_fps ?? 0} <span style={{ fontSize: '12px', color: '#6B7280' }}>FPS</span>
            </div>
            <div style={{ fontSize: '10.5px', color: '#6B7280' }}>Capture thread terpisah</div>
          </div>
        </div>

        <div className="bento-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '9px',
              background: '#FEF3C7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#B45309',
            }}
          >
            <Cpu size={18} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#6B7280', fontWeight: '600' }}>Inferensi YOLO CPU</div>
            <div style={{ fontSize: '20px', fontWeight: '800', color: '#111827' }}>
              {stats.yolo_fps ?? 0} <span style={{ fontSize: '12px', color: '#6B7280' }}>FPS</span>
            </div>
            <div style={{ fontSize: '10.5px', color: '#6B7280' }}>Overlay bbox real-time</div>
          </div>
        </div>

        <div className="bento-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '9px',
              background: '#EFF6FF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#1D4ED8',
            }}
          >
            <Satellite size={18} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#6B7280', fontWeight: '600' }}>Status GPS Patroli</div>
            <div style={{ fontSize: '16px', fontWeight: '800', color: gps.fix ? '#15803D' : '#6B7280' }}>
              {gps.fix ? `FIX (${gps.satellites || 0} sat)` : 'Belum Fix'}
            </div>
            <div style={{ fontSize: '10.5px', color: '#6B7280', fontFamily: 'monospace' }}>
              {gps.latitude && gps.longitude ? `${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)}` : 'Menunggu sinyal GPS'}
            </div>
          </div>
        </div>
      </div>

      {/* Kontainer Video Stream Utama */}
      <div className="bento-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Radio size={16} color={status.online ? '#16A34A' : '#9CA3AF'} />
            <span style={{ fontSize: '14px', fontWeight: '800', color: '#111827' }}>
              Live Stream Kamera Raspberry Pi (Logitech Brio 100)
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <input
              type="text"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder={status.streamUrl || 'http://192.168.137.105:8081/stream.mjpg'}
              style={{
                padding: '6px 10px',
                borderRadius: '7px',
                border: '1px solid #D1D5DB',
                fontSize: '12px',
                width: '255px',
                fontFamily: 'monospace',
              }}
            />

            <button
              onClick={() => {
                setUseDirectPi((prev) => !prev);
                setStreamNonce(Date.now());
              }}
              style={{
                padding: '6px 10px',
                borderRadius: '7px',
                border: '1px solid #D1D5DB',
                background: useDirectPi ? '#EFF6FF' : '#FFFFFF',
                color: useDirectPi ? '#1D4ED8' : '#374151',
                fontSize: '11.5px',
                fontWeight: '700',
                cursor: 'pointer',
              }}
              title="Ganti antara Proxy Backend atau Koneksi Langsung ke IP Pi"
            >
              {useDirectPi ? 'Mode: Direct Pi' : 'Mode: Proxy API'}
            </button>

            <button
              onClick={() => setIsPlaying((p) => !p)}
              style={{
                padding: '6px 12px',
                borderRadius: '7px',
                border: '1px solid #D1D5DB',
                background: '#FFFFFF',
                color: '#111827',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              <span>{isPlaying ? 'Jeda' : 'Lanjut'}</span>
            </button>

            <button
              onClick={handleSnapshot}
              disabled={!status.online}
              style={{
                padding: '6px 12px',
                borderRadius: '7px',
                border: '1px solid #D1D5DB',
                background: '#FFFFFF',
                color: status.online ? '#111827' : '#9CA3AF',
                fontSize: '12px',
                fontWeight: '700',
                cursor: status.online ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <Camera size={14} />
              <span>Snapshot</span>
            </button>

            <button
              onClick={handleReconnect}
              style={{
                padding: '6px 12px',
                borderRadius: '7px',
                border: 'none',
                background: '#597D20',
                color: '#FFFFFF',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <RefreshCw size={14} />
              <span>Sambungkan Ulang</span>
            </button>
          </div>
        </div>

        <div
          style={{
            flex: 1,
            minHeight: '380px',
            background: '#0F172A',
            borderRadius: '10px',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}
        >
          {isPlaying && !streamError ? (
            <img
              key={activeStreamSrc}
              src={activeStreamSrc}
              alt="Live Stream Kamera Raspberry Pi"
              onError={() => setStreamError(true)}
              style={{
                maxWidth: '100%',
                maxHeight: '68vh',
                width: 'auto',
                height: 'auto',
                objectFit: 'contain',
                display: 'block',
              }}
            />
          ) : (
            <div style={{ textAlign: 'center', color: '#E2E8F0', padding: '24px', maxWidth: '520px' }}>
              <VideoOff size={40} color="#F87171" style={{ marginBottom: '10px' }} />
              <div style={{ fontSize: '15px', fontWeight: '700', marginBottom: '6px' }}>
                {isPlaying ? 'Stream Kamera Belum Terhubung' : 'Live Stream Dijeda'}
              </div>
              <p style={{ fontSize: '12.5px', color: '#94A3B8', lineHeight: 1.5, margin: '0 0 12px' }}>
                Pastikan program deteksi sudah berjalan di Raspberry Pi (<code style={{ color: '#FDE68A' }}>AdminPI</code>):
              </p>
              <div
                style={{
                  background: '#1E293B',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  color: '#A7F3D0',
                  marginBottom: '12px',
                }}
              >
                cd ~/jalan\ rusak &amp;&amp; .venv/bin/python -u gps_mqtt_wwn.py
              </div>
              <button
                onClick={handleReconnect}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#597D20',
                  color: '#FFFFFF',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                Coba Hubungkan Lagi
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
