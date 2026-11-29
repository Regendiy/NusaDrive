import { useCallback, useEffect, useRef, useState } from 'react';
import { AppView, Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { FleetCatalog } from './components/FleetCatalog';
import { ServiceMechanismSection } from './components/ServiceMechanismSection';
import { TestimonialsSection } from './components/TestimonialsSection';
import { FAQSection } from './components/FAQSection';
import { BookingModal } from './components/BookingModal';
import { LoginModal } from './components/LoginModal';
import { PaymentModal } from './components/PaymentModal';
import { ReceiptModal } from './components/ReceiptModal';
import { BatamPickupMap } from './components/BatamPickupMap';
import { FleetTrackingMap } from './components/FleetTrackingMap';
import { CustomerDashboard } from './components/CustomerDashboard';
import { OwnerDashboard } from './components/OwnerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import type {
  Booking,
  UserProfile,
  UserRole,
  Vehicle,
  WhatsappNotificationLog,
} from './types';
import {
  resolveInitialTheme,
  THEME_STORAGE_KEY,
  ThemeMode,
  toggleThemeMode,
} from './utils/theme';
import { resolveVehicleImageUrl } from './utils/assetImages';
import { STATIC_BATAM_VEHICLES } from './utils/staticFleet';
import {
  canAccessAdminPortal,
  canAccessOwnerPortal,
  canSwitchAccountRole,
  isOwnerOrAdminPrivileged,
} from './utils/accessControl';
import { isStaticSessionToken } from './utils/staticAuth';
import {
  appendStaticNotification,
  buildStaticWhatsappLog,
  createStaticVehicleRecord,
  getScopedStaticData,
  loadStaticVehicles,
  pingStaticVehicleTracking,
  saveStaticVehicles,
  updateStaticBookingKyc,
  updateStaticBookingStatus,
} from './utils/staticStore';

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      const prefersDark =
        typeof window !== 'undefined' &&
        Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
      return resolveInitialTheme({ stored, prefersDark });
    } catch {
      return 'light';
    }
  });
  const [activeView, setActiveView] = useState<AppView>('armada');
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehiclesLoading, setVehiclesLoading] = useState(true);
  const [vehiclesError, setVehiclesError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('Semua');

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [ownerBookings, setOwnerBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<WhatsappNotificationLog[]>([]);

  const [bookingVehicle, setBookingVehicle] = useState<Vehicle | null>(null);
  const [quickFilters, setQuickFilters] = useState<{
    startDate?: string;
    endDate?: string;
    pickupLocation?: string;
  }>({});
  const [payingBooking, setPayingBooking] = useState<Booking | null>(null);
  const [receiptBooking, setReceiptBooking] = useState<Booking | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const authTokenRef = useRef<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => toggleThemeMode(prev));
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  const getAuthToken = useCallback(async () => {
    return authTokenRef.current;
  }, []);

  const fetchVehicles = useCallback(async () => {
    setVehiclesLoading(true);
    setVehiclesError(null);
    const loadLocalFallbackVehicles = () => {
      const localList = loadStaticVehicles(STATIC_BATAM_VEHICLES).map((v) => ({
        ...v,
        imageUrl: resolveVehicleImageUrl(v.imageUrl, v.category),
      }));
      setVehicles(localList);
    };

    if (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')) {
      loadLocalFallbackVehicles();
      setVehiclesLoading(false);
      return;
    }
    try {
      const res = await fetch('/api/vehicles');
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        loadLocalFallbackVehicles();
        return;
      }
      const data = await res.json();
      const loaded = Array.isArray(data.vehicles) ? data.vehicles : [];
      setVehicles(
        loaded.map((v: Vehicle) => ({
          ...v,
          imageUrl: resolveVehicleImageUrl(v.imageUrl, v.category),
        }))
      );
    } catch {
      // Fallback seamlessly to bundled static Batam fleet on static hosting (e.g. GitHub Pages)
      loadLocalFallbackVehicles();
    } finally {
      setVehiclesLoading(false);
    }
  }, []);

  const fetchAuthenticatedData = useCallback(
    async (roleOverride?: string, profileOverride?: UserProfile | null) => {
      const token = await getAuthToken();
      if (!token) return;

      if (isStaticSessionToken(token)) {
        const activeUser = profileOverride ?? userProfile;
        if (!activeUser) return;
        const scoped = getScopedStaticData({
          user: activeUser,
          roleOverride,
          defaultVehicles: STATIC_BATAM_VEHICLES,
        });
        setBookings(scoped.bookings);
        setOwnerBookings(scoped.ownerBookings);
        setNotifications(scoped.notifications);
        setVehicles(
          scoped.vehicles.map((v) => ({
            ...v,
            imageUrl: resolveVehicleImageUrl(v.imageUrl, v.category),
          }))
        );
        return;
      }

    setBookingsLoading(true);
    setBookingsError(null);
    try {
      const meRes = await fetch('/api/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!meRes.ok) {
        throw new Error('Gagal menyinkronkan profil pengguna.');
      }
      const meData = await meRes.json();
      const profile: UserProfile = meData.user;
      setUserProfile(profile);

      const effectiveRole = roleOverride || profile.role;
      const hasAdminScope = canAccessAdminPortal({ email: profile.email, role: effectiveRole });
      const hasOwnerScope = canAccessOwnerPortal({ email: profile.email, role: effectiveRole });
      const scopeParam = hasAdminScope ? '?scope=all' : '';

      const requests: Promise<Response>[] = [
        fetch(`/api/bookings${scopeParam}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`/api/notifications${scopeParam}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ];
      if (hasOwnerScope) {
        requests.push(
          fetch('/api/owner/bookings', {
            headers: { Authorization: `Bearer ${token}` },
          })
        );
      }

      const [bRes, nRes, obRes] = await Promise.all(requests);

      if (bRes.ok) {
        const bData = await bRes.json();
        setBookings(bData.bookings || []);
      }
      if (nRes.ok) {
        const nData = await nRes.json();
        setNotifications(nData.notifications || []);
      }
      if (obRes && obRes.ok) {
        const obData = await obRes.json();
        setOwnerBookings(obData.bookings || []);
      } else if (!hasOwnerScope) {
        setOwnerBookings([]);
      }
    } catch (err: any) {
      setBookingsError(err.message || 'Gagal memuat data transaksi.');
    } finally {
      setBookingsLoading(false);
    }
  }, [getAuthToken, userProfile]);

  useEffect(() => {
    fetchVehicles();
  }, [fetchVehicles]);

  const connectRealtimeEvents = useCallback(
    (token: string) => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (isStaticSessionToken(token)) return;

      try {
        const es = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
        eventSourceRef.current = es;

        es.addEventListener('whatsapp_notification', (event) => {
          try {
            const log: WhatsappNotificationLog = JSON.parse((event as MessageEvent).data);
            setNotifications((prev) => {
              if (prev.some((p) => p.id === log.id)) return prev;
              return [log, ...prev];
            });
            showToast(`Notifikasi WhatsApp terkirim ke +${log.recipientPhone} (${log.bookingCode})`);
          } catch {
            // Ignore malformed event
          }
        });

        es.addEventListener('booking_updated', () => {
          fetchAuthenticatedData();
          fetchVehicles();
        });

        es.addEventListener('vehicle_updated', () => {
          fetchVehicles();
        });

        es.addEventListener('vehicle_tracked', (event) => {
          try {
            const tracked: Vehicle = JSON.parse((event as MessageEvent).data);
            setVehicles((prev) =>
              prev.map((v) =>
                v.id === tracked.id
                  ? {
                      ...v,
                      ...tracked,
                      imageUrl: resolveVehicleImageUrl(
                        tracked.imageUrl || v.imageUrl,
                        tracked.category || v.category
                      ),
                    }
                  : v
              )
            );
          } catch {
            fetchVehicles();
          }
        });
      } catch {
        // SSE optional degradation
      }
    },
    [fetchAuthenticatedData, fetchVehicles, showToast]
  );

  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, []);

  useEffect(() => {
    if (activeView === 'pemilik' && !canAccessOwnerPortal(userProfile)) {
      setActiveView(userProfile ? 'pelanggan' : 'armada');
      if (userProfile) {
        showToast('Akun pelanggan tidak memiliki akses ke halaman Pemilik Mobil.');
      }
    } else if (activeView === 'admin' && !canAccessAdminPortal(userProfile)) {
      setActiveView(userProfile ? 'pelanggan' : 'armada');
      if (userProfile) {
        showToast('Akun pelanggan tidak memiliki akses ke halaman Admin.');
      }
    }
  }, [activeView, userProfile, showToast]);

  const handleSignIn = useCallback(() => {
    setShowLoginModal(true);
  }, []);

  const handleLoginSuccess = async ({
    token,
    user,
    isNewRegistration,
  }: {
    token: string;
    user: UserProfile;
    isNewRegistration?: boolean;
  }) => {
    authTokenRef.current = token;
    setUserProfile(user);
    setShowLoginModal(false);
    await fetchAuthenticatedData(user.role, user);
    connectRealtimeEvents(token);
    showToast(
      isNewRegistration
        ? `Akun pelanggan ${user.name} berhasil dibuat.`
        : `Berhasil masuk sebagai ${user.name}.`
    );
  };

  const handleSignOut = () => {
    authTokenRef.current = null;
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setUserProfile(null);
    setBookings([]);
    setOwnerBookings([]);
    setNotifications([]);
    setActiveView('armada');
    showToast('Anda telah keluar dari sesi.');
  };

  const handleSwitchRole = async (role: UserRole) => {
    const token = await getAuthToken();
    if (!token) return;
    if (isStaticSessionToken(token)) {
      if (!userProfile || !canSwitchAccountRole(userProfile.email, role)) return;
      const nextUser: UserProfile = { ...userProfile, role };
      setUserProfile(nextUser);
      await fetchAuthenticatedData(role, nextUser);
      const label =
        role === 'admin' ? 'Admin' : role === 'owner' ? 'Pemilik Mobil' : 'Pelanggan';
      showToast(`Beralih ke mode ${label}.`);
      return;
    }
    const res = await fetch('/api/me/role', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      const data = await res.json();
      setUserProfile(data.user);
      await fetchAuthenticatedData(role, data.user);
      const label =
        role === 'admin'
          ? 'Admin'
          : role === 'owner'
          ? 'Pemilik Mobil'
          : 'Pelanggan';
      showToast(`Beralih ke mode ${label}.`);
    }
  };

  const handleClaimDemoVehicles = async () => {
    const token = await getAuthToken();
    if (!token) return;
    if (isStaticSessionToken(token) && userProfile) {
      let claimed = 0;
      const current = loadStaticVehicles(STATIC_BATAM_VEHICLES);
      const nextVehicles = current.map((v) => {
        if (!v.ownerUid && claimed < 2) {
          claimed += 1;
          return {
            ...v,
            ownerUid: userProfile.uid,
            ownerName: `${userProfile.name} (Mitra Pemilik)`,
          };
        }
        return v;
      });
      saveStaticVehicles(nextVehicles);
      setVehicles(nextVehicles);
      await fetchAuthenticatedData(userProfile.role, userProfile);
      showToast('Unit mitra berhasil dihubungkan ke akun Pemilik Mobil Anda.');
      return;
    }
    const res = await fetch('/api/owner/claim-demo', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await fetchVehicles();
      await fetchAuthenticatedData();
      showToast('Unit mitra berhasil dihubungkan ke akun Pemilik Mobil Anda.');
    }
  };

  const handleSimulateVehiclePing = async (vehicleId: number, requestedStatus?: string) => {
    const token = await getAuthToken();
    if (!token) return;
    if (isStaticSessionToken(token)) {
      const pingResult = pingStaticVehicleTracking({
        vehicleId,
        requestedStatus,
        defaultVehicles: STATIC_BATAM_VEHICLES,
      });
      setVehicles(
        pingResult.vehicles.map((v) => ({
          ...v,
          imageUrl: resolveVehicleImageUrl(v.imageUrl, v.category),
        }))
      );
      if (pingResult.updated) {
        showToast(
          `GPS ${pingResult.updated.name} diperbarui: ${pingResult.updated.trackingLocationLabel}`
        );
      }
      return;
    }
    const res = await fetch(`/api/vehicles/${vehicleId}/tracking`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ trackingStatus: requestedStatus }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.vehicle) {
        setVehicles((prev) =>
          prev.map((v) => (v.id === data.vehicle.id ? { ...v, ...data.vehicle } : v))
        );
        showToast(
          `GPS ${data.vehicle.name} diperbarui: ${data.vehicle.trackingLocationLabel}`
        );
      }
    }
  };

  const handleUpdateKyc = async (
    bookingId: number,
    kycStatus: 'verified' | 'rejected' | 'pending',
    kycNotes: string
  ) => {
    const token = await getAuthToken();
    if (!token) return { ok: false, error: 'Sesi otentikasi tidak valid.' };
    if (isStaticSessionToken(token)) {
      const updated = updateStaticBookingKyc({ bookingId, kycStatus, kycNotes });
      if (!updated) return { ok: false, error: 'Pemesanan tidak ditemukan.' };
      await fetchAuthenticatedData();
      showToast(`Status verifikasi dokumen diperbarui ke ${kycStatus}.`);
      return { ok: true };
    }
    const res = await fetch(`/api/bookings/${bookingId}/kyc`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ kycStatus, kycNotes }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error };
    await fetchAuthenticatedData();
    showToast(`Status verifikasi dokumen diperbarui ke ${kycStatus}.`);
    return { ok: true };
  };

  const handleBookingCreated = async (bookingId: number, createdBooking?: Booking) => {
    setBookingVehicle(null);
    const token = await getAuthToken();
    if (token && isStaticSessionToken(token) && createdBooking) {
      await fetchAuthenticatedData();
      setActiveView('pelanggan');
      setPayingBooking(createdBooking);
      showToast('Pemesanan tercatat dan siap dibayar.');
      return;
    }

    await fetchAuthenticatedData();
    setActiveView('pelanggan');
    showToast('Pemesanan tercatat dan notifikasi WhatsApp telah dikirim.');

    if (!token) return;
    const res = await fetch('/api/bookings', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      const created = (data.bookings || []).find((b: Booking) => b.id === bookingId);
      if (created) {
        setPayingBooking(created);
      }
    }
  };

  const handlePaymentSuccess = async (updatedBooking: Booking) => {
    setPayingBooking(null);
    setBookings((prev) => prev.map((b) => (b.id === updatedBooking.id ? updatedBooking : b)));
    setReceiptBooking(updatedBooking);
    await fetchAuthenticatedData();
    showToast(`Pembayaran ${updatedBooking.bookingCode} lunas. Struk pembayaran & WhatsApp siap!`);
  };

  const handleCancelBooking = async (bookingId: number) => {
    const token = await getAuthToken();
    if (!token) return;
    if (isStaticSessionToken(token)) {
      updateStaticBookingStatus({
        bookingId,
        nextStatus: 'cancelled',
        defaultVehicles: STATIC_BATAM_VEHICLES,
      });
      await fetchAuthenticatedData();
      showToast('Pemesanan dibatalkan.');
      return;
    }
    const res = await fetch(`/api/bookings/${bookingId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ bookingStatus: 'cancelled' }),
    });
    if (res.ok) {
      await fetchAuthenticatedData();
      await fetchVehicles();
      showToast('Pemesanan dibatalkan dan pemberitahuan WhatsApp dikirim.');
    }
  };

  const handleCreateVehicle = async (payload: {
    name: string;
    brand: string;
    category: string;
    plateNumber: string;
    year: number;
    transmission: string;
    fuelType: string;
    seats: number;
    dailyRate: number;
    driverFeePerDay: number;
    imageUrl: string;
    ownerName?: string;
    ownerSharePercent?: number;
  }) => {
    const token = await getAuthToken();
    if (!token) return { ok: false, error: 'Sesi otentikasi tidak valid.' };
    if (isStaticSessionToken(token) && userProfile) {
      const created = createStaticVehicleRecord({
        payload,
        ownerUser: userProfile,
        defaultVehicles: STATIC_BATAM_VEHICLES,
      });
      if (!created.ok) return { ok: false, error: created.error };
      setVehicles(
        created.vehicles.map((v) => ({
          ...v,
          imageUrl: resolveVehicleImageUrl(v.imageUrl, v.category),
        }))
      );
      showToast(`Unit ${payload.name} ditambahkan ke armada.`);
      return { ok: true };
    }
    const res = await fetch('/api/vehicles', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error };
    await fetchVehicles();
    showToast(`Unit ${payload.name} ditambahkan ke database.`);
    return { ok: true };
  };

  const handleUpdateVehicleStatus = async (id: number, status: string) => {
    const token = await getAuthToken();
    if (!token) return;
    if (isStaticSessionToken(token)) {
      const next = loadStaticVehicles(STATIC_BATAM_VEHICLES).map((v) =>
        v.id === id ? { ...v, status } : v
      );
      saveStaticVehicles(next);
      setVehicles(
        next.map((v) => ({
          ...v,
          imageUrl: resolveVehicleImageUrl(v.imageUrl, v.category),
        }))
      );
      showToast('Status kendaraan diperbarui.');
      return;
    }
    const res = await fetch(`/api/vehicles/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await fetchVehicles();
      showToast('Status kendaraan diperbarui.');
    }
  };

  const handleDeleteVehicle = async (id: number) => {
    const token = await getAuthToken();
    if (!token) return { ok: false, error: 'Tidak terautentikasi.' };
    if (isStaticSessionToken(token)) {
      const next = loadStaticVehicles(STATIC_BATAM_VEHICLES).filter((v) => v.id !== id);
      saveStaticVehicles(next);
      setVehicles(
        next.map((v) => ({
          ...v,
          imageUrl: resolveVehicleImageUrl(v.imageUrl, v.category),
        }))
      );
      showToast('Kendaraan berhasil dihapus.');
      return { ok: true };
    }
    const res = await fetch(`/api/vehicles/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error };
    await fetchVehicles();
    showToast('Kendaraan berhasil dihapus.');
    return { ok: true };
  };

  const handleUpdateBookingStatus = async (id: number, bookingStatus: string) => {
    const token = await getAuthToken();
    if (!token) return;
    if (isStaticSessionToken(token)) {
      updateStaticBookingStatus({
        bookingId: id,
        nextStatus: bookingStatus,
        defaultVehicles: STATIC_BATAM_VEHICLES,
      });
      await fetchAuthenticatedData();
      showToast('Status pemesanan diperbarui & notifikasi WhatsApp diproses.');
      return;
    }
    const res = await fetch(`/api/bookings/${id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ bookingStatus }),
    });
    if (res.ok) {
      await fetchAuthenticatedData();
      await fetchVehicles();
      showToast('Status pemesanan diperbarui & notifikasi WhatsApp diproses.');
    }
  };

  const handleResendWhatsapp = async (bookingId: number) => {
    const token = await getAuthToken();
    if (!token) return;
    if (isStaticSessionToken(token)) {
      const target = bookings.find((b) => b.id === bookingId);
      if (target) {
        appendStaticNotification(
          buildStaticWhatsappLog({ booking: target, eventType: 'pickup_ready' })
        );
        await fetchAuthenticatedData();
        showToast('Pengingat WhatsApp berhasil dikirim ulang.');
      }
      return;
    }
    const res = await fetch('/api/notifications/resend', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ bookingId }),
    });
    if (res.ok) {
      await fetchAuthenticatedData();
      showToast('Pengingat WhatsApp berhasil dikirim ulang.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">

      <Navbar
        activeView={activeView}
        onNavigate={setActiveView}
        user={userProfile}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-slate-900 dark:bg-slate-800 text-white text-xs sm:text-sm px-4 py-3 rounded-lg border border-slate-700 shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      <main className="flex-1">
        {activeView === 'armada' && (
          <>
            <HeroSection
              selectedPickupLocation={quickFilters.pickupLocation}
              onExploreFleet={() => {
                document.getElementById('katalog-armada')?.scrollIntoView({ behavior: 'smooth' });
              }}
              onExploreMap={() => {
                document.getElementById('peta-batam')?.scrollIntoView({ behavior: 'smooth' });
              }}
              onQuickSearch={({ startDate, endDate, category, pickupLocation }) => {
                setSelectedCategory(category);
                setQuickFilters({ startDate, endDate, pickupLocation });
                document.getElementById('katalog-armada')?.scrollIntoView({ behavior: 'smooth' });
              }}
            />

            <FleetCatalog
              vehicles={vehicles}
              loading={vehiclesLoading}
              error={vehiclesError}
              selectedCategory={selectedCategory}
              activeSchedule={quickFilters}
              onClearSchedule={() => {
                setQuickFilters({});
                setSelectedCategory('Semua');
              }}
              onCategoryChange={setSelectedCategory}
              onSelectVehicle={(v) => setBookingVehicle(v)}
              onRetry={fetchVehicles}
            />

            <BatamPickupMap
              theme={theme}
              selectedLocation={quickFilters.pickupLocation}
              onSelectPickupLocation={(loc) => {
                setQuickFilters((prev) => ({ ...prev, pickupLocation: loc }));
                showToast(`Titik pengambilan diatur ke: ${loc}`);
              }}
            />

            <section
              id="pelacakan-armada"
              className="scroll-mt-20 py-12 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 transition-colors"
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <FleetTrackingMap
                  vehicles={vehicles}
                  theme={theme}
                  canSimulatePing={isOwnerOrAdminPrivileged(userProfile)}
                  onSimulateVehiclePing={handleSimulateVehiclePing}
                />
              </div>
            </section>

            <ServiceMechanismSection />

            <TestimonialsSection
              onBookNow={() => {
                document.getElementById('katalog-armada')?.scrollIntoView({ behavior: 'smooth' });
              }}
            />

            <FAQSection
              onExploreFleet={() => {
                document.getElementById('katalog-armada')?.scrollIntoView({ behavior: 'smooth' });
              }}
              onExploreMap={() => {
                document.getElementById('peta-batam')?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          </>
        )}

        {activeView === 'pelanggan' && (
          <CustomerDashboard
            user={userProfile}
            bookings={bookings}
            vehicles={vehicles}
            notifications={notifications}
            loading={bookingsLoading}
            error={bookingsError}
            theme={theme}
            onSignIn={handleSignIn}
            onNewBooking={() => setActiveView('armada')}
            onPayBooking={(b) => setPayingBooking(b)}
            onViewReceipt={(b) => setReceiptBooking(b)}
            onCancelBooking={handleCancelBooking}
          />
        )}

        {activeView === 'pemilik' && (
          <OwnerDashboard
            user={userProfile}
            vehicles={vehicles}
            ownerBookings={ownerBookings}
            loading={bookingsLoading}
            theme={theme}
            onSignIn={handleSignIn}
            onSwitchRole={handleSwitchRole}
            onClaimDemoVehicles={handleClaimDemoVehicles}
            onCreateVehicle={handleCreateVehicle}
            onUpdateVehicleStatus={handleUpdateVehicleStatus}
            onSimulateVehiclePing={handleSimulateVehiclePing}
            onUpdateKyc={handleUpdateKyc}
          />
        )}

        {activeView === 'admin' && (
          <AdminDashboard
            theme={theme}
            user={userProfile}
            vehicles={vehicles}
            bookings={bookings}
            notifications={notifications}
            loading={bookingsLoading}
            onSignIn={handleSignIn}
            onSwitchRole={handleSwitchRole}
            onCreateVehicle={handleCreateVehicle}
            onUpdateVehicleStatus={handleUpdateVehicleStatus}
            onDeleteVehicle={handleDeleteVehicle}
            onUpdateBookingStatus={handleUpdateBookingStatus}
            onUpdateKyc={handleUpdateKyc}
            onSimulateVehiclePing={handleSimulateVehiclePing}
            onResendWhatsapp={handleResendWhatsapp}
            onViewReceipt={(b) => setReceiptBooking(b)}
          />
        )}
      </main>

      <footer className="bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 py-8 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p className="font-medium text-slate-700 dark:text-slate-200">
            NusaDrive Fleet &amp; Mobility · Batam, Kepulauan Riau
          </p>
          <div className="flex flex-wrap items-center justify-center gap-6">
            <button
              type="button"
              onClick={() => setActiveView('armada')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Armada
            </button>
            <button
              type="button"
              onClick={() => setActiveView('pelanggan')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Portal Pelanggan
            </button>
            {canAccessOwnerPortal(userProfile) && (
              <button
                type="button"
                onClick={() => setActiveView('pemilik')}
                className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Pemilik Mobil
              </button>
            )}
            {canAccessAdminPortal(userProfile) && (
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Admin
              </button>
            )}
          </div>
          <p>© {new Date().getFullYear()} NusaDrive Batam. Seluruh hak cipta dilindungi.</p>
        </div>
      </footer>

      {bookingVehicle && (
        <BookingModal
          vehicle={bookingVehicle}
          initialStartDate={quickFilters.startDate}
          initialEndDate={quickFilters.endDate}
          initialPickupLocation={quickFilters.pickupLocation}
          user={userProfile}
          getAuthToken={getAuthToken}
          onSignIn={handleSignIn}
          onClose={() => setBookingVehicle(null)}
          onBookingCreated={handleBookingCreated}
        />
      )}

      {payingBooking && (
        <PaymentModal
          booking={payingBooking}
          getAuthToken={getAuthToken}
          onClose={() => setPayingBooking(null)}
          onPaymentSuccess={handlePaymentSuccess}
        />
      )}

      {receiptBooking && (
        <ReceiptModal
          booking={receiptBooking}
          onClose={() => setReceiptBooking(null)}
        />
      )}

      {showLoginModal && (
        <LoginModal
          onClose={() => setShowLoginModal(false)}
          onSuccess={handleLoginSuccess}
        />
      )}
    </div>
  );
}
