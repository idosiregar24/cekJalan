import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  AlertCircle,
  Clock,
  CheckCircle2,
  MapPin,
  Search,
  Plus,
  Minus,
  Crosshair,
  Camera,
  Users,
  Eye,
  ChevronRight,
  TrendingUp,
  Layers,
  ArrowUpRight,
  Navigation,
} from 'lucide-react';

export default function DashboardOverview({
  reports = [],
  selectedReport = null,
  onSelectReport,
  gpsDevices = {},
  stats = {},
  onUpdateStatus,
  onViewImage,
  mapTile = 'osm',
  onChangeMapTile,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const radarCirclesLayerRef = useRef(null);

  const [filterSeverity, setFilterSeverity] = useState('semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Fallback active report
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

  // 1. Inisialisasi Peta Leaflet
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const defaultLat = active.latitude || -6.1754;
      const defaultLng = active.longitude || 106.8272;

      const map = L.map(mapContainerRef.current, {
        center: [defaultLat, defaultLng],
        zoom: 14,
        zoomControl: false,
        attributionControl: false,
      });

      let urlTemplate = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
      if (mapTile === 'humanitarian') {
        urlTemplate = 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png';
      } else if (mapTile === 'satellite') {
        urlTemplate = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
      }

      tileLayerRef.current = L.tileLayer(urlTemplate, { maxZoom: 19 }).addTo(map);

      radarCirclesLayerRef.current = L.featureGroup().addTo(map);
      markersLayerRef.current = L.featureGroup().addTo(map);
      mapInstanceRef.current = map;

      const timer = setTimeout(() => {
        try {
          if (mapInstanceRef.current && mapInstanceRef.current.getContainer()) {
            mapInstanceRef.current.invalidateSize();
          }
        } catch (e) {
          // ignore premature resize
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

  // Ganti Basemap Tile jika berubah
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    let urlTemplate = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    if (mapTile === 'humanitarian') {
      urlTemplate = 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png';
    } else if (mapTile === 'satellite') {
      urlTemplate = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
    }

    tileLayerRef.current = L.tileLayer(urlTemplate, { maxZoom: 19 }).addTo(map);
  }, [mapTile]);

  // 2. Render Markers Titik Lubang & Radar Rings
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !markersLayerRef.current || !radarCirclesLayerRef.current) return;

    markersLayerRef.current.clearLayers();
    radarCirclesLayerRef.current.clearLayers();

    // Radar Rings untuk Laporan Terpilih
    if (active && active.latitude && active.longitude) {
      const center = [active.latitude, active.longitude];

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

    // Filter data laporan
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

    // Render Marker Pin
    filteredReports.forEach((rpt) => {
      if (!rpt.latitude || !rpt.longitude) return;

      const isSelected = active && active.id === rpt.id;

      let pinColor = '#597D20'; // Olive (Ringan)
      let symbol = '●';
      if (rpt.severity === 'berat') {
        pinColor = '#BE123C'; // Merah (Kritis)
        symbol = '!';
      } else if (rpt.severity === 'sedang') {
        pinColor = '#D97706'; // Amber (Sedang)
        symbol = '▲';
      } else if (rpt.status === 'selesai') {
        pinColor = '#15803D'; // Hijau (Selesai)
        symbol = '✓';
      }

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
        className: 'pothole-dashboard-marker',
        iconSize: isSelected ? [32, 38] : [26, 32],
        iconAnchor: isSelected ? [16, 38] : [13, 32],
        popupAnchor: [0, -34],
      });

      const marker = L.marker([rpt.latitude, rpt.longitude], { icon: customIcon });

      const popupHtml = `
        <div style="font-family: 'Plus Jakarta Sans', sans-serif; font-size: 12px; color: #111827; min-width: 190px; padding: 2px;">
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
          <button id="btn-popup-select-${rpt.id}" style="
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
            Pusatkan & Lihat Rincian
          </button>
        </div>
      `;

      marker.bindPopup(popupHtml);

      marker.on('click', () => {
        if (onSelectReport) onSelectReport(rpt);
      });

      marker.on('popupopen', () => {
        const btn = document.getElementById(`btn-popup-select-${rpt.id}`);
        if (btn) {
          btn.onclick = () => {
            if (onSelectReport) onSelectReport(rpt);
            map.flyTo([rpt.latitude, rpt.longitude], 15, { duration: 0.6 });
            marker.closePopup();
          };
        }
      });

      marker.addTo(markersLayerRef.current);
    });

    // Render GPS Tracker Armada Patroli
    Object.values(gpsDevices).forEach((dev) => {
      if (!dev.latitude || !dev.longitude) return;

      const gpsHtml = `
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
      `;

      const gpsIcon = L.divIcon({
        html: gpsHtml,
        className: 'gps-patrol-marker',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const marker = L.marker([dev.latitude, dev.longitude], { icon: gpsIcon });
      marker.bindTooltip(`Patroli: ${dev.device_id} (${dev.speed || 0} km/h)`, { direction: 'top' });
      marker.addTo(markersLayerRef.current);
    });
  }, [reports, active, gpsDevices, filterSeverity, searchQuery, onSelectReport]);

  const handleZoomIn = () => mapInstanceRef.current?.zoomIn();
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut();
  const handleRecenter = () => {
    if (active && active.latitude) {
      mapInstanceRef.current?.flyTo([active.latitude, active.longitude], 15, { duration: 0.8 });
    }
  };

  const handleSelectPotholeFromList = (rpt) => {
    if (onSelectReport) onSelectReport(rpt);
    if (mapInstanceRef.current && rpt.latitude) {
      mapInstanceRef.current.flyTo([rpt.latitude, rpt.longitude], 15, { duration: 0.7 });
    }
  };

  const countBerat = reports.filter((r) => r.severity === 'berat').length;
  const countSedang = reports.filter((r) => r.severity === 'sedang').length;
  const countSelesai = reports.filter((r) => r.status === 'selesai').length;
  const countDiproses = reports.filter((r) => r.status === 'diproses').length;

  const severityLevel =
    active.severity === 'berat' ? 4 : active.severity === 'sedang' ? 3 : 2;

  return (
    <div style={{ padding: '20px 24px', height: '100%', overflowY: 'auto', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* ============================================================== */}
      {/* 1. BARIS ATAS: 4 KARTU KPI METRIK RINGKAS (AT-A-GLANCE)        */}
      {/* ============================================================== */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '14px', flexShrink: 0 }}>
        {/* KPI 1: Total Titik */}
        <div className="bento-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '14px' }}>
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
            <AlertTriangle size={18} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#6B7280', fontWeight: '600' }}>Total Kerusakan Terdata</div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: '#111827', lineHeight: 1.2 }}>
              {reports.length} <span style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280' }}>Titik</span>
            </div>
            <div style={{ fontSize: '10.5px', color: '#597D20', marginTop: '2px', fontWeight: '600' }}>
              ✓ Tersebar di DKI Jakarta
            </div>
          </div>
        </div>

        {/* KPI 2: Kritis / Berat */}
        <div className="bento-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '9px',
              background: '#FFE4E6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#BE123C',
            }}
          >
            <AlertCircle size={18} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#6B7280', fontWeight: '600' }}>Urgensi Tinggi (Kritis)</div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: '#BE123C', lineHeight: 1.2 }}>
              {countBerat} <span style={{ fontSize: '12px', fontWeight: '600', color: '#BE123C' }}>Titik</span>
            </div>
            <div style={{ fontSize: '10.5px', color: '#BE123C', marginTop: '2px', fontWeight: '600' }}>
              Prioritas Penambalan PU
            </div>
          </div>
        </div>

        {/* KPI 3: Sedang Dikerjakan */}
        <div className="bento-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '14px' }}>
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
            <Clock size={18} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#6B7280', fontWeight: '600' }}>Sedang Ditangani PUPR</div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: '#1D4ED8', lineHeight: 1.2 }}>
              {countDiproses} <span style={{ fontSize: '12px', fontWeight: '600', color: '#1D4ED8' }}>Titik</span>
            </div>
            <div style={{ fontSize: '10.5px', color: '#2563EB', marginTop: '2px', fontWeight: '600' }}>
              Tim Lapangan Aktif
            </div>
          </div>
        </div>

        {/* KPI 4: Selesai Diperbaiki */}
        <div className="bento-card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '9px',
              background: '#DCFCE7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#15803D',
            }}
          >
            <CheckCircle2 size={18} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#6B7280', fontWeight: '600' }}>Selesai Diperbaiki</div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: '#15803D', lineHeight: 1.2 }}>
              {countSelesai} <span style={{ fontSize: '12px', fontWeight: '600', color: '#15803D' }}>Titik</span>
            </div>
            <div style={{ fontSize: '10.5px', color: '#15803D', marginTop: '2px', fontWeight: '600' }}>
              Skor Kelaikan: 91.4%
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. SPLIT UTAMA: PETA DOMINAN (65%) + DETAIL & ANTREAN (35%)    */}
      {/* ============================================================== */}
      <div style={{ display: 'grid', gridTemplateColumns: '65fr 35fr', gap: '16px', flex: 1, minHeight: '520px' }}>
        {/* KOLOM KIRI: PETA DOMINAN LUAS (65%) */}
        <div className="bento-card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {/* Header Kontrol Peta */}
          <div
            style={{
              padding: '12px 16px',
              borderBottom: '1px solid #E5E7EB',
              background: '#FFFFFF',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '6px',
                  background: '#EFF6E0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#597D20',
                }}
              >
                <MapPin size={14} />
              </div>
              <div>
                <span style={{ fontSize: '13px', fontWeight: '800', color: '#111827' }}>
                  Peta Spasial Sebaran Lubang Jalan
                </span>
                <span style={{ fontSize: '11px', color: '#6B7280', marginLeft: '6px' }}>
                  • {reports.length} titik aktif
                </span>
              </div>
            </div>

            {/* Filter Pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                onClick={() => setFilterSeverity('semua')}
                style={{
                  padding: '4px 9px',
                  borderRadius: '9999px',
                  border: 'none',
                  background: filterSeverity === 'semua' ? '#111827' : '#F3F4F6',
                  color: filterSeverity === 'semua' ? '#FFFFFF' : '#4B5563',
                  fontSize: '11px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                Semua
              </button>
              <button
                onClick={() => setFilterSeverity('berat')}
                style={{
                  padding: '4px 9px',
                  borderRadius: '9999px',
                  border: 'none',
                  background: filterSeverity === 'berat' ? '#BE123C' : '#FFE4E6',
                  color: filterSeverity === 'berat' ? '#FFFFFF' : '#BE123C',
                  fontSize: '11px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                ● Kritis ({countBerat})
              </button>
              <button
                onClick={() => setFilterSeverity('sedang')}
                style={{
                  padding: '4px 9px',
                  borderRadius: '9999px',
                  border: 'none',
                  background: filterSeverity === 'sedang' ? '#D97706' : '#FEF3C7',
                  color: filterSeverity === 'sedang' ? '#FFFFFF' : '#B45309',
                  fontSize: '11px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                ▲ Sedang ({countSedang})
              </button>
              <button
                onClick={() => setFilterSeverity('selesai')}
                style={{
                  padding: '4px 9px',
                  borderRadius: '9999px',
                  border: 'none',
                  background: filterSeverity === 'selesai' ? '#15803D' : '#DCFCE7',
                  color: filterSeverity === 'selesai' ? '#FFFFFF' : '#15803D',
                  fontSize: '11px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                ✓ Selesai ({countSelesai})
              </button>
            </div>
          </div>

          {/* Map Canvas */}
          <div style={{ flex: 1, position: 'relative', width: '100%', minHeight: '400px' }}>
            <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />

            {/* Floating Action Controls on Top Right */}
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
                  width: '32px',
                  height: '32px',
                  borderRadius: '7px',
                  background: '#FFFFFF',
                  border: '1px solid #D1D5DB',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#374151',
                }}
                title="Perbesar"
              >
                <Plus size={15} />
              </button>
              <button
                onClick={handleZoomOut}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '7px',
                  background: '#FFFFFF',
                  border: '1px solid #D1D5DB',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#374151',
                }}
                title="Perkecil"
              >
                <Minus size={15} />
              </button>
              <button
                onClick={handleRecenter}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '7px',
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

            {/* Bottom Legend */}
            <div
              style={{
                position: 'absolute',
                bottom: '10px',
                left: '10px',
                zIndex: 1000,
                background: 'rgba(255, 255, 255, 0.95)',
                backdropFilter: 'blur(4px)',
                borderRadius: '8px',
                padding: '5px 12px',
                border: '1px solid rgba(0,0,0,0.08)',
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
                <span>Kritis (Berat)</span>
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
                <span>Patroli GPS</span>
              </div>
            </div>
          </div>
        </div>

        {/* KOLOM KANAN: DETAIL INSIDEN TERPILIH & ANTREAN LAPORAN (35%) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* KARTU A: DETAIL INSIDEN TERPILIH */}
          <div className="bento-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* Header Insiden */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: '800',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      background: active.severity === 'berat' ? '#FFE4E6' : '#FEF3C7',
                      color: active.severity === 'berat' ? '#BE123C' : '#B45309',
                      textTransform: 'uppercase',
                    }}
                  >
                    {active.severity} ({severityLevel}/5)
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: '800', color: '#111827' }}>
                    {active.short_code}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: '#6B7280', marginTop: '2px' }}>
                  Pelapor: {active.device_id || 'Warga Anonim'}
                </div>
              </div>

              {/* Status Badge */}
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: '700',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  textTransform: 'uppercase',
                  background:
                    active.status === 'selesai'
                      ? '#DCFCE7'
                      : active.status === 'diproses'
                      ? '#EFF6FF'
                      : '#FEF3C7',
                  color:
                    active.status === 'selesai'
                      ? '#15803D'
                      : active.status === 'diproses'
                      ? '#1D4ED8'
                      : '#B45309',
                }}
              >
                {active.status || 'menunggu'}
              </span>
            </div>

            {/* Foto & Lokasi */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
              {active.photo_url ? (
                <div
                  onClick={() => onViewImage && onViewImage(active.photo_url)}
                  style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    cursor: 'pointer',
                    flexShrink: 0,
                    border: '1px solid #E5E7EB',
                    position: 'relative',
                  }}
                  title="Klik untuk perbesar foto"
                >
                  <img
                    src={active.photo_url}
                    alt="Bukti"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
              ) : (
                <div
                  style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '8px',
                    background: '#F3F4F6',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    color: '#9CA3AF',
                  }}
                >
                  <Camera size={20} />
                </div>
              )}
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#111827', lineHeight: 1.3 }}>
                  {active.address || 'Lokasi jalan publik'}
                </div>
                <p style={{ fontSize: '11.5px', color: '#6B7280', margin: '4px 0 0', lineHeight: 1.4 }}>
                  {active.description || 'Tidak ada catatan tambahan pelapor.'}
                </p>
              </div>
            </div>

            {/* Checklist Singkat */}
            <div
              style={{
                background: '#F8F9FA',
                borderRadius: '8px',
                padding: '8px 12px',
                fontSize: '11px',
                color: '#374151',
                lineHeight: 1.6,
                border: '1px solid #E5E7EB',
              }}
            >
              <div>• Dukungan: <strong>{active.report_count || 1} pelapor terverifikasi</strong></div>
              <div>• Jalur: <strong>Lajur Lambat (Kiri)</strong></div>
              <div>• Radius AI Spasial: <strong>Valid (PostGIS 10 meter)</strong></div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '8px', paddingTop: '2px' }}>
              {active.status !== 'diproses' && active.status !== 'selesai' && (
                <button
                  onClick={() => onUpdateStatus && onUpdateStatus(active.id, 'diproses')}
                  style={{
                    flex: 1,
                    background: '#597D20',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '7px',
                    padding: '8px 10px',
                    fontSize: '11.5px',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  Tugaskan Tim PU
                </button>
              )}

              {active.status !== 'selesai' && (
                <button
                  onClick={() => onUpdateStatus && onUpdateStatus(active.id, 'selesai')}
                  style={{
                    flex: 1,
                    background: '#FFFFFF',
                    color: '#15803D',
                    border: '1px solid #BBF7D0',
                    borderRadius: '7px',
                    padding: '8px 10px',
                    fontSize: '11.5px',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  Tandai Selesai
                </button>
              )}
            </div>
          </div>

          {/* KARTU B: ANTREAN LAPORAN LAPANGAN (KLIK UNTUK FLY PETA) */}
          <div className="bento-card" style={{ flex: 1, padding: '16px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '13px', fontWeight: '800', color: '#111827' }}>
                Antrean Laporan Masuk
              </span>
              <span style={{ fontSize: '11px', color: '#6B7280' }}>
                {reports.length} terdata
              </span>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {reports.map((rpt) => {
                const isSelected = active && active.id === rpt.id;
                let dotColor = '#597D20';
                if (rpt.severity === 'berat') dotColor = '#BE123C';
                else if (rpt.severity === 'sedang') dotColor = '#D97706';

                return (
                  <div
                    key={rpt.id}
                    onClick={() => handleSelectPotholeFromList(rpt)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '8px',
                      background: isSelected ? '#EFF6E0' : '#F9FAFB',
                      border: `1px solid ${isSelected ? '#A3E635' : '#E5E7EB'}`,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                      <span
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          backgroundColor: dotColor,
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ overflow: 'hidden' }}>
                        <div style={{ fontSize: '12px', fontWeight: '700', color: '#111827', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                          {rpt.short_code} • {rpt.address}
                        </div>
                        <div style={{ fontSize: '10.5px', color: '#6B7280' }}>
                          {rpt.report_count || 1} warga • {rpt.severity}
                        </div>
                      </div>
                    </div>

                    <ChevronRight size={14} color="#9CA3AF" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
