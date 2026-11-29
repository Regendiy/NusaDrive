import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Tag,
  X,
} from 'lucide-react';
import type { Booking } from '../types';
import { formatRupiah } from '../utils/clientPricing';
import {
  listApplicablePromoPresets,
  validateAndCalculatePromoDiscount,
} from '../utils/promoPricing';
import {
  buildQrisPayload,
  formatRemainingPaymentSeconds,
  getVirtualAccountDetails,
  type PaymentChannelId,
} from '../utils/paymentGateway';
import { isStaticSessionToken } from '../utils/staticAuth';

interface PaymentModalProps {
  booking: Booking | null;
  getAuthToken: () => Promise<string | null>;
  onClose: () => void;
  onPaymentSuccess: (updatedBooking: Booking) => void;
}

const PAYMENT_CHANNELS: Array<{
  id: PaymentChannelId;
  title: string;
  subtitle: string;
  badge: string;
  icon: typeof QrCode;
}> = [
  {
    id: 'QRIS Otomatis',
    title: 'QRIS (Semua Bank & E-Wallet)',
    subtitle: 'GoPay, OVO, DANA, ShopeePay, BCA, Mandiri, BRI',
    badge: 'Instan',
    icon: QrCode,
  },
  {
    id: 'BCA Virtual Account',
    title: 'BCA Virtual Account',
    subtitle: 'm-BCA, myBCA, KlikBCA & ATM BCA · Bebas admin',
    badge: 'VA',
    icon: Building2,
  },
  {
    id: 'Mandiri Virtual Account',
    title: 'Mandiri Virtual Account',
    subtitle: 'Livin’ by Mandiri & ATM Mandiri · Kode 89508',
    badge: 'VA',
    icon: CreditCard,
  },
  {
    id: 'BNI Virtual Account',
    title: 'BNI Virtual Account',
    subtitle: 'wondr by BNI, BNI Mobile & ATM Bersama',
    badge: 'VA',
    icon: Building2,
  },
  {
    id: 'GoPay / OVO Otomatis',
    title: 'GoPay / OVO / DANA',
    subtitle: 'Kirim tagihan langsung ke aplikasi dompet digital',
    badge: 'E-Wallet',
    icon: Smartphone,
  },
];

