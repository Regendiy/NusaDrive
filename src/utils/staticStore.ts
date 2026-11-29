import type { Booking, UserProfile, Vehicle, WhatsappNotificationLog } from '../types';
import {
  canAccessAdminPortal,
  canAccessOwnerPortal,
  isPrivilegedOwnerEmail,
} from './accessControl';
import { formatRupiah } from './clientPricing';
import { computeNextBatamWaypoint } from './ownerTelemetry';
import { validateAndCalculatePromoDiscount } from './promoPricing';
import type { StorageLike } from './staticAuth';

export const STATIC_BOOKINGS_STORAGE_KEY = 'nusadrive_static_bookings_v1';
export const STATIC_NOTIFICATIONS_STORAGE_KEY = 'nusadrive_static_notifications_v1';
export const STATIC_VEHICLES_STORAGE_KEY = 'nusadrive_static_vehicles_v1';

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function readJsonArray<T>(key: string, storage?: StorageLike | null): T[] | null {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return null;
  try {
    const raw = target.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function writeJsonArray<T>(key: string, items: T[], storage?: StorageLike | null): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore quota errors (e.g. large base64 KYC previews); caller keeps in-memory state
  }
}

export function loadStaticVehicles(
  defaultVehicles: Vehicle[] = [],
  storage?: StorageLike | null
): Vehicle[] {
  const stored = readJsonArray<Vehicle>(STATIC_VEHICLES_STORAGE_KEY, storage);
  return stored && stored.length > 0 ? stored : defaultVehicles;
}

export function saveStaticVehicles(vehicles: Vehicle[], storage?: StorageLike | null): void {
  writeJsonArray(STATIC_VEHICLES_STORAGE_KEY, vehicles, storage);
}

export function loadStaticBookings(storage?: StorageLike | null): Booking[] {
  const stored = readJsonArray<Booking>(STATIC_BOOKINGS_STORAGE_KEY, storage);
  return stored || [];
}

export function saveStaticBookings(bookings: Booking[], storage?: StorageLike | null): void {
  writeJsonArray(STATIC_BOOKINGS_STORAGE_KEY, bookings, storage);
}

export function loadStaticNotifications(storage?: StorageLike | null): WhatsappNotificationLog[] {
  const stored = readJsonArray<WhatsappNotificationLog>(STATIC_NOTIFICATIONS_STORAGE_KEY, storage);
  return stored || [];
}

export function saveStaticNotifications(
  logs: WhatsappNotificationLog[],
  storage?: StorageLike | null
): void {
  writeJsonArray(STATIC_NOTIFICATIONS_STORAGE_KEY, logs, storage);
}

export function buildStaticWhatsappLog(params: {
  booking: Booking;
  eventType:
    | 'booking_created'
    | 'payment_confirmed'
    | 'pickup_ready'
    | 'rental_completed'
    | 'booking_cancelled';
}): WhatsappNotificationLog {
  const { booking, eventType } = params;
  const totalLabel = formatRupiah(booking.totalAmount);
  let messageBody = '';

  if (eventType === 'booking_created') {
    messageBody =
      `Halo ${booking.customerName}, pemesanan ${booking.bookingCode} untuk ${booking.vehicle.name} ` +
      `(${booking.startDate} s/d ${booking.endDate}) telah dicatat.\n` +
      `Titik Jemput: ${booking.pickupLocation}\nTotal Tagihan: ${totalLabel}\n` +
      `Silakan selesaikan pembayaran QRIS/VA agar unit segera dikunci.`;
  } else if (eventType === 'payment_confirmed') {
    messageBody =
      `LUNAS — Terima kasih ${booking.customerName}. Pembayaran ${booking.bookingCode} sebesar ${totalLabel} ` +
      `via ${booking.paymentMethod || 'Gateway Otomatis'} telah diterima.\n` +
      `Unit ${booking.vehicle.name} siap disiapkan di ${booking.pickupLocation}.`;
  } else if (eventType === 'pickup_ready') {
    messageBody =
      `Halo ${booking.customerName}, unit ${booking.vehicle.name} (${booking.vehicle.plateNumber}) ` +
      `siap diserahterimakan di ${booking.pickupLocation}. Tunjukkan kode ${booking.bookingCode}.`;
  } else if (eventType === 'rental_completed') {
    messageBody =
      `Terima kasih ${booking.customerName}, masa sewa ${booking.bookingCode} (${booking.vehicle.name}) ` +
      `telah selesai. Sampai jumpa di perjalanan Batam berikutnya.`;
  } else {
    messageBody =
      `Halo ${booking.customerName}, pemesanan ${booking.bookingCode} untuk ${booking.vehicle.name} telah dibatalkan.`;
  }

  return {
    id: Math.floor(Date.now() + Math.floor(Math.random() * 1000)),
    bookingId: booking.id,
    bookingCode: booking.bookingCode,
    recipientPhone: booking.customerWhatsapp,
    recipientName: booking.customerName,
    eventType,
    messageBody,
    deliveryStatus: 'delivered',
    providerRef: `WA-${Math.random().toString(16).slice(2, 8).toUpperCase()}`,
    createdAt: new Date().toISOString(),
  };
}

