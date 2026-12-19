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

  await page.getByRole('button', { name: 'Quay ngay' }).click()
  const dialog = page.getByRole('dialog', { name: 'Quay món' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Đang quay…')
  await expect(dialog.locator('.reel-tile')).toHaveCount(56)
  // The panel already knows the pick, so its label changed to "Quay lại" and stays locked during the reel.
  await expect(page.getByRole('button', { name: 'Quay lại' })).toBeDisabled()

  // Clicking the backdrop skips straight to the result popup.
  await dialog.click({ position: { x: 20, y: 20 } })
  await expect(dialog).toContainText('Món nhóm vừa quay')
  await expect(dialog.locator('.reel-tile.winner')).toHaveCount(1)
  const winner = (await dialog.locator('.reel-tile.winner strong').innerText()).trim()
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
  // ShopeeFood needs a delivery area: the button reveals a chooser, then the direct link appears.
  await dialog.getByRole('button', { name: 'ShopeeFood', exact: true }).click()
  const areaSelect = dialog.getByLabel('Khu vực giao hàng ShopeeFood')
  await expect(areaSelect).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Tìm trên ShopeeFood' })).toBeDisabled()
  await areaSelect.selectOption('ha-noi')
  const shopee = new URL((await dialog.getByRole('link', { name: 'Tìm trên ShopeeFood' }).getAttribute('href'))!)
  expect(shopee.origin + shopee.pathname).toBe('https://shopeefood.vn/ha-noi/danh-sach-dia-diem-giao-tan-noi')
  expect(shopee.searchParams.get('q')).toBe(winner)
  expect(await page.evaluate(() => localStorage.getItem('lunchsync:shopee-area'))).toBe('ha-noi')

  await dialog.getByRole('button', { name: 'Đóng' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { name: winner })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Chọn ' + winner })).toBeVisible()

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
