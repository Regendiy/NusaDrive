import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Phone,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types';
import heroFleetImg from '../assets/images/hero_rental_fleet_1794672684541.jpg';
import {
  evaluatePasswordStrength,
  isStaticHostingHostname,
  loginStaticAccount,
  registerStaticCustomer,
  shouldUseStaticAuthFallback,
} from '../utils/staticAuth';

interface LoginModalProps {
  onClose: () => void;
  onSuccess: (payload: { token: string; user: UserProfile; isNewRegistration?: boolean }) => void;
}

type AuthMode = 'login' | 'register';

export function LoginModal({ onClose, onSuccess }: LoginModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const runStaticFallback = () => {
    if (mode === 'login') {
      const result = loginStaticAccount({
        username: username.trim(),
        password,
      });
      if (!result.ok) {
        throw new Error(result.error);
      }
      onSuccess({
        token: result.token,
        user: result.user,
        isNewRegistration: false,
      });
      return;
    }

    const result = registerStaticCustomer({
      name: fullName.trim(),
      username: username.trim(),
      password,
      confirmPassword,
      phone: phone.trim(),
    });
    if (!result.ok) {
      throw new Error(result.error);
    }
    onSuccess({
      token: result.token,
      user: result.user,
      isNewRegistration: true,
    });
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
      if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(trimmedUsername)) {
        setErrorMsg('Username harus 3–32 karakter (huruf, angka, titik, atau garis bawah).');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Kata sandi minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Konfirmasi kata sandi tidak cocok.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      if (isStaticHostingHostname(hostname)) {
        runStaticFallback();
        return;
      }

      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { username: trimmedUsername, password }
          : {
              name: fullName.trim(),
              username: trimmedUsername,
              phone: phone.trim(),
              password,
              confirmPassword,
            };

      let res: Response;
      try {
        res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      } catch {
        runStaticFallback();
        return;
      }

      const contentType = res.headers.get('content-type') || '';
      if (
        shouldUseStaticAuthFallback({
          hostname,
          status: res.status,
          contentType,
        })
      ) {
        runStaticFallback();
        return;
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
      setErrorMsg(err?.message || 'Terjadi kesalahan saat memproses akun.');
    } finally {
      setSubmitting(false);
    }
  };

  const strengthColor =
    passwordStrength.score >= 4
      ? 'bg-emerald-600 dark:bg-emerald-500'
      : passwordStrength.score === 3
      ? 'bg-blue-600 dark:bg-blue-500'
      : passwordStrength.score === 2
      ? 'bg-amber-500'
      : 'bg-red-500';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-12 my-auto max-h-[92vh]">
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
              {mode === 'login'
                ? 'Kendali penuh perjalanan dan armada di Pulau Batam.'
                : 'Daftar cepat dalam 30 detik tanpa perlu Gmail.'}
            </h2>
            <div className="space-y-3 border-t border-white/15 pt-4 text-xs text-slate-200">
              <div className="flex items-start gap-2.5">
                <UserPlus className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span>Cukup pakai nama &amp; username pilihan Anda untuk memesan mobil kapan saja.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span>Akses terpisah untuk Pelanggan dan Pemilik Mobil demi keamanan transaksi.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span>Pembayaran QRIS &amp; Virtual Account otomatis dengan struk digital instan.</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 border-t border-white/15 pt-4 text-xs text-slate-300">
            Batam Centre · Hang Nadim · Harbour Bay · Nongsa
          </div>
        </div>

        {/* Right Authentication Form */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between overflow-y-auto">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                  Akses Portal Resmi
                </p>
                <h1
                  id="login-modal-title"
                  className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1"
                >
                  {mode === 'login' ? 'Masuk ke Akun Anda' : 'Buat Akun Pelanggan'}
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

            {/* Quick Demo Credentials Bar */}
            <div className="mt-4 p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 text-xs text-slate-700 dark:text-slate-300 space-y-2">
              <p className="font-semibold text-blue-900 dark:text-blue-300">Login Cepat Akun Demo:</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUsername('Zikra');
                    setPassword('Zikra12345');
                    setMode('login');
                  }}
                  className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-lg text-left hover:bg-blue-100/50 transition-colors shadow-xs"
                >
                  <span className="font-semibold block text-slate-900 dark:text-white">Pelanggan: Zikra</span>
                  <span className="text-[10px] text-slate-500 font-mono">Zikra12345</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUsername('Rizky');
                    setPassword('Rizkyhebat123');
                    setMode('login');
                  }}
                  className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-lg text-left hover:bg-blue-100/50 transition-colors shadow-xs"
                >
                  <span className="font-semibold block text-slate-900 dark:text-white">Owner: Rizky</span>
                  <span className="text-[10px] text-slate-500 font-mono">Rizkyhebat123</span>
                </button>
              </div>
            </div>

            {/* Mode Switcher */}
            <div
              role="tablist"
              aria-label="Pilih mode autentikasi"
              className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => handleModeChange('login')}
                className={`py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap ${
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
                className={`py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Daftar Pelanggan
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {mode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="register-name"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Nama Lengkap <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="register-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Contoh: Budi Santoso"
                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="register-phone"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      No. WhatsApp <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="register-phone"
                        type="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="081234567890"
                        className="w-full pl-9 pr-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Username {mode === 'register' && <span className="text-red-500">*</span>}
                  </label>
                </div>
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
                {mode === 'register' && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    3–32 karakter (huruf, angka, titik, atau garis bawah).
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Kata Sandi {mode === 'register' && <span className="text-red-500">*</span>}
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
                      mode === 'login' ? 'Masukkan kata sandi Anda' : 'Minimal 6 karakter'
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

                {mode === 'register' && password.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4].map((step) => (
                        <span
                          key={step}
                          className={`h-1.5 flex-1 rounded-full transition-colors ${
                            passwordStrength.score >= step
                              ? strengthColor
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                      ))}
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 ml-1 min-w-[70px] text-right">
                        {passwordStrength.label}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {mode === 'register' && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="register-confirm-password"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Konfirmasi Kata Sandi <span className="text-red-500">*</span>
                    </label>
                    {passwordsMatch && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Cocok</span>
                      </span>
                    )}
                    {passwordsMismatch && (
                      <span className="text-[11px] font-medium text-red-600 dark:text-red-400">
                        Belum cocok
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="register-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi di atas"
                      className={`w-full pl-10 pr-11 py-2.5 text-sm border bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 ${
                        passwordsMismatch
                          ? 'border-red-400 dark:border-red-600 focus:ring-red-500'
                          : 'border-slate-300 dark:border-slate-700 focus:ring-blue-600'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? 'Sembunyikan konfirmasi kata sandi'
                          : 'Tampilkan konfirmasi kata sandi'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md transition-colors"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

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
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed rounded-lg transition-colors shadow-xs"
              >
                <span>
                  {submitting
                    ? 'Memproses...'
                    : mode === 'login'
                    ? 'Masuk ke NusaDrive'
                    : 'Daftar Akun Pelanggan'}
                </span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {mode === 'login'
                ? 'Belum punya akun pelanggan NusaDrive?'
                : 'Sudah memiliki akun NusaDrive Batam?'}
            </span>
            <button
              type="button"
              onClick={() => handleModeChange(mode === 'login' ? 'register' : 'login')}
              className="font-semibold text-blue-700 dark:text-blue-400 hover:underline text-left sm:text-right"
            >
              {mode === 'login' ? 'Daftar akun baru sekarang →' : 'Masuk ke akun Anda →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
