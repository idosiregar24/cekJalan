import React, { useState } from 'react';
import {
  Search,
  Download,
  FileSpreadsheet,
  MapPin,
  ExternalLink,
  Users,
  Eye,
  Filter,
  CheckCircle,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { ExportService } from '../services/exportService';

export default function ReportsTableView({
  reports = [],
  onUpdateStatus,
  onViewImage,
  onFocusOnMap,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('semua');
  const [severityFilter, setSeverityFilter] = useState('semua');

  // Filter Data
  const filtered = reports.filter((r) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      (r.short_code && r.short_code.toLowerCase().includes(q)) ||
      (r.address && r.address.toLowerCase().includes(q)) ||
      (r.device_id && r.device_id.toLowerCase().includes(q)) ||
      (r.description && r.description.toLowerCase().includes(q));

    const matchStatus = statusFilter === 'semua' || (r.status || '').toLowerCase() === statusFilter;
    const matchSeverity = severityFilter === 'semua' || (r.severity || '').toLowerCase() === severityFilter;

    return matchSearch && matchStatus && matchSeverity;
  });

  return (
    <div className="dashboard-content-pad" style={{ padding: '24px 28px', height: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      {/* Top Controls: Search, Filters & Export */}
      <div
        className="bento-card"
        style={{
          padding: '16px 20px',
          marginBottom: '16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        {/* Search Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '280px' }}>
          <div style={{ position: 'relative', width: '100%' }}>
            <Search size={16} color="#6B7280" style={{ position: 'absolute', left: '12px', top: '11px' }} />
            <input
              type="text"
              placeholder="Cari kode (#RPT-XXXX), nama jalan, ID warga, atau deskripsi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px 9px 38px',
                background: '#F8F9FA',
                border: '1px solid #E5E7EB',
                borderRadius: '8px',
                color: '#111827',
                fontSize: '13px',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>
        </div>

        {/* Filters & Export Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #E5E7EB',
              background: '#FFFFFF',
              color: '#374151',
              fontSize: '12.5px',
              fontWeight: '600',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="semua">Semua Status</option>
            <option value="menunggu">Menunggu</option>
            <option value="diproses">Diproses</option>
            <option value="selesai">Selesai</option>
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #E5E7EB',
              background: '#FFFFFF',
              color: '#374151',
              fontSize: '12.5px',
              fontWeight: '600',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="semua">Semua Tingkat</option>
            <option value="berat">Berat</option>
            <option value="sedang">Sedang</option>
            <option value="ringan">Ringan</option>
          </select>

          {/* Export to GeoJSON */}
          <button
            onClick={() => ExportService.exportToGeoJSON(filtered)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 12px',
              background: '#FFFFFF',
              border: '1px solid #E5E7EB',
              borderRadius: '8px',
              color: '#374151',
              fontSize: '12.5px',
              fontWeight: '600',
              cursor: 'pointer',
            }}
            title="Unduh format GeoJSON standar GIS"
          >
            <Download size={14} color="#2563EB" />
            <span>Ekspor GeoJSON</span>
          </button>

          {/* Export to CSV */}
          <button
            onClick={() => ExportService.exportToCSV(filtered)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 12px',
              background: '#FFFFFF',
              border: '1px solid #E5E7EB',
              borderRadius: '8px',
              color: '#374151',
              fontSize: '12.5px',
              fontWeight: '600',
              cursor: 'pointer',
            }}
            title="Unduh format CSV Excel"
          >
            <FileSpreadsheet size={14} color="#15803D" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </div>

      {/* Table Container */}
      <div
        className="bento-card"
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 0,
          borderRadius: '12px',
          border: '1px solid #E5E7EB',
          background: '#FFFFFF',
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
          <thead>
            <tr
              style={{
                position: 'sticky',
                top: 0,
                background: '#F8F9FA',
                borderBottom: '1px solid #E5E7EB',
                color: '#4B5563',
                fontSize: '12px',
                fontWeight: '700',
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                zIndex: 2,
              }}
            >
              <th style={{ padding: '14px 18px' }}>Kode Laporan</th>
              <th style={{ padding: '14px' }}>Foto</th>
              <th style={{ padding: '14px' }}>Lokasi / Jalan</th>
              <th style={{ padding: '14px' }}>Tingkat</th>
              <th style={{ padding: '14px' }}>Dukungan Warga</th>
              <th style={{ padding: '14px' }}>Status Penanganan</th>
              <th style={{ padding: '14px' }}>Waktu Lapor</th>
              <th style={{ padding: '14px 18px', textAlign: 'center' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length > 0 ? (
              filtered.map((r) => {
                let badgeBg = '#FEF3C7';
                let badgeColor = '#B45309';
                if (r.status === 'diproses') {
                  badgeBg = '#EFF6FF';
                  badgeColor = '#1D4ED8';
                } else if (r.status === 'selesai') {
                  badgeBg = '#DCFCE7';
                  badgeColor = '#15803D';
                }

                let sevBg = '#EFF6FF';
                let sevColor = '#1D4ED8';
                if (r.severity === 'berat') {
                  sevBg = '#FFE4E6';
                  sevColor = '#BE123C';
                } else if (r.severity === 'sedang') {
                  sevBg = '#FEF3C7';
                  sevColor = '#B45309';
                } else if (r.severity === 'ringan') {
                  sevBg = '#EFF6E0';
                  sevColor = '#597D20';
                }

                return (
                  <tr
                    key={r.id}
                    style={{
                      borderBottom: '1px solid #F1F3F5',
                      transition: 'background 0.15s ease',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#F9FAFB')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    {/* Short Code */}
                    <td style={{ padding: '14px 18px', fontWeight: '800', color: '#111827' }}>
                      {r.short_code}
                    </td>

                    {/* Thumbnail Foto */}
                    <td style={{ padding: '14px' }}>
                      {r.photo_url ? (
                        <div
                          onClick={() => onViewImage && onViewImage(r.photo_url)}
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '6px',
                            overflow: 'hidden',
                            cursor: 'pointer',
                            background: '#F3F4F6',
                            border: '1px solid #E5E7EB',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          title="Klik untuk perbesar foto"
                        >
                          <img
                            src={r.photo_url}
                            alt="Bukti"
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        </div>
                      ) : (
                        <span style={{ color: '#9CA3AF', fontSize: '12px' }}>-</span>
                      )}
                    </td>

                    {/* Lokasi */}
                    <td style={{ padding: '14px', maxWidth: '280px' }}>
                      <div style={{ fontWeight: '600', color: '#111827' }}>
                        {r.address || 'Lokasi jalan publik'}
                      </div>
                      <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '2px', fontFamily: 'monospace' }}>
                        {parseFloat(r.latitude || 0).toFixed(5)}, {parseFloat(r.longitude || 0).toFixed(5)}
                      </div>
                    </td>

                    {/* Tingkat Kerusakan */}
                    <td style={{ padding: '14px' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: '11.5px',
                          fontWeight: '700',
                          textTransform: 'capitalize',
                          backgroundColor: sevBg,
                          color: sevColor,
                        }}
                      >
                        {r.severity}
                      </span>
                    </td>

                    {/* Dukungan Warga */}
                    <td style={{ padding: '14px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#111827', fontWeight: '600' }}>
                        <Users size={14} color="#6B7280" />
                        <span>{r.report_count || 1} warga</span>
                      </div>
                    </td>

                    {/* Status Dropdown */}
                    <td style={{ padding: '14px' }}>
                      <select
                        value={r.status || 'menunggu'}
                        onChange={(e) => onUpdateStatus && onUpdateStatus(r.id, e.target.value)}
                        style={{
                          background: badgeBg,
                          color: badgeColor,
                          border: 'none',
                          borderRadius: '6px',
                          padding: '4px 8px',
                          fontSize: '11.5px',
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          cursor: 'pointer',
                          outline: 'none',
                        }}
                      >
                        <option value="menunggu">MENUNGGU</option>
                        <option value="diproses">DIPROSES (TIM PU)</option>
                        <option value="selesai">SELESAI</option>
                      </select>
                    </td>

                    {/* Waktu Lapor */}
                    <td style={{ padding: '14px', fontSize: '12px', color: '#6B7280' }}>
                      {new Date(r.timestamp).toLocaleDateString('id-ID', {
                        day: '2-digit',
                        month: '2-digit',
                        year: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>

                    {/* Aksi */}
                    <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                      <button
                        onClick={() => onFocusOnMap && onFocusOnMap(r)}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: '#2563EB',
                          padding: '4px',
                          borderRadius: '4px',
                        }}
                        title="Tampilkan di Peta"
                      >
                        <ExternalLink size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan="8" style={{ textAlign: 'center', padding: '40px', color: '#6B7280' }}>
                  Tidak ada laporan yang sesuai dengan filter pencarian.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
