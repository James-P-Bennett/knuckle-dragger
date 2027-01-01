// Small signal toolkit for building the game's sounds from nothing but math.
// Everything works on mono Float32Array buffers at 48 kHz and is repeatable from a seed.

export const SR = 48000;
export const TAU = Math.PI * 2;
export const sec = (s) => Math.round(s * SR);
export const buf = (s) => new Float32Array(sec(s));
export const db = (d) => Math.pow(10, d / 20);
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mixv = (a, b, t) => a + (b - a) * t;

/** Repeatable random numbers with a few handy shapes. */
export function rng(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.exp = (lo, hi) => lo * Math.pow(hi / lo, r()); // even spread in pitch, not in hertz
  r.sign = () => (r() < 0.5 ? -1 : 1);
  r.gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(TAU * r());
  return r;
}

export function seedOf(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

// ---------- sources ----------
export function white(n, r) {
  const o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = r() * 2 - 1;
  return o;
}

export function pink(n, r) {
  const o = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = -4000; i < n; i++) {
    const w = r() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    if (i >= 0) o[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return o;
}

/** Smooth random control signal, mean 0, about -1 to 1, changing `rate` times a second. */
export function wander(n, r, rate) {
  const o = new Float32Array(n);
  const step = SR / rate;
  let a = r() * 2 - 1, b = r() * 2 - 1, p = r() * step;
  for (let i = 0; i < n; i++) {
    if (p >= step) { p -= step; a = b; b = r() * 2 - 1; }
    const t = p / step;
    o[i] = a + (b - a) * t * t * (3 - 2 * t);
    p++;
  }
  return o;
}

/** Oscillator with pitch as a function of time in seconds. */
export function osc(n, freq, shape = 'sine', phase = 0) {
  const o = new Float32Array(n);
  let p = phase;
  const f = typeof freq === 'function' ? freq : () => freq;
  for (let i = 0; i < n; i++) {
    const q = p - Math.floor(p);
    const inc = f(i / SR) / SR;
    if (shape === 'sine') o[i] = Math.sin(TAU * q);
    else if (shape === 'tri') o[i] = 4 * Math.abs(q - 0.5) - 1;
    else if (shape === 'saw') o[i] = 2 * q - 1 - blep(q, inc);
    else o[i] = (q < 0.5 ? 1 : -1) + blep(q, inc) - blep((q + 0.5) % 1, inc);
    p += inc;
  }
  return o;
}
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}

// ---------- filters ----------
function coef(type, f, q, g) {
  const w = TAU * clamp(f, 10, SR * 0.47) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
  const A = Math.pow(10, g / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
  else if (type === 'hs' || type === 'ls') {
    const k = type === 'hs' ? 1 : -1, r = 2 * Math.sqrt(A) * al;
    b0 = A * (A + 1 + k * (A - 1) * c + r);
    b1 = -2 * k * A * (A - 1 + k * (A + 1) * c);
    b2 = A * (A + 1 + k * (A - 1) * c - r);
    a0 = A + 1 - k * (A - 1) * c + r;
    a1 = 2 * k * (A - 1 - k * (A + 1) * c);
    a2 = A + 1 - k * (A - 1) * c - r;
  } else throw new Error(type);
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/** Fixed filter: lp, hp, bp, peak, hs, ls. Returns a new buffer. */
export function filt(x, type, f, q = 0.707, g = 0) {
  const [b0, b1, b2, a1, a2] = coef(type, f, q, g);
  const o = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = y;
    o[i] = y;
  }
  return o;
}

/** Filter whose pitch moves. f is a function of seconds. mode: lp, bp, hp. */
export function sweep(x, mode, f, q = 0.707) {
  const o = new Float32Array(x.length);
  let s1 = 0, s2 = 0, g = 0, a1 = 0, a2 = 0, a3 = 0;
  const k = 1 / q;
  for (let i = 0; i < x.length; i++) {
    if (i % 16 === 0) {
      g = Math.tan(Math.PI * clamp(f(i / SR), 15, SR * 0.45) / SR);
      a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
    }
    const v3 = x[i] - s2;
    const v1 = a1 * s1 + a2 * v3;
    const v2 = s2 + a2 * s1 + a3 * v3;
    s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
    o[i] = mode === 'lp' ? v2 : mode === 'bp' ? v1 * k : x[i] - k * v1 - v2;
  }
  return o;
}

/** Ringing body: each mode is [hertz, seconds to die away, level]. x is what strikes it. */
export function modes(x, list) {
  const o = new Float32Array(x.length);
  for (const [f, t, a] of list) {
    if (f > SR * 0.45) continue;
    const r = Math.exp(-6.9 / (t * SR));
    const c = 2 * r * Math.cos(TAU * f / SR), d = -r * r, g = a * Math.sin(TAU * f / SR);
    let y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const y = x[i] * g + c * y1 + d * y2;
      y2 = y1; y1 = y;
      o[i] += y;
    }
  }
  return o;
}

// ---------- shaping ----------
/** Multiply by a function of seconds, in place. */
export function env(x, f) {
  for (let i = 0; i < x.length; i++) x[i] *= f(i / SR);
  return x;
}
/** Attack then natural decay. d is the time to fall 60 dB. */
export const ad = (a, d) => (t) => (t < a ? t / a : Math.exp(-6.9 * (t - a) / d));
/** Straight line through [seconds, value] points, smoothed at the corners. */
export const line = (pts) => (t) => {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (t < pts[i][0]) {
      const k = (t - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]);
      return mixv(pts[i - 1][1], pts[i][1], k * k * (3 - 2 * k));
    }
  }
  return pts[pts.length - 1][1];
};
export function gain(x, g) {
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}
export function drive(x, amount) {
  const k = 1 / Math.tanh(amount);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * amount) * k;
  return x;
}
/** Add b into a at a time offset. */
export function add(a, b, g = 1, at = 0) {
  const s = sec(at);
  const n = Math.min(b.length, a.length - s);
  for (let i = Math.max(0, -s); i < n; i++) a[i + s] += b[i] * g;
  return a;
}
export function mul(a, b, lo = 0, hi = 1) {
  for (let i = 0; i < a.length; i++) a[i] *= lo + (hi - lo) * (b[i] * 0.5 + 0.5);
  return a;
}
export function peak(x) {
  let m = 0;
  for (const v of x) m = Math.max(m, Math.abs(v));
  return m;
}
export function rms(x) {
  let s = 0;
  for (const v of x) s += v * v;
  return Math.sqrt(s / x.length);
}
/** Scale to a set average level so layers can be balanced by number. */
export const unit = (x, level = 1) => gain(x, level / (rms(x) || 1));
export const top = (x, level = 1) => gain(x, level / (peak(x) || 1));

