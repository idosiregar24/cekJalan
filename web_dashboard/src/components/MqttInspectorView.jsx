import React, { useState } from 'react';
import { Terminal, Play, Pause, Trash2, Radio, Copy, Check } from 'lucide-react';

export default function MqttInspectorView({ logs = [], onClearLogs, mqttConnected }) {
  const [isPaused, setIsPaused] = useState(false);
  const [topicFilter, setTopicFilter] = useState('all');
  const [copiedId, setCopiedId] = useState(null);

  const filteredLogs = logs.filter((log) => {
    if (topicFilter === 'all') return true;
    return log.topic === topicFilter;
  });

  const handleCopy = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="dashboard-content-pad" style={{ padding: '24px 28px', height: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      {/* Top Bar Controls */}
      <div
        className="bento-card"
        style={{
          padding: '14px 20px',
          marginBottom: '16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              background: '#EFF6E0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Terminal size={18} color="#597D20" />
          </div>
          <div>
            <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#111827', margin: 0 }}>
              Live MQTT Stream Inspector
            </h3>
            <span style={{ fontSize: '11.5px', color: '#6B7280' }}>
              Memantau aliran data JSON dari Broker WebSocket (160.187.144.142:9001/mqtt)
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Topic Filter */}
          <select
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            style={{
              padding: '7px 12px',
              borderRadius: '8px',
              border: '1px solid #E5E7EB',
              background: '#FFFFFF',
              color: '#374151',
              fontSize: '12px',
              fontWeight: '600',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="all">Semua Topik</option>
            <option value="jalan/rusak/laporan">jalan/rusak/laporan (Kerusakan)</option>
            <option value="gps/bs708/data">gps/bs708/data (Patroli GPS)</option>
          </select>

          {/* Pause / Resume */}
          <button
            onClick={() => setIsPaused(!isPaused)}
            style={{
              padding: '7px 12px',
              borderRadius: '8px',
              border: '1px solid #E5E7EB',
              background: isPaused ? '#FEF3C7' : '#FFFFFF',
              color: isPaused ? '#B45309' : '#374151',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            {isPaused ? <Play size={13} /> : <Pause size={13} />}
            <span>{isPaused ? 'Lanjutkan Stream' : 'Jeda'}</span>
          </button>

          {/* Clear Logs */}
          <button
            onClick={onClearLogs}
            style={{
              padding: '7px 12px',
              borderRadius: '8px',
              border: '1px solid #FECDD3',
              background: '#FFE4E6',
              color: '#BE123C',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
            title="Bersihkan Terminal"
          >
            <Trash2 size={13} />
            <span>Bersihkan</span>
          </button>
        </div>
      </div>

      {/* Terminal Screen */}
      <div
        className="bento-card"
        style={{
          flex: 1,
          background: '#0F172A',
          border: '1px solid #1E293B',
          borderRadius: '12px',
          padding: '16px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        {filteredLogs.length > 0 ? (
          filteredLogs.map((log) => {
            const isRoadReport = log.topic === 'jalan/rusak/laporan';
            const badgeColor = isRoadReport ? '#FB7185' : '#38BDF8';
            const badgeBg = isRoadReport ? 'rgba(251, 113, 133, 0.15)' : 'rgba(56, 189, 248, 0.15)';

            return (
              <div
                key={log.id}
                style={{
                  background: 'rgba(30, 41, 59, 0.6)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '8px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                {/* Header Log: Waktu & Topik */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ color: '#94A3B8', fontSize: '11px', fontFamily: 'monospace' }}>
                      [{log.time}]
                    </span>
                    <span
                      style={{
                        background: badgeBg,
                        color: badgeColor,
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: '700',
                        fontFamily: 'monospace',
                      }}
                    >
                      {log.topic}
                    </span>
                  </div>

                  <button
                    onClick={() => handleCopy(log.id, JSON.stringify(log.payload, null, 2))}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#94A3B8',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '11px',
                    }}
                    title="Salin JSON"
                  >
                    {copiedId === log.id ? (
                      <>
                        <Check size={12} color="#4ADE80" />
                        <span style={{ color: '#4ADE80' }}>Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Payload JSON */}
                <pre
                  style={{
                    margin: 0,
                    fontSize: '11.5px',
                    color: '#E2E8F0',
                    fontFamily: 'JetBrains Mono, monospace',
                    background: 'rgba(15, 23, 42, 0.7)',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    overflowX: 'auto',
                  }}
                >
                  {JSON.stringify(log.payload, null, 2)}
                </pre>
              </div>
            );
          })
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              color: '#64748B',
              gap: '8px',
            }}
          >
            <Radio size={24} color="#64748B" />
            <div style={{ fontSize: '13px' }}>Menunggu paket data dari broker MQTT...</div>
            <div style={{ fontSize: '11px', color: '#475569' }}>
              Subscribe ke jalan/rusak/laporan dan gps/bs708/data
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
