import type { Profile } from '@lunchsync/contracts'
import { toDataURL } from 'qrcode'

// NAPAS QR Switching v1.5.2, section 6.3.3. Only validated ASCII fields enter the payload.
function field(id: string, value: string): string {
  return id + String(value.length).padStart(2, '0') + value
}

function crc16(text: string): string {
  let crc = 0xffff
  for (const byte of Buffer.from(text, 'ascii')) {
    crc ^= byte << 8
    for (let i = 0; i < 8; i++) {
      crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff
    }
  }
  return crc.toString(16).padStart(4, '0').toUpperCase()
}

/** Generate the dynamic account-transfer QR entirely on the server. */
export async function generateVietQR(profile: Profile, amount: string, reference: string) {
  if (!profile || typeof profile.accountName !== 'string' || !profile.accountName.trim()) {
    throw new Error('Thiếu thông tin tài khoản nhận tiền.')
  }
  if (typeof profile.bankBin !== 'string' || !/^\d{6}$/.test(profile.bankBin)) {
    throw new Error('Mã BIN phải gồm 6 chữ số.')
  }
  if (typeof profile.accountNumber !== 'string' || !/^\d{1,19}$/.test(profile.accountNumber)) {
    throw new Error('Số tài khoản nhận tiền không hợp lệ.')
  }
  if (typeof amount !== 'string' || !/^[1-9]\d{0,8}$/.test(amount) || BigInt(amount) >= 500_000_000n) {
    throw new Error('Số tiền VietQR phải là số nguyên dương dưới 500 triệu đồng.')
  }
  if (typeof reference !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 -]{0,24}$/.test(reference)) {
    throw new Error('Mã chuyển khoản không hợp lệ.')
  }

  // The account name is displayed by the caller. It is not a routing field.
  const account = field('00', profile.bankBin) + field('01', profile.accountNumber)
  const network = field('00', 'A000000727') + field('01', account) + field('02', 'QRIBFTTA')
  const data = [
    field('00', '01'),
    field('01', '12'),
    field('38', network),
    field('53', '704'),
    field('54', amount),
    field('58', 'VN'),
    field('62', field('08', reference)),
    '6304',
  ].join('')
  const payload = data + crc16(data)
  const image = await toDataURL(payload, { errorCorrectionLevel: 'M', margin: 4, scale: 7 })
  return { payload, image }
}
