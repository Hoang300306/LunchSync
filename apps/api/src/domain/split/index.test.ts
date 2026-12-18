import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultPolicy as defaults, type Policy } from '@lunchsync/contracts'
import { calculateSplit, splitItem } from './index'

const toDong = { roundingEnabled: false }
const proportionalShipping = { shippingMode: 'PROPORTIONAL' } as const
const equalVoucher = { voucherMode: 'EQUAL' } as const
const host = 'Host'
const users = [host, 'An', 'Bình', 'Chi']
const thirty: number[] = Array(30).fill(10000)

// Same order as tests/SPLIT-CASES.md. The receipt in #18 exceeds Number.MAX_SAFE_INTEGER.
type Scenario = [
  id: number,
  subtotals: number[],
  receipt: [number | string, number, number],
  due: number[],
  remainder: number,
  payments: number,
  overrides?: Partial<Policy>,
]

const scenarios: Scenario[] = [
  [1, [58000, 45000, 72000, 35000], [210000, 20000, 30000], [55000, 44000, 67000, 35000], -1000, 3],
  [2, [42200], [42000, 1750, 200], [44000], -450, 0],
  [3, [0, 20000, 20000], [40000, 1000, 0], [0, 21000, 21000], -1000, 2],
  [4, [30000, 0, 10000], [40000, 2000, 0], [31000, 0, 11000], 0, 1],
  [5, [40000, 60000], [90000, 10000, 10000], [37000, 53000], 0, 1],
  [6, [30000, 70000], [100000, 10000, 20000], [29000, 61000], 0, 1],
  [7, [30000, 70000], [100000, 10000, 20000], [23000, 67000], 0, 1, { ...proportionalShipping, ...equalVoucher }],
  [8, [30000, 70000], [100000, 10000, 20000], [27000, 63000], 0, 1, proportionalShipping],
  [9, [30000, 70000], [100000, 10000, 20000], [25000, 65000], 0, 1, equalVoucher],
  [10, [1499, 1500, 1501], [4500, 0, 0], [1000, 2000, 2000], -500, 2],
  [11, [1100, 2200, 3300], [6600, 0, 0], [1000, 2000, 3000], 600, 2],
  [12, [10000, 10000], [20000, 1, 0], [10001, 10001], -1, 1, toDong],
  [13, [10000, 10000, 10000], [30000, 1, 0], [10000, 10000, 10000], 1, 2, toDong],
  [14, thirty, [300000, 10000, 0], thirty, 10000, 29],
  [15, [1000, 9000], [10000, 120000, 0], [61000, 69000], 0, 1],
  [16, [20000, 20000], [40000, 2000, 42000], [0, 0], 0, 0],
  [17, [10000, 499], [10499, 0, 0], [10000, 0], 499, 0],
  [18, [10000, 10000], ['9007199254740993', 0, 0], [4503599627370497, 4503599627370497], -1, 1, toDong],
  [19, [10000, 90000], [100000, 2000, 95000], [2000, 6000], -1000, 1],
  [20, [10000, 20000, 30000], [61500, 1000, 4000], [10000, 20000, 29000], -500, 2],
]

for (const [id, totals, [t, f, v], expected, remainder, payments, overrides] of scenarios) {
  test('Split ' + id + ' · ' + totals.length + ' người, ' + payments + ' khoản thu', () => {
    const subtotals = Object.fromEntries(totals.map((n, i) => [users[i] ?? 'guest-' + i, String(n)]))
    const receipt = { tFood: String(t), fShip: String(f), vApp: String(v) }
    const result = calculateSplit(subtotals, receipt, { ...defaults, ...overrides }, host)
    const total = BigInt(t) + BigInt(f) - BigInt(v)
    assert.deepEqual(
      result.shares.map((s) => s.participantId),
      Object.keys(subtotals),
    )
    assert.deepEqual(
      result.shares.map((s) => s.subtotal),
      totals.map(String),
    )
    assert.deepEqual(
      result.shares.map((s) => s.amountDue),
      expected.map(String),
    )
    assert.equal(result.rHost, String(remainder))
    assert.equal(result.receiptTotal, total.toString())
    const payable = result.shares.filter((s) => s.participantId !== host && BigInt(s.amountDue) > 0n)
    assert.equal(payable.length, payments)
    assert.equal(payable.reduce((sum, s) => sum + BigInt(s.amountDue), 0n) + BigInt(result.hostCost), total)
    assert.deepEqual(JSON.parse(JSON.stringify(result)), result)
    if (id === 1) {
      assert.equal(result.hostCost, '54000')
      assert.deepEqual(
        result.shares.map((s) => s.voucher),
        ['8286', '6429', '10286', '5000'],
      )
      assert.deepEqual(
        result.shares.map((s) => s.shipping),
        Array(4).fill('5000'),
      )
    }
  })
}

