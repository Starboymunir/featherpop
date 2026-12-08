// The app's soundtrack: "The Wind Whistle" — a composed piece of a little over
// two minutes that comes round again without a seam.
//
// This file is the score and the instruments. It is not part of the app: it is
// rendered once to public/audio/music/wind-whistle.mp3 (see render.ts), and the
// app plays that file. Rendering it ahead of time means every phone plays
// exactly the same mix and spends nothing on making the sound.
//
//   lead   a whistle (the wind in her story "sings like a tin whistle")
//   arp    music-box plucks
//   pad    warm held chords
//   bass   round, with enough overtones to be heard on a phone speaker
//   bell   high sparkles
//   drums  soft kick, brushed snare, shaker
//
// The score is plain data (chords, notes), turned into a list of events once.

export const BPM = 96;
const BEAT = 60 / BPM;
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// ---------------------------------------------------------------------------
// The score

type ChordName = "C" | "G/B" | "Am7" | "Fmaj7" | "C/E" | "Dm7" | "G" | "G7";

/**
 * Bass note, the other chord note the bass steps to, and the held notes
 * (MIDI numbers; 60 = middle C).
 */
const CHORDS: Record<ChordName, { bass: number; step: number; tones: number[] }> = {
  C: { bass: 48, step: 43, tones: [52, 55, 60, 62] },
  "G/B": { bass: 47, step: 43, tones: [50, 55, 59, 62] },
  Am7: { bass: 45, step: 40, tones: [52, 55, 60, 64] },
  Fmaj7: { bass: 41, step: 48, tones: [53, 57, 60, 64] },
  "C/E": { bass: 40, step: 43, tones: [55, 60, 64, 67] },
  Dm7: { bass: 50, step: 45, tones: [53, 57, 60, 65] },
  G: { bass: 43, step: 50, tones: [50, 55, 59, 62] },
  G7: { bass: 43, step: 50, tones: [53, 55, 59, 62] },
};

/** [beat in the section, MIDI note, length in beats] */
type Note = [number, number, number];
/** One bar: a chord, or two chords of two beats each. */
type Bar = ChordName | [ChordName, ChordName];

const VERSE_CHORDS: Bar[] = ["C", "G/B", "Am7", "Fmaj7", "C/E", "Fmaj7", ["Dm7", "G"], "C"];
const MIDDLE_CHORDS: Bar[] = ["Am7", "Fmaj7", "C", "G", "Am7", "Fmaj7", "Dm7", "G"];
const BRIDGE_CHORDS: Bar[] = ["Fmaj7", "Fmaj7", "Am7", "Am7", "Dm7", "Dm7", "G", "G7"];

// The tune. Two-bar phrases that answer each other; chord notes on the strong
// beats, steps in between.
const VERSE_TUNE: Note[] = [
  [0, 76, 1], [1, 79, 1], [2, 81, 1.5], [3.5, 79, 0.5],
  [4, 74, 2], [6, 71, 1], [7, 74, 1],
  [8, 72, 1], [9, 76, 1], [10, 79, 1.5], [11.5, 76, 0.5],
  [12, 69, 2], [14, 72, 1], [15, 69, 1],
  [16, 76, 1], [17, 79, 1], [18, 84, 1.5], [19.5, 81, 0.5],
  [20, 79, 1], [21, 77, 1], [22, 76, 1], [23, 72, 1],
  [24, 74, 1], [25, 77, 1], [26, 74, 1], [27, 71, 1],
  [28, 72, 3],
];
/** The verse again, but the last two bars climb to lead into the middle section. */
const VERSE_TUNE_UP: Note[] = [
  ...VERSE_TUNE.filter(([beat]) => beat < 24),
  [24, 74, 1], [25, 77, 1], [26, 79, 1], [27, 83, 1],
  [28, 84, 2], [30, 79, 1], [31, 76, 1],
];
const MIDDLE_TUNE: Note[] = [
  [0, 69, 1.5], [1.5, 72, 0.5], [2, 76, 2],
  [4, 77, 1.5], [5.5, 76, 0.5], [6, 72, 2],
  [8, 67, 1], [9, 72, 1], [10, 76, 1], [11, 79, 1],
  [12, 74, 3], [15, 71, 1],
  [16, 69, 1.5], [17.5, 72, 0.5], [18, 76, 1], [19, 81, 1],
  [20, 79, 1], [21, 77, 1], [22, 76, 2],
  [24, 74, 1], [25, 77, 1], [26, 81, 2],
  [28, 79, 2], [30, 71, 1], [31, 74, 1],
];
/** One bell on the last beat of each bar: a small answer to the tune. */
const BELL_ANSWERS: Note[] = [[3, 88, 1], [7, 86, 1], [11, 88, 1], [15, 84, 1], [19, 91, 1], [23, 88, 1], [27, 86, 1]];
/** The bridge: slow bells picking out the chords while everything else rests. */
const BRIDGE_BELLS: Note[] = BRIDGE_CHORDS.flatMap((bar, i) => {
  const tones = CHORDS[bar as ChordName].tones;
  return [0, 1, 2, 3].map((k): Note => [i * 4 + k, tones[[1, 2, 3, 2][k]] + 24, 1]);
});

