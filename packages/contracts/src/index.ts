export const roomStates = ['DRAFT', 'DECIDING', 'ORDERING', 'LOCKED', 'SETTLING', 'CLOSED', 'CANCELLED'] as const
export type RoomState = (typeof roomStates)[number]
export const paymentStatuses = ['UNPAID', 'REPORTED_PAID', 'RECONCILED', 'DISPUTED'] as const
export type PaymentStatus = (typeof paymentStatuses)[number]
export type Mode = 'EQUAL' | 'PROPORTIONAL'
export type Money = string
export interface Policy {
  shippingMode: Mode
  voucherMode: Mode
  roundingEnabled: boolean
  roundingUnit: number
}
export const defaultPolicy: Policy = {
  shippingMode: 'EQUAL',
  voucherMode: 'PROPORTIONAL',
  roundingEnabled: true,
  roundingUnit: 1000,
}

export interface Guest {
  id: string
  displayName: string
}
export interface Participant extends Guest {
  isHost: boolean
}
export interface RoomSummary {
  id: string
  name: string
  state: RoomState
  restaurantName: string | null
  closedAt: string | null
  cutOffTime: string
  amount: Money | null
}
export interface Me {
  guest: Guest | null
  rooms: RoomSummary[]
}
export interface Dish {
  id: string
  name: string
  category: string
}
export interface Favorite {
  id: string
  name: string
  deepLink: string | null
}
export interface PollOption {
  id: string
  restaurantName: string
  deepLink: string | null
  votes: number
}
export interface Poll {
  id: string
  state: 'OPEN' | 'CLOSED'
  votingDeadline: string
  options: PollOption[]
  myVote: string | null
  winnerOptionId: string | null
}
export interface Room extends Omit<RoomSummary, 'amount' | 'closedAt'> {
  pin: string
  url: string
  restaurantLink: string | null
  chosenDish: string | null
  rolledDish: Dish | null
  participants: Participant[]
  me: Participant
  policy: Policy
  serverTime: string
  poll: Poll | null
}
export interface CreateRoom {
  displayName?: string
  name: string
  cutOffTime: string
  policy?: Policy
}
export interface JoinRoom {
  pin: string
  displayName?: string
}
export interface RollHistoryEntry {
  id: string
  dishId: string
  dishName: string
  category: string
  participantId: string
  displayName: string
  rollNumber: number
  createdAt: string
}
export interface OrderItem {
  id: string
  participantId: string
  name: string
  quantity: number
  unitPrice: Money
  note: string
  sharedIds: string[]
}
export type ItemInput = Omit<OrderItem, 'id' | 'participantId'>
export interface OrderList {
  items: OrderItem[]
  subtotals: Record<string, Money>
  total: Money
}
export interface Summary {
  lines: { name: string; note: string; quantity: number; total: Money; owners: string[] }[]
  people: number
  total: Money
}
export interface Receipt {
  tFood: Money
  fShip: Money
  vApp: Money
}
export interface Share {
  participantId: string
  subtotal: Money
  amountDue: Money
  food: Money
  shipping: Money
  voucher: Money
}
export interface Breakdown extends Receipt {
  shares: Share[]
  policy: Policy
  rHost: Money
  receiptTotal: Money
  hostCost: Money
}
export interface Profile {
  bankBin: string
  accountNumber: string
  accountName: string
}
export interface Payment {
  id: string
  participantId: string
  amountDue: Money
  status: PaymentStatus
  transferRef: string
  reportedAt: string | null
  confirmedAt: string | null
  rejectReason: string | null
  isWaived: boolean
  receiptId: string | null
}
export interface PaymentDetail extends Payment {
  history: {
    fromStatus: PaymentStatus
    toStatus: PaymentStatus
    reason: string | null
    changedAt: string
    receiptId: string | null
  }[]
}
export interface MyPayment {
  payment: Payment | null
  profile: Profile | null
  qr: { image: string; payload: string } | null
}
export type RoomEvent =
  | 'room.participantJoined'
  | 'room.stateChanged'
  | 'room.cutOffChanged'
  | 'order.listUpdated'
  | 'poll.tallyUpdated'
  | 'poll.closed'
  | 'settlement.breakdownReady'
  | 'decision.rolled'
  | 'room.policyChanged'
  | 'room.profileChanged'
export type PrivateEvent = 'payment.statusChanged' | 'payment.reminder'
export interface ApiError {
  code: string
  message: string
  field?: string
}
