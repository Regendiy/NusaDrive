export type PaymentChannelId =
  | 'QRIS Otomatis'
  | 'BCA Virtual Account'
  | 'Mandiri Virtual Account'
  | 'BNI Virtual Account'
  | 'GoPay / OVO Otomatis';

export interface VirtualAccountDetails {
  bankCode: string;
  bankLabel: string;
  accountNumberRaw: string;
  accountNumberFormatted: string;
  companyCode?: string;
  accountHolder: string;
  mobileSteps: string[];
  atmSteps: string[];
}

function formatTlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

/**
 * Computes standard EMVCo / QRIS CRC-16/CCITT-FALSE checksum (polynomial 0x1021, init 0xFFFF).
 */
export function computeCrc16Ccitt(payloadWithoutCrcValue: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payloadWithoutCrcValue.length; i += 1) {
    crc ^= payloadWithoutCrcValue.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Builds an EMVCo-compliant dynamic QRIS string for NusaDrive Batam.
 * Encodes exact transaction amount and booking code so dynamic promo updates regenerate a valid QR.
 */
export function buildQrisPayload(params: {
  bookingCode: string;
  amount: number;
  merchantName?: string;
  merchantCity?: string;
}): string {
  const cleanCode = (params.bookingCode || 'NDV-BATAM')
    .replace(/[^A-Za-z0-9-]/g, '')
    .slice(0, 20);
  const safeAmount = Math.max(0, Math.round(params.amount || 0));
  const merchantName = (params.merchantName || 'NUSADRIVE BATAM').slice(0, 25);
  const merchantCity = (params.merchantCity || 'BATAM').slice(0, 15);

  const merchantAccountInfo = [
    formatTlv('00', 'ID.CO.QRIS.WWW'),
    formatTlv('01', '936009143881920421'),
    formatTlv('02', 'ID1026008819204'),
    formatTlv('03', 'UME'),
  ].join('');

  const additionalData = formatTlv('01', cleanCode);

  const body = [
    formatTlv('00', '01'), // Payload format indicator
    formatTlv('01', '12'), // Dynamic QRIS
    formatTlv('26', merchantAccountInfo),
    formatTlv('52', '7512'), // Automobile Rental Agency MCC
    formatTlv('53', '360'), // IDR
    formatTlv('54', String(safeAmount)),
    formatTlv('58', 'ID'),
    formatTlv('59', merchantName),
    formatTlv('60', merchantCity),
    formatTlv('61', '29432'),
    formatTlv('62', additionalData),
  ].join('');

  const withCrcTag = `${body}6304`;
  const crc = computeCrc16Ccitt(withCrcTag);
  return `${withCrcTag}${crc}`;
}

export function formatAccountNumberGroups(rawDigits: string): string {
  return rawDigits.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ');
}

function buildBookingNumericSeed(bookingId: number, bookingCode: string): string {
  const codeHash = Array.from(bookingCode || 'NDV').reduce(
    (acc, ch, idx) => (acc * 31 + ch.charCodeAt(0) + idx) % 100000000,
    Math.max(1, bookingId) * 137
  );
  const idPart = String(Math.abs(bookingId) % 10000).padStart(4, '0');
  const hashPart = String(codeHash).padStart(8, '0').slice(-8);
  return `${idPart}${hashPart}`;
}

export function getVirtualAccountDetails(params: {
  channel: PaymentChannelId;
  bookingId: number;
  bookingCode: string;
  customerName: string;
}): VirtualAccountDetails | null {
  const seed = buildBookingNumericSeed(params.bookingId, params.bookingCode);
  const holder = `NUSADRIVE / ${(params.customerName || 'PELANGGAN').toUpperCase().slice(0, 18)}`;

  if (params.channel === 'BCA Virtual Account') {
    const raw = `88010${seed.slice(0, 11)}`;
    return {
      bankCode: 'BCA',
      bankLabel: 'BCA Virtual Account',
      accountNumberRaw: raw,
      accountNumberFormatted: formatAccountNumberGroups(raw),
      accountHolder: holder,
      mobileSteps: [
        'Buka aplikasi BCA mobile atau myBCA, lalu pilih menu m-Transfer.',
        'Pilih BCA Virtual Account dan masukkan nomor VA di atas.',
        'Pastikan nominal & nama penerima NUSADRIVE BATAM sudah sesuai (termasuk diskon bila ada), lalu masukkan PIN.',
      ],
      atmSteps: [
        'Masukkan kartu ATM BCA dan PIN Anda.',
        'Pilih Transaksi Lainnya > Transfer > Ke Rekening BCA Virtual Account.',
        'Masukkan nomor Virtual Account, periksa nominal, lalu tekan Ya.',
      ],
    };
  }

  if (params.channel === 'Mandiri Virtual Account') {
    const raw = `89508${seed.slice(0, 11)}`;
    return {
      bankCode: 'MANDIRI',
      bankLabel: 'Mandiri Virtual Account',
      accountNumberRaw: raw,
      accountNumberFormatted: formatAccountNumberGroups(raw),
      companyCode: '89508',
      accountHolder: holder,
      mobileSteps: [
        'Buka aplikasi Livin’ by Mandiri lalu ketuk menu Bayar.',
        'Cari penyedia jasa "NusaDrive / Xendit 89508" atau tempel nomor VA di atas.',
        'Periksa rincian tagihan sewa mobil Batam, lalu konfirmasi dengan MPIN.',
      ],
      atmSteps: [
        'Masukkan kartu ATM Mandiri, pilih Bayar/Beli > Multipayment.',
        'Masukkan Kode Perusahaan 89508 lalu masukkan Nomor Virtual Account.',
        'Konfirmasi jumlah pembayaran pada layar dan selesaikan transaksi.',
      ],
    };
  }

  if (params.channel === 'BNI Virtual Account') {
    const raw = `88108${seed.slice(0, 11)}`;
    return {
      bankCode: 'BNI',
      bankLabel: 'BNI Virtual Account',
      accountNumberRaw: raw,
      accountNumberFormatted: formatAccountNumberGroups(raw),
      accountHolder: holder,
      mobileSteps: [
        'Masuk ke aplikasi wondr by BNI atau BNI Mobile Banking.',
        'Pilih menu Transfer > Virtual Account Billing.',
        'Masukkan nomor BNI Virtual Account di atas dan verifikasi tagihan sebelum kirim.',
      ],
      atmSteps: [
        'Masukkan kartu ATM BNI, pilih Menu Lain > Transfer > Virtual Account Billing.',
        'Masukkan nomor Virtual Account dan pastikan nominal tagihan sesuai.',
        'Tekan Ya untuk memproses pembayaran otomatis.',
      ],
    };
  }

  return null;
}

export function formatRemainingPaymentSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