interface Section {
  bars: Bar[];
  tune?: Note[];
  bells?: Note[];
  /** How much of each instrument plays (0 = silent, 1 = full). */
  pad: number;
  arp: number;
  bass: number;
  /** 0 none, 1 kick and brushed snare, 2 with an extra push. */
  drums: 0 | 1 | 2;
  shaker: number;
  /** Double the tune an octave up on the bells. */
  shine?: boolean;
  /** Long held bass notes instead of the walking pattern. */
  still?: boolean;
}

const SONG: Section[] = [
  // Opening: just chords and the music box.
  { bars: ["C", "C", "Fmaj7", "G"], pad: 0.9, arp: 0.7, bass: 0, drums: 0, shaker: 0, bells: [[14, 91, 1], [15, 88, 1]] },
  // Verse 1: the tune arrives with the bass.
  { bars: VERSE_CHORDS, tune: VERSE_TUNE, pad: 1, arp: 0.8, bass: 0.9, drums: 0, shaker: 0.6 },
  // Verse 2: drums come in; bells answer each phrase.
  { bars: VERSE_CHORDS, tune: VERSE_TUNE_UP, bells: BELL_ANSWERS, pad: 1, arp: 0.9, bass: 1, drums: 1, shaker: 0.8 },
  // Middle: a different tune over different chords.
  { bars: MIDDLE_CHORDS, tune: MIDDLE_TUNE, pad: 1, arp: 1, bass: 1, drums: 1, shaker: 1 },
  // Verse 3: the fullest it gets.
  { bars: VERSE_CHORDS, tune: VERSE_TUNE, bells: BELL_ANSWERS, shine: true, pad: 1, arp: 1, bass: 1, drums: 2, shaker: 1 },
  // Bridge: everything rests but the chords, a still bass and slow bells.
  { bars: BRIDGE_CHORDS, bells: BRIDGE_BELLS, pad: 1, arp: 0, bass: 0.8, drums: 0, shaker: 0, still: true },
  // Last verse: quieter again, and round to the opening.
  { bars: VERSE_CHORDS, tune: VERSE_TUNE, pad: 0.9, arp: 0.8, bass: 0.9, drums: 1, shaker: 0.6 },
];

type Voice = "pad" | "arp" | "bass" | "lead" | "bell" | "kick" | "snare" | "shaker";
interface SongEvent {
  beat: number;
  voice: Voice;
  /** Notes (several for a pad chord). */
  notes: number[];
  /** Length in beats. */
  len: number;
  /** Loudness, 0–1. */
  vel: number;
}

