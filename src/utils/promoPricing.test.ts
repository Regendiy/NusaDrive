import test from 'node:test';
import assert from 'node:assert/strict';
import {
  listApplicablePromoPresets,
  validateAndCalculatePromoDiscount,
} from './promoPricing';

test('returns unadjusted totals when promo code is empty', () => {
  const res = validateAndCalculatePromoDiscount({
    promoCode: '',
    vehicleCategory: 'MPV',
    totalDays: 2,
    baseAmount: 2000000,
    driverAmount: 400000,
  });
  assert.equal(res.valid, true);
  assert.equal(res.applied, false);
  assert.equal(res.discountAmount, 0);
  assert.equal(res.taxAmount, 264000);
  assert.equal(res.totalAmount, 2664000);
});

test('applies BATAMLIBUR15 (15% off baseAmount) for MPV >= 3 days and recalculates PPN 11%', () => {
  const res = validateAndCalculatePromoDiscount({
    promoCode: ' batamlibur15 ',
    vehicleCategory: 'MPV',
    totalDays: 3,
    baseAmount: 3000000,
    driverAmount: 0,
  });
  assert.equal(res.valid, true);
  assert.equal(res.applied, true);
  assert.equal(res.normalizedCode, 'BATAMLIBUR15');
  assert.equal(res.discountAmount, 450000);
  // Subtotal after discount = 2,550,000; 11% tax = 280,500; Total = 2,830,500
  assert.equal(res.taxAmount, 280500);
  assert.equal(res.totalAmount, 2830500);
});

test('rejects BATAMLIBUR15 for MPV under 3 days or non-MPV vehicles with clear Indonesian message', () => {
  const shortMpv = validateAndCalculatePromoDiscount({
    promoCode: 'BATAMLIBUR15',
    vehicleCategory: 'MPV',
    totalDays: 2,
    baseAmount: 2000000,
    driverAmount: 0,
  });
  assert.equal(shortMpv.valid, false);
  assert.match(shortMpv.error || '', /minimal 3 hari/i);

  const suv = validateAndCalculatePromoDiscount({
    promoCode: 'BATAMLIBUR15',
    vehicleCategory: 'SUV',
    totalDays: 4,
    baseAmount: 4000000,
    driverAmount: 0,
  });
  assert.equal(suv.valid, false);
  assert.match(suv.error || '', /kategori MPV/i);
});

test('applies EVBATAM150 (Rp 150.000/day off) on EV vehicles and caps at baseAmount', () => {
  const ev = validateAndCalculatePromoDiscount({
    promoCode: 'EVBATAM150',
    vehicleCategory: 'EV',
    totalDays: 2,
    baseAmount: 2400000,
    driverAmount: 400000,
  });
  assert.equal(ev.valid, true);
  assert.equal(ev.applied, true);
  assert.equal(ev.discountAmount, 300000);
  // Discounted base = 2,100,000 + 400,000 = 2,500,000; tax = 275,000; total = 2,775,000
  assert.equal(ev.taxAmount, 275000);
  assert.equal(ev.totalAmount, 2775000);
});

test('applies BATAMVIP10 (10% off) across any vehicle category and any rental duration', () => {
  const sedan = validateAndCalculatePromoDiscount({
    promoCode: 'BATAMVIP10',
    vehicleCategory: 'Sedan',
    totalDays: 1,
    baseAmount: 1000000,
    driverAmount: 0,
  });
  assert.equal(sedan.valid, true);
  assert.equal(sedan.applied, true);
  assert.equal(sedan.discountAmount, 100000);
  assert.equal(sedan.taxAmount, 99000);
  assert.equal(sedan.totalAmount, 999000);
});

test('rejects unknown promo code cleanly without mutating totals', () => {
  const bad = validateAndCalculatePromoDiscount({
    promoCode: 'INVALID99',
    vehicleCategory: 'SUV',
    totalDays: 2,
    baseAmount: 2000000,
    driverAmount: 0,
  });
  assert.equal(bad.valid, false);
  assert.equal(bad.applied, false);
  assert.equal(bad.discountAmount, 0);
  assert.equal(bad.totalAmount, 2220000);
  assert.match(bad.error || '', /tidak ditemukan/i);
});

test('listApplicablePromoPresets flags eligible promos accurately', () => {
  const presets = listApplicablePromoPresets('MPV', 3);
  const libur = presets.find((p) => p.code === 'BATAMLIBUR15');
  const ev = presets.find((p) => p.code === 'EVBATAM150');
  const vip = presets.find((p) => p.code === 'BATAMVIP10');
  assert.equal(libur?.eligible, true);
  assert.equal(ev?.eligible, false);
  assert.equal(vip?.eligible, true);
});