export function appendStaticNotification(
  log: WhatsappNotificationLog,
  storage?: StorageLike | null
): WhatsappNotificationLog[] {
  const existing = loadStaticNotifications(storage);
  const next = [log, ...existing.filter((item) => item.id !== log.id)];
  saveStaticNotifications(next, storage);
  return next;
}

export function upsertStaticBooking(
  booking: Booking,
  storage?: StorageLike | null
): Booking[] {
  const existing = loadStaticBookings(storage);
  const idx = existing.findIndex((b) => b.id === booking.id);
  const next =
    idx >= 0
      ? existing.map((b) => (b.id === booking.id ? booking : b))
      : [booking, ...existing];
  saveStaticBookings(next, storage);
  return next;
}

export function createStaticBookingEntry(params: {
  booking: Booking;
  storage?: StorageLike | null;
}): {
  booking: Booking;
  bookings: Booking[];
  notifications: WhatsappNotificationLog[];
} {
  // Store lightweight copies if base64 KYC payloads exceed localStorage quota gracefully
  const nextBookings = upsertStaticBooking(params.booking, params.storage);
  const log = buildStaticWhatsappLog({
    booking: params.booking,
    eventType: 'booking_created',
  });
  const nextNotifications = appendStaticNotification(log, params.storage);
  return {
    booking: params.booking,
    bookings: nextBookings,
    notifications: nextNotifications,
  };
}

