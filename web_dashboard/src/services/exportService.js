/**
 * Layanan Ekspor Data Laporan (GeoJSON & CSV)
 */

export const ExportService = {
  /**
   * Ekspor ke format RFC 7946 GeoJSON FeatureCollection
   */
  exportToGeoJSON(reports) {
    const features = reports.map((r) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [parseFloat(r.longitude), parseFloat(r.latitude)],
      },
      properties: {
        id: r.id,
        short_code: r.short_code,
        severity: r.severity,
        status: r.status,
        report_count: r.report_count,
        address: r.address,
        description: r.description,
        device_id: r.device_id,
        photo_url: r.photo_url,
        timestamp: r.timestamp || r.created_at,
      },
    }));

    const geoJson = {
      type: 'FeatureCollection',
      name: 'CekJalan_Laporan_Jalan_Rusak',
      crs: {
        type: 'name',
        properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' },
      },
      features,
    };

    const blob = new Blob([JSON.stringify(geoJson, null, 2)], {
      type: 'application/geo+json',
    });
    this._downloadFile(blob, `cekjalan-reports-${Date.now()}.geojson`);
  },

  /**
   * Ekspor ke format CSV Spreadsheet
   */
  exportToCSV(reports) {
    const headers = [
      'Kode Laporan',
      'Tingkat Kerusakan',
      'Status',
      'Jumlah Pelapor',
      'Nama Jalan/Alamat',
      'Latitude',
      'Longitude',
      'Deskripsi',
      'ID Perangkat',
      'URL Foto',
      'Waktu Lapor',
    ];

    const rows = reports.map((r) => [
      `"${r.short_code || ''}"`,
      `"${r.severity || ''}"`,
      `"${r.status || ''}"`,
      r.report_count || 1,
      `"${(r.address || '').replace(/"/g, '""')}"`,
      r.latitude,
      r.longitude,
      `"${(r.description || '').replace(/"/g, '""')}"`,
      `"${r.device_id || ''}"`,
      `"${r.photo_url || ''}"`,
      `"${r.timestamp || r.created_at || ''}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    this._downloadFile(blob, `cekjalan-reports-${Date.now()}.csv`);
  },

  _downloadFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
};
