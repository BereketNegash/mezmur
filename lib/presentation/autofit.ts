/**
 * Largest font size for which `fits(size)` holds (binary search, Spec §9.6 auto-fit).
 * `fits` must be monotonic: if a size fits, every smaller size fits too.
 * Returns `min` when even the smallest size doesn't fit (the renderer then wraps).
 */
export function largestFittingSize(
  min: number,
  max: number,
  fits: (size: number) => boolean,
  step = 1,
): number {
  if (max < min) return min;
  if (fits(max)) return max;
  if (!fits(min)) return min;
  let lo = min;
  let hi = max;
  while (hi - lo > step) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}
