import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Camera, Check, CheckCircle2, ChevronRight, CircleAlert, Crosshair,
  LoaderCircle, MapPin, RotateCcw, Search, ShieldCheck, Sparkles,
  TriangleAlert, Upload, Clock3, Wrench,
} from 'lucide-react';
import { ConfigService } from '../services/configService';
import './public-report.css';

const severities = [
  { id: 'ringan', title: 'Ringan', desc: 'Retak atau lubang kecil', color: 'green' },
  { id: 'sedang', title: 'Sedang', desc: 'Kerusakan mulai mengganggu', color: 'amber' },
  { id: 'berat', title: 'Berat', desc: 'Dalam, lebar, atau berbahaya', color: 'red' },
];

function uuid() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getDeviceId() {
  const key = 'cekjalan_anon_device_id';
  let value = localStorage.getItem(key);
  if (!value) {
    value = uuid();
    localStorage.setItem(key, value);
  }
  return value;
}

function shortCode() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  return `#RPT-${Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')}`;
}

export default function PublicReportPage() {
  const apiBase = ConfigService.load().apiBaseUrl.replace(/\/+$/, '');
  const inputRef = useRef(null);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [location, setLocation] = useState(null);
  const [locationState, setLocationState] = useState('loading');
  const [locationMessage, setLocationMessage] = useState('Meminta akses lokasi perangkat…');
  const [severity, setSeverity] = useState('sedang');
  const [description, setDescription] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [analysisState, setAnalysisState] = useState('idle');
  const [overridden, setOverridden] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [trackingCode, setTrackingCode] = useState('');
  const [trackingReport, setTrackingReport] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');

  const lookupReport = async (rawCode) => {
    const code = String(rawCode || '').trim().replace(/\s+/g, '').toUpperCase();
    if (!code) {
      setTrackingError('Masukkan kode laporan untuk mencari status.');
      setTrackingReport(null);
      return;
    }
    setTrackingLoading(true);
    setTrackingError('');
    setTrackingReport(null);
    try {
      const response = await fetch(`${apiBase}/api/reports/${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(10000) });
      const data = await response.json();
      if (!response.ok || data.success !== true || !data.data) {
        throw new Error(data.message || 'Laporan tidak ditemukan. Periksa kembali kode laporan.');
      }
      setTrackingReport(data.data);
    } catch (e) {
      setTrackingError(e.message || 'Gagal mengambil status laporan. Periksa koneksi lalu coba lagi.');
    } finally {
      setTrackingLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (!navigator.geolocation) {
      setLocationState('error');
      setLocationMessage('Browser ini tidak mendukung GPS.');
      return undefined;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!active) return;
        const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        setLocation(coords);
        setLocationState('ready');
        setLocationMessage(`${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`);
      },
      (geoError) => {
        if (!active) return;
        setLocationState('error');
        setLocationMessage(geoError.code === 1
          ? 'Izin lokasi ditolak. Izinkan akses lokasi di browser lalu coba lagi.'
          : 'Lokasi belum ditemukan. Aktifkan GPS dan coba lagi.');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!photo) return undefined;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const selectPhoto = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Pilih foto jalan dalam format gambar.');
      return;
    }
    setError('');
    setPhoto(file);
    setAnalysis(null);
    setAnalysisState('loading');
    setOverridden(false);
    const body = new FormData();
    body.append('photo', file);
    body.append('annotate', 'true');
    try {
      const response = await fetch(`${apiBase}/api/analyze`, { method: 'POST', body, signal: AbortSignal.timeout(30000) });
      const data = await response.json();
      if (!response.ok || data.success !== true) throw new Error(data.message || 'Foto belum dapat dianalisis oleh server AI.');
      setAnalysis(data);
      if (data.detected && ['ringan', 'sedang', 'berat'].includes(String(data.severity).toLowerCase())) {
        setSeverity(String(data.severity).toLowerCase());
      }
      setAnalysisState('done');
    } catch (e) {
      setAnalysisState('error');
      setError(e.name === 'TimeoutError' || /timed out|timeout/i.test(e.message || '')
        ? 'Analisis foto melewati batas waktu. Pastikan foto memperlihatkan kondisi jalan, lalu coba foto ulang.'
        : e.message || 'Gagal menghubungi server AI.');
    }
  };

  const refreshLocation = () => {
    setLocation(null);
    setLocationState('loading');
    setLocationMessage('Meminta akses lokasi perangkat…');
    navigator.geolocation?.getCurrentPosition(
      (position) => {
        const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        setLocation(coords);
        setLocationState('ready');
        setLocationMessage(`${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`);
      },
      () => { setLocationState('error'); setLocationMessage('Lokasi belum ditemukan. Izinkan GPS lalu coba lagi.'); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!photo) return setError('Foto jalan wajib disertakan.');
    if (analysisState === 'loading') return setError('Tunggu analisis foto selesai.');
    if (!location) return setError('Lokasi GPS wajib ditemukan sebelum laporan dikirim.');
    setSubmitting(true);
    const body = new FormData();
    body.append('device_id', getDeviceId());
    body.append('latitude', String(location.latitude));
    body.append('longitude', String(location.longitude));
    body.append('severity', severity);
    body.append('description', description.trim());
    body.append('address', `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`);
    body.append('client_report_id', uuid());
    if (overridden) body.append('severity_override', 'true');
    body.append('photo', photo);
    try {
      const response = await fetch(`${apiBase}/api/reports`, { method: 'POST', body, signal: AbortSignal.timeout(35000) });
      const data = await response.json();
      if (!response.ok || data.success !== true) throw new Error(data.message || 'Laporan gagal dikirim. Coba kembali.');
      setResult({ code: data.data?.short_code || shortCode(), duplicate: data.is_duplicate === true, message: data.message });
    } catch (e) {
      setError(e.name === 'TimeoutError' || /timed out|timeout/i.test(e.message || '')
        ? 'Server belum memberi konfirmasi setelah 35 detik. Laporan mungkin sudah diterima; jika mencoba lagi di lokasi yang sama, laporan serupa akan digabung otomatis.'
        : e.message || 'Gagal terhubung ke server. Periksa koneksi lalu coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setPhoto(null); setAnalysis(null); setAnalysisState('idle'); setDescription('');
    setSeverity('sedang'); setOverridden(false); setError(''); setResult(null);
  };

  if (result) return (
    <main className="public-report-page">
      <div className="report-success-card">
        <div className="report-success-icon"><CheckCircle2 size={36} /></div>
        <span className="report-eyebrow">LAPORAN TERKIRIM</span>
        <h1>{result.duplicate ? 'Laporan serupa sudah ada' : 'Terima kasih sudah melapor'}</h1>
        <p>{result.message || 'Laporan Anda sudah diterima dan masuk ke peta pemantauan CekJalan.'}</p>
        <div className="report-code">{result.code}</div>
        <button className="report-primary-btn" onClick={reset}><Camera size={17} /> Laporkan jalan lain</button>
        <button className="report-success-track" onClick={() => { setTrackingCode(result.code); setResult(null); lookupReport(result.code); }}><Search size={15} /> Cek status laporan ini</button>
        <a className="report-back-link" href="/admin">Masuk ke dashboard admin</a>
      </div>
    </main>
  );

  return (
    <main className="public-report-page">
      <header className="report-topbar">
        <a href="/" className="report-brand"><span className="report-brand-mark">CJ</span><span>CekJalan<small>Pelaporan warga</small></span></a>
        <a href="/admin" className="report-dashboard-link"><ArrowLeft size={15} /> Dashboard admin</a>
      </header>
      <div className="report-layout">
        <section className="report-intro">
          <div className="report-intro-tag"><MapPin size={14} /> SUARA WARGA, JALAN LEBIH AMAN</div>
          <h1>Temukan jalan rusak?<br /><em>Laporkan di sini.</em></h1>
          <p>Ambil foto, izinkan lokasi, dan kirim laporan. Sistem CekJalan akan membantu mengelompokkan tingkat kerusakan.</p>
          <div className="report-steps">
            <div><span>01</span><b>Foto kondisi jalan</b><small>Gunakan kamera perangkat</small></div>
            <div><span>02</span><b>AI cek kerusakan</b><small>Tingkat kerusakan bisa dikoreksi</small></div>
            <div><span>03</span><b>Kirim laporan</b><small>Lokasi GPS tercatat otomatis</small></div>
          </div>
          <div className="report-privacy"><ShieldCheck size={17} /><span>Laporan anonim. Nama dan kontak pribadi tidak diminta.</span></div>
          <section className="report-track-card" aria-labelledby="report-track-title">
            <div className="report-track-heading"><span className="report-track-icon"><Search size={17} /></span><div><span className="report-eyebrow">PELACAKAN LAPORAN</span><h2 id="report-track-title">Cek status pengajuan</h2></div></div>
            <p className="report-track-help">Masukkan kode laporan yang Anda terima setelah mengirim laporan, misalnya <b>#RPT-ABCD</b>.</p>
            <form className="report-track-form" onSubmit={(event) => { event.preventDefault(); lookupReport(trackingCode); }}>
              <input aria-label="Kode laporan" value={trackingCode} onChange={(event) => setTrackingCode(event.target.value)} placeholder="#RPT-ABCD" maxLength={64} />
              <button type="submit" disabled={trackingLoading}>{trackingLoading ? <LoaderCircle className="report-spin" size={16} /> : <Search size={16} />}<span>{trackingLoading ? 'Mencari' : 'Cek status'}</span></button>
            </form>
            {trackingError && <div className="report-track-error" role="alert"><CircleAlert size={15} />{trackingError}</div>}
            {trackingReport && <TrackingResult report={trackingReport} />}
          </section>
        </section>

        <form className="report-form-card" onSubmit={submit}>
          <div className="report-form-heading"><div><span className="report-eyebrow">FORM LAPORAN BARU</span><h2>Detail kerusakan</h2></div><span className="report-required">* Wajib</span></div>

          <div className="report-field-label"><span>Foto jalan</span><span className="report-required">* Wajib</span></div>
          <input ref={inputRef} className="report-file-input" type="file" accept="image/*" capture="environment" onChange={(e) => selectPhoto(e.target.files?.[0])} />
          {photo ? (
            <div className="report-photo-preview"><img src={preview} alt="Pratinjau foto jalan" />
              <button className="report-retake" type="button" onClick={() => inputRef.current?.click()}><RotateCcw size={15} /> Foto ulang</button>
              {analysisState === 'loading' && <div className="report-photo-overlay"><LoaderCircle className="report-spin" size={24} /><span>AI sedang menganalisis foto…</span></div>}
            </div>
          ) : (
            <button type="button" className="report-camera-prompt" onClick={() => inputRef.current?.click()}>
              <span className="report-camera-icon"><Camera size={22} /></span><b>Ambil foto jalan</b><small>Kamera aktif · Foto diperlukan untuk mengirim laporan</small><span className="report-choose"><Upload size={14} /> Buka kamera</span>
            </button>
          )}
          {analysisState === 'done' && <div className={`report-ai-result ${analysis?.detected ? 'detected' : ''}`}><Sparkles size={17} /><span><b>{analysis?.detected ? `AI mendeteksi kerusakan · ${analysis.severity || 'terklasifikasi'}` : 'Analisis AI selesai'}</b><small>{analysis?.description || 'Silakan pilih tingkat kerusakan yang paling sesuai.'}</small></span><Check size={16} /></div>}
          {analysisState === 'error' && <div className="report-inline-error"><CircleAlert size={16} /> Analisis AI gagal. Foto tetap dapat dikirim dan dianalisis server.</div>}

          <div className="report-section-divider" />
          <div className="report-field-label"><span>Lokasi kejadian</span><span className="report-required">* GPS</span></div>
          <div className={`report-location-box ${locationState}`}><span className="report-location-pin"><MapPin size={17} /></span><span className="report-location-text"><b>{locationState === 'ready' ? 'Lokasi berhasil ditemukan' : locationState === 'loading' ? 'Mencari lokasi perangkat' : 'Lokasi belum tersedia'}</b><small>{locationMessage}</small></span><button type="button" onClick={refreshLocation} aria-label="Perbarui lokasi"><Crosshair size={16} /></button></div>
          {locationState === 'error' && <p className="report-location-hint">Browser meminta izin lokasi. Pastikan halaman dibuka melalui HTTPS dan akses lokasi diizinkan.</p>}

          <div className="report-section-divider" />
          <div className="report-field-label"><span>Tingkat kerusakan</span><span className="report-required">Pilih satu</span></div>
          <div className="report-severity-grid">{severities.map((item) => <button key={item.id} type="button" className={`report-severity ${item.color} ${severity === item.id ? 'selected' : ''}`} onClick={() => { setSeverity(item.id); setOverridden(analysis?.detected && item.id !== analysis.severity); }}><span className="severity-dot" /><b>{item.title}</b><small>{item.desc}</small>{severity === item.id && <CheckCircle2 className="severity-check" size={16} />}</button>)}</div>
          {overridden && <p className="report-override-note"><TriangleAlert size={14} /> Pilihan Anda akan digunakan menggantikan hasil AI.</p>}

          <label className="report-description-label" htmlFor="report-description">Keterangan <span>Opsional</span></label>
          <textarea id="report-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Contoh: lubang berada di lajur kiri dekat halte…" maxLength={500} rows={3} />
          <div className="report-char-count">{description.length}/500</div>

          {error && <div className="report-submit-error" role="alert"><CircleAlert size={16} /> {error}</div>}
          <button className="report-primary-btn report-submit-btn" type="submit" disabled={submitting || analysisState === 'loading' || !photo || !location}>{submitting ? <><LoaderCircle size={17} className="report-spin" /> Mengirim laporan…</> : <>Kirim laporan <ChevronRight size={18} /></>}</button>
          <p className="report-submit-note"><ShieldCheck size={13} /> Laporan yang sama dalam radius 10 m akan digabung otomatis.</p>
        </form>

      </div>
      <footer className="report-footer">© CekJalan · Bersama merawat jalan kita</footer>
    </main>
  );
}

function TrackingResult({ report }) {
  const statusOrder = ['menunggu', 'diproses', 'selesai'];
  const status = String(report.status || 'menunggu').toLowerCase();
  const currentIndex = statusOrder.indexOf(status);
  const statusLabels = {
    menunggu: 'Menunggu penanganan',
    diproses: 'Sedang ditangani',
    selesai: 'Perbaikan selesai',
  };
  const dateValue = report.updated_at || report.created_at || report.timestamp;
  const updatedAt = dateValue
    ? new Date(dateValue).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Waktu tidak tersedia';

  return (
    <div className="report-track-result">
      <div className="report-track-result-top"><div><span className="report-eyebrow">STATUS LAPORAN</span><h3>{report.short_code || report.id}</h3></div><span className={`report-status-pill ${status}`}>{statusLabels[status] || status}</span></div>
      <div className="report-track-timeline">
        {statusOrder.map((step, index) => {
          const isComplete = currentIndex >= index;
          const isCurrent = currentIndex === index;
          const StepIcon = index === 0 ? CheckCircle2 : index === 1 ? Wrench : Check;
          return <div key={step} className={`report-track-step ${isComplete ? 'complete' : ''} ${isCurrent ? 'current' : ''}`}><span className="report-track-step-icon"><StepIcon size={14} /></span><span><b>{statusLabels[step]}</b>{isCurrent && <small>{index === 0 ? 'Laporan sudah diterima oleh CekJalan.' : index === 1 ? 'Petugas sedang menangani laporan ini.' : 'Laporan ditandai selesai.'}</small>}</span>{isCurrent && <span className="report-current-tag">Saat ini</span>}</div>;
        })}
      </div>
      <div className="report-track-meta"><span><MapPin size={13} />{report.address || `${Number(report.latitude).toFixed(5)}, ${Number(report.longitude).toFixed(5)}`}</span><span><Clock3 size={13} />Diperbarui {updatedAt}</span></div>
      {report.description && <p className="report-track-description">{report.description}</p>}
      {Number(report.report_count) > 1 && <p className="report-track-support">Didukung {report.report_count} laporan warga di lokasi ini.</p>}
    </div>
  );
}
