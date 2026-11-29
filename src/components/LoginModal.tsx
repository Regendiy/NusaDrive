import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types';
import heroFleetImg from '../assets/images/hero_rental_fleet_1794672684541.jpg';

interface LoginModalProps {
  onClose: () => void;
  onSuccess: (payload: { token: string; user: UserProfile; isNewRegistration?: boolean }) => void;
}

type AuthMode = 'login' | 'register';

export function LoginModal({ onClose, onSuccess }: LoginModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setShowPassword(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedUsername = username.trim();
    if (!trimmedUsername) {
      setErrorMsg('Username wajib diisi.');
      return;
    }
    if (!password) {
      setErrorMsg('Kata sandi wajib diisi.');
      return;
    }

    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setErrorMsg('Nama lengkap minimal 2 karakter.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setErrorMsg('Masukkan alamat email yang valid.');
        return;
      }
      if (password.length < 8) {
        setErrorMsg('Kata sandi minimal 8 karakter.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { username: trimmedUsername, password }
          : {
              name: fullName.trim(),
              username: trimmedUsername,
              email: email.trim(),
              password,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Server autentikasi tidak tersedia pada hosting statis ini. Jalankan melalui server Node.js NusaDrive.'
        );
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memproses otentikasi akun.');
      }

      onSuccess({
        token: data.token,
        user: data.user,
        isNewRegistration: mode === 'register',
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Terjadi kesalahan saat masuk ke akun.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-4xl overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-12">
        {/* Left Editorial Brand Showcase */}
        <div className="hidden md:flex md:col-span-5 relative flex-col justify-between p-8 bg-slate-900 text-white overflow-hidden">
          <img
            src={heroFleetImg}
            alt="Armada mobil NusaDrive Batam"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-slate-900/65"
          />

          <div className="relative z-10">
            <span className="font-display text-xl font-bold tracking-tight text-white">
              NusaDrive
            </span>
            <p className="mt-1 text-xs text-slate-300">
              Portal Manajemen Armada &amp; Rental Batam
            </p>
          </div>

          <div className="relative z-10 space-y-5 my-8">
            <h2 className="font-display text-2xl font-bold leading-snug text-white text-balance">
              Kendali penuh perjalanan dan armada di Pulau Batam.
            </h2>
            <div className="space-y-3 border-t border-white/15 pt-4 text-xs text-slate-200">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span>Verifikasi akun terpisah untuk Pelanggan, Pemilik Mobil, dan Admin.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span>Sesi terenkripsi langsung di server tanpa login pihak ketiga.</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 border-t border-white/15 pt-4 text-xs text-slate-300">
            Batam Centre · Hang Nadim · Harbour Bay · Nongsa
          </div>
        </div>

        {/* Right Authentication Form */}
        <div className="md:col-span-7 p-6 sm:p-9 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                  Akses Portal Resmi
                </p>
                <h1
                  id="login-modal-title"
                  className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1"
                >
                  {mode === 'login' ? 'Masuk ke Akun Anda' : 'Daftar Akun Pelanggan'}
                </h1>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup jendela masuk"
                className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div
              role="tablist"
              aria-label="Pilih mode autentikasi"
              className="mt-5 grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => handleModeChange('login')}
                className={`py-2 px-3 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Masuk Akun
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => handleModeChange('register')}
                className={`py-2 px-3 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Daftar Pelanggan
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="register-name"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Nama Lengkap
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="register-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nama sesuai e-KTP"
                        className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="register-email"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Email Aktif
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="register-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@email.com"
                        className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-username"
                    type="text"
                    required
                    autoFocus
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={mode === 'login' ? 'Masukkan username Anda' : 'Contoh: budi_batam'}
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'login' ? 'Masukkan kata sandi Anda' : 'Minimal 8 karakter'
                    }
                    className="w-full pl-10 pr-11 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed rounded-lg transition-colors"
              >
                <span>
                  {submitting
                    ? 'Memverifikasi...'
                    : mode === 'login'
                    ? 'Masuk ke NusaDrive'
                    : 'Buat Akun Pelanggan'}
                </span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {mode === 'login'
              ? 'Masuk menggunakan username dan kata sandi NusaDrive Batam untuk mengakses riwayat sewa, pembayaran QRIS, atau pengelolaan armada.'
              : 'Akun baru secara otomatis terdaftar sebagai Pelanggan untuk pemesanan unit dan pelacakan kendaraan.'}
          </div>
        </div>
      </div>
    </div>
  );
}
