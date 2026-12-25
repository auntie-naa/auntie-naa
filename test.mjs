/* node test.mjs   Checks the parts, the mixing and the drawing. No browser or ffmpeg needed. */
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { compose, build } from './mix.js';
const html = fs.readFileSync('index.html', 'utf8'), SOUNDS = new Function('return ' + html.match(/const SOUNDS = (\[[\s\S]*?\n\]);/)[1])();
const gain = (b, at, g) => { const bit = 73 + g * 59, i = at + (bit >> 3); return (b[i] << 8 | b[i + 1]) >> (8 - (bit & 7)) & 255 };
const art = fs.readFileSync('naa.svg', 'utf8'); assert.ok(html.includes(art.slice(art.indexOf('<!--'), art.lastIndexOf('</svg>')).trim()), 'naa.svg and the drawing in index.html differ. Copy one over the other');
for (const s of SOUNDS) {
  const bytes = new Uint8Array(fs.readFileSync(`audio/${s.id}.mp3`));
  assert.equal(bytes.length, s.unitFrames * s.units.length * 360, s.id + ': the file and the unit table disagree. Run make/make.js and copy its numbers');
  for (let i = 0; i < bytes.length; i += 360) assert.ok(bytes[i] === 0xff && (bytes[i + 1] & 0xfe) === 0xfa && (bytes[i + 4] === 0 && bytes[i + 5] >> 7 === 0), `${s.id}: frame ${i / 360} does not stand alone`);
  for (const minutes of [15, 45, 90]) {
    const a = compose(s, minutes, 7), n = Math.round(minutes * 60 / 0.036);
    assert.deepEqual(a, compose(s, minutes, 7)); assert.notDeepEqual(a, compose(s, minutes, 8));
    a.forEach((u, i) => assert.ok(i < 1 || u !== a[i - 1], s.id + ': a part follows itself'));
    const night = new Uint8Array(Buffer.concat(build(bytes, s, a, minutes))); assert.equal(night.length, n * 360);
    for (let g = 0; g < 4; g++) assert.equal(gain(night, night.length - 360, g), 0, s.id + ': the end is not silent');
  }
  console.log('ok', s.id);
}
