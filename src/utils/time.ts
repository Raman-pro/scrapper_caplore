export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function randomIntBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function boundedExponentialBackoff(
  baseMs: number,
  failureCount: number,
  maxMs: number
): number {
  const exponent = Math.max(0, failureCount - 1);
  return Math.min(baseMs * 2 ** exponent, maxMs);
}