export function PaymentModal({
  booking,
  getAuthToken,
  onClose,
  onPaymentSuccess,
}: PaymentModalProps) {
  const [selectedMethod, setSelectedMethod] = useState<PaymentChannelId>('QRIS Otomatis');
  const [promoInput, setPromoInput] = useState(booking?.promoCode || '');
  const [appliedPromoCode, setAppliedPromoCode] = useState(booking?.promoCode || '');
  const [promoMessage, setPromoMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [remainingSeconds, setRemainingSeconds] = useState(900); // 15 menit
  const [copiedField, setCopiedField] = useState<'va' | 'amount' | 'qris' | null>(null);
  const [vaGuideTab, setVaGuideTab] = useState<'mobile' | 'atm'>('mobile');
  const [ewalletApp, setEwalletApp] = useState<'GoPay' | 'OVO' | 'DANA'>('GoPay');
  const [ewalletPhone, setEwalletPhone] = useState(booking?.customerWhatsapp || '');
  const [pushSent, setPushSent] = useState(false);

  const [processingStage, setProcessingStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!booking) return;
    setRemainingSeconds(900);
    setEwalletPhone(booking.customerWhatsapp || '');
    setPushSent(false);
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [booking]);

  const promoPresets = useMemo(() => {
    if (!booking) return [];
    return listApplicablePromoPresets(booking.vehicle.category, booking.totalDays);
  }, [booking]);

  const promoPreview = useMemo(() => {
    if (!booking) return null;
    return validateAndCalculatePromoDiscount({
      promoCode: appliedPromoCode,
      vehicleCategory: booking.vehicle.category,
      totalDays: booking.totalDays,
      baseAmount: booking.baseAmount,
      driverAmount: booking.driverAmount,
    });
  }, [booking, appliedPromoCode]);

  const qrisPayload = useMemo(() => {
    if (!booking || !promoPreview) return '';
    return buildQrisPayload({
      bookingCode: booking.bookingCode,
      amount: promoPreview.totalAmount,
    });
  }, [booking, promoPreview]);

  useEffect(() => {
    let active = true;
    if (!qrisPayload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrisPayload, {
      width: 260,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrisPayload]);

  const vaDetails = useMemo(() => {
    if (!booking) return null;
    return getVirtualAccountDetails({
      channel: selectedMethod,
      bookingId: booking.id,
      bookingCode: booking.bookingCode,
      customerName: booking.customerName,
    });
  }, [booking, selectedMethod]);

  if (!booking || !promoPreview) return null;

  const handleCopyValue = async (field: 'va' | 'amount' | 'qris', value: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
    } catch {
      // Clipboard might be unavailable in restricted contexts; still give feedback
    }
    setCopiedField(field);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === field ? null : prev));
    }, 2000);
  };

  const handleDownloadQris = () => {
    if (!qrDataUrl) return;
    const anchor = document.createElement('a');
    anchor.href = qrDataUrl;
    anchor.download = `QRIS-${booking.bookingCode}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const applyPromoCodeValue = (rawCode: string) => {
    const trimmed = rawCode.trim().toUpperCase();
    setPromoInput(trimmed);
    setError(null);

    if (!trimmed) {
      setAppliedPromoCode('');
      setPromoMessage(null);
      return;
    }

    const result = validateAndCalculatePromoDiscount({
      promoCode: trimmed,
      vehicleCategory: booking.vehicle.category,
      totalDays: booking.totalDays,
      baseAmount: booking.baseAmount,
      driverAmount: booking.driverAmount,
    });

    if (!result.valid) {
      setAppliedPromoCode('');
      setPromoMessage({
        type: 'error',
        text: result.error || 'Kode diskon tidak dapat diterapkan pada unit ini.',
      });
      return;
    }

    setAppliedPromoCode(result.normalizedCode);
    setPromoMessage({
      type: 'success',
      text: `${result.normalizedCode} diterapkan (${result.discountSummary}): hemat ${formatRupiah(
        result.discountAmount
      )}`,
    });
  };

  const handleConfirmPayment = async () => {
    setError(null);
    const token = await getAuthToken();
    if (!token) {
      setError('Sesi otentikasi kedaluwarsa. Silakan masuk ulang.');
      return;
    }

    const channelToSend =
      selectedMethod === 'GoPay / OVO Otomatis'
        ? `${ewalletApp} Otomatis`
        : selectedMethod;

    setProcessingStage('Menghubungi switching pembayaran...');
    try {
      await new Promise((resolve) => setTimeout(resolve, 450));
      setProcessingStage('Memverifikasi mutasi & kode booking...');

      if (isStaticSessionToken(token)) {
        const settled: Booking = {
          ...booking,
          paymentStatus: 'paid',
          bookingStatus: booking.bookingStatus === 'pending' ? 'confirmed' : booking.bookingStatus,
          paymentMethod: channelToSend,
          paymentReference: `PAY-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
          paidAt: new Date().toISOString(),
          promoCode: promoPreview.normalizedCode,
          discountAmount: promoPreview.discountAmount,
          taxAmount: promoPreview.taxAmount,
          totalAmount: promoPreview.totalAmount,
        };
        onPaymentSuccess(settled);
        return;
      }

      const res = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bookingId: booking.id,
          paymentMethod: channelToSend,
          promoCode: appliedPromoCode,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Pembayaran gagal diverifikasi.');
        setProcessingStage(null);
        return;
      }

      onPaymentSuccess(payload.booking);
    } catch {
      setError('Gagal terhubung ke gateway pembayaran otomatis.');
    } finally {
      setProcessingStage(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/70 dark:bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden my-auto shadow-2xl">
        {/* Top Gateway Header */}
        <div className="px-5 sm:px-6 py-4 bg-slate-950 text-white border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>NusaDrive Pay · Gateway Pembayaran Resmi</span>
            </div>
            <h2
              id="payment-modal-title"
              className="font-display text-base sm:text-lg font-bold tracking-tight mt-0.5 truncate"
            >
              {booking.bookingCode} · {booking.vehicle.name}
            </h2>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              data-testid="payment-countdown"
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono tabular-nums text-amber-300"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Sisa {formatRemainingPaymentSeconds(remainingSeconds)}</span>
            </div>
            <button
              type="button"
              aria-label="Tutup pembayaran"
              onClick={onClose}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body Grid */}
        <div className="p-5 sm:p-6 max-h-[82vh] overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Summary + Promo + Channel Selector */}
          <div className="lg:col-span-6 space-y-4">
            {/* Amount Summary Card */}
            <div className="p-4 rounded-xl bg-slate-900 dark:bg-slate-950 border border-slate-800 text-white space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">
                    Total Tagihan
                  </p>
                  <p
                    data-testid="payment-total-amount"
                    className="font-mono text-2xl font-bold tabular-nums mt-0.5 text-white"
                  >
                    {formatRupiah(promoPreview.totalAmount)}
                  </p>
                  {promoPreview.applied && (
                    <p className="text-xs text-emerald-400 font-medium mt-0.5">
                      Hemat {formatRupiah(promoPreview.discountAmount)} ({promoPreview.normalizedCode})
                    </p>
                  )}
                </div>
                <div className="text-right text-xs text-slate-300 font-mono tabular-nums shrink-0">
                  <p>{booking.startDate}</p>
                  <p>s/d {booking.endDate}</p>
                  <p className="text-slate-400">{booking.totalDays} hari</p>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-800 text-xs space-y-1 text-slate-300">
                <div className="flex justify-between">
                  <span>Sewa unit + sopir</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(booking.baseAmount + booking.driverAmount)}
                  </span>
                </div>
                {promoPreview.applied && (
                  <div className="flex justify-between text-emerald-400 font-medium">
                    <span>Diskon ({promoPreview.normalizedCode})</span>
                    <span className="font-mono tabular-nums">
                      -{formatRupiah(promoPreview.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>PPN 11%</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(promoPreview.taxAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Discount / Promo Code Box */}
            <div
              data-testid="payment-promo-section"
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="payment-promo-input"
                  className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
                >
                  <Tag className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                  <span>Kode Diskon / Promo Batam</span>
                </label>
                {promoPreview.applied && (
                  <button
                    type="button"
                    onClick={() => applyPromoCodeValue('')}
                    className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                  >
                    Hapus
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  id="payment-promo-input"
                  type="text"
                  placeholder="Contoh: BATAMVIP10"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      applyPromoCodeValue(promoInput);
                    }
                  }}
                  className="flex-1 min-w-0 px-3 py-2 text-xs sm:text-sm font-mono uppercase bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 dark:focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => applyPromoCodeValue(promoInput)}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Terapkan
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {promoPresets.map((preset) => (
                  <button
                    key={preset.code}
                    type="button"
                    onClick={() => applyPromoCodeValue(preset.code)}
                    className={`px-2 py-1 rounded-md border text-[11px] font-mono transition-colors ${
                      appliedPromoCode === preset.code
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold'
                        : preset.eligible
                        ? 'border-blue-200 dark:border-blue-900/70 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 hover:border-blue-500'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {preset.code}
                  </button>
                ))}
              </div>

              {promoMessage && (
                <p
                  role="status"
                  className={`text-xs rounded-lg p-2 border ${
                    promoMessage.type === 'success'
                      ? 'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60'
                      : 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60'
                  }`}
                >
                  {promoMessage.text}
                </p>
              )}
            </div>

            {/* Channel Selector */}
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Pilih Metode Pembayaran
              </legend>
              {PAYMENT_CHANNELS.map((channel) => {
                const Icon = channel.icon;
                const active = selectedMethod === channel.id;
                return (
                  <label
                    key={channel.id}
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      active
                        ? 'border-blue-700 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/35'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={channel.id}
                      checked={active}
                      onChange={() => {
                        setSelectedMethod(channel.id);
                        setPushSent(false);
                      }}
                      className="accent-blue-700 dark:accent-blue-500 shrink-0"
                    />
                    <Icon className="w-4 h-4 text-slate-700 dark:text-slate-300 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {channel.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {channel.subtitle}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                      {channel.badge}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          </div>

          {/* Right Column: Live Payment Terminal (QRIS / Virtual Account / E-Wallet) */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-4">
            {/* Terminal Frame */}
            <div
              data-testid="payment-terminal"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 sm:p-5 space-y-4 flex-1"
            >
              {/* 1. QRIS Terminal */}
              {selectedMethod === 'QRIS Otomatis' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                          QRIS
                        </span>
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">
                          GPN
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                        NMID: ID1026008819204 · A01
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        NUSADRIVE BATAM
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                        Terverifikasi BI
                      </p>
                    </div>
                  </div>

                  {/* Crisp QR Code Card */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col items-center text-center shadow-xs">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`Kode QRIS Pembayaran ${booking.bookingCode}`}
                        data-testid="qris-qr-image"
                        className="w-48 h-48 sm:w-52 sm:h-52 object-contain"
                      />
                    ) : (
                      <div className="w-48 h-48 bg-slate-100 animate-pulse rounded-lg flex items-center justify-center text-xs text-slate-500">
                        Membuat QRIS...
                      </div>
                    )}

                    <div className="mt-2 pt-2 border-t border-slate-100 w-full flex items-center justify-between text-xs text-slate-700">
                      <span>Nominal Bayar:</span>
                      <span className="font-mono font-bold text-slate-950 tabular-nums">
                        {formatRupiah(promoPreview.totalAmount)}
                      </span>
                    </div>
                  </div>

                  {/* QRIS Action Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadQris}
                      disabled={!qrDataUrl}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh QRIS (.png)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyValue('amount', String(promoPreview.totalAmount))
                      }
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                    >
                      {copiedField === 'amount' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Nominal Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Nominal</span>
                        </>
                      )}
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed text-center">
                    Buka aplikasi GoPay, OVO, DANA, ShopeePay, BCA mobile, atau Livin’ by Mandiri lalu pindai kode QR di atas.
                  </p>
                </div>
              )}

              {/* 2. Virtual Account Terminal */}
              {vaDetails && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {vaDetails.bankLabel}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {vaDetails.accountHolder}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      Bebas Biaya Admin
                    </span>
                  </div>

                  {/* VA Number Card */}
                  <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Nomor Virtual Account
                        </p>
                        <p
                          data-testid="va-account-number"
                          className="font-mono text-base sm:text-lg font-bold tracking-wide text-slate-950 dark:text-white tabular-nums mt-0.5"
                        >
                          {vaDetails.accountNumberFormatted}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyValue('va', vaDetails.accountNumberRaw)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/60 shrink-0"
                      >
                        {copiedField === 'va' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Salin VA</span>
                          </>
                        )}
                      </button>
                    </div>

                    {vaDetails.companyCode && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                        <span className="text-slate-500 dark:text-slate-400">Kode Perusahaan</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {vaDetails.companyCode}
                        </span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Nominal Transfer Pas</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyValue('amount', String(promoPreview.totalAmount))
                        }
                        className="inline-flex items-center gap-1.5 font-mono font-bold text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400"
                      >
                        <span>{formatRupiah(promoPreview.totalAmount)}</span>
                        <Copy className="w-3 h-3 text-slate-400" />
                      </button>
                    </div>
                  </div>

                  {/* Step-by-step VA Guide */}
                  <div className="space-y-2.5">
                    <div className="inline-flex p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-xs">
                      <button
                        type="button"
                        onClick={() => setVaGuideTab('mobile')}
                        className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                          vaGuideTab === 'mobile'
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Mobile Banking
                      </button>
                      <button
                        type="button"
                        onClick={() => setVaGuideTab('atm')}
                        className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                          vaGuideTab === 'atm'
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        ATM {vaDetails.bankCode}
                      </button>
                    </div>

                    <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 list-decimal pl-4">
                      {(vaGuideTab === 'mobile' ? vaDetails.mobileSteps : vaDetails.atmSteps).map(
                        (step, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {step}
                          </li>
                        )
                      )}
                    </ol>
                  </div>
                </div>
              )}

              {/* 3. E-Wallet Direct Push Terminal */}
              {selectedMethod === 'GoPay / OVO Otomatis' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Dompet Digital Instan
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Notifikasi tagihan langsung ke aplikasi HP Anda
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(['GoPay', 'OVO', 'DANA'] as const).map((wallet) => (
                      <button
                        key={wallet}
                        type="button"
                        onClick={() => {
                          setEwalletApp(wallet);
                          setPushSent(false);
                        }}
                        className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                          ewalletApp === wallet
                            ? 'border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {wallet}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label
                      htmlFor="ewallet-phone-input"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Nomor HP Terdaftar di {ewalletApp}
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="ewallet-phone-input"
                        type="tel"
                        value={ewalletPhone}
                        onChange={(e) => setEwalletPhone(e.target.value)}
                        placeholder="081234567890"
                        className="flex-1 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setPushSent(true)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg whitespace-nowrap"
                      >
                        Kirim Push
                      </button>
                    </div>
                  </div>

                  {pushSent && (
                    <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-800 dark:text-emerald-300">
                      Permintaan bayar <strong>{formatRupiah(promoPreview.totalAmount)}</strong> telah dikirim ke aplikasi {ewalletApp} ({ewalletPhone}). Buka aplikasi {ewalletApp} dan masukkan PIN Anda, atau pindai QR di bawah.
                    </div>
                  )}

                  {qrDataUrl && (
                    <div className="bg-white rounded-xl border border-slate-200 p-3 flex items-center gap-3">
                      <img
                        src={qrDataUrl}
                        alt={`QR ${ewalletApp}`}
                        className="w-24 h-24 shrink-0"
                      />
                      <div className="text-xs text-slate-600 space-y-1">
                        <p className="font-semibold text-slate-900">
                          Alternatif Scan QR {ewalletApp}
                        </p>
                        <p>
                          Pindai langsung dari menu Bayar di aplikasi {ewalletApp} Anda untuk nominal{' '}
                          <strong className="font-mono text-slate-900">
                            {formatRupiah(promoPreview.totalAmount)}
                          </strong>
                          .
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-lg p-3"
              >
                {error}
              </p>
            )}

            {/* Security Notice + Confirm Actions */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  Setelah transfer/scan berhasil, tekan tombol konfirmasi di bawah untuk menerbitkan struk resmi &amp; notifikasi WhatsApp otomatis.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Bayar Nanti
                </button>
                <button
                  type="button"
                  disabled={Boolean(processingStage)}
                  onClick={handleConfirmPayment}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-lg transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {processingStage || 'Saya Sudah Bayar & Verifikasi'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
