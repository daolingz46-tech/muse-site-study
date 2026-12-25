export const SALES_BASE_TOTAL = 2186;
export const SALES_BASE_AT = Date.parse("2026-12-24T07:34:25Z");

const DAY_MS = 86_400_000;
const TZ_OFFSET_MS = 8 * 3_600_000;
const BASE_DAY = Math.floor((SALES_BASE_AT + TZ_OFFSET_MS) / DAY_MS);

function mix32(seed: number): number {
  let x = seed >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}

export function dailyRandomGrowth(dayIndex: number): number {
  if (dayIndex < 0) return 0;
  const h = mix32(0x9e3779b9 ^ Math.imul(dayIndex + 1, 0x85ebca6b));
  return 10 + (h % 91);
}

export function salesAutoGrowth(now: number): number {
  if (!Number.isFinite(now) || now <= SALES_BASE_AT) return 0;
  const currentDay = Math.floor((now + TZ_OFFSET_MS) / DAY_MS);
  const currentDayIndex = currentDay - BASE_DAY;
  if (currentDayIndex < 0) return 0;

  let total = 0;
  for (let d = 0; d < currentDayIndex; d++) {
    total += dailyRandomGrowth(d);
  }

  const dayStart = (BASE_DAY + currentDayIndex) * DAY_MS - TZ_OFFSET_MS;
  const dayEnd = dayStart + DAY_MS;
  const windowStart = currentDayIndex === 0 ? SALES_BASE_AT : dayStart;
  const span = dayEnd - windowStart;
  const todayTarget = dailyRandomGrowth(currentDayIndex);

  for (let i = 0; i < todayTarget; i++) {
    const h = mix32(0x27d4eb2d ^ Math.imul(currentDayIndex + 1, 0x165667b1) ^ Math.imul(i + 1, 0x9e3779b1));
    const triggerAt = windowStart + Math.floor((h / 0x1_0000_0000) * span);
    if (now >= triggerAt) total++;
  }

  return total;
}
