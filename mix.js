/* Turns ready-made sound parts into one night's session. No server, no AI call, no audio encoding.
   Works in a browser, a Cloudflare Worker or Node: bytes in, bytes out.

   Every part is a run of MP3 frames: 32 kHz stereo at 80 kbit/s, 360 bytes and 36 ms a frame, no bit reservoir,
   so a frame can be moved, repeated or turned down on its own. */
const BYTES = 360, SEC = 0.036;

const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* Choose the order of the parts. units[i] is how busy part i is: 1 has the most melody, 0 has none.
   Busy parts come early and still ones take over, no part follows itself, and one that has just played waits its turn.
   The same seed always gives the same night. */
export function compose({ units, unitFrames }, minutes, seed) {
  const r = rng(seed), total = Math.round(minutes * 60 / SEC), n = Math.ceil(total / unitFrames), rest = units.map(() => 99), order = [];
  for (let i = 0; i < n; i++) {
    const want = 0.95 * (1 - Math.min(1, i / n / 0.7));                    // reaches "still" at 70% of the night
    const score = units.map((d, u) => rest[u] < 2 ? -1e9 : Math.min(rest[u], 7) * 0.09 - Math.abs(d - want) + r() * 0.45);
    const u = score.indexOf(Math.max(...score));
    rest.forEach((_, k) => rest[k]++); rest[u] = 0; order.push(u);
  }
  return order;
}

/* Turn a frame down by whole steps of 1.5 dB by lowering its four gain fields. The sound itself is not decoded. */
function quieter(buf, at, steps) {
  if (steps > 0) for (let g = 0; g < 4; g++) {
    const bit = 73 + g * 59, b = at + (bit >> 3), sh = 8 - (bit & 7), v = buf[b] << 8 | buf[b + 1], out = v & ~(255 << sh) | Math.max(0, (v >> sh & 255) - steps) << sh;
    buf[b] = out >> 8; buf[b + 1] = out & 255;
  }
}

/* Build the night as a list of byte chunks. bytes holds every part of the scene, one after another.
   It rises over 4 seconds and fades to nothing over the last 30%. The fade is in the sound itself,
   so it still happens with the screen locked. from skips ahead (seconds), for a change of timer. */
export function build(bytes, { unitFrames }, order, minutes, fadeMinutes = Math.min(15, minutes * 0.3)) {
  const total = Math.round(minutes * 60 / SEC), rise = Math.round(4 / SEC), fade = Math.round(fadeMinutes * 60 / SEC), size = unitFrames * BYTES, chunks = [];
  for (let i = 0; i < order.length; i++) {
    const first = i * unitFrames, count = Math.min(unitFrames, total - first); if (count <= 0) break;
    let part = bytes.subarray(order[i] * size, order[i] * size + count * BYTES);
    if (first < rise || first + count > total - fade) {
      part = part.slice();
      for (let k = 0; k < count; k++) {
        const f = first + k, x = (f - total + fade) / fade;
        quieter(part, k * BYTES, (f < rise ? Math.round(30 * (1 - f / rise) ** 1.5) : 0) + (x > 0 ? (x > 0.985 ? 255 : Math.round(44 * x ** 1.15)) : 0));
      }
    }
    chunks.push(part);
  }
  return chunks;
}
