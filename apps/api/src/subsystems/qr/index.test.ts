import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { generateVietQR } from './index'

const profile = { bankBin: '970422', accountNumber: '0123456789', accountName: 'NGUYEN VAN A' }

test('VietQR · đối chiếu payload mẫu và đọc lại ảnh PNG bằng bộ giải mã độc lập', async () => {
  // Reference fixture https://gpmpay.com/blog/tao-ma-vietqr-dong
  const expected =
    '00020101021238540010A00000072701240006970422011001234567890208QRIBFTTA' +
    '530370454062590005802VN62120808DH10293863048FD7'
  const { image, payload } = await generateVietQR(profile, '259000', 'DH102938')
  assert.equal(payload, expected)
  const prefix = 'data:image/png;base64,'
  assert.ok(image.startsWith(prefix))
  const png = PNG.sync.read(Buffer.from(image.slice(prefix.length), 'base64'))
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
  assert.equal(decoded?.data, expected)
})

test('VietQR · giữ số 0 đầu tài khoản và CRC đủ bốn ký tự', async () => {
  const receive = { ...profile, bankBin: '970403', accountNumber: '0011012345678' }
  const qr = await generateVietQR(receive, '44098', 'LS-F6A3B579')
  // The checksum was independently calculated with binascii.crc_hqx(data, 0xffff).
  assert.equal(
    qr.payload,
    '00020101021238570010A00000072701270006970403011300110123456780208QRIBFTTA' +
      '53037045405440985802VN62150811LS-F6A3B57963040ECF',
  )
})

test('VietQR · từ chối dữ liệu hồ sơ thiếu và sai định dạng', async () => {
  await assert.rejects(generateVietQR({ ...profile, accountName: ' ' }, '1', 'A'), /Thiếu/)
  await assert.rejects(generateVietQR({ ...profile, bankBin: '9704xx' }, '1', 'A'), /BIN/)
  for (const accountNumber of ['', '1'.repeat(20), '123 456', '123.45']) {
    await assert.rejects(generateVietQR({ ...profile, accountNumber }, '1', 'A'), /tài khoản/)
  }
})

test('VietQR · từ chối số tiền và nội dung không thể mã hóa an toàn', async () => {
  for (const amount of ['0', '-1', '01', '500000000', '1e4', '10000.00', '99999999999999']) {
    await assert.rejects(generateVietQR(profile, amount, 'LS123'), /Số tiền/)
  }
  for (const ref of ['', 'LS' + '1'.repeat(24), 'LS123\n6304', 'LS-🍱']) {
    await assert.rejects(generateVietQR(profile, '44000', ref), /Mã chuyển khoản/)
  }
})
