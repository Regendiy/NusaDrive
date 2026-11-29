import { BATAM_PROMO_OFFERS } from './promotionalOffers.ts';

export interface PromoCalculationInput {
  promoCode?: string | null;
  vehicleCategory: string;
  totalDays: number;
  baseAmount: number;
  driverAmount: number;
  taxRate?: number;
}

export interface PromoCalculationResult {
  valid: boolean;
  applied: boolean;
  normalizedCode: string;
  title?: string;
  discountSummary?: string;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  error?: string;
}

interface PromoRule {
  code: string;
  title: string;
  discountSummary: string;
  allowedCategory: string; // 'Semua' | 'MPV' | 'EV' | ...
  minDays: number;
  computeDiscount: (baseAmount: number, totalDays: number) => number;
}

const PROMO_RULES: Record<string, PromoRule> = {
  BATAMLIBUR15: {
    code: 'BATAMLIBUR15',
    title: BATAM_PROMO_OFFERS[0]?.title || 'Hemat 15% Sewa MPV Minimal 3 Hari',
    discountSummary: 'Diskon 15% sewa unit MPV',
    allowedCategory: 'MPV',
    minDays: 3,
    computeDiscount: (baseAmount) => Math.round(baseAmount * 0.15),
  },
  EVBATAM150: {
    code: 'EVBATAM150',
    title: BATAM_PROMO_OFFERS[1]?.title || 'Potongan Rp 150.000/Hari Mobil Listrik (EV)',
    discountSummary: 'Potongan Rp 150.000/hari unit EV',
    allowedCategory: 'EV',
    minDays: 1,
    computeDiscount: (baseAmount, totalDays) => Math.min(baseAmount, 150000 * Math.max(1, totalDays)),
  },
  BATAMVIP10: {
    code: 'BATAMVIP10',
    title: BATAM_PROMO_OFFERS[2]?.title || 'Diskon 10% Semua Armada Batam',
    discountSummary: 'Diskon 10% semua kategori mobil',
    allowedCategory: 'Semua',
    minDays: 1,
    computeDiscount: (baseAmount) => Math.round(baseAmount * 0.1),
  },
};

export function listApplicablePromoPresets(vehicleCategory: string, totalDays: number) {
  return Object.values(PROMO_RULES).map((rule) => {
    const categoryMatches =
      rule.allowedCategory === 'Semua' ||
      rule.allowedCategory.toLowerCase() === (vehicleCategory || '').trim().toLowerCase();
    const daysMatch = totalDays >= rule.minDays;
    return {
      code: rule.code,
      discountSummary: rule.discountSummary,
      allowedCategory: rule.allowedCategory,
      minDays: rule.minDays,
      eligible: categoryMatches && daysMatch,
    };
  });
}

export function validateAndCalculatePromoDiscount(
  input: PromoCalculationInput
): PromoCalculationResult {
  const taxRate = input.taxRate ?? 0.11;
  const safeBase = Math.max(0, Math.round(input.baseAmount));
  const safeDriver = Math.max(0, Math.round(input.driverAmount));
  const safeDays = Math.max(1, Math.round(input.totalDays));
  const rawCode = (input.promoCode || '').trim().toUpperCase();

  const defaultSubtotal = safeBase + safeDriver;
  const defaultTax = Math.round(defaultSubtotal * taxRate);
  const defaultTotal = defaultSubtotal + defaultTax;

  if (!rawCode) {
    return {
      valid: true,
      applied: false,
      normalizedCode: '',
      discountAmount: 0,
      taxAmount: defaultTax,
      totalAmount: defaultTotal,
    };
  }

  const rule = PROMO_RULES[rawCode];
  if (!rule) {
    return {
      valid: false,
      applied: false,
      normalizedCode: rawCode,
      discountAmount: 0,
      taxAmount: defaultTax,
      totalAmount: defaultTotal,
      error: `Kode promo "${rawCode}" tidak ditemukan. Gunakan BATAMVIP10, BATAMLIBUR15, atau EVBATAM150.`,
    };
  }

  const normalizedCategory = (input.vehicleCategory || '').trim().toLowerCase();
  if (
    rule.allowedCategory !== 'Semua' &&
    rule.allowedCategory.toLowerCase() !== normalizedCategory
  ) {
    return {
      valid: false,
      applied: false,
      normalizedCode: rawCode,
      discountAmount: 0,
      taxAmount: defaultTax,
      totalAmount: defaultTotal,
      error: `Kode ${rule.code} khusus untuk mobil kategori ${rule.allowedCategory}. Gunakan BATAMVIP10 untuk kategori ${input.vehicleCategory}.`,
    };
  }

  if (safeDays < rule.minDays) {
    return {
      valid: false,
      applied: false,
      normalizedCode: rawCode,
      discountAmount: 0,
      taxAmount: defaultTax,
      totalAmount: defaultTotal,
      error: `Kode ${rule.code} memerlukan durasi sewa minimal ${rule.minDays} hari (pesanan Anda ${safeDays} hari).`,
    };
  }

  const discountAmount = Math.min(safeBase, Math.max(0, rule.computeDiscount(safeBase, safeDays)));
  const discountedSubtotal = Math.max(0, safeBase - discountAmount) + safeDriver;
  const taxAmount = Math.round(discountedSubtotal * taxRate);
  const totalAmount = discountedSubtotal + taxAmount;

  return {
    valid: true,
    applied: true,
    normalizedCode: rule.code,
    title: rule.title,
    discountSummary: rule.discountSummary,
    discountAmount,
    taxAmount,
    totalAmount,
  };
}
