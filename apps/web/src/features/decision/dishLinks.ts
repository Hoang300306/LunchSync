import { shopeeAreas } from './shopeeAreas'

const SHOPEE_AREA_KEY = 'lunchsync:shopee-area'

// Where to look for the rolled dish. Maps and GrabFood follow the same search entry points
// as the reference project; ShopeeFood needs a delivery area and its "giao tận nơi" list URL.
export function dishLinks(name: string) {
  const grabFood = new URLSearchParams({
    search: name,
    'support-deeplink': 'true',
    searchParameter: name,
  })
  return {
    maps: 'https://www.google.com/maps/search/' + encodeURIComponent(name + ' gần đây'),
    grabFood: 'https://food.grab.com/vn/vi/restaurants?' + grabFood.toString(),
  }
}

export function shopeeFoodLink(name: string, areaSlug: string) {
  const query = new URLSearchParams({ q: name }).toString()
  return 'https://shopeefood.vn/' + areaSlug + '/danh-sach-dia-diem-giao-tan-noi?' + query
}

export function savedShopeeArea() {
  try {
    const value = localStorage.getItem(SHOPEE_AREA_KEY)
    return shopeeAreas.some((area) => area.slug === value) ? (value as string) : ''
  } catch {
    return ''
  }
}

export function saveShopeeArea(slug: string) {
  try {
    localStorage.setItem(SHOPEE_AREA_KEY, slug)
  } catch {
    // Private browsing can block storage; the choice then lasts until reload.
  }
}
