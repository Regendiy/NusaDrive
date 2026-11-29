import test from 'node:test';
import assert from 'node:assert/strict';
import type { Booking, UserProfile, Vehicle } from '../types';
import type { StorageLike } from './staticAuth';
import {
  createStaticBookingEntry,
  getScopedStaticData,
  settleStaticBookingPayment,
  updateStaticBookingKyc,
  updateStaticBookingStatus,
} from './staticStore';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

const SAMPLE_VEHICLE: Vehicle = {
  id: 2,
  name: 'Toyota Kijang Innova Zenix Q',
  brand: 'Toyota',
  category: 'MPV',
  plateNumber: 'BP 2481 KJN',
  year: 2025,
  transmission: 'Otomatis',
  fuelType: 'Hybrid',
  seats: 7,
  dailyRate: 950000,
  driverFeePerDay: 200000,
  imageUrl: '/car.jpg',
  status: 'available',
  features: '[]',
  ownerUid: null,
  ownerName: 'Mitra Batam',
  ownerWhatsapp: '6281270001122',
  ownerSharePercent: 80,
};

const CUSTOMER_ZIKRA: UserProfile = {
  id: 1,
  uid: 'jhiucLrK9HgvJnpMtG9wRm1wJfI3',
  username: 'Zikra',
  email: 'zikradesta@gmail.com',
  name: 'Zikra',
  phone: '6281234567890',
  role: 'customer',
};

const OTHER_CUSTOMER: UserProfile = {
  id: 2,
  uid: 'cust-other-999',
  username: 'budi_batam',
  email: 'budi_batam@pelanggan.nusadrive.local',
  name: 'Budi',
  phone: '6281299998888',
  role: 'customer',
};

const OWNER_RIZKY: UserProfile = {
  id: 3,
  uid: '0ZEkwepusXXYdFAPQ6abeAFPcNy2',
  username: 'Rizky',
  email: 'rizkymsur@gmail.com',
  name: 'Rizky',
  phone: '',
  role: 'owner',
};

function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 1001,
    bookingCode: 'ND-BTM-1001',
    userUid: CUSTOMER_ZIKRA.uid,
    customerName: 'Zikra',
    customerEmail: CUSTOMER_ZIKRA.email,
    customerWhatsapp: '6281234567890',
    vehicleId: SAMPLE_VEHICLE.id,
    startDate: '2026-12-01',
    endDate: '2026-12-03',
    totalDays: 3,
    withDriver: false,
    pickupLocation: 'Batam Centre · Pelabuhan Ferry Internasional',
    notes: '',
    ktpNumber: '2171051208940001',
    ktpPhotoData: 'data:image/jpeg;base64,abc',
    kkPhotoData: 'data:image/jpeg;base64,def',
    simPhotoData: 'data:image/jpeg;base64,ghi',
    selfiePhotoData: '',
    termsAccepted: true,
    kycStatus: 'pending',
    kycNotes: '',
    baseAmount: 2850000,
    driverAmount: 0,
    promoCode: '',
    discountAmount: 0,
    taxAmount: 313500,
    totalAmount: 3163500,
    bookingStatus: 'pending',
    paymentStatus: 'unpaid',
    paymentMethod: '',
    paymentReference: '',
    paidAt: null,
    createdAt: '2026-11-29T10:00:00.000Z',
    vehicle: SAMPLE_VEHICLE,
    ...overrides,
  };
}

test('customer booking and payment persist across sign-out and become visible to Rizky (owner/admin)', () => {
  const storage = createMemoryStorage();
  const booking = makeBooking();

  // 1. Zikra books & pays
  createStaticBookingEntry({ booking, storage });
  const settled = settleStaticBookingPayment({
    booking,
    paymentMethod: 'QRIS Otomatis',
    promoCode: 'BATAMLIBUR15',
    storage,
  });
  assert.equal(settled.booking.paymentStatus, 'paid');
  assert.equal(settled.booking.promoCode, 'BATAMLIBUR15');

  // 2. Another customer sees 0 of Zikra's transactions
  const otherScope = getScopedStaticData({
    user: OTHER_CUSTOMER,
    defaultVehicles: [SAMPLE_VEHICLE],
    storage,
  });
  assert.equal(otherScope.bookings.length, 0);
  assert.equal(otherScope.ownerBookings.length, 0);
  assert.equal(otherScope.notifications.length, 0);

  // 3. Owner Rizky signs in later -> sees all bookings, ownerBookings, and WhatsApp logs
  const ownerScope = getScopedStaticData({
    user: OWNER_RIZKY,
    defaultVehicles: [SAMPLE_VEHICLE],
    storage,
  });
  assert.equal(ownerScope.bookings.length, 1);
  assert.equal(ownerScope.ownerBookings.length, 1);
  assert.equal(ownerScope.bookings[0].paymentStatus, 'paid');
  assert.equal(ownerScope.bookings[0].bookingCode, 'ND-BTM-1001');
  assert.equal(ownerScope.notifications.length, 2); // booking_created + payment_confirmed
});

test('owner/admin KYC verification and status updates persist back to customer view', () => {
  const storage = createMemoryStorage();
  const booking = makeBooking();
  createStaticBookingEntry({ booking, storage });

  const verified = updateStaticBookingKyc({
    bookingId: booking.id,
    kycStatus: 'verified',
    kycNotes: 'KTP dan SIM A sesuai.',
    storage,
  });
  assert.ok(verified);
  assert.equal(verified.kycStatus, 'verified');

  const activeUpdate = updateStaticBookingStatus({
    bookingId: booking.id,
    nextStatus: 'active',
    defaultVehicles: [SAMPLE_VEHICLE],
    storage,
  });
  assert.equal(activeUpdate.booking?.bookingStatus, 'active');
  assert.equal(activeUpdate.vehicles[0].status, 'rented');

  const customerScope = getScopedStaticData({
    user: CUSTOMER_ZIKRA,
    defaultVehicles: [SAMPLE_VEHICLE],
    storage,
  });
  assert.equal(customerScope.bookings[0].kycStatus, 'verified');
  assert.equal(customerScope.bookings[0].bookingStatus, 'active');
});
