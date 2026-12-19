import React from 'react';
import {
  LayoutGrid,
  Globe,
  AlertTriangle,
  Truck,
  Activity,
  Radio,
  Video,
  FileText,
  Settings,
  HelpCircle,
  ExternalLink,
  LogOut,
  X,
} from 'lucide-react';

export default function Sidebar({
  activeNav = 'dashboard',
  onSelectNav,
  unreadCount = 0,
  pendingReportsCount = 0,
  isOpenMobile = false,
  onCloseMobile,
  authUser = null,
  onLogout,
}) {
  const navItems = [
    { id: 'dashboard', label: 'Ringkasan Utama', icon: LayoutGrid },
    { id: 'map', label: 'Peta Interaktif GIS', icon: Globe },
    { id: 'table', label: 'Daftar Laporan Warga', icon: AlertTriangle, badge: pendingReportsCount },
    { id: 'fleet', label: 'Armada Patroli GPS', icon: Truck },
    { id: 'camera', label: 'Live Kamera Pi', icon: Video },
    { id: 'analytics', label: 'Analisis & Statistik', icon: Activity },
    { id: 'mqtt', label: 'Live Log MQTT', icon: Radio, badge: unreadCount },
    { id: 'settings', label: 'Pengaturan Sistem', icon: Settings },
  ];

  const handleItemClick = (id) => {
    if (onSelectNav) onSelectNav(id);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          className="sidebar-mobile-backdrop"
          onClick={onCloseMobile}
        />
      )}

      {/* Main Sidebar */}
      <aside className={`kemetra-sidebar ${isOpenMobile ? 'mobile-open' : ''}`}>
        {/* Brand Section */}
        <div>
          <div className="sidebar-logo" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: '#111827',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                  fontWeight: '900',
                  fontSize: '16px',
                }}
              >
                CJ
              </div>
              <div>
                <div className="sidebar-brand-name">CekJalan</div>
                <div style={{ fontSize: '10.5px', color: '#6B7280', fontWeight: '500' }}>
                  Pusat Kendali Pelaporan
                </div>
              </div>
            </div>

            {/* Mobile Close Button */}
            <button
              onClick={onCloseMobile}
              className="mobile-close-btn"
              title="Tutup Menu"
            >
              <X size={18} />
            </button>
          </div>

          {/* Navigation List */}
          <nav style={{ marginTop: '16px' }}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleItemClick(item.id)}
                  className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
                  style={{
                    position: 'relative',
                    fontWeight: isActive ? '700' : '500',
                    color: isActive ? '#111827' : '#4B5563',
                    backgroundColor: isActive ? '#F3F4F6' : 'transparent',
                  }}
                >
                  <Icon
                    size={16}
                    color={isActive ? '#111827' : '#6B7280'}
                    strokeWidth={isActive ? 2.2 : 1.8}
                  />
                  <span style={{ flex: 1, textAlign: 'left' }}>{item.label}</span>
                  {item.badge > 0 && (
                    <span
                      style={{
                        background: isActive ? '#111827' : '#E5E7EB',
                        color: isActive ? '#FFFFFF' : '#374151',
                        borderRadius: '9999px',
                        fontSize: '10px',
                        padding: '1px 6px',
                        fontWeight: '700',
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Documentation & Account */}
        <div style={{ paddingTop: '14px', borderTop: '1px solid var(--border-subtle)' }}>
          {authUser && (
            <div className="sidebar-user-card">
              <div className="sidebar-user-avatar">
                {(authUser.name || authUser.email || 'AD')
                  .split(/\s+/)
                  .map((w) => w[0])
                  .join('')
                  .substring(0, 2)
                  .toUpperCase()}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: '700',
                    color: '#111827',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {authUser.name || 'Admin CekJalan'}
                </div>
                <div
                  style={{
                    fontSize: '10.5px',
                    color: '#6B7280',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                  title={authUser.email}
                >
                  {authUser.email}
                </div>
              </div>
            </div>
          )}

          <a
            href="/api/health"
            target="_blank"
            rel="noreferrer"
            className="sidebar-nav-item"
            style={{ fontSize: '12px', color: '#6B7280', textDecoration: 'none' }}
          >
            <FileText size={15} color="#9CA3AF" />
            <span>API Health Check</span>
            <ExternalLink size={11} color="#9CA3AF" style={{ marginLeft: 'auto' }} />
          </a>
          <button
            onClick={() => handleItemClick('settings')}
            className="sidebar-nav-item"
            style={{ fontSize: '12px', color: '#6B7280' }}
          >
            <HelpCircle size={15} color="#9CA3AF" />
            <span>Bantuan & Setup</span>
          </button>
          {onLogout && (
            <button
              onClick={onLogout}
              className="sidebar-nav-item sidebar-logout-btn"
              style={{ fontSize: '12px', marginTop: '2px' }}
            >
              <LogOut size={15} />
              <span>Keluar Sesi</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
