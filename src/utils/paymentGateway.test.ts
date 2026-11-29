import test from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import {
  buildQrisPayload,
  computeCrc16Ccitt,
  formatRemainingPaymentSeconds,
  getVirtualAccountDetails,
} from './paymentGateway';

test('computeCrc16Ccitt computes standard CCITT-FALSE checksum', () => {
  assert.equal(computeCrc16Ccitt('123456789'), '29B1');
});

test('buildQrisPayload generates valid EMVCo QRIS payload with dynamic amount and valid CRC', () => {
  const payload = buildQrisPayload({
    bookingCode: 'NDV-20261129-A1B2',
    amount: 999000,
  });

  assert.ok(payload.startsWith('000201010212'));
  assert.ok(payload.includes('ID.CO.QRIS.WWW'));
  assert.ok(payload.includes('5406999000'));
  assert.ok(payload.includes('NUSADRIVE BATAM'));
  assert.ok(payload.includes('NDV-20261129-A1B2'));

  const bodyWithTag = payload.slice(0, -4);
  const embeddedCrc = payload.slice(-4);
  assert.equal(embeddedCrc, computeCrc16Ccitt(bodyWithTag));
});

test('buildQrisPayload updates payload and checksum when discount changes amount', () => {
  const regular = buildQrisPayload({ bookingCode: 'NDV-01', amount: 1110000 });
  const discounted = buildQrisPayload({ bookingCode: 'NDV-01', amount: 999000 });
  assert.notEqual(regular, discounted);
});

test('QRCode.toDataURL renders scannable PNG data URL from QRIS payload', async () => {
  const payload = buildQrisPayload({
    bookingCode: 'NDV-20261129-A1B2',
    amount: 999000,
  });
  const dataUrl = await QRCode.toDataURL(payload, { width: 260, margin: 2 });
  assert.ok(dataUrl.startsWith('data:image/png;base64,'));
  assert.ok(dataUrl.length > 500);
});

test('getVirtualAccountDetails returns bank-specific VA numbers and steps', () => {
  const bca = getVirtualAccountDetails({
    channel: 'BCA Virtual Account',
    bookingId: 12,
    bookingCode: 'NDV-2026-AB12',
    customerName: 'Rizky Pratama',
  });
  assert.ok(bca);
  assert.ok(bca.accountNumberRaw.startsWith('88010'));
  assert.equal(bca.accountNumberRaw.length, 16);
  assert.ok(bca.mobileSteps.length >= 3);

  const mandiri = getVirtualAccountDetails({
    channel: 'Mandiri Virtual Account',
    bookingId: 12,
    bookingCode: 'NDV-2026-AB12',
    customerName: 'Rizky Pratama',
  });
  assert.equal(mandiri?.companyCode, '89508');

  const bni = getVirtualAccountDetails({
    channel: 'BNI Virtual Account',
    bookingId: 12,
    bookingCode: 'NDV-2026-AB12',
    customerName: 'Rizky Pratama',
  });
  assert.ok(bni);
  assert.ok(bni.accountNumberRaw.startsWith('88108'));

  const qris = getVirtualAccountDetails({
    channel: 'QRIS Otomatis',
    bookingId: 12,
    bookingCode: 'NDV-2026-AB12',
    customerName: 'Rizky Pratama',
  });
  assert.equal(qris, null);
});

test('formatRemainingPaymentSeconds formats MM:SS cleanly', () => {
  assert.equal(formatRemainingPaymentSeconds(900), '15:00');
  assert.equal(formatRemainingPaymentSeconds(65), '01:05');
  assert.equal(formatRemainingPaymentSeconds(-5), '00:00');
});
