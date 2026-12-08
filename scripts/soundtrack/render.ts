// Renders the soundtrack to a WAV and measures the mix. Runs in a browser (it
// needs OfflineAudioContext), not in the app:
//
//   npx esbuild scripts/soundtrack/render.ts --bundle --format=iife --outfile=render.js
//   open a page that loads render.js in Chrome, then in its console:
//     await measure()      levels, balance, how it sounds on a phone speaker, the loop join
//     wavChunks(1 << 20)   the WAV, as base64 pieces in window.chunks
//   ffmpeg -i wind-whistle.wav -codec:a libmp3lame -q:a 6 public/audio/music/wind-whistle.mp3
//
// The WAV holds one time round the piece plus LEAD seconds either side, taken
// from the second time round, so the start already carries the echo of the
// ending. Playing from LEAD and looping LEAD … LEAD + SOUNDTRACK_SECONDS has no
// seam, wherever a decoder puts its few milliseconds of padding. The app's
// player (src/lib/audio.ts) uses the same two numbers.
import { BPM, SOUNDTRACK_SECONDS, createMix, scheduleBeats } from "./wind-whistle";

type Voice = "pad" | "arp" | "bass" | "lead" | "bell" | "kick" | "snare" | "shaker";
const SR = 44100;
const START = 0.05;
/** Seconds of the piece kept before and after the loop. */
const LEAD = 0.5;
/** The file's average level, in dB below full. The app turns it down from here. */
const FILE_RMS = -18;
const W = window as unknown as Record<string, unknown>;

async function render(seconds: number, opts: { solo?: Voice; fromBeat?: number } = {}): Promise<Float32Array[]> {
  const t0 = performance.now();
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
  const mix = createMix(ctx, ctx.destination, opts.solo);
  // Hand the notes over a few seconds at a time, so the renderer never holds thousands of waiting sources.
  const beatSec = 60 / BPM;
  const step = 4;
  let done = 0;
  const feed = (upTo: number) => {
    const to = (upTo + step + 0.5) / beatSec;
    if (to > done) {
      scheduleBeats(ctx, mix, START, done, to, opts.fromBeat ?? 0);
      done = to;
    }
  };
  feed(0);
  for (let t = step; t < seconds; t += step) void ctx.suspend(t).then(() => { feed(t); void ctx.resume(); });
  const buf = await ctx.startRendering();
  const took = (performance.now() - t0) / 1000;
  console.log(`rendered ${seconds.toFixed(0)} s${opts.solo ? " (" + opts.solo + " alone)" : ""} in ${took.toFixed(1)} s`);
  return [buf.getChannelData(0), buf.getChannelData(1)];
}

const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -120);
function level(ch: Float32Array[], from = 0, to = ch[0].length) {
  let peak = 0;
  let sum = 0;
  for (const d of ch) for (let i = from; i < to; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; sum += d[i] * d[i]; }
  return { peak: +db(peak).toFixed(1), rms: +db(Math.sqrt(sum / ((to - from) * ch.length))).toFixed(1) };
}

// Radix-2 FFT (power), enough to split the energy into bands.
function fftPower(re: Float32Array): Float32Array {
  const n = re.length;
  const im = new Float32Array(n);
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
      const a = i + k, b = i + k + len / 2;
      const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    }
  }
  const out = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) out[i] = re[i] * re[i] + im[i] * im[i];
  return out;
}
/** Share of the sound's energy in each band, in percent. */
function bands(ch: Float32Array[]) {
  const N = 8192;
  const edges = [0, 150, 400, 1000, 3000, 8000, SR / 2];
  const energy = new Array(edges.length - 1).fill(0);
  for (let pos = 0; pos + N < ch[0].length; pos += N * 2) {
    const frame = new Float32Array(N);
    for (let i = 0; i < N; i++) frame[i] = ((ch[0][pos + i] + ch[1][pos + i]) / 2) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    const p = fftPower(frame);
    for (let i = 1; i < p.length; i++) { const f = (i * SR) / N; const b = edges.findIndex((e, k) => k < energy.length && f >= e && f < edges[k + 1]); if (b >= 0) energy[b] += p[i]; }
  }
  const total = energy.reduce((a, b) => a + b, 0);
  return Object.fromEntries(energy.map((e, i) => [`${edges[i]}-${edges[i + 1] | 0} Hz`, +((100 * e) / total).toFixed(2)]));
}
/** How alike left and right are: 1 = the same (mono), 0 = unrelated. */
function width(ch: Float32Array[]) {
  let lr = 0, ll = 0, rr = 0;
  for (let i = 0; i < ch[0].length; i += 3) { lr += ch[0][i] * ch[1][i]; ll += ch[0][i] * ch[0][i]; rr += ch[1][i] * ch[1][i]; }
  return +(lr / Math.sqrt(ll * rr)).toFixed(3);
}

