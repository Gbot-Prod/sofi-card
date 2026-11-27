import type { AddOn } from './content.ts'

export const formatPHP = (amount: number) => `PHP ${amount.toLocaleString('en-PH')}`

export const formatRange = (min: number, max: number) =>
  min === max ? formatPHP(min) : `${formatPHP(min)}–${max.toLocaleString('en-PH')}`

/** Unit price, e.g. "PHP 50–100 / photo". */
export const formatAddOnPrice = (a: AddOn) =>
  formatRange(a.price, a.priceMax ?? a.price) + (a.unit ? ` / ${a.unit}` : '')

/** Price for a chosen quantity, e.g. "PHP 500–1,000". */
export const formatAddOnTotal = (a: AddOn, qty: number) => formatRange(a.price * qty, (a.priceMax ?? a.price) * qty)

/** Name with quantity for per-item add-ons, e.g. "Additional person × 2". */
export const addOnLabel = (a: AddOn, qty: number) => (a.unit ? `${a.name} × ${qty}` : a.name)