function buildEvents(): { events: SongEvent[]; beats: number } {
  const events: SongEvent[] = [];
  let start = 0;
  for (const s of SONG) {
    s.bars.forEach((bar, b) => {
      const at = start + b * 4;
      const halves: ChordName[] = Array.isArray(bar) ? bar : [bar, bar];
      // Pads: one long chord, or two halves.
      if (s.pad > 0) {
        if (Array.isArray(bar)) {
          events.push({ beat: at, voice: "pad", notes: CHORDS[bar[0]].tones, len: 2, vel: s.pad });
          events.push({ beat: at + 2, voice: "pad", notes: CHORDS[bar[1]].tones, len: 2, vel: s.pad });
        } else {
          events.push({ beat: at, voice: "pad", notes: CHORDS[bar].tones, len: 4, vel: s.pad });
        }
      }
      // Music box: eight notes up and down the chord.
      if (s.arp > 0) {
        [0, 2, 1, 2, 3, 2, 1, 2].forEach((pick, i) => {
          const tones = CHORDS[halves[i < 4 ? 0 : 1]].tones;
          const accent = i % 4 === 0 ? 1 : i % 2 === 0 ? 0.8 : 0.62;
          events.push({ beat: at + i * 0.5, voice: "arp", notes: [tones[pick % tones.length] + 12], len: 0.5, vel: s.arp * accent });
        });
      }
      // Bass.
      if (s.bass > 0) {
        const a = CHORDS[halves[0]].bass;
        const c = CHORDS[halves[1]].bass;
        if (s.still) events.push({ beat: at, voice: "bass", notes: [a], len: 3.6, vel: s.bass * 0.85 });
        else {
          events.push({ beat: at, voice: "bass", notes: [a], len: 1.4, vel: s.bass });
          events.push({ beat: at + 1.5, voice: "bass", notes: [a], len: 0.45, vel: s.bass * 0.7 });
          events.push({ beat: at + 2, voice: "bass", notes: [c], len: 1, vel: s.bass * 0.92 });
          events.push({ beat: at + 3, voice: "bass", notes: [CHORDS[halves[1]].step], len: 0.9, vel: s.bass * 0.72 });
        }
      }
      // Drums.
      if (s.drums > 0) {
        for (const k of s.drums === 2 ? [0, 2, 3.5] : [0, 2]) events.push({ beat: at + k, voice: "kick", notes: [], len: 0.3, vel: k === 3.5 ? 0.6 : 1 });
        for (const k of [1, 3]) events.push({ beat: at + k, voice: "snare", notes: [], len: 0.2, vel: s.drums === 2 ? 1 : 0.75 });
      }
      if (s.shaker > 0) {
        for (let i = 0; i < 8; i++) events.push({ beat: at + i * 0.5, voice: "shaker", notes: [], len: 0.1, vel: s.shaker * (i % 2 ? 1 : 0.55) });
      }
    });
    for (const [beat, note, len] of s.tune ?? []) {
      events.push({ beat: start + beat, voice: "lead", notes: [note], len, vel: 1 });
      if (s.shine && len >= 1) events.push({ beat: start + beat, voice: "bell", notes: [note + 12], len: 1, vel: 0.5 });
    }
    for (const [beat, note, len] of s.bells ?? []) events.push({ beat: start + beat, voice: "bell", notes: [note], len, vel: 0.85 });
    start += s.bars.length * 4;
  }
  events.sort((x, y) => x.beat - y.beat);
  return { events, beats: start };
}

const { events: EVENTS, beats: SONG_BEATS } = buildEvents();
/** Length of the piece before it comes round again. */
export const SOUNDTRACK_SECONDS = SONG_BEATS * BEAT;

// ---------------------------------------------------------------------------
// The instruments and the mix

type Bus = Record<Voice, GainNode>;
export interface Mix {
  bus: Bus;
  master: GainNode;
  dispose(): void;
}

interface Kit {
  pluck: PeriodicWave;
  warm: PeriodicWave;
  round: PeriodicWave;
  noise: AudioBuffer;
}
const kits = new WeakMap<BaseAudioContext, Kit>();

function wave(ctx: BaseAudioContext, harmonics: number[]): PeriodicWave {
  const real = new Float32Array(harmonics.length + 1);
  const imag = new Float32Array(harmonics.length + 1);
  harmonics.forEach((h, i) => (imag[i + 1] = h));
  return ctx.createPeriodicWave(real, imag);
}

function kit(ctx: BaseAudioContext): Kit {
  let k = kits.get(ctx);
  if (!k) {
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    k = {
      pluck: wave(ctx, [1, 0.5, 0.3, 0.2, 0.12, 0.08, 0.05, 0.03]),
      warm: wave(ctx, [1, 0.5, 0.3, 0.18, 0.1, 0.06]),
      round: wave(ctx, [1, 0.55, 0.3, 0.2, 0.14, 0.09, 0.05]),
      noise,
    };
    kits.set(ctx, k);
  }
  return k;
}

/** A small hall: noise that dies away, darker as it goes. */
function hall(ctx: BaseAudioContext): AudioBuffer {
  const seconds = 1.9;
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const skip = Math.floor(ctx.sampleRate * 0.012);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let smooth = 0;
    for (let i = skip; i < len; i++) {
      const fade = Math.pow(1 - i / len, 2.8);
      // The longer the tail has run, the more the top is rolled off.
      const keep = 0.35 + 0.6 * (1 - i / len);
      smooth += ((Math.random() * 2 - 1) - smooth) * keep;
      d[i] = smooth * fade;
    }
  }
  return buf;
}

/**
 * Every instrument has its own fader, a share sent to the hall, and a place
 * left to right. Everything then goes through a gentle compressor so no one
 * part jumps out.
 */
