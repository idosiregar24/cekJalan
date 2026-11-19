import React from 'react';
import { Map, BarChart3, TableProperties, TerminalSquare } from 'lucide-react';

export default function NavigationTabs({ activeTab, onChangeTab, unreadLogsCount }) {
  const tabs = [
    { id: 'map', label: 'Peta Operasional', icon: Map },
    { id: 'analytics', label: 'Analisis & Statistik', icon: BarChart3 },
    { id: 'table', label: 'Manajemen Laporan', icon: TableProperties },
    { id: 'mqtt', label: 'MQTT Live Stream', icon: TerminalSquare, badge: unreadLogsCount },
  ];

  return (
    <nav style={{ padding: '0 18px', display: 'flex', gap: '8px', zIndex: 10 }}>
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            onClick={() => onChangeTab(tab.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 18px',
              borderRadius: '12px 12px 0 0',
              border: 'none',
              background: isActive ? 'rgba(30, 41, 59, 0.95)' : 'rgba(15, 23, 42, 0.4)',
              color: isActive ? '#F8FAFC' : '#94A3B8',
              fontWeight: isActive ? '700' : '500',
              fontSize: '13px',
              cursor: 'pointer',
              borderTop: isActive ? '2px solid #E83D60' : '2px solid transparent',
              borderLeft: isActive ? '1px solid rgba(255, 255, 255, 0.1)' : 'none',
              borderRight: isActive ? '1px solid rgba(255, 255, 255, 0.1)' : 'none',
              transition: 'all 0.2s ease',
            }}
          >
            <Icon size={16} color={isActive ? '#E83D60' : '#94A3B8'} />
            <span>{tab.label}</span>
            {tab.badge > 0 && (
              <span
                style={{
                  background: '#E83D60',
                  color: 'white',
                  borderRadius: '10px',
                  padding: '1px 6px',
                  fontSize: '10px',
                  fontWeight: '800',
                }}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
