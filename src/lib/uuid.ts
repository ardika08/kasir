/** UUID deterministik dari string lokal lama agar idempoten saat dikirim ke backend. */
export function stableUuidFromString(input: string): string {
  let hash = 2166136261;
  const bytes: number[] = [];
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i) + round;
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    bytes.push((hash >>> 24) & 0xff, (hash >>> 16) & 0xff, (hash >>> 8) & 0xff, hash & 0xff);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
