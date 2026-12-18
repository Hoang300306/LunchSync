import { test, expect, type Page } from '@playwright/test'

async function create(host: Page, title: string) {
  await host.goto('/')
  await host.getByRole('link', { name: 'Tạo phòng mới' }).click()
  await host.locator('[name=displayName]').fill('Minh')
  await host.locator('[name=name]').fill(title)
  await host.getByRole('button', { name: 'Tạo phòng', exact: true }).click()
  await expect(host.getByRole('heading', { name: title })).toBeVisible()
  return (await host.locator('.pin').first().innerText()).trim()
}

test('Host and a mobile guest vote, share an order, settle, dispute and close', async ({
  page: host,
  browser,
  baseURL,
}) => {
  const mobile = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const guest = await mobile.newPage()
  const errors: string[] = []
  for (const p of [guest, host]) p.on('pageerror', (err) => errors.push(err.message))
  const pin = await create(host, 'Bữa trưa nhóm 7')
  await host.getByRole('button', { name: 'Mời bằng QR' }).click()
  await expect(host.getByAltText('Mã QR vào phòng')).toBeVisible()
  await host.keyboard.press('Escape')

  await guest.goto('/')
  await guest.getByLabel('Mã phòng').fill(pin)
  await guest.getByRole('button', { name: 'Tham gia' }).click()
  await guest.locator('[name=displayName]').fill('An')
  await guest.getByRole('button', { name: 'Vào phòng' }).click()
  await expect(host.getByText('Thành viên (2)')).toBeVisible()
  await expect(guest.getByRole('button', { name: 'Mở đặt món' })).toHaveCount(0)

  await host.getByRole('link', { name: 'Tài khoản nhận tiền' }).click()
  await host.locator('[name=bankBin]').fill('970436')
  await host.locator('[name=accountNumber]').fill('00123456789')
  await host.locator('[name=accountName]').fill('TAI KHOAN MAU')
  await host.getByRole('button', { name: 'Lưu tài khoản' }).click()
  await host.getByRole('link', { name: 'Tạo bình chọn' }).click()
  await host.getByLabel('Quán 1', { exact: true }).fill('Bếp Xanh')
  await host.getByLabel('Quán 2', { exact: true }).fill('Cơm nhà')
  await host.getByRole('button', { name: 'Bắt đầu bình chọn' }).click()
  await guest.getByRole('button', { name: /Bếp Xanh/ }).click()
  await expect(host.getByRole('button', { name: /Bếp Xanh/ })).toContainText('1 phiếu')
  await host.getByRole('button', { name: 'Chốt bình chọn' }).click()
  await host.getByRole('button', { name: 'Chốt và mở đặt món' }).click()

  await guest.getByRole('button', { name: 'Thêm món' }).click()
  await guest.getByLabel('Tên món').fill('Gà nướng')
  await guest.getByLabel(/Đơn giá/).fill('81000')
  await guest.getByLabel('Ghi chú').fill('Ít cay')
  await guest.getByLabel('Chia món với mọi người').check()
  await guest.locator('input[name=shared]').first().check()
  await guest.getByRole('button', { name: 'Lưu món' }).click()
  await expect(host.getByText('Ít cay')).toBeVisible()
  await expect(host.getByText('40.500 ₫').first()).toBeVisible()
  await host.getByRole('button', { name: 'Chốt đơn', exact: true }).click()
  await host.getByRole('button', { name: 'Xác nhận chốt đơn' }).click()
  await host.getByRole('link', { name: 'Nhập hóa đơn' }).click()
  await host.getByRole('button', { name: 'Kiểm tra hóa đơn' }).click()
  await host.getByRole('button', { name: 'Xác nhận chia tiền' }).click()
  await expect(host.getByText(/chênh lệch làm tròn -1.000/)).toBeVisible()
  await guest.getByRole('link', { name: /Khoản của tôi.*41.000/ }).click()
  await expect(guest.getByAltText(/VietQR/)).toBeVisible()
  await expect(guest.getByText('00123456789')).toBeVisible()
  await guest.getByRole('button', { name: 'Tôi đã chuyển khoản' }).click()
  await host.getByRole('link', { name: 'Đối soát thanh toán' }).click()
  await host.getByRole('button', { name: 'Từ chối' }).click()
  await host.locator('input[name=reason]').fill('Chưa nhận được')
  await host.getByRole('button', { name: 'Gửi lý do' }).click()
  await expect(guest.getByText('Chưa nhận được')).toBeVisible()
  const image = await guest.getByAltText(/VietQR/).screenshot()
  await guest.locator('input[type=file]').setInputFiles({ name: 'demo.png', mimeType: 'image/png', buffer: image })
  await guest.getByRole('button', { name: 'Tôi đã chuyển khoản' }).click()
  const receipt = await host.getByRole('link', { name: 'Xem biên lai' }).getAttribute('href')
  const read = await host.request.get(receipt!)
  expect(read.headers()['content-type']).toContain('image/jpeg')
  await host.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await host.getByRole('button', { name: 'Xác nhận đã nhận tiền' }).click()
  for (const p of [host, guest]) {
    await expect(p.getByText('Đã đóng', { exact: true })).toBeVisible()
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  }
  const [download] = await Promise.all([
    guest.waitForEvent('download'),
    guest.getByRole('button', { name: 'Tải ảnh hóa đơn' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/\.png$/)
  await guest.getByRole('link', { name: 'Lịch sử', exact: true }).click()
  await expect(guest.getByText('Bữa trưa nhóm 7')).toBeVisible()
  expect(errors).toEqual([])
  await mobile.close()
})

test('Direct ordering path, reopen and cancel, including a reload', async ({ page }) => {
  const pin = await create(page, 'Phòng thử')
  await page.getByRole('link', { name: 'Quay món' }).click()
  await page.getByRole('button', { name: 'Quay ngay' }).click()
  await page.getByRole('button', { name: /^Chọn / }).click()
  await page.getByRole('button', { name: 'Mở đặt món' }).click()
  await page.getByRole('button', { name: 'Chốt đơn', exact: true }).click()
  await page.getByRole('button', { name: 'Xác nhận chốt đơn' }).click()
  await page.getByRole('link', { name: 'Mở lại đơn' }).click()
  await page.getByRole('button', { name: 'Mở lại đơn' }).click()
  await expect(page.getByRole('button', { name: 'Thêm món' })).toBeVisible()
  await page.reload()
  await page.getByRole('link', { name: 'Cài đặt phòng' }).click()
  await page.getByRole('button', { name: 'Hủy phòng' }).click()
  await page.getByRole('button', { name: 'Xác nhận hủy phòng' }).click()
  await expect(page.getByRole('heading', { name: 'Phòng đã hủy' })).toBeVisible()
  await page.goto('/join/' + pin)
  await page.getByRole('button', { name: 'Vào phòng' }).click()
  await expect(page.getByRole('alert')).toContainText('hết hạn')
})