const basic = { tFood: '10000', fShip: '0', vApp: '0' }

test('Split 21 · từ chối tổng tiền món bằng 0', () => {
  assert.throws(() => calculateSplit({ Host: '0', An: '0' }, basic, defaults, host), /lớn hơn 0/)
})

test('Split 22 · từ chối phần âm trước khi làm tròn', () => {
  assert.throws(
    () =>
      calculateSplit(
        { Host: '1000', An: '99000' },
        { ...basic, tFood: '100000', vApp: '2002' },
        { ...defaults, ...equalVoucher },
        host,
      ),
    /phần chia âm/,
  )
})

test('Split 23 · chia 2 đồng dư cho người vào phòng trước', () => {
  const item = splitItem(10001n, [host, 'An', 'Bình'])
  assert.deepEqual(item, { Host: 3334n, An: 3334n, Bình: 3333n })
  const subtotals = Object.fromEntries(Object.entries(item).map(([id, n]) => [id, n.toString()]))
  const result = calculateSplit(subtotals, { ...basic, tFood: '10001' }, { ...defaults, ...toDong }, host)
  assert.deepEqual(
    result.shares.map((s) => s.amountDue),
    ['3334', '3334', '3333'],
  )
  assert.equal(result.rHost, '0')
})

test('Split 24 · người nhập món không thuộc nhóm chia', () => {
  const item = splitItem(2n * 5250n, ['An', 'Bình'])
  assert.deepEqual(item, { An: 5250n, Bình: 5250n })
  const subtotals = { Host: '20000', An: String(item.An), Bình: String(item.Bình) }
  const result = calculateSplit(subtotals, { ...basic, tFood: '30500', fShip: '1500' }, defaults, host)
  assert.deepEqual(
    result.shares.map((s) => s.amountDue),
    ['21000', '6000', '6000'],
  )
  assert.equal(result.rHost, '-1000')
})

test('Split 25 · không cho lưu món chung khi chưa chọn ai', () => {
  assert.throws(() => splitItem(30000n, []), /ít nhất một người/)
})

test('Từ chối danh sách trùng người và tiền món âm', () => {
  assert.throws(() => splitItem(1n, ['An', 'An']), /trùng/)
  assert.throws(() => splitItem(-1n, ['An']), /âm/)
})

test('Kiểm tra chính sách, số nguyên VND và trần voucher', () => {
  for (const value of ['1.5', '1e3', '1 000', '', '-1', '9223372036854775808']) {
    assert.throws(() => calculateSplit({ An: '1' }, { ...basic, fShip: value }, defaults, host), /VND/)
  }
  assert.throws(() => calculateSplit({ An: '1' }, { ...basic, vApp: '10001' }, defaults, host), /Voucher/)
  for (const roundingUnit of [0, -1, 0.1, 2 ** 31]) {
    assert.throws(() => calculateSplit({ An: '1' }, basic, { ...defaults, roundingUnit }, host), /đơn vị/)
  }
})

test('Host không có trong danh sách đặt, làm tròn đến đơn vị cấu hình', () => {
  const result = calculateSplit(
    { An: '300', Bình: '700' },
    { ...basic, tFood: '1200' },
    { ...defaults, roundingUnit: 500 },
    host,
  )
  assert.deepEqual(
    result.shares.map((s) => s.food),
    ['360', '840'],
  )
  assert.deepEqual(
    result.shares.map((s) => s.amountDue),
    ['500', '1000'],
  )
  assert.equal(result.hostCost, '-300')
})
