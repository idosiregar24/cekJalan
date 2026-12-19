/**
 * Layanan Autentikasi Web Dashboard CekJalan
 * Mengelola sesi token JWT, verifikasi backend, dan penyimpanan lokal/sesi.
 */

const AUTH_STORAGE_KEY = 'cekjalan_dashboard_auth_v1';

function resolveBaseUrl(apiBaseUrl) {
  const isBrowser = typeof window !== 'undefined';
  const fallbackOrigin =
    isBrowser && window.location.protocol.startsWith('http')
      ? window.location.origin
      : 'http://localhost:5000';
  return String(apiBaseUrl || fallbackOrigin).replace(/\/+$/, '');
}

function readStoredSession() {
  try {
    const raw =
      localStorage.getItem(AUTH_STORAGE_KEY) ||
      sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.token) return null;
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
      AuthService.clearSession();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const AuthService = {
  getSession() {
    return readStoredSession();
  },

  getToken() {
    return readStoredSession()?.token || null;
  },

  getUser() {
    return readStoredSession()?.user || null;
  },

  getAuthHeaders() {
    const token = this.getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  },

  saveSession({ token, user, expiresAt }, rememberMe = false) {
    this.clearSession();
    const payload = JSON.stringify({ token, user, expiresAt });
    try {
      if (rememberMe) {
        localStorage.setItem(AUTH_STORAGE_KEY, payload);
      } else {
        sessionStorage.setItem(AUTH_STORAGE_KEY, payload);
      }
    } catch (e) {
      console.error('[AUTH] Gagal menyimpan sesi:', e);
    }
  },

  clearSession() {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Abaikan jika storage tidak tersedia
    }
  },

  async login(apiBaseUrl, { email, password, rememberMe = false }) {
    const baseUrl = resolveBaseUrl(apiBaseUrl);
    let response;
    try {
      response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: String(email || '').trim(),
          password: String(password || ''),
          rememberMe: Boolean(rememberMe),
        }),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new Error(
        `Tidak dapat terhubung ke server backend (${baseUrl}). Pastikan layanan backend aktif.`
      );
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok || !data?.success || !data?.token) {
      throw new Error(data?.message || 'Email atau kata sandi salah.');
    }

    this.saveSession(
      {
        token: data.token,
        user: data.user,
        expiresAt: data.expiresAt,
      },
      rememberMe
    );

    return data.user;
  },

  async verifySession(apiBaseUrl) {
    const session = readStoredSession();
    if (!session || !session.token) {
      return { authenticated: false, user: null };
    }

    const baseUrl = resolveBaseUrl(apiBaseUrl);
    try {
      const response = await fetch(`${baseUrl}/api/auth/me`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${session.token}`,
        },
        signal: AbortSignal.timeout(6000),
      });

      if (response.status === 401 || response.status === 403) {
        this.clearSession();
        return { authenticated: false, user: null, expired: true };
      }

      if (response.ok) {
        const data = await response.json();
        if (data?.success && data?.user) {
          const isPersistent = Boolean(localStorage.getItem(AUTH_STORAGE_KEY));
          this.saveSession(
            {
              token: session.token,
              user: data.user,
              expiresAt: session.expiresAt,
            },
            isPersistent
          );
          return { authenticated: true, user: data.user };
        }
      }
    } catch {
      // Jika jaringan sementara tidak terjangkau tetapi token lokal belum kedaluwarsa,
      // pertahankan sesi agar operator tidak ter-logout mendadak saat reconnect.
      if (session.user) {
        return { authenticated: true, user: session.user, offline: true };
      }
    }

    this.clearSession();
    return { authenticated: false, user: null };
  },

  async logout(apiBaseUrl) {
    const token = this.getToken();
    this.clearSession();
    if (!token) return;

    const baseUrl = resolveBaseUrl(apiBaseUrl);
    try {
      await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      // Sesi lokal sudah dibersihkan
    }
  },
};
