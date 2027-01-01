import React, { useState, useEffect } from 'react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  Loader2,
  MapPin,
  Radio,
  Cpu,
  CheckCircle2,
  WifiOff,
} from 'lucide-react';
import { AuthService } from '../services/authService';

export default function LoginView({ apiBaseUrl, noticeMessage = '', onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [serverStatus, setServerStatus] = useState('checking'); // 'checking' | 'online' | 'offline'

  const displayedError = errorMessage || noticeMessage;

  useEffect(() => {
    let active = true;
    const checkHealth = async () => {
      const baseUrl = String(apiBaseUrl || window.location.origin).replace(/\/+$/, '');
      try {
        const res = await fetch(`${baseUrl}/api/health`, {
          signal: AbortSignal.timeout(4000),
        });
        if (!active) return;
        setServerStatus(res.ok ? 'online' : 'offline');
      } catch {
        if (!active) return;
        setServerStatus('offline');
      }
    };
    checkHealth();
    return () => {
      active = false;
    };
  }, [apiBaseUrl]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Mohon masukkan email dan kata sandi terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await AuthService.login(apiBaseUrl, {
        email: trimmedEmail,
        password,
        rememberMe,
      });
      if (onLoginSuccess) {
        onLoginSuccess(user);
      }
    } catch (err) {
      setErrorMessage(err.message || 'Gagal masuk ke dashboard. Periksa kembali kredensial Anda.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-grid-backdrop" aria-hidden="true" />

      <div className="login-shell">
        {/* Left Brand & System Context Panel */}
        <section className="login-brand-panel">
          <div>
            <div className="login-brand-header">
              <div className="login-brand-badge">CJ</div>
              <div>
                <div className="login-brand-title">CekJalan</div>
                <div className="login-brand-subtitle">Command Center Dashboard</div>
              </div>
            </div>

            <h1 className="login-hero-heading">
              Pusat Kendali Pemantauan Jalan Rusak Real-time
            </h1>
            <p className="login-hero-desc">
              Akses operasional terpadu untuk verifikasi laporan warga, pemetaan spasial PostGIS,
              telemetri armada patroli GPS, serta deteksi kerusakan berbasis AI YOLO.
            </p>

            <div className="login-feature-list">
              <div className="login-feature-item">
                <div className="login-feature-icon">
                  <MapPin size={16} />
                </div>
                <div>
                  <div className="login-feature-title">GIS Spasial & Heatmap</div>
                  <div className="login-feature-text">
                    Deduplikasi otomatis radius 10 meter & pemetaan prioritas perbaikan
                  </div>
                </div>
              </div>

              <div className="login-feature-item">
                <div className="login-feature-icon">
                  <Radio size={16} />
                </div>
                <div>
                  <div className="login-feature-title">Stream MQTT & Armada BS708</div>
                  <div className="login-feature-text">
                    Sinkronisasi laporan lapangan dan posisi kendaraan patroli secara langsung
                  </div>
                </div>
              </div>

              <div className="login-feature-item">
                <div className="login-feature-icon">
                  <Cpu size={16} />
                </div>
                <div>
                  <div className="login-feature-title">Analisis Kerusakan AI YOLO</div>
                  <div className="login-feature-text">
                    Klasifikasi tingkat keparahan jalan & siaran live kamera Raspberry Pi
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="login-server-status">
            {serverStatus === 'online' ? (
              <>
                <CheckCircle2 size={14} color="#86EFAC" />
                <span>Backend API Terhubung & Siap</span>
              </>
            ) : serverStatus === 'offline' ? (
              <>
                <WifiOff size={14} color="#FDA4AF" />
                <span>Backend API Tidak Terjangkau</span>
              </>
            ) : (
              <>
                <Loader2 size={14} className="spin-animation" color="#D1D5DB" />
                <span>Memeriksa status layanan backend...</span>
              </>
            )}
          </div>
        </section>

        {/* Right Authentication Form Panel */}
        <section className="login-form-panel">
          <div className="login-mobile-brand">
            <div className="login-brand-badge dark">CJ</div>
            <div>
              <div style={{ fontSize: '16px', fontWeight: 800, color: '#111827' }}>CekJalan</div>
              <div style={{ fontSize: '11px', color: '#6B7280', fontWeight: 500 }}>
                Command Center Dashboard
              </div>
            </div>
          </div>

          <div className="login-access-pill">
            <ShieldCheck size={14} />
            <span>Akses Operator & Administrator</span>
          </div>

          <h2 className="login-form-title">Masuk ke Dashboard</h2>
          <p className="login-form-subtitle">
            Silakan masuk menggunakan akun operator CekJalan untuk mengelola laporan dan pemantauan.
          </p>

          {displayedError && (
            <div className="login-error-alert" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>{displayedError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="login-form" noValidate>
            <div className="login-field">
              <label htmlFor="login-email" className="login-label">
                Alamat Email
              </label>
              <div className="login-input-wrap">
                <Mail size={16} className="login-input-icon" />
                <input
                  id="login-email"
                  type="email"
                  className="login-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@cekjalan.id"
                  autoComplete="email"
                  autoFocus
                  disabled={isSubmitting}
                  required
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="login-password" className="login-label">
                Kata Sandi
              </label>
              <div className="login-input-wrap">
                <Lock size={16} className="login-input-icon" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="login-input has-toggle"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  autoComplete="current-password"
                  disabled={isSubmitting}
                  required
                />
                <button
                  type="button"
                  className="login-password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="login-options-row">
              <label className="login-checkbox-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  disabled={isSubmitting}
                />
                <span>Ingat sesi saya (7 hari)</span>
              </label>
            </div>

            <button
              type="submit"
              className="login-submit-btn"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="spin-animation" />
                  <span>Memverifikasi Akun...</span>
                </>
              ) : (
                <>
                  <span>Masuk Dashboard</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          <div className="login-form-footer">
            <span>CekJalan Smart City Monitoring</span>
            <span className="login-footer-dot">•</span>
            <span>Sesi Terlindungi JWT</span>
          </div>
          <a href="/" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 7, marginTop: 18, color: '#597D20', fontSize: 12, fontWeight: 700, textDecoration: 'none' }}>
            <MapPin size={15} /> Buka formulir pelapor warga
          </a>
        </section>
      </div>
    </div>
  );
}