// ---------- grains ----------
/** A set of tiny crunches, each a different pitch and length. */
export function grainSet(r, count, fLo, fHi, tLo, tHi, q = 1.2) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = r.exp(tLo, tHi);
    const g = filt(env(white(sec(t * 2) + 48, r), ad(0.0002, t * 2)), 'bp', r.exp(fLo, fHi), q);
    out.push(top(g));
  }
  return out;
}

/** Scatter grains at random. rate is grains per second, or a function of seconds. */
export function scatter(n, r, grains, rate, loud = 2.2) {
  const o = new Float32Array(n);
  const f = typeof rate === 'function' ? rate : () => rate;
  let t = 0;
  const end = n / SR;
  while (t < end) {
    const k = f(t);
    if (k <= 0.01) { t += 0.002; continue; }
    t += -Math.log(1 - r()) / k;
    const g = grains[Math.floor(r() * grains.length)];
    // Most grains are small and a few are big, like real snow breaking.
    add(o, g, Math.pow(r(), loud) * r.sign(), t);
  }
  return o;
}

// ---------- space ----------
/** Soft diffuse tail made from noise. Returns dry plus tail, longer than the input. */
export function room(x, r, { time = 0.6, wet = 0.2, lp = 4000, hp = 150, pre = 0.01 } = {}) {
  const ir = filt(filt(env(white(sec(time), r), (t) => Math.exp(-6.9 * t / time)), 'lp', lp), 'hp', hp);
  unit(ir, 1 / Math.sqrt(ir.length));
  const o = new Float32Array(x.length + ir.length + sec(pre));
  add(o, convolve(x, ir), wet, pre);
  add(o, x);
  return o;
}

