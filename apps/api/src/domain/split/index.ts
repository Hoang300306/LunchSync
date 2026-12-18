import type { Breakdown, Policy, Receipt } from '@lunchsync/contracts'

const maxVnd = 9_223_372_036_854_775_807n // PostgreSQL BIGINT

function parseVnd(value: string): bigint {
  if (typeof value !== 'string' || !/^\d{1,19}$/.test(value) || BigInt(value) > maxVnd) {
    throw new Error('Số tiền phải là chuỗi số nguyên VND không âm trong phạm vi BIGINT.')
  }
  return BigInt(value)
}

/** The caller supplies selected participants in joined_at, participant_id order. */
export function splitItem(total: bigint, participantIdsInJoinOrder: readonly string[]): Record<string, bigint> {
  const ids = participantIdsInJoinOrder
  if (total < 0n) throw new Error('Thành tiền món không được âm.')
  if (ids.length === 0) throw new Error('Cần chọn ít nhất một người chia món.')
  if (new Set(ids).size !== ids.length || ids.some((id) => !id.trim())) {
    throw new Error('Danh sách người chia món bị trùng hoặc không hợp lệ.')
  }

  const count = BigInt(ids.length)
  const base = total / count
  const remainder = total % count
  return Object.fromEntries(ids.map((id, i) => [id, base + (BigInt(i) < remainder ? 1n : 0n)]))
}

/** Half-up for non-negative fractions, with a single integer division. */
function round(numerator: bigint, denominator: bigint, unit = 1n): bigint {
  const divisor = denominator * unit
  return ((numerator + divisor / 2n) / divisor) * unit
}

export function calculateSplit(
  subtotals: Record<string, string>,
  receipt: Receipt,
  policy: Policy,
  hostId: string,
): Pick<Breakdown, 'shares' | 'rHost' | 'receiptTotal' | 'hostCost'> {
  const foodTotal = parseVnd(receipt.tFood)
  const shippingTotal = parseVnd(receipt.fShip)
  const voucherTotal = parseVnd(receipt.vApp)
  const receiptTotal = foodTotal + shippingTotal - voucherTotal
  if (receiptTotal < 0n) throw new Error('Voucher không được vượt tổng tiền món và phí giao hàng.')
  if (receiptTotal > maxVnd) throw new Error('Tổng hóa đơn vượt giới hạn lưu trữ.')
  if (
    ![policy.shippingMode, policy.voucherMode].every((m) => m === 'EQUAL' || m === 'PROPORTIONAL') ||
    typeof policy.roundingEnabled !== 'boolean' ||
    !Number.isSafeInteger(policy.roundingUnit) ||
    policy.roundingUnit <= 0 ||
    policy.roundingUnit > 2_147_483_647
  ) {
    throw new Error('Chính sách chia tiền hoặc đơn vị làm tròn không hợp lệ.')
  }

  const entries = Object.entries(subtotals).map(([participantId, value]) => ({
    participantId,
    subtotal: parseVnd(value),
  }))
  const total = entries.reduce((sum, p) => sum + p.subtotal, 0n)
  if (!total) throw new Error('Tổng tiền món phải lớn hơn 0.')
  const count = BigInt(entries.filter((p) => p.subtotal > 0n).length)
  const denominator = total * count
  const unit = policy.roundingEnabled ? BigInt(policy.roundingUnit) : 1n

  let rawSum = 0n
  let roundedSum = 0n
  let hostShare = 0n
  const shares = entries.map(({ participantId, subtotal }) => {
    // Scale both strategies to the same denominator S*n. Skip non-payers even for EQUAL.
    const equal = subtotal === 0n ? 0n : total
    const proportional = subtotal * count
    const food = foodTotal * proportional
    const shipping = shippingTotal * (policy.shippingMode === 'EQUAL' ? equal : proportional)
    const voucher = voucherTotal * (policy.voucherMode === 'EQUAL' ? equal : proportional)
    const raw = food + shipping - voucher
    if (raw < 0n) throw new Error('Có phần chia âm. Hãy kiểm tra voucher và cách chia phí.')
    const due = round(raw, denominator, unit)
    if (due > maxVnd) throw new Error('Số tiền sau khi làm tròn vượt giới hạn lưu trữ.')
    rawSum += raw
    roundedSum += due
    if (participantId === hostId) hostShare = due

    // The three component columns are rounded only for display, never used to compute due.
    return {
      participantId,
      subtotal: subtotal.toString(),
      food: round(food, denominator).toString(),
      shipping: round(shipping, denominator).toString(),
      voucher: round(voucher, denominator).toString(),
      amountDue: due.toString(),
    }
  })

  const rHost = receiptTotal - roundedSum
  const hostCost = hostShare + rHost
  const receivables = shares.reduce(
    (sum, share) => (share.participantId === hostId ? sum : sum + BigInt(share.amountDue)),
    0n,
  )
  if (rawSum !== receiptTotal * denominator || receivables + hostCost !== receiptTotal) {
    throw new Error('Tổng phần chia không khớp hóa đơn.')
  }

  return {
    shares,
    rHost: rHost.toString(),
    receiptTotal: receiptTotal.toString(),
    hostCost: hostCost.toString(),
  }
}
