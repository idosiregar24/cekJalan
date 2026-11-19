import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  MapPin,
  Search,
  Plus,
  Minus,
  Crosshair,
  Layers,
  AlertTriangle,
  CheckCircle,
  Eye,
  Filter,
} from 'lucide-react';

export default function CenterMapColumn({
  reports = [],
  selectedReport = null,
  onSelectReport,
  gpsDevices = {},
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const radarCirclesLayerRef = useRef(null);

  const [filterSeverity, setFilterSeverity] = useState('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  // 1. Inisialisasi Peta Leaflet
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const defaultLat = selectedReport?.latitude || -6.1754;
      const defaultLng = selectedReport?.longitude || 106.8272;

      const map = L.map(mapContainerRef.current, {
        center: [defaultLat, defaultLng],
        zoom: 14,
        zoomControl: false,
        attributionControl: false,
      });

      // Basemap OpenStreetMap Standar Bersih (Tanpa Watermark)
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(map);

      radarCirclesLayerRef.current = L.featureGroup().addTo(map);
      markersLayerRef.current = L.featureGroup().addTo(map);
      mapInstanceRef.current = map;

      // Invalidate size agar tile tidak pernah terpotong saat resize layout
      setTimeout(() => {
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

  // Invalidate size jika ukuran container berubah
  useEffect(() => {
    try {
      if (mapInstanceRef.current && mapInstanceRef.current.getContainer()) {
        mapInstanceRef.current.invalidateSize();
      }
    } catch (e) {
      // ignore
    }
  }, [reports, selectedReport]);

  // 2. Render Markers Titik Lubang & Radar Rings
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !markersLayerRef.current || !radarCirclesLayerRef.current) return;

    markersLayerRef.current.clearLayers();
    radarCirclesLayerRef.current.clearLayers();

    // Lingkaran Radar Konsentris di sekeliling titik yang sedang dipilih
    if (selectedReport && selectedReport.latitude && selectedReport.longitude) {
      const center = [selectedReport.latitude, selectedReport.longitude];

      // Inner sage radar ring
      L.circle(center, {
        radius: 80,
        color: '#597D20',
        weight: 1.5,
        fillColor: '#597D20',
        fillOpacity: 0.18,
      }).addTo(radarCirclesLayerRef.current);

      // Outer dashed sage radar ring
      L.circle(center, {
        radius: 170,
        color: '#597D20',
        weight: 1.2,
        dashArray: '5, 5',
        fillColor: '#597D20',
        fillOpacity: 0.08,
      }).addTo(radarCirclesLayerRef.current);
    }

    // Filter data laporan sesuai pilihan tombol
    const filteredReports = reports.filter((r) => {
      if (filterSeverity !== 'semua' && r.severity !== filterSeverity) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchCode = r.short_code && r.short_code.toLowerCase().includes(q);
        const matchAddr = r.address && r.address.toLowerCase().includes(q);
        if (!matchCode && !matchAddr) return false;
      }
      return true;
    });

    // Render Marker Pin untuk Setiap Titik Lubang
    filteredReports.forEach((rpt) => {
      if (!rpt.latitude || !rpt.longitude) return;

      const isSelected = selectedReport && selectedReport.id === rpt.id;

      // Warna dan Label Marker
      let pinColor = '#597D20'; // Olive (Ringan)
      let svgIcon = `<svg width="10" height="10" viewBox="0 0 24 24" fill="#FFFFFF" stroke="none"><circle cx="12" cy="12" r="7"/></svg>`;
      let labelTingkat = 'Ringan';

      if (rpt.severity === 'berat') {
        pinColor = '#BE123C'; // Merah Terakota (Berat/Kritis)
        svgIcon = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
        labelTingkat = 'Kritis (Berat)';
      } else if (rpt.severity === 'sedang') {
        pinColor = '#D97706'; // Amber (Sedang)
        svgIcon = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
        labelTingkat = 'Sedang';
      } else if (rpt.status === 'selesai') {
        pinColor = '#15803D'; // Hijau Sage (Selesai)
        svgIcon = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
        labelTingkat = 'Selesai';
      }

      // Marker HTML yang Jelas dan Mudah Dilihat
      const pinHtml = `
        <div style="position: relative; cursor: pointer; display: flex; flex-direction: column; align-items: center;">
          <div style="
            width: ${isSelected ? '32px' : '26px'};
            height: ${isSelected ? '32px' : '26px'};
            background-color: ${pinColor};
            color: #FFFFFF;
            border: 2.5px solid #FFFFFF;
            border-radius: 50%;
            box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: ${isSelected ? '14px' : '11px'};
            font-weight: 900;
            transition: transform 0.2s ease;
            ${isSelected ? 'transform: scale(1.15);' : ''}
          ">
            ${symbol}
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
        html: pinHtml,
        className: 'pothole-map-marker',
        iconSize: isSelected ? [32, 38] : [26, 32],
        iconAnchor: isSelected ? [16, 38] : [13, 32],
        popupAnchor: [0, -34],
      });

      const marker = L.marker([rpt.latitude, rpt.longitude], { icon: customIcon });

      // Popup Informatif saat marker diklik
      const popupHtml = `
        <div style="font-family: 'Plus Jakarta Sans', sans-serif; font-size: 12px; color: #111827; min-width: 180px; padding: 2px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; border-bottom: 1px solid #E5E7EB; padding-bottom: 4px;">
            <strong style="font-size: 13px; color: #111827;">${rpt.short_code}</strong>
            <span style="font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; background: ${
              rpt.severity === 'berat' ? '#FFE4E6' : rpt.severity === 'sedang' ? '#FEF3C7' : '#EFF6E0'
            }; color: ${
              rpt.severity === 'berat' ? '#BE123C' : rpt.severity === 'sedang' ? '#B45309' : '#597D20'
            }; text-transform: uppercase;">
              ${rpt.severity}
            </span>
          </div>
          <div style="font-weight: 600; color: #374151; margin-bottom: 4px;">${rpt.address || 'Jalan Publik'}</div>
          <div style="font-size: 11px; color: #6B7280; margin-bottom: 8px;">
            Dukungan: <strong>${rpt.report_count || 1} warga</strong> • Status: <strong>${rpt.status || 'menunggu'}</strong>
          </div>
          <button id="btn-select-${rpt.id}" style="
            width: 100%;
            background: #597D20;
            color: #FFFFFF;
            border: none;
            border-radius: 6px;
            padding: 5px 8px;
            font-size: 11px;
            font-weight: 700;
            cursor: pointer;
          ">
            Pilih Titik Ini
          </button>
        </div>
      `;

      marker.bindPopup(popupHtml);

      marker.on('click', () => {
        if (onSelectReport) onSelectReport(rpt);
      });

      marker.on('popupopen', () => {
        const btn = document.getElementById(`btn-select-${rpt.id}`);
        if (btn) {
          btn.onclick = () => {
            if (onSelectReport) onSelectReport(rpt);
            marker.closePopup();
          };
        }
      });

      marker.addTo(markersLayerRef.current);
    });

    // Render GPS Tracker Armada Patroli (bs708)
    Object.values(gpsDevices).forEach((dev) => {
      if (!dev.latitude || !dev.longitude) return;

      const gpsHtml = `
        <div style="position: relative; display: flex; align-items: center; justify-content: center;">
          <div style="
            width: 18px;
            height: 18px;
            background-color: #2563EB;
            border: 2px solid #FFFFFF;
            border-radius: 50%;
            box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.25);
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-size: 9px;
            font-weight: 800;
          ">
            P
          </div>
        </div>
      `;

      const gpsIcon = L.divIcon({
        html: gpsHtml,
        className: 'gps-patrol-marker',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
        popupAnchor: [0, -10],
      });

      const marker = L.marker([dev.latitude, dev.longitude], { icon: gpsIcon });
      marker.bindPopup(`
        <div style="font-family: sans-serif; font-size: 12px;">
          <strong>Armada Patroli: ${dev.device_id}</strong><br/>
          Kecepatan: ${dev.speed || 0} km/h<br/>
          Satelit: ${dev.satellites || 0} • Sinyal: Kuat
        </div>
      `);
      marker.addTo(markersLayerRef.current);
    });
  }, [reports, selectedReport, gpsDevices, filterSeverity, searchQuery, onSelectReport]);

  const handleZoomIn = () => mapInstanceRef.current?.zoomIn();
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut();
  const handleRecenter = () => {
    if (selectedReport && selectedReport.latitude) {
      mapInstanceRef.current?.flyTo([selectedReport.latitude, selectedReport.longitude], 15, { duration: 0.8 });
    } else if (reports.length > 0 && reports[0].latitude) {
      mapInstanceRef.current?.flyTo([reports[0].latitude, reports[0].longitude], 14, { duration: 0.8 });
    }
  };

  const countBerat = reports.filter((r) => r.severity === 'berat').length;
  const countSedang = reports.filter((r) => r.severity === 'sedang').length;
  const countSelesai = reports.filter((r) => r.status === 'selesai').length;

  return (
    <div className="center-map-column" style={{ width: '480px', minWidth: '420px' }}>
      {/* Top Location & Filter Bar */}
      <div className="map-top-bar" style={{ padding: '14px 16px 10px' }}>
        {/* Location Info Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                background: '#EFF6E0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#597D20',
              }}
            >
              <MapPin size={15} />
            </div>
            <div>
              <div style={{ fontSize: '13.5px', fontWeight: '800', color: '#111827' }}>
                Zona DKI Jakarta (Koridor Utama)
              </div>
              <div style={{ fontSize: '11px', color: '#6B7280' }}>
                {reports.length} Titik Kerusakan Aktif Terpetakan
              </div>
            </div>
          </div>

          <button
            onClick={() => setShowSearch(!showSearch)}
            style={{
              padding: '4px 8px',
              borderRadius: '6px',
              border: '1px solid #E5E7EB',
              background: '#FFFFFF',
              color: '#374151',
              fontSize: '11.5px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Search size={12} />
            <span>Cari</span>
          </button>
        </div>

        {/* Quick Filter Buttons on Top of Map */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button
            onClick={() => setFilterSeverity('semua')}
            style={{
              padding: '4px 10px',
              borderRadius: '9999px',
              border: 'none',
              background: filterSeverity === 'semua' ? '#111827' : '#F3F4F6',
              color: filterSeverity === 'semua' ? '#FFFFFF' : '#4B5563',
              fontSize: '11px',
              fontWeight: '700',
              cursor: 'pointer',
            }}
          >
            Semua ({reports.length})
          </button>
          <button
            onClick={() => setFilterSeverity('berat')}
            style={{
              padding: '4px 10px',
              borderRadius: '9999px',
              border: 'none',
              background: filterSeverity === 'berat' ? '#BE123C' : '#FFE4E6',
              color: filterSeverity === 'berat' ? '#FFFFFF' : '#BE123C',
              fontSize: '11px',
              fontWeight: '700',
              cursor: 'pointer',
            }}
          >
            Kritis ({countBerat})
          </button>
          <button
            onClick={() => setFilterSeverity('sedang')}
            style={{
              padding: '4px 10px',
              borderRadius: '9999px',
              border: 'none',
              background: filterSeverity === 'sedang' ? '#D97706' : '#FEF3C7',
              color: filterSeverity === 'sedang' ? '#FFFFFF' : '#B45309',
              fontSize: '11px',
              fontWeight: '700',
              cursor: 'pointer',
            }}
          >
            Sedang ({countSedang})
          </button>
          <button
            onClick={() => setFilterSeverity('selesai')}
            style={{
              padding: '4px 10px',
              borderRadius: '9999px',
              border: 'none',
              background: filterSeverity === 'selesai' ? '#15803D' : '#DCFCE7',
              color: filterSeverity === 'selesai' ? '#FFFFFF' : '#15803D',
              fontSize: '11px',
              fontWeight: '700',
              cursor: 'pointer',
            }}
          >
            Selesai ({countSelesai})
          </button>
        </div>

        {/* Search Bar (Collapsible) */}
        {showSearch && (
          <div style={{ marginTop: '8px' }}>
            <input
              type="text"
              placeholder="Cari kode (#RPT-XXXX) atau jalan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 10px',
                borderRadius: '6px',
                border: '1px solid #D1D5DB',
                fontSize: '12px',
                color: '#111827',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>
        )}
      </div>

      {/* Map Canvas Wrapper */}
      <div className="map-canvas-wrapper" style={{ flex: 1, position: 'relative' }}>
        <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />

        {/* Floating Map Controls (Top Right) */}
        <div
          style={{
            position: 'absolute',
            top: '12px',
            right: '12px',
            zIndex: 1000,
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <button
            onClick={handleZoomIn}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '6px',
              background: '#FFFFFF',
              border: '1px solid #D1D5DB',
              boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#374151',
            }}
            title="Perbesar Peta"
          >
            <Plus size={15} />
          </button>
          <button
            onClick={handleZoomOut}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '6px',
              background: '#FFFFFF',
              border: '1px solid #D1D5DB',
              boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#374151',
            }}
            title="Perkecil Peta"
          >
            <Minus size={15} />
          </button>
          <button
            onClick={handleRecenter}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '6px',
              background: '#FFFFFF',
              border: '1px solid #D1D5DB',
              boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#374151',
            }}
            title="Pusatkan ke Titik Terpilih"
          >
            <Crosshair size={15} />
          </button>
        </div>

        {/* Map Legend (Bottom Left) */}
        <div
          style={{
            position: 'absolute',
            bottom: '10px',
            left: '10px',
            zIndex: 1000,
            background: 'rgba(255, 255, 255, 0.95)',
            backdropFilter: 'blur(4px)',
            borderRadius: '8px',
            padding: '6px 12px',
            border: '1px solid rgba(0, 0, 0, 0.08)',
            boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontSize: '11px',
            fontWeight: '600',
            color: '#374151',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#BE123C' }} />
            <span>Kritis</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#D97706' }} />
            <span>Sedang</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#597D20' }} />
            <span>Ringan</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#2563EB' }} />
            <span>Patroli</span>
          </div>
        </div>
      </div>
    </div>
  );
}