/**
 * Roughly what a phone's own speaker passes: nothing much below 350 Hz
 * (a steep high-pass). Returns filtered copies.
 */
function onPhone(ch: Float32Array[]): Float32Array[] {
  const stages = [0.5412, 1.3066].map((q) => {
    const w = (2 * Math.PI * 350) / SR;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    const a0 = 1 + alpha;
    return { b0: (1 + cos) / 2 / a0, b1: -(1 + cos) / a0, b2: (1 + cos) / 2 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
  });
  return ch.map((src) => {
    let d = src;
    for (const c of stages) {
      const out = new Float32Array(d.length);
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < d.length; i++) {
        const x = d[i];
        const y = c.b0 * x + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        out[i] = y;
      }
      d = out;
    }
    return d;
  });
}

W.measure = async (withSolos = true) => {
  const L = Math.round(SOUNDTRACK_SECONDS * SR);
  const lead = Math.round(LEAD * SR);
  // Twice round, and a little of the third.
  const twice = await render(START + 2 * SOUNDTRACK_SECONDS + LEAD + 0.2);
  const from = Math.round(START * SR) + L - lead;
  const cut = twice.map((d) => d.slice(from, from + L + 2 * lead));
  // The same moment, one time round apart, should be the same sound.
  let apart = 0;
  for (const d of cut) for (let i = 0; i < 2 * lead; i++) apart = Math.max(apart, Math.abs(d[i] - d[i + L]));
  const raw = level(cut);
  const gain = Math.min(Math.pow(10, (FILE_RMS - raw.rms) / 20), Math.pow(10, (-1.5 - raw.peak) / 20));
  for (const d of cut) for (let i = 0; i < d.length; i++) d[i] *= gain;
  const sections: Record<string, { peak: number; rms: number }> = {};
  const barSec = (4 * 60) / BPM;
  let at = LEAD;
  for (const [name, bars] of [["opening", 4], ["verse 1", 8], ["verse 2", 8], ["middle", 8], ["verse 3", 8], ["bridge", 8], ["last verse", 8]] as const) {
    sections[name] = level(cut, Math.round(at * SR), Math.round((at + bars * barSec) * SR));
    at += bars * barSec;
  }
  // Each instrument alone, over the fullest verse (verse 3 starts at bar 28).
  const solos: Record<string, { peak: number; rms: number; onPhoneRms: number }> = {};
  if (withSolos) {
    for (const v of ["lead", "pad", "arp", "bass", "bell", "kick", "snare", "shaker"] as Voice[]) {
      const one = await render(START + 8 * barSec, { solo: v, fromBeat: 28 * 4 });
      solos[v] = { ...level(one, Math.round(START * SR)), onPhoneRms: level(onPhone(one), Math.round(START * SR)).rms };
    }
  }
  W.cut = cut;
  return {
    seconds: +SOUNDTRACK_SECONDS.toFixed(2),
    fileSeconds: +(cut[0].length / SR).toFixed(2),
    loopFrom: LEAD,
    asRendered: raw,
    gainApplied: +db(gain).toFixed(1),
    file: level(cut),
    sections,
    solosInVerse3: solos,
    bands: bands(cut),
    onPhone: { ...level(onPhone(cut)), bands: bands(onPhone(cut)) },
    leftRightAlike: width(cut),
    biggestDifferenceOneRoundApart: +db(apart * gain).toFixed(1),
  };
};

// Hand the file to Node as 16-bit WAV, in pieces.
W.wavChunks = (chunkBytes: number) => {
  const cut = W.cut as Float32Array[];
  const n = cut[0].length;
  const bytes = new Uint8Array(44 + n * 4);
  const v = new DataView(bytes.buffer);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i); };
  str(0, "RIFF"); v.setUint32(4, 36 + n * 4, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) v.setInt16(44 + i * 4 + c * 2, Math.round(Math.max(-1, Math.min(1, cut[c][i])) * 32767), true);
  const out: string[] = [];
  for (let o = 0; o < bytes.length; o += chunkBytes) {
    let s = "";
    const part = bytes.subarray(o, o + chunkBytes);
    for (let i = 0; i < part.length; i += 0x8000) s += String.fromCharCode(...part.subarray(i, i + 0x8000));
    out.push(btoa(s));
  }
  W.chunks = out;
  return out.length;
};
