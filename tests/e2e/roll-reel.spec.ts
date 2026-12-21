import { test, expect } from '@playwright/test'

// The default config emulates reduced motion; this file exercises the full reel and its sound toggle.
test.use({ reducedMotion: 'no-preference' })

test('Rolling a dish plays the reel, can be skipped and lands on the server pick', async ({ page }) => {
  const errors: string[] = []
  const audio: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (response.status() === 200 && /\.(wav|mp3)(\?|$)/i.test(response.url())) audio.push(response.url())
  })
  await page.goto('/')
  const created = await (
    await page.request.post('/api/rooms', {
      data: {
        displayName: 'Minh',
        name: 'Bữa trưa quay món',
        cutOffTime: new Date(Date.now() + 3600_000).toISOString(),
      },
    })
  ).json()
  const id: string = created.id
  expect((await page.request.post('/api/rooms/' + id + '/open', { data: {} })).ok()).toBeTruthy()

  await page.goto('/rooms/' + id + '/decision')
  const soundOn = page.getByRole('button', { name: 'Tắt tiếng khi quay' })
  await expect(soundOn).toBeVisible()
  await soundOn.click()
  const soundOff = page.getByRole('button', { name: 'Bật tiếng khi quay' })
  await expect(soundOff).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('lunchsync:roll-sound'))).toBe('off')
  await soundOff.click()
  await expect(soundOn).toBeVisible()

  // Category pills: the header button clears them all, and each pill toggles itself.
  const clearAll = page.getByRole('button', { name: 'Bỏ chọn tất cả' })
  await expect(clearAll).toBeVisible()
  await expect(page.getByRole('button', { name: 'Bánh mì', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await clearAll.click()
  for (const toggle of await page.locator('.category-toggle').all()) {
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  }
  await expect(page.getByRole('button', { name: 'Chọn tất cả' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Quay ngay' })).toBeDisabled()
  await expect(page.getByText('Chọn ít nhất một nhóm món để quay.')).toBeVisible()
  await page.getByRole('button', { name: 'Bún', exact: true }).click()
  await page.getByRole('button', { name: 'Cơm', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Bún', exact: true })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Xem món nhóm Bún' }).click()
  const dishesDialog = page.getByRole('dialog', { name: 'Món nhóm Bún' })
  await expect(dishesDialog).toBeVisible()
  await expect(dishesDialog).toContainText('Bún bò Huế')
  await dishesDialog.getByRole('button', { name: 'Đóng', exact: true }).click()
  await expect(dishesDialog).toBeHidden()

  const [rollRequest] = await Promise.all([
    page.waitForRequest((req) => req.url().endsWith('/roll') && req.method() === 'POST'),
    page.getByRole('button', { name: 'Quay ngay' }).click(),
  ])
  expect((rollRequest.postDataJSON() as { categories: string[] }).categories.sort()).toEqual(['Bún', 'Cơm'])
  const dialog = page.getByRole('dialog', { name: 'Quay món' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Đang quay…')
  await expect(dialog.locator('.reel-tile')).toHaveCount(56)
  // The roll button stays locked during the reel; the label changes to "Quay lần nữa" only after the reveal.
  await expect(page.getByRole('button', { name: 'Quay ngay' })).toBeDisabled()

  // Clicking the backdrop skips straight to the result popup.
  await dialog.click({ position: { x: 20, y: 20 } })
  await expect(dialog).toContainText('Món nhóm vừa quay')
  await expect(dialog.locator('.reel-tile.winner')).toHaveCount(1)
  const winner = (await dialog.locator('.reel-tile.winner strong').innerText()).trim()
  const dishes = (await (await page.request.get('/api/dishes')).json()) as { name: string; category: string }[]
  expect(dishes.filter((d) => ['Bún', 'Cơm'].includes(d.category)).map((d) => d.name)).toContain(winner)
  await expect(dialog.getByRole('heading', { name: winner })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Chọn ' + winner })).toBeVisible()

  // The popup links to Maps, GrabFood and ShopeeFood searches for the rolled dish.
  await expect(dialog.getByRole('link', { name: /Google Maps/ })).toHaveAttribute(
    'href',
    'https://www.google.com/maps/search/' + encodeURIComponent(winner + ' gần đây'),
  )
  const grab = new URL((await dialog.getByRole('link', { name: /GrabFood/ }).getAttribute('href'))!)
  expect(grab.origin + grab.pathname).toBe('https://food.grab.com/vn/vi/restaurants')
  expect(grab.searchParams.get('search')).toBe(winner)
  expect(grab.searchParams.get('searchParameter')).toBe(winner)
  expect(grab.searchParams.get('support-deeplink')).toBe('true')
  // ShopeeFood needs a delivery area: the custom dropdown picks it, then the direct link appears.
  await dialog.getByRole('button', { name: 'ShopeeFood', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Tìm trên ShopeeFood' })).toBeDisabled()
  const areaTrigger = dialog.getByRole('button', { name: /Khu vực giao hàng ShopeeFood/ })
  await expect(areaTrigger).toBeVisible()
  await areaTrigger.click()
  await dialog.getByRole('option', { name: 'Hà Nội' }).click()
  await expect(areaTrigger).toContainText('Hà Nội')
  const shopee = new URL((await dialog.getByRole('link', { name: 'Tìm trên ShopeeFood' }).getAttribute('href'))!)
  expect(shopee.origin + shopee.pathname).toBe('https://shopeefood.vn/ha-noi/danh-sach-dia-diem-giao-tan-noi')
  expect(shopee.searchParams.get('q')).toBe(winner)
  expect(await page.evaluate(() => localStorage.getItem('lunchsync:shopee-area'))).toBe('ha-noi')

  await dialog.getByRole('button', { name: 'Đóng' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { name: winner })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Chọn ' + winner })).toBeVisible()

  // The result card shows who rolled last, the roll count and the history popup.
  const historyButton = page.getByRole('button', { name: /^Lịch sử quay/ })
  await expect(historyButton).toContainText('(1)')
  await expect(page.getByText('Bạn vừa quay · Lần 1')).toBeVisible()
  await historyButton.click()
  const historyDialog = page.getByRole('dialog', { name: 'Lịch sử quay' })
  await expect(historyDialog).toContainText(winner)
  await expect(historyDialog).toContainText('Minh (bạn) · Lần 1')
  await expect(historyDialog).toContainText('Mới nhất')
  await historyDialog.getByRole('button', { name: 'Đóng', exact: true }).click()
  await expect(historyDialog).toBeHidden()

  // Rolling again appends a second entry and keeps the newest first.
  await page.getByRole('button', { name: 'Quay lần nữa' }).click()
  await expect(dialog).toBeVisible()
  await dialog.click({ position: { x: 20, y: 20 } })
  await expect(dialog).toContainText('Món nhóm vừa quay')
  await dialog.getByRole('button', { name: 'Đóng' }).click()
  await expect(dialog).toBeHidden()
  await expect(historyButton).toContainText('(2)')
  await expect(page.getByText('Bạn vừa quay · Lần 2')).toBeVisible()
  await historyButton.click()
  await expect(historyDialog.locator('li')).toHaveCount(2)
  await expect(historyDialog.locator('li').first()).toContainText('Mới nhất')
  await expect(historyDialog.locator('li').first()).toContainText('Lần 2')
  await historyDialog.getByRole('button', { name: 'Đóng', exact: true }).click()

  // Both sound samples are fetched and decode cleanly in the browser.
  const urls = [...new Set(audio)]
  expect(urls.some((url) => /\.wav$/i.test(url))).toBeTruthy()
  expect(urls.some((url) => /\.mp3$/i.test(url))).toBeTruthy()
  const durations = await page.evaluate(async (list) => {
    const ctx = new AudioContext()
    const result: number[] = []
    for (const url of list) {
      const bytes = await (await fetch(url)).arrayBuffer()
      const buffer = await ctx.decodeAudioData(bytes)
      result.push(Math.round(buffer.duration * 100) / 100)
    }
    await ctx.close()
    return result
  }, urls)
  expect(durations).toContain(0.15)
  expect(durations).toContain(4.12)
  expect(errors).toEqual([])
})

test('Other members see the dish only after the roller finishes or skips', async ({ page, browser }) => {
  await page.goto('/')
  const created = await (
    await page.request.post('/api/rooms', {
      data: {
        displayName: 'Minh',
        name: 'Bữa trưa chờ quay',
        cutOffTime: new Date(Date.now() + 3600_000).toISOString(),
      },
    })
  ).json()
  const id: string = created.id
  expect((await page.request.post('/api/rooms/' + id + '/open', { data: {} })).ok()).toBeTruthy()

  const guestContext = await browser.newContext()
  const guest = await guestContext.newPage()
  await guest.goto('/')
  expect((await guest.request.post('/api/rooms/join', { data: { pin: created.pin, displayName: 'An' } })).ok()).toBeTruthy()
  await guest.goto('/rooms/' + id + '/decision')
  await expect(guest.getByRole('heading', { name: 'Hôm nay ăn gì?' })).toBeVisible()

  await page.goto('/rooms/' + id + '/decision')
  await page.getByRole('button', { name: 'Quay ngay' }).click()
  const dialog = page.getByRole('dialog', { name: 'Quay món' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Đang quay…')

  // While the reel is still spinning, the guest sees neither the pick nor the notification.
  await guest.waitForTimeout(700)
  await expect(guest.getByRole('heading', { name: 'Hôm nay ăn gì?' })).toBeVisible()
  await expect(guest.getByText(/vừa quay/)).toHaveCount(0)
  await expect(guest.getByRole('button', { name: /^Lịch sử quay/ })).not.toContainText('(')

  // Skipping reveals the dish to the whole room at that moment.
  await dialog.click({ position: { x: 20, y: 20 } })
  await expect(dialog).toContainText('Món nhóm vừa quay')
  const winner = (await dialog.locator('.reel-tile.winner strong').innerText()).trim()
  await expect(guest.getByRole('heading', { name: winner })).toBeVisible()
  await expect(guest.getByText('Minh vừa quay ra ' + winner)).toBeVisible()
  await expect(guest.getByRole('button', { name: /^Lịch sử quay/ })).toContainText('(1)')

  await guest.getByRole('button', { name: /^Lịch sử quay/ }).click()
  const history = guest.getByRole('dialog', { name: 'Lịch sử quay' })
  await expect(history).toContainText('Minh · Lần 1')
  await expect(history).toContainText('Mới nhất')
  await guestContext.close()
})
