export const tau = 2 * Math.PI;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (vector, factor) => vector.map(value => value * factor);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = vector => times(vector, 1 / (Math.hypot(...vector) || 1));
export const interpolate = (a, b, t) => add(times(a, 1 - t), times(b, t));
export const vertical = [0, 1, 0];
export const light = unit([-2, 3, 4]);

export function rgb(hex) {
  return hex.startsWith("#") ? [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16))
    : hex.slice(4, -1).split(",").map(Number);
}

export function mix(first, second, amount) {
  const target = rgb(second);
  const channels = rgb(first).map((value, index) => Math.round(value + (target[index] - value) * amount));
  return "rgb(" + channels.join(",") + ")";
}
