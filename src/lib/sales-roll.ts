export const SALES_ROLL_DURATION_MS = 3000;
export const SALES_UPDATE_DURATION_MS = 450;

export function easeInOutQuad(progress: number): number {
  const t = Math.min(1, Math.max(0, progress));
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function interpolateSales(from: number, to: number, progress: number): number {
  return from + (to - from) * easeInOutQuad(progress);
}

export type RollSlot =
  | { kind: "digit"; place: number; current: string; next: string; carry: number }
  | { kind: "comma"; place: number; opacity: number };

export function buildRollSlots(value: number): RollSlot[] {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  const maxInt = Math.max(0, Math.ceil(safe));
  const totalPlaces = Math.max(1, String(maxInt).length);
  const slots: RollSlot[] = [];

  for (let place = totalPlaces - 1; place >= 0; place--) {
    const unit = 10 ** place;
    const base = Math.floor(safe / unit);
    const rem = safe - base * unit;
    const carry = place === 0 ? rem : rem >= unit - 1 ? rem - (unit - 1) : 0;

    if (place > 0 && base === 0 && carry === 0) continue;

    slots.push({
      kind: "digit",
      place,
      current: place > 0 && base === 0 ? "" : String(base % 10),
      next: String((base + 1) % 10),
      carry,
    });

    if (place > 0 && place % 3 === 0) {
      slots.push({
        kind: "comma",
        place,
        opacity: base > 0 ? 1 : carry,
      });
    }
  }

  return slots;
}
