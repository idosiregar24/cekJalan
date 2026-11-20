import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.heat';
import {
  Filter,
  Eye,
  CheckCircle,
  Clock,
  ExternalLink,
  Users,
  Compass,
  Layers,
  MapPin,
  X,
  AlertTriangle,
} from 'lucide-react';

export default function MapView({
  reports = [],
  gpsDevices = {},
  mapTile = 'osm',
  isHeatmapActive = false,
  onUpdateStatus,
  onViewImage,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersGroupRef = useRef(null);
  const heatmapLayerRef = useRef(null);

  const [statusFilter, setStatusFilter] = useState('semua');
  const [severityFilter, setSeverityFilter] = useState('semua');
  const [selectedReport, setSelectedReport] = useState(null);

  // 1. Inisialisasi Peta Leaflet
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [-6.2088, 106.8456],
        zoom: 13,
        zoomControl: false,
      });

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      markersGroupRef.current = L.featureGroup().addTo(map);
      mapInstanceRef.current = map;

      const timer = setTimeout(() => {
        try {
          if (mapInstanceRef.current && mapInstanceRef.current.getContainer()) {
            mapInstanceRef.current.invalidateSize();
          }
        } catch (e) {
          // ignore
        }
      }, 250);
    }

    return () => {
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.remove();
        } catch (e) {
          // ignore
        }
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // 2. Ganti Tile Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    let urlTemplate = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    let attribution = '&copy; OpenStreetMap contributors';

    if (mapTile === 'humanitarian') {
      urlTemplate = 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png';
    } else if (mapTile === 'satellite') {
      urlTemplate = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
      attribution = 'Tiles &copy; Esri';
    }

    tileLayerRef.current = L.tileLayer(urlTemplate, {
      maxZoom: 19,
      attribution: attribution,
    }).addTo(map);
  }, [mapTile]);

  // 3. Render Marker Titik Lubang & Heatmap Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersGroup = markersGroupRef.current;
    if (!map || !markersGroup) return;

    markersGroup.clearLayers();

    if (heatmapLayerRef.current) {
      map.removeLayer(heatmapLayerRef.current);
      heatmapLayerRef.current = null;
    }

    // Filter Laporan
    const filteredReports = reports.filter((r) => {
      const matchStatus = statusFilter === 'semua' || (r.status || '').toLowerCase() === statusFilter;
      const matchSeverity = severityFilter === 'semua' || (r.severity || '').toLowerCase() === severityFilter;
      return matchStatus && matchSeverity;
    });

    const heatPoints = [];

    // Render Marker Pin
    filteredReports.forEach((report) => {
      const lat = parseFloat(report.latitude);
      const lon = parseFloat(report.longitude);
      if (isNaN(lat) || isNaN(lon)) return;

      const isSevere = report.severity === 'berat';
      const weight = isSevere ? 1.0 : report.severity === 'sedang' ? 0.6 : 0.3;
      heatPoints.push([lat, lon, weight * Math.min(report.report_count || 1, 5)]);

      let pinColor = '#597D20';
      let svgIcon = `<svg width="10" height="10" viewBox="0 0 24 24" fill="#FFFFFF" stroke="none"><circle cx="12" cy="12" r="7"/></svg>`;

      if (report.severity === 'berat') {
        pinColor = '#BE123C';
        svgIcon = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
      } else if (report.severity === 'sedang') {
        pinColor = '#D97706';
        svgIcon = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
      } else if (report.status === 'selesai') {
        pinColor = '#15803D';
        svgIcon = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
      }

      const pinHtml = `
        <div style="position: relative; cursor: pointer; display: flex; flex-direction: column; align-items: center;">
          <div style="
            width: 28px;
            height: 28px;
            background-color: ${pinColor};
            border: 2px solid #FFFFFF;
            border-radius: 50%;
            box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
            display: flex;
            align-items: center;
            justify-content: center;
          ">
            ${svgIcon}
          </div>
          <div style="
            width: 0;
            height: 0;
            border-left: 5px solid transparent;
            border-right: 5px solid transparent;
            border-top: 6px solid ${pinColor};
            margin-top: -1px;
          "></div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'pothole-fullmap-marker',
        html: pinHtml,
        iconSize: [28, 34],
        iconAnchor: [14, 34],
      });

      const marker = L.marker([lat, lon], { icon: customIcon });

      marker.on('click', () => {
        setSelectedReport(report);
      });

      marker.bindTooltip(
        `<strong>${report.short_code}</strong> • ${report.severity.toUpperCase()} (${report.report_count || 1} warga)`,
        { direction: 'top', offset: [0, -32] }
      );

      markersGroup.addLayer(marker);
    });

    // Render GPS Tracker
    Object.values(gpsDevices).forEach((dev) => {
      const lat = parseFloat(dev.latitude);
      const lon = parseFloat(dev.longitude);
      if (isNaN(lat) || isNaN(lon)) return;

      const gpsHtml = `
        <div style="
          width: 20px;
          height: 20px;
          background-color: #2563EB;
          border: 2px solid #FFFFFF;
          border-radius: 50%;
          box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.25);
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          font-size: 10px;
          font-weight: 800;
        ">
          P
        </div>
      `;

      const gpsIcon = L.divIcon({
        className: 'gps-fullmap-marker',
        html: gpsHtml,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      const marker = L.marker([lat, lon], { icon: gpsIcon });
      marker.bindTooltip(`Patroli: ${dev.device_id}`, { direction: 'top' });

      const gpsQualityLabel = dev.gps_quality === 2 ? 'DGPS Fix' : dev.gps_quality === 1 ? 'GPS Fix (3D)' : 'Sinyal Rendah';
      const gpsPopupHtml = `
        <div style="font-family: system-ui, -apple-system, sans-serif; font-size: 12px; color: #1E293B; line-height: 1.5; min-width: 190px;">
          <div style="font-weight: 700; color: #2563EB; font-size: 13px; margin-bottom: 6px; display: flex; align-items: center; gap: 6px;">
            <span>🛰️</span> Unit Patroli (${dev.device_id})
          </div>
          <div style="display: grid; grid-template-columns: 75px 1fr; gap: 3px; font-size: 11px;">
            <span style="color: #64748B;">Koordinat:</span>
            <span style="font-weight: 600; font-family: monospace;">${lat.toFixed(6)}, ${lon.toFixed(6)}</span>
            <span style="color: #64748B;">Ketinggian:</span>
            <span>${dev.altitude} ${dev.altitude_unit || 'm'}</span>
            <span style="color: #64748B;">Satelit:</span>
            <span>${dev.satellites} Satelit</span>
            <span style="color: #64748B;">Kualitas:</span>
            <span style="color: #059669; font-weight: 600;">${gpsQualityLabel}</span>
            <span style="color: #64748B;">Kecepatan:</span>
            <span>${dev.speed || 0} km/h</span>
            <span style="color: #64748B;">Waktu:</span>
            <span>${new Date(dev.timestamp).toLocaleTimeString('id-ID')}</span>
          </div>
        </div>
      `;
      marker.bindPopup(gpsPopupHtml);
      markersGroup.addLayer(marker);
    });

    // Heatmap Layer jika aktif
    if (isHeatmapActive && heatPoints.length > 0 && window.L.heatLayer) {
      heatmapLayerRef.current = window.L.heatLayer(heatPoints, {
        radius: 28,
        blur: 18,
        maxZoom: 17,
        gradient: {
          0.2: '#597D20',
          0.5: '#D97706',
          0.8: '#BE123C',
        },
      }).addTo(map);
    }
  }, [reports, gpsDevices, statusFilter, severityFilter, isHeatmapActive]);

  const handleFitBounds = () => {
    const map = mapInstanceRef.current;
    const markersGroup = markersGroupRef.current;
    if (map && markersGroup && markersGroup.getLayers().length > 0) {
      map.fitBounds(markersGroup.getBounds(), { padding: [50, 50], maxZoom: 16 });
    }
  };

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {/* Map Canvas */}
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%', zIndex: 1 }} />

      {/* Floating Filter Bar */}
      <div
        className="bento-card"
        style={{
          position: 'absolute',
          top: '16px',
          left: '16px',
          zIndex: 1000,
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          flexWrap: 'wrap',
          boxShadow: '0 4px 14px rgba(0, 0, 0, 0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#6B7280', fontSize: '12px' }}>
          <Filter size={14} />
          <span style={{ fontWeight: '700' }}>Filter:</span>
        </div>

        {/* Filter Status */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            background: '#FFFFFF',
            border: '1px solid #E5E7EB',
            color: '#111827',
            borderRadius: '6px',
            padding: '5px 10px',
            fontSize: '12px',
            fontWeight: '600',
            cursor: 'pointer',
            outline: 'none',
          }}
        >
          <option value="semua">Semua Status</option>
          <option value="menunggu">Menunggu</option>
          <option value="diproses">Diproses</option>
          <option value="selesai">Selesai</option>
        </select>

        {/* Filter Keparahan */}
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          style={{
            background: '#FFFFFF',
            border: '1px solid #E5E7EB',
            color: '#111827',
            borderRadius: '6px',
            padding: '5px 10px',
            fontSize: '12px',
            fontWeight: '600',
            cursor: 'pointer',
            outline: 'none',
          }}
        >
          <option value="semua">Semua Tingkat</option>
          <option value="berat">Berat (Kritis)</option>
          <option value="sedang">Sedang</option>
          <option value="ringan">Ringan</option>
        </select>

        {/* Fit Bounds */}
        <button
          onClick={handleFitBounds}
          style={{
            padding: '5px 12px',
            fontSize: '12px',
            fontWeight: '600',
            background: '#FFFFFF',
            border: '1px solid #E5E7EB',
            borderRadius: '6px',
            color: '#374151',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
          title="Fokuskan Peta ke Seluruh Laporan"
        >
          <Compass size={13} color="#2563EB" />
          <span>Fokus Semua Titik</span>
        </button>
      </div>

      {/* Floating Detail Drawer (Saat Pin Marker Diklik) */}
      {selectedReport && (
        <div
          className="bento-card"
          style={{
            position: 'absolute',
            bottom: '24px',
            left: '20px',
            width: '380px',
            maxWidth: 'calc(100vw - 40px)',
            zIndex: 1000,
            padding: '18px',
            boxShadow: '0 10px 25px rgba(0, 0, 0, 0.12)',
          }}
        >
          {/* Header Card Detail */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '16px', fontWeight: '800', color: '#111827' }}>
                  {selectedReport.short_code}
                </span>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: '700',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    textTransform: 'uppercase',
                    backgroundColor:
                      selectedReport.status === 'selesai'
                        ? '#DCFCE7'
                        : selectedReport.status === 'diproses'
                        ? '#EFF6FF'
                        : '#FEF3C7',
                    color:
                      selectedReport.status === 'selesai'
                        ? '#15803D'
                        : selectedReport.status === 'diproses'
                        ? '#1D4ED8'
                        : '#B45309',
                  }}
                >
                  {selectedReport.status}
                </span>
              </div>
              <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '2px' }}>
                Pelapor: {selectedReport.device_id || 'Anonim'}
              </div>
            </div>

            <button
              onClick={() => setSelectedReport(null)}
              style={{
                background: 'none',
                border: 'none',
                color: '#9CA3AF',
                cursor: 'pointer',
                padding: '2px',
              }}
              title="Tutup"
            >
              <X size={16} />
            </button>
          </div>

          {/* Isi Detail */}
          <div style={{ display: 'flex', gap: '12px', marginBottom: '12px' }}>
            {selectedReport.photo_url && (
              <div
                onClick={() => onViewImage && onViewImage(selectedReport.photo_url)}
                style={{
                  width: '68px',
                  height: '68px',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  flexShrink: 0,
                  border: '1px solid #E5E7EB',
                }}
              >
                <img
                  src={selectedReport.photo_url}
                  alt="Bukti"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </div>
            )}
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '13px', fontWeight: '700', color: '#111827' }}>
                {selectedReport.address || 'Lokasi jalan publik'}
              </div>
              <p style={{ fontSize: '11.5px', color: '#6B7280', margin: '4px 0', lineHeight: 1.5 }}>
                {selectedReport.description || 'Tidak ada deskripsi tambahan.'}
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#374151', fontWeight: '600' }}>
                <Users size={12} color="#597D20" />
                <span>{selectedReport.report_count || 1} warga melaporkan titik ini</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid #F1F3F5', paddingTop: '12px' }}>
            {selectedReport.status !== 'diproses' && selectedReport.status !== 'selesai' && (
              <button
                onClick={() => onUpdateStatus && onUpdateStatus(selectedReport.id, 'diproses')}
                style={{
                  flex: 1,
                  background: '#597D20',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '7px 10px',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                Tugaskan Tim PU
              </button>
            )}

            {selectedReport.status !== 'selesai' && (
              <button
                onClick={() => onUpdateStatus && onUpdateStatus(selectedReport.id, 'selesai')}
                style={{
                  flex: 1,
                  background: '#FFFFFF',
                  color: '#15803D',
                  border: '1px solid #BBF7D0',
                  borderRadius: '6px',
                  padding: '7px 10px',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                }}
              >
                <CheckCircle size={13} />
                <span>Tandai Selesai</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
