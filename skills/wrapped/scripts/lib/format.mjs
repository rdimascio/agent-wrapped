const MS_PER_HOUR = 3_600_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const COMPACT_UNITS = [
  { floor: 1e12, divisor: 1e12, suffix: 'T' },
  { floor: 1e9, divisor: 1e9, suffix: 'B' },
  { floor: 1e6, divisor: 1e6, suffix: 'M' },
  { floor: 1e4, divisor: 1e3, suffix: 'K' },
];

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const whole = (value) => Math.round(value).toLocaleString('en-US');
export const plural = (count, noun) => `${whole(count)} ${noun}${Math.round(count) === 1 ? '' : 's'}`;
export const hoursOf = (ms) => ms / MS_PER_HOUR;
export const hourLabel = (hour) => `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? 'AM' : 'PM'}`;

export function dollars(usd) {
  const fractionDigits = usd < 100 ? 2 : 0;
  return `$${usd.toLocaleString('en-US', { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits })}`;
}

export function compact(value) {
  const unit = COMPACT_UNITS.find(({ floor }) => value >= floor);
  if (!unit) return whole(value);
  const scaled = value / unit.divisor;
  const digits = scaled >= 100 ? 0 : 1;
  return `${scaled.toFixed(digits).replace(/\.0$/, '')}${unit.suffix}`;
}

export function dayLabel(dayKey) {
  const [, month, dayOfMonth] = dayKey.split('-').map(Number);
  return `${MONTHS[month - 1]} ${dayOfMonth}`;
}