export function convolve(a, b) {
  let n = 1;
  while (n < a.length + b.length) n *= 2;
  const ar = new Float64Array(n), ai = new Float64Array(n);
  ar.set(a); ai.set(b);
  fft(ar, ai);
  const or = new Float64Array(n), oi = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const j = (n - i) % n;
    const xr = (ar[i] + ar[j]) / 2, xi = (ai[i] - ai[j]) / 2;
    const yr = (ai[i] + ai[j]) / 2, yi = (ar[j] - ar[i]) / 2;
    or[i] = xr * yr - xi * yi;
    oi[i] = -(xr * yi + xi * yr);
  }
  fft(or, oi);
  const o = new Float32Array(a.length + b.length);
  for (let i = 0; i < o.length; i++) o[i] = or[i] / n;
  return o;
}

export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len / 2;
    const cs = new Float64Array(h), sn = new Float64Array(h);
    for (let k = 0; k < h; k++) { cs[k] = Math.cos(TAU * k / len); sn[k] = -Math.sin(TAU * k / len); }
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < h; k++) {
        const u = i + k, v = u + h;
        const xr = re[v] * cs[k] - im[v] * sn[k], xi = re[v] * sn[k] + im[v] * cs[k];
        re[v] = re[u] - xr; im[v] = im[u] - xi;
        re[u] += xr; im[u] += xi;
      }
    }
  }
}

// ---------- loops ----------
export const LOOP_FADE = 0.4; // extra seconds a loop recipe renders, folded over its start
export const LOOP_PAD = 0.1; // seconds of repeated audio on each side of the loop in the file

/** Fold the end over the start with an equal power fade, so the seam cannot be heard. */
export function seamless(x, seconds) {
  const n = sec(seconds), f = Math.min(x.length - n, sec(LOOP_FADE));
  const o = x.slice(0, n);
  for (let i = 0; i < f; i++) {
    const a = (i / f) * Math.PI / 2;
    o[i] = x[i] * Math.sin(a) + x[n + i] * Math.cos(a);
  }
  return o;
}
export function padLoop(x) {
  const p = sec(LOOP_PAD), o = new Float32Array(x.length + 2 * p);
  for (let i = 0; i < o.length; i++) o[i] = x[(i - p + x.length) % x.length];
  return o;
}

// ---------- measuring ----------
/** Loudness weighted the way the broadcast standard does it. */
export function kWeight(x) {
  return filt(filt(x, 'hs', 1500, 0.707, 4), 'hp', 38, 0.5);
}
export function loudness(x) {
  return -0.691 + 20 * Math.log10(rms(kWeight(x)) + 1e-9);
}
/** Loudest 200 ms. The right number for a short hit. */
export function hitLoudness(x) {
  const k = kWeight(x), w = Math.min(sec(0.2), k.length);
  let s = 0, m = 0;
  for (let i = 0; i < k.length; i++) {
    s += k[i] * k[i];
    if (i >= w) s -= k[i - w] * k[i - w];
    m = Math.max(m, s);
  }
  return -0.691 + 10 * Math.log10(m / sec(0.2) + 1e-12);
}
/** Share of energy in octave bands, in dB relative to the whole. */
export function bands(x, edges = [0, 60, 120, 250, 500, 1000, 2000, 4000, 8000, 16000]) {
  let n = 1;
  while (n < x.length) n *= 2;
  const re = new Float64Array(n), im = new Float64Array(n);
  re.set(x);
  fft(re, im);
  const e = edges.map(() => 0);
  let all = 0;
  for (let i = 1; i < n / 2; i++) {
    const f = i * SR / n, p = re[i] * re[i] + im[i] * im[i];
    all += p;
    let b = 0;
    while (b < edges.length - 1 && f >= edges[b + 1]) b++;
    e[b] += p;
  }
  return e.map((v) => Math.round(10 * Math.log10(v / all + 1e-9)));
}

// ---------- files ----------
export function wav(channels) {
  const n = channels[0].length, c = channels.length;
  const b = Buffer.alloc(44 + n * c * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 4, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(c, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * c * 4, 28); b.writeUInt16LE(c * 4, 32); b.writeUInt16LE(32, 34);
  b.write('data', 36); b.writeUInt32LE(n * c * 4, 40);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) b.writeFloatLE(channels[k][i], 44 + (i * c + k) * 4);
  return b;
}