export function createMix(ctx: BaseAudioContext, destination: AudioNode, solo?: Voice): Mix {
  const master = ctx.createGain();
  master.gain.value = 1;
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -22;
  glue.knee.value = 14;
  glue.ratio.value = 3;
  glue.attack.value = 0.012;
  glue.release.value = 0.28;
  // A little lift at the top of the whole mix.
  const air = ctx.createBiquadFilter();
  air.type = "highshelf";
  air.frequency.value = 3500;
  air.gain.value = 3;
  glue.connect(air).connect(master).connect(destination);

  const reverb = ctx.createConvolver();
  reverb.buffer = hall(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.5;
  reverb.connect(wet).connect(glue);

  // [fader, hall send, pan (-1 left … 1 right)]
  const settings: Record<Voice, [number, number, number]> = {
    pad: [0.32, 0.5, 0],
    arp: [0.24, 0.45, -0.45],
    bass: [0.3, 0, 0],
    lead: [0.16, 0.55, 0.08],
    bell: [0.2, 0.75, 0.5],
    kick: [0.48, 0, 0],
    snare: [0.34, 0.3, 0.12],
    shaker: [0.15, 0.12, -0.35],
  };
  const nodes: AudioNode[] = [master, air, glue, reverb, wet];
  const bus = {} as Bus;
  for (const voice of Object.keys(settings) as Voice[]) {
    const [level, send, pan] = settings[voice];
    const fader = ctx.createGain();
    fader.gain.value = solo && solo !== voice ? 0 : level;
    const place = ctx.createStereoPanner();
    place.pan.value = pan;
    fader.connect(place).connect(glue);
    if (send > 0) {
      const toHall = ctx.createGain();
      toHall.gain.value = send;
      place.connect(toHall).connect(reverb);
      nodes.push(toHall);
    }
    nodes.push(fader, place);
    bus[voice] = fader;
  }
  return {
    bus,
    master,
    dispose() {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          /* already gone */
        }
      }
    },
  };
}

