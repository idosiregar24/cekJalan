import React from 'react';
import {
  AlertTriangle,
  Radio,
  Flame,
  Volume2,
  VolumeX,
  Settings,
  Layers,
  MapPin,
  CheckCircle2,
  Clock,
  Car,
} from 'lucide-react';

export default function Header({
  mqttConnected,
  stats,
  isHeatmapActive,
  onToggleHeatmap,
  soundAlerts,
  onToggleSound,
  onOpenSettings,
  mapTile,
  onChangeMapTile,
}) {
  return (
    <header className="glass-panel" style={{ margin: '14px 18px 10px', padding: '12px 20px', borderRadius: '18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
        
        {/* Brand & Connection Indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #FF5277, #E83D60)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 14px rgba(232, 61, 96, 0.4)',
            }}
          >
            <AlertTriangle size={22} color="#FFFFFF" strokeWidth={2.5} />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h1 style={{ fontSize: '17px', fontWeight: '800', letterSpacing: '-0.3px', margin: 0 }}>
                CekJalan Command Center
              </h1>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: '800',
                  padding: '2px 8px',
                  borderRadius: '20px',
                  background: 'rgba(255, 255, 255, 0.1)',
                  color: '#94A3B8',
                  letterSpacing: '0.5px',
                }}
              >
                PROD v2.0
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '3px' }}>
              <div
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: mqttConnected ? '#10B981' : '#EF4444',
                  boxShadow: mqttConnected ? '0 0 10px #10B981' : '0 0 10px #EF4444',
                  transition: 'all 0.3s ease',
                }}
              />
              <span style={{ fontSize: '11.5px', fontWeight: '600', color: mqttConnected ? '#34D399' : '#F87171' }}>
                {mqttConnected ? 'MQTT Live Connected (160.187.144.142)' : 'MQTT Disconnected'}
              </span>
            </div>
          </div>
        </div>

        {/* Live Counters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(15, 23, 42, 0.6)',
              padding: '6px 14px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <MapPin size={16} color="#E83D60" />
            <div>
              <div style={{ fontSize: '15px', fontWeight: '800', lineHeight: 1 }}>{stats.total}</div>
              <div style={{ fontSize: '10px', color: '#94A3B8', fontWeight: '600' }}>Titik Rusak</div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(15, 23, 42, 0.6)',
              padding: '6px 14px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <Clock size={16} color="#F59E0B" />
            <div>
              <div style={{ fontSize: '15px', fontWeight: '800', lineHeight: 1 }}>{stats.menunggu}</div>
              <div style={{ fontSize: '10px', color: '#94A3B8', fontWeight: '600' }}>Menunggu</div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(15, 23, 42, 0.6)',
              padding: '6px 14px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <CheckCircle2 size={16} color="#10B981" />
            <div>
              <div style={{ fontSize: '15px', fontWeight: '800', lineHeight: 1 }}>{stats.selesai}</div>
              <div style={{ fontSize: '10px', color: '#94A3B8', fontWeight: '600' }}>Selesai</div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(15, 23, 42, 0.6)',
              padding: '6px 14px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <Car size={16} color="#38BDF8" />
            <div>
              <div style={{ fontSize: '15px', fontWeight: '800', lineHeight: 1 }}>{stats.gps}</div>
              <div style={{ fontSize: '10px', color: '#94A3B8', fontWeight: '600' }}>GPS Patroli</div>
            </div>
          </div>
        </div>

        {/* Global Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* Heatmap Toggle */}
          <button
            onClick={onToggleHeatmap}
            className="btn-secondary"
            style={{
              background: isHeatmapActive ? 'rgba(232, 61, 96, 0.25)' : 'rgba(255, 255, 255, 0.08)',
              borderColor: isHeatmapActive ? '#E83D60' : 'rgba(255, 255, 255, 0.1)',
              color: isHeatmapActive ? '#FF5277' : '#F8FAFC',
            }}
            title="Aktifkan/Nonaktifkan Heatmap Kepadatan Kerusakan"
          >
            <Flame size={15} color={isHeatmapActive ? '#FF5277' : '#94A3B8'} />
            <span style={{ fontSize: '12px' }}>Heatmap</span>
          </button>

          {/* Tile Layer Selector */}
          <div style={{ position: 'relative' }}>
            <select
              value={mapTile}
              onChange={(e) => onChangeMapTile(e.target.value)}
              className="btn-secondary"
              style={{
                appearance: 'none',
                paddingRight: '28px',
                cursor: 'pointer',
                fontSize: '12px',
                color: '#F8FAFC',
              }}
            >
              <option value="osm" style={{ background: '#1E293B' }}>🗺️ OpenStreetMap</option>
              <option value="humanitarian" style={{ background: '#1E293B' }}>🌍 Humanitarian OSM</option>
              <option value="satellite" style={{ background: '#1E293B' }}>🛰️ Esri Satelit</option>
            </select>
            <Layers size={14} color="#94A3B8" style={{ position: 'absolute', right: '10px', top: '11px', pointerEvents: 'none' }} />
          </div>

          {/* Audio Chime Toggle */}
          <button
            onClick={onToggleSound}
            className="btn-secondary"
            title={soundAlerts ? 'Suara Peringatan Aktif' : 'Suara Peringatan Dimatikan'}
            style={{ padding: '8px 12px' }}
          >
            {soundAlerts ? <Volume2 size={16} color="#10B981" /> : <VolumeX size={16} color="#64748B" />}
          </button>

          {/* Settings Modal Button */}
          <button
            onClick={onOpenSettings}
            className="btn-secondary"
            title="Pengaturan Home Server & Endpoint"
            style={{ padding: '8px 12px' }}
          >
            <Settings size={16} color="#94A3B8" />
          </button>
        </div>
      </div>
    </header>
  );
}
