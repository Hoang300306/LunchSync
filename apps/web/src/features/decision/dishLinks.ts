// Where to look for the rolled dish. The Maps and GrabFood URLs follow the same search entry
// points as the reference project in this workspace; ShopeeFood uses its public keyword path.
export function dishLinks(name: string) {
  const grabFood = new URLSearchParams({
    search: name,
    'support-deeplink': 'true',
    searchParameter: name,
  })
  return {
    maps: 'https://www.google.com/maps/search/' + encodeURIComponent(name + ' gần đây'),
    grabFood: 'https://food.grab.com/vn/vi/restaurants?' + grabFood.toString(),
    shopeeFood: 'https://shopeefood.vn/tim-kiem/' + encodeURIComponent(name),
  }
}