export function settleStaticBookingPayment(params: {
  booking: Booking;
  paymentMethod: string;
  promoCode?: string;
  storage?: StorageLike | null;
}): {
  booking: Booking;
  notifications: WhatsappNotificationLog[];
} {
  const promoPreview = validateAndCalculatePromoDiscount({
    promoCode: params.promoCode || '',
    vehicleCategory: params.booking.vehicle.category,
    totalDays: params.booking.totalDays,
    baseAmount: params.booking.baseAmount,
    driverAmount: params.booking.driverAmount,
  });

  const settled: Booking = {
    ...params.booking,
    paymentStatus: 'paid',
    bookingStatus:
      params.booking.bookingStatus === 'pending' ? 'confirmed' : params.booking.bookingStatus,
    paymentMethod: params.paymentMethod,
    paymentReference: `PAY-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
    paidAt: new Date().toISOString(),
    promoCode: promoPreview.normalizedCode,
    discountAmount: promoPreview.discountAmount,
    taxAmount: promoPreview.taxAmount,
    totalAmount: promoPreview.totalAmount,
  };

  upsertStaticBooking(settled, params.storage);
  const log = buildStaticWhatsappLog({
    booking: settled,
    eventType: 'payment_confirmed',
  });
  const notifications = appendStaticNotification(log, params.storage);
  return { booking: settled, notifications };
}

export function updateStaticBookingStatus(params: {
  bookingId: number;
  nextStatus: string;
  defaultVehicles?: Vehicle[];
  storage?: StorageLike | null;
}): {
  booking: Booking | null;
  vehicles: Vehicle[];
  notifications: WhatsappNotificationLog[];
} {
  const bookings = loadStaticBookings(params.storage);
  const target = bookings.find((b) => b.id === params.bookingId) || null;
  const vehicles = loadStaticVehicles(params.defaultVehicles || [], params.storage);
  let notifications = loadStaticNotifications(params.storage);

  if (!target) {
    return { booking: null, vehicles, notifications };
  }

  const updatedBooking: Booking = { ...target, bookingStatus: params.nextStatus };
  upsertStaticBooking(updatedBooking, params.storage);

  let nextVehicles = vehicles;
  if (params.nextStatus === 'active') {
    nextVehicles = vehicles.map((v) =>
      v.id === target.vehicleId ? { ...v, status: 'rented' } : v
    );
    saveStaticVehicles(nextVehicles, params.storage);
  } else if (params.nextStatus === 'completed' || params.nextStatus === 'cancelled') {
    nextVehicles = vehicles.map((v) =>
      v.id === target.vehicleId ? { ...v, status: 'available' } : v
    );
    saveStaticVehicles(nextVehicles, params.storage);
  }

  const eventMap: Record<
    string,
    'pickup_ready' | 'rental_completed' | 'booking_cancelled' | undefined
  > = {
    active: 'pickup_ready',
    completed: 'rental_completed',
    cancelled: 'booking_cancelled',
  };
  const waEvent = eventMap[params.nextStatus];
  if (waEvent) {
    notifications = appendStaticNotification(
      buildStaticWhatsappLog({ booking: updatedBooking, eventType: waEvent }),
      params.storage
    );
  }

  return { booking: updatedBooking, vehicles: nextVehicles, notifications };
}

export function updateStaticBookingKyc(params: {
  bookingId: number;
  kycStatus: 'verified' | 'rejected' | 'pending';
  kycNotes: string;
  storage?: StorageLike | null;
}): Booking | null {
  const bookings = loadStaticBookings(params.storage);
  const target = bookings.find((b) => b.id === params.bookingId);
  if (!target) return null;
  const updated: Booking = {
    ...target,
    kycStatus: params.kycStatus,
    kycNotes: params.kycNotes,
  };
  upsertStaticBooking(updated, params.storage);
  return updated;
}

export function getScopedStaticData(params: {
  user: UserProfile;
  roleOverride?: string;
  defaultVehicles?: Vehicle[];
  storage?: StorageLike | null;
}): {
  bookings: Booking[];
  ownerBookings: Booking[];
  notifications: WhatsappNotificationLog[];
  vehicles: Vehicle[];
} {
  const effectiveUser = {
    email: params.user.email,
    role: params.roleOverride || params.user.role,
  };
  const hasAdminScope = canAccessAdminPortal(effectiveUser);
  const hasOwnerScope = canAccessOwnerPortal(effectiveUser);

  const vehicles = loadStaticVehicles(params.defaultVehicles || [], params.storage);
  const allBookings = loadStaticBookings(params.storage);
  const allNotifications = loadStaticNotifications(params.storage);

  if (hasAdminScope) {
    const ownerBookings = isPrivilegedOwnerEmail(params.user.email)
      ? allBookings
      : allBookings.filter((b) => {
          const v = vehicles.find((item) => item.id === b.vehicleId) || b.vehicle;
          return v?.ownerUid === params.user.uid;
        });

    return {
      bookings: allBookings,
      ownerBookings,
      notifications: allNotifications,
      vehicles,
    };
  }

  const myBookings = allBookings.filter((b) => b.userUid === params.user.uid);
  const myCodes = new Set(myBookings.map((b) => b.bookingCode));
  const myNotifications = allNotifications.filter((n) => myCodes.has(n.bookingCode));

  if (hasOwnerScope) {
    const ownerBookings = allBookings.filter((b) => {
      const v = vehicles.find((item) => item.id === b.vehicleId) || b.vehicle;
      return v?.ownerUid === params.user.uid;
    });
    return {
      bookings: myBookings,
      ownerBookings,
      notifications: myNotifications,
      vehicles,
    };
  }

  return {
    bookings: myBookings,
    ownerBookings: [],
    notifications: myNotifications,
    vehicles,
  };
}

export function createStaticVehicleRecord(params: {
  payload: {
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
  };
  ownerUser: UserProfile;
  defaultVehicles?: Vehicle[];
  storage?: StorageLike | null;
}): { ok: boolean; error?: string; vehicle?: Vehicle; vehicles: Vehicle[] } {
  const existing = loadStaticVehicles(params.defaultVehicles || [], params.storage);
  const cleanPlate = params.payload.plateNumber.trim().toUpperCase();
  if (existing.some((v) => v.plateNumber.toUpperCase() === cleanPlate)) {
    return {
      ok: false,
      error: 'Nomor polisi kendaraan sudah terdaftar.',
      vehicles: existing,
    };
  }

  const nextId = existing.reduce((max, v) => Math.max(max, v.id), 0) + 1;
  const created: Vehicle = {
    id: nextId,
    name: params.payload.name.trim(),
    brand: params.payload.brand.trim(),
    category: params.payload.category,
    plateNumber: cleanPlate,
    year: Number(params.payload.year) || 2025,
    transmission: params.payload.transmission || 'Otomatis',
    fuelType: params.payload.fuelType || 'Bensin',
    seats: Number(params.payload.seats) || 5,
    dailyRate: Number(params.payload.dailyRate),
    driverFeePerDay: Number(params.payload.driverFeePerDay) || 200000,
    imageUrl: params.payload.imageUrl,
    status: 'available',
    features: JSON.stringify(['Asuransi All-Risk', 'GPS Tracker Aktif']),
    ownerUid: params.ownerUser.role === 'owner' ? params.ownerUser.uid : null,
    ownerName:
      params.payload.ownerName ||
      (params.ownerUser.role === 'owner'
        ? `${params.ownerUser.name} (Mitra)`
        : 'Mitra NusaDrive Batam'),
    ownerWhatsapp: params.ownerUser.phone || '628117700123',
    ownerSharePercent: Math.min(95, Math.max(50, Number(params.payload.ownerSharePercent) || 80)),
    currentLat: '1.128600',
    currentLng: '104.053900',
    currentSpeedKmh: 0,
    currentHeading: 90,
    trackingStatus: 'parked',
    trackingLocationLabel: 'Pool Batam Centre (Jl. Engku Putri)',
    gpsUpdatedAt: new Date().toISOString(),
  };

  const next = [...existing, created];
  saveStaticVehicles(next, params.storage);
  return { ok: true, vehicle: created, vehicles: next };
}

export function pingStaticVehicleTracking(params: {
  vehicleId: number;
  requestedStatus?: string;
  defaultVehicles?: Vehicle[];
  storage?: StorageLike | null;
}): { updated: Vehicle | null; vehicles: Vehicle[] } {
  const vehicles = loadStaticVehicles(params.defaultVehicles || [], params.storage);
  let updatedVehicle: Vehicle | null = null;
  const next = vehicles.map((v) => {
    if (v.id !== params.vehicleId) return v;
    const waypoint = computeNextBatamWaypoint({
      currentLat: v.currentLat,
      currentLng: v.currentLng,
      vehicleId: v.id,
      requestedStatus: params.requestedStatus,
    });
    updatedVehicle = {
      ...v,
      ...waypoint,
      gpsUpdatedAt: new Date().toISOString(),
    };
    return updatedVehicle;
  });
  if (updatedVehicle) {
    saveStaticVehicles(next, params.storage);
  }
  return { updated: updatedVehicle, vehicles: next };
}