function play(ctx: BaseAudioContext, mix: Mix, e: SongEvent, t: number): void {
  const k = kit(ctx);
  const out = mix.bus[e.voice];
  const len = e.len * BEAT;

  if (e.voice === "pad") {
    // Two slightly detuned oscillators per note, the flat ones to the left and
    // the sharp ones to the right so the chord is wide, each side through a
    // soft filter that opens a little.
    const rise = Math.min(0.5, len * 0.35);
    const each = 1 / (e.notes.length * 2);
    for (const [cents, side] of [[-6, -0.55], [6, 0.55]] as const) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1200, t);
      filter.frequency.linearRampToValueAtTime(2600, t + len * 0.6);
      filter.Q.value = 0.4;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(e.vel, t + rise);
      amp.gain.setValueAtTime(e.vel, t + len - 0.05);
      amp.gain.setTargetAtTime(0, t + len - 0.05, 0.28);
      const place = ctx.createStereoPanner();
      place.pan.value = side;
      filter.connect(amp).connect(place).connect(out);
      for (const note of e.notes) {
        const osc = ctx.createOscillator();
        osc.setPeriodicWave(k.warm);
        osc.frequency.value = hz(note);
        osc.detune.value = cents;
        const g = ctx.createGain();
        g.gain.value = each;
        osc.connect(g).connect(filter);
        osc.start(t);
        osc.stop(t + len + 1.4);
      }
    }
    return;
  }

  if (e.voice === "arp") {
    // Music box: bright at the strike, mellow as it rings.
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(k.pluck);
    osc.frequency.value = hz(e.notes[0]);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(8000, t);
    filter.frequency.exponentialRampToValueAtTime(3600, t + 0.3);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(e.vel, t + 0.005);
    amp.gain.setTargetAtTime(0, t + 0.005, 0.22);
    osc.connect(filter).connect(amp).connect(out);
    osc.start(t);
    osc.stop(t + 1.5);
    return;
  }

  if (e.voice === "bass") {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(k.round);
    osc.frequency.value = hz(e.notes[0]);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1100;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(e.vel, t + 0.014);
    amp.gain.setValueAtTime(e.vel, t + len * 0.55);
    amp.gain.setTargetAtTime(0, t + len * 0.55, Math.max(0.05, len * 0.16));
    osc.connect(filter).connect(amp).connect(out);
    osc.start(t);
    osc.stop(t + len + 0.9);
    return;
  }

  if (e.voice === "lead") {
    // A whistle: a pure tone with a little overtone, some breath, and a
    // vibrato that only arrives on notes long enough to hold.
    const f = hz(e.notes[0]);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(e.vel, t + 0.05);
    amp.gain.setValueAtTime(e.vel * 0.92, t + Math.max(0.06, len - 0.06));
    amp.gain.setTargetAtTime(0, t + Math.max(0.06, len - 0.06), 0.075);
    amp.connect(out);
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 5.4;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.setValueAtTime(0, t + 0.22);
    depth.gain.linearRampToValueAtTime(f * 0.0045, t + 0.5);
    wobble.connect(depth);
    for (const [mult, level] of [[1, 1], [2, 0.22], [3, 0.08], [4, 0.03]] as const) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f * mult;
      const g = ctx.createGain();
      g.gain.value = level;
      depth.connect(osc.frequency);
      osc.connect(g).connect(amp);
      osc.start(t);
      osc.stop(t + len + 0.6);
    }
    wobble.start(t);
    wobble.stop(t + len + 0.6);
    // Breath: a little air around the note.
    const air = ctx.createBufferSource();
    air.buffer = k.noise;
    air.loop = true;
    const airBand = ctx.createBiquadFilter();
    airBand.type = "bandpass";
    airBand.frequency.value = f * 3;
    airBand.Q.value = 1;
    const airAmp = ctx.createGain();
    airAmp.gain.setValueAtTime(0, t);
    airAmp.gain.linearRampToValueAtTime(0.1, t + 0.09);
    airAmp.gain.setTargetAtTime(0.05, t + 0.09, 0.2);
    air.connect(airBand).connect(airAmp).connect(amp);
    air.start(t, (e.beat * 0.173) % 0.9);
    air.stop(t + len + 0.6);
    return;
  }

  if (e.voice === "bell") {
    const f = hz(e.notes[0]);
    for (const [mult, level, ring] of [[1, 1, 0.4], [2.76, 0.3, 0.2], [5.4, 0.1, 0.09]] as const) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f * mult;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(e.vel * level, t + 0.003);
      amp.gain.setTargetAtTime(0, t + 0.003, ring);
      osc.connect(amp).connect(out);
      osc.start(t);
      osc.stop(t + 2.4);
    }
    return;
  }

  if (e.voice === "kick") {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.1);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(e.vel, t + 0.004);
    amp.gain.setTargetAtTime(0, t + 0.02, 0.06);
    osc.connect(amp).connect(out);
    osc.start(t);
    osc.stop(t + 0.5);
    // A soft knock on top, so the beat is still there on a small speaker.
    const knock = ctx.createOscillator();
    knock.type = "triangle";
    knock.frequency.setValueAtTime(700, t);
    knock.frequency.exponentialRampToValueAtTime(280, t + 0.04);
    const knockAmp = ctx.createGain();
    knockAmp.gain.setValueAtTime(0, t);
    knockAmp.gain.linearRampToValueAtTime(e.vel * 0.4, t + 0.003);
    knockAmp.gain.setTargetAtTime(0, t + 0.006, 0.03);
    knock.connect(knockAmp).connect(out);
    knock.start(t);
    knock.stop(t + 0.25);
    return;
  }

  // snare and shaker: shaped noise
  const src = ctx.createBufferSource();
  src.buffer = k.noise;
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, t);
  if (e.voice === "snare") {
    filter.type = "bandpass";
    filter.frequency.value = 2400;
    filter.Q.value = 0.5;
    amp.gain.linearRampToValueAtTime(e.vel, t + 0.004);
    amp.gain.setTargetAtTime(0, t + 0.004, 0.065);
  } else {
    filter.type = "highpass";
    filter.frequency.value = 5200;
    amp.gain.linearRampToValueAtTime(e.vel, t + 0.006);
    amp.gain.setTargetAtTime(0, t + 0.006, 0.034);
  }
  src.connect(filter).connect(amp).connect(out);
  src.start(t, (e.beat * 0.137) % 0.5);
  src.stop(t + 0.4);
}

/**
 * Schedule every event from `fromBeat` up to (not including) `toBeat`, counted
 * from the start of the render; `startAt` is the audio-clock time of beat 0 and
 * `offset` the beat of the song that the render begins on. The song repeats.
 */
export function scheduleBeats(ctx: BaseAudioContext, mix: Mix, startAt: number, fromBeat: number, toBeat: number, offset = 0): void {
  const from = fromBeat + offset;
  const to = toBeat + offset;
  for (let loop = Math.floor(from / SONG_BEATS); loop * SONG_BEATS < to; loop++) {
    for (const e of EVENTS) {
      const beat = e.beat + loop * SONG_BEATS;
      if (beat < from) continue;
      if (beat >= to) break;
      const t = startAt + (beat - offset) * BEAT;
      play(ctx, mix, e, t);
    }
  }
}
