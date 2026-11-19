import React from 'react';
import {
  Settings,
  Star,
  Camera,
  AlertTriangle,
  RotateCcw,
  CheckCircle,
  Clock,
  Radio,
  Eye,
  Sliders,
  TrendingUp,
  MapPin,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';

export default function RightInsightsPanel({
  selectedReport,
  reports = [],
  stats = {},
  onUpdateStatus,
  onViewImage,
  onOpenSettings,
  onNavigateTab,
}) {
  const active =
    selectedReport ||
    reports.find((r) => r.severity === 'berat') ||
    reports[0] || {
      id: 'RPT-DEMO',
      short_code: '#RPT-7C21',
      severity: 'berat',
      status: 'menunggu',
      report_count: 4,
      address: 'Jl. Medan Merdeka Barat No. 12',
      description:
        'Kerusakan aspal amblas sedalam 15cm dengan diameter 1.2m di lajur kiri. Mengakibatkan potensi bahaya fatal bagi kendaraan bermotor roda dua, perlu disposisi unit penambalan jalan segera.',
      timestamp: new Date().toISOString(),
      photo_url: '',
    };

  const totalPoints = reports.length || 24;
  const severityLevel =
    active.severity === 'berat' ? 4 : active.severity === 'sedang' ? 3 : 2;

  return (
    <div className="right-content-column">
      {/* Top Pills Bar */}
      <div className="right-top-pills-bar">
        <button className="kemetra-pill active">
          Ringkasan Insiden
        </button>
        <button
          onClick={() => onNavigateTab && onNavigateTab('table')}
          className="kemetra-pill"
        >
          Daftar Laporan ({reports.length})
        </button>
        <button
          onClick={() => onNavigateTab && onNavigateTab('mqtt')}
          className="kemetra-pill"
        >
          Log Telemetri
        </button>
        <button
          onClick={() => onOpenSettings && onOpenSettings()}
          className="kemetra-pill"
          title="Pengaturan"
        >
          Pengaturan
        </button>
      </div>

      {/* Scrollable Insights Content */}
      <div className="right-scrollable-content">
        {/* Title */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '800', color: '#111827', letterSpacing: '-0.3px' }}>
              Analisis Kerusakan Jalan & Telemetri
            </h2>
            <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '2px' }}>
              Pemantauan CekJalan • Jalur Utama DKI Jakarta
            </div>
          </div>
          <span
            style={{
              fontSize: '11.5px',
              fontWeight: '700',
              padding: '4px 10px',
              borderRadius: '9999px',
              background: '#EFF6E0',
              color: '#597D20',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#597D20' }} />
            <span>Real-time Stream</span>
          </span>
        </div>

        {/* ============================================================== */}
        {/* CARD 1: ROAD DAMAGE COUNT & HOURLY TREND SPARKLINE             */}
        {/* ============================================================== */}
        <div style={{ display: 'flex', gap: '16px' }}>
          {/* Main Stat & Chart Card */}
          <div className="bento-card" style={{ flex: '1 1 65%' }}>
            {/* Card Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#4B5563', fontSize: '13px', fontWeight: '600' }}>
                  <AlertTriangle size={15} color="#597D20" />
                  <span>Total Titik Kerusakan Terpantau</span>
                </div>
                <div style={{ fontSize: '11px', color: '#9CA3AF', marginTop: '2px' }}>
                  Terakhir diperbarui: {new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                </div>
              </div>

              {/* Tools & Legend */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', color: '#6B7280' }}>
                  <span style={{ display: 'inline-block', width: '12px', borderTop: '2px dashed #9CA3AF' }} />
                  <span>Rata-rata</span>
                  <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#D97706' }} />
                  <span>Maks</span>
                  <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#2563EB' }} />
                  <span>Min</span>
                </div>
              </div>
            </div>

            {/* Big Olive Metric */}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '14px' }}>
              <span style={{ fontSize: '42px', fontWeight: '800', color: '#597D20', lineHeight: 1, letterSpacing: '-1px' }}>
                {totalPoints}
              </span>
              <span style={{ fontSize: '13px', fontWeight: '700', color: '#597D20', letterSpacing: '0.5px' }}>
                TITIK TERDATA
              </span>
            </div>

            {/* Sparkline Graphic (SVG) */}
            <div style={{ position: 'relative', width: '100%', height: '85px' }}>
              <svg viewBox="0 0 500 85" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
                <defs>
                  <linearGradient id="sageGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#597D20" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#597D20" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Subtle horizontal grid lines */}
                <line x1="0" y1="20" x2="500" y2="20" stroke="#F1F3F5" strokeWidth="1" strokeDasharray="3 3" />
                <line x1="0" y1="45" x2="500" y2="45" stroke="#F1F3F5" strokeWidth="1" strokeDasharray="3 3" />
                <line x1="0" y1="70" x2="500" y2="70" stroke="#F1F3F5" strokeWidth="1" strokeDasharray="3 3" />

                {/* Area Fill */}
                <path
                  d="M 0,60 Q 40,50 80,55 T 160,40 T 240,65 T 320,35 T 400,28 T 500,38 L 500,85 L 0,85 Z"
                  fill="url(#sageGradient)"
                />

                {/* Trend Polyline */}
                <path
                  d="M 0,60 Q 40,50 80,55 T 160,40 T 240,65 T 320,35 T 400,28 T 500,38"
                  fill="none"
                  stroke="#597D20"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                {/* Average baseline */}
                <line x1="0" y1="48" x2="500" y2="48" stroke="#9CA3AF" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.6" />

                {/* Max Point Dot */}
                <circle cx="400" cy="28" r="4" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.5" />
                {/* Min Point Dot */}
                <circle cx="240" cy="65" r="4" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.5" />
              </svg>

              {/* Time Labels on X-axis */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '10px',
                  color: '#9CA3AF',
                  marginTop: '4px',
                  fontFamily: 'monospace',
                }}
              >
                <span>00:00</span>
                <span>03:00</span>
                <span>06:00</span>
                <span>09:00</span>
                <span>12:00</span>
                <span>15:00</span>
                <span>18:00</span>
                <span>Sekarang</span>
              </div>
            </div>
          </div>

          {/* Secondary Metric Card */}
          <div className="bento-card" style={{ flex: '1 1 35%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#4B5563', fontSize: '13px', fontWeight: '600' }}>
                <TrendingUp size={15} color="#15803D" />
                <span>Indeks Kelaikan Jalan</span>
              </div>
              <div style={{ fontSize: '11px', color: '#9CA3AF', marginTop: '2px' }}>
                Standar Pelayanan Minimal
              </div>
            </div>

            <div style={{ margin: '12px 0' }}>
              <div style={{ fontSize: '38px', fontWeight: '800', color: '#15803D', lineHeight: 1 }}>
                91.4%
              </div>
              <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>
                Target Kelayakan: ≥ 90.0%
              </div>
            </div>

            <div style={{ fontSize: '11.5px', color: '#4B5563', borderTop: '1px solid #F3F4F6', paddingTop: '8px' }}>
              Kategori: <strong style={{ color: '#15803D' }}>Optimal & Terkendali</strong>
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* CARD 2: URGENT INCIDENT CARD (BENTO EVENT CARD)                */}
        {/* ============================================================== */}
        <div className="bento-card">
          {/* Event Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '6px',
                  background: active.severity === 'berat' ? '#FFE4E6' : '#FEF3C7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AlertTriangle size={15} color={active.severity === 'berat' ? '#BE123C' : '#B45309'} />
              </div>
              <span style={{ fontSize: '13px', fontWeight: '700', color: '#111827' }}>
                Insiden Prioritas
              </span>
              <span style={{ fontSize: '11px', color: '#9CA3AF' }}>•</span>
              <span style={{ fontSize: '11px', color: '#6B7280' }}>
                Waktu: {new Date(active.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#6B7280', fontSize: '12px' }}>
              {active.photo_url && (
                <button
                  onClick={() => onViewImage && onViewImage(active.photo_url)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: '#F3F4F6',
                    border: '1px solid #E5E7EB',
                    borderRadius: '6px',
                    padding: '3px 8px',
                    cursor: 'pointer',
                    fontSize: '11px',
                    color: '#374151',
                    fontWeight: '600',
                  }}
                  title="Lihat Foto Kamera Warga"
                >
                  <Camera size={13} />
                  <span>Foto Bukti</span>
                </button>
              )}
              <span
                style={{
                  fontWeight: '800',
                  color: '#111827',
                  background: '#F3F4F6',
                  padding: '3px 8px',
                  borderRadius: '6px',
                }}
              >
                ID: {active.short_code}
              </span>
            </div>
          </div>

          {/* Event Title */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '800', color: '#111827' }}>
              {active.severity === 'berat'
                ? 'Kerusakan Jalan Berat Terdeteksi'
                : active.severity === 'sedang'
                ? 'Kerusakan Jalan Sedang'
                : 'Laporan Kerusakan Jalan Ringan'}
            </h3>
            <span style={{ fontSize: '15px' }}>⚠️</span>
          </div>

          {/* Segmented Severity Bar (5 segments) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
            <div className="severity-bar-container" style={{ width: '130px', margin: 0 }}>
              {[1, 2, 3, 4, 5].map((lvl) => {
                const isFilled = lvl <= severityLevel;
                let barColor = '#E5E7EB';
                if (isFilled) {
                  if (active.severity === 'berat') barColor = '#BE123C';
                  else if (active.severity === 'sedang') barColor = '#D97706';
                  else barColor = '#597D20';
                }
                return (
                  <div
                    key={lvl}
                    className="severity-segment"
                    style={{ backgroundColor: barColor }}
                  />
                );
              })}
            </div>
            <span style={{ fontSize: '11.5px', color: '#6B7280', fontWeight: '600' }}>
              Tingkat Urgensi:{' '}
              <strong style={{ color: active.severity === 'berat' ? '#BE123C' : '#D97706' }}>
                {active.severity.toUpperCase()} ({severityLevel}/5)
              </strong>
            </span>
          </div>

          {/* 2-Column Details Body */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px', alignItems: 'start' }}>
            {/* Left: Narrative Description & Action Buttons */}
            <div>
              <p style={{ fontSize: '12.5px', color: '#4B5563', lineHeight: 1.6, marginBottom: '16px' }}>
                {active.description ||
                  `Laporan jalan rusak pada lokasi ${active.address}. Diperlukan koordinasi cepat dengan Dinas Pekerjaan Umum untuk penambalan aspal guna mencegah kecelakaan fatal bagi pengendara motor.`}
              </p>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {active.status !== 'diproses' && active.status !== 'selesai' && (
                  <button
                    onClick={() => onUpdateStatus && onUpdateStatus(active.id, 'diproses')}
                    style={{
                      background: '#597D20',
                      color: '#FFFFFF',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '8px 14px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span>Tugaskan Tim PU</span>
                  </button>
                )}

                {active.status !== 'selesai' && (
                  <button
                    onClick={() => onUpdateStatus && onUpdateStatus(active.id, 'selesai')}
                    style={{
                      background: '#FFFFFF',
                      color: '#15803D',
                      border: '1px solid #BBF7D0',
                      borderRadius: '8px',
                      padding: '8px 14px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <CheckCircle size={14} />
                    <span>Tandai Selesai</span>
                  </button>
                )}

                {active.photo_url && (
                  <button
                    onClick={() => onViewImage && onViewImage(active.photo_url)}
                    style={{
                      background: '#F8F9FA',
                      color: '#374151',
                      border: '1px solid #E5E7EB',
                      borderRadius: '8px',
                      padding: '8px 12px',
                      fontSize: '12px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <Eye size={14} />
                    <span>Buka Foto</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right: Key Facts List */}
            <div
              style={{
                background: '#F8F9FA',
                borderRadius: '8px',
                padding: '12px 14px',
                fontSize: '11.5px',
                color: '#374151',
                lineHeight: 1.8,
                border: '1px solid #E5E7EB',
              }}
            >
              <div>• Laporan Warga: <strong>{active.report_count || 1} Pelapor</strong></div>
              <div>• Status: <strong style={{ color: active.status === 'selesai' ? '#15803D' : '#B45309' }}>{active.status ? active.status.toUpperCase() : 'MENUNGGU'}</strong></div>
              <div>• Lokasi: <strong>{active.address}</strong></div>
              <div>• Lajur Terdampak: <strong>Lajur Kiri (Lambat)</strong></div>
              <div>• Bahaya Malam Hari: <strong>Tinggi (Minim Penerangan)</strong></div>
              <div>• Rekomendasi: <strong>Patching Hotmix Segera</strong></div>
              <div>• Verifikasi Spasial: <strong>Valid (PostGIS 10m)</strong></div>
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* CARD 3: KEY METRICS (2x2 BENTO GRID)                           */}
        {/* ============================================================== */}
        <div>
          <h4 style={{ fontSize: '13.5px', fontWeight: '800', color: '#111827', marginBottom: '12px' }}>
            Metrik Operasional Lapangan
          </h4>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '14px' }}>
            {/* Metric 1 */}
            <div
              className="bento-card"
              style={{
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: '#EFF6FF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#2563EB',
                }}
              >
                <Camera size={18} />
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#6B7280', fontWeight: '600' }}>Validasi Kamera HP</div>
                <div style={{ fontSize: '15px', fontWeight: '800', color: '#111827' }}>
                  {totalPoints} / {totalPoints} Valid
                </div>
              </div>
            </div>

            {/* Metric 2 */}
            <div
              className="bento-card"
              style={{
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: '#FDF2F8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#DB2777',
                }}
              >
                <Radio size={18} />
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#6B7280', fontWeight: '600' }}>MQTT Broker WebSocket</div>
                <div style={{ fontSize: '15px', fontWeight: '800', color: '#111827' }}>
                  160.187.144.142
                </div>
              </div>
            </div>

            {/* Metric 3 */}
            <div
              className="bento-card"
              style={{
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: '#FEF3C7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#D97706',
                }}
              >
                <Clock size={18} />
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#6B7280', fontWeight: '600' }}>Antrean Menunggu</div>
                <div style={{ fontSize: '15px', fontWeight: '800', color: '#111827' }}>
                  {stats.menunggu || 0} Titik
                </div>
              </div>
            </div>

            {/* Metric 4 */}
            <div
              className="bento-card"
              style={{
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: '#DCFCE7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#15803D',
                }}
              >
                <CheckCircle size={18} />
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#6B7280', fontWeight: '600' }}>Selesai Ditangani</div>
                <div style={{ fontSize: '15px', fontWeight: '800', color: '#111827' }}>
                  {stats.selesai || 0} Titik
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
