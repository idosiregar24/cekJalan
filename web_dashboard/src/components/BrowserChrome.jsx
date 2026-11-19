import React from 'react';
import { Lock, ArrowLeft, ArrowRight, RotateCw, Wifi } from 'lucide-react';

export default function BrowserChrome({ mqttConnected, brokerHost }) {
  return (
    <div className="browser-chrome">
      {/* Window Dots & Navigation Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <div className="browser-dots">
          <span className="browser-dot red" />
          <span className="browser-dot yellow" />
          <span className="browser-dot green" />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#9CA3AF' }}>
          <button
            style={{ background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer', padding: '2px' }}
            title="Kembali"
          >
            <ArrowLeft size={14} />
          </button>
          <button
            style={{ background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer', padding: '2px' }}
            title="Maju"
          >
            <ArrowRight size={14} />
          </button>
          <button
            onClick={() => window.location.reload()}
            style={{ background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer', padding: '2px' }}
            title="Refresh Halaman"
          >
            <RotateCw size={13} />
          </button>
        </div>
      </div>

      {/* Centered URL Bar */}
      <div className="browser-url-bar">
        <Lock size={12} color="#6B7280" />
        <span style={{ fontWeight: '600' }}>cekjalan.ai</span>
      </div>

      {/* Right Live Indicator */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            borderRadius: '9999px',
            background: mqttConnected ? '#DCFCE7' : '#FFE4E6',
            color: mqttConnected ? '#15803D' : '#BE123C',
            fontSize: '11px',
            fontWeight: '700',
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: mqttConnected ? '#16A34A' : '#E11D48',
            }}
          />
          <span>{mqttConnected ? `MQTT Connected (${brokerHost || '160.187.144.142'})` : 'Broker Offline'}</span>
        </div>
      </div>
    </div>
  );
}
