// Âm thanh của các game. Hiệu ứng và nhạc phát từ file trong public/assets/common/sounds/ (nguồn và giấy phép:
// xem SOURCES.md ở đó). Âm nào chưa có file, chưa tải xong hoặc tải lỗi thì dùng bản tổng hợp bằng Web Audio bên dưới.
import { useEffect } from 'react';
import { asset } from './asset-url';
import { usePersistentState } from './storage';

export type SoundName =
  | 'click'
  | 'select'
  | 'move'
  | 'capture'
  | 'check'
  | 'start'
  | 'undo'
  | 'win'
  | 'lose'
  | 'draw'
  | 'pickup'
  | 'drop'
  | 'cue'
  | 'ball'
  | 'cushion'
  | 'pocket'
  | 'foul';

/** Mỗi game một bộ tiếng riêng; tên trùng với thư mục asset của game. */
export type SoundTheme = 'caro' | 'o-an-quan' | 'xiangqi' | 'chess' | 'animal-chess' | 'eight-ball';

/** Một âm: vài bản thu thay phiên nhau, có thể đổi tốc độ phát (kéo theo cao độ) và lệch ngẫu nhiên mỗi lần. */
interface Clip {
  files: string[];
  rate?: number;
  spread?: number;
  /** Hệ số âm lượng, cho các tiếng lặp lại dày (rải sỏi) hoặc chỉ nên thoáng qua (nhấc quân). */
  gain?: number;
}

const SOUND_DIR = 'common/sounds';
const numbered = (name: string, count: number) => Array.from({ length: count }, (_, i) => `${SOUND_DIR}/${name}-${i + 1}.wav`);

/** Âm dùng chung cho mọi game: nút bấm và các tín hiệu của ván đấu. */
const SHARED: Partial<Record<SoundName, Clip>> = {
  click: { files: numbered('ui/click', 2) },
  select: { files: numbered('ui/select', 1) },
  undo: { files: numbered('ui/undo', 2) },
  foul: { files: numbered('ui/foul', 1) },
  win: { files: [`${SOUND_DIR}/jingle/win.wav`] },
  lose: { files: [`${SOUND_DIR}/jingle/lose.wav`] },
  draw: { files: [`${SOUND_DIR}/jingle/draw.wav`] },
  start: { files: [`${SOUND_DIR}/jingle/start.wav`] },
  check: { files: [`${SOUND_DIR}/jingle/check.wav`] },
};

/** Quân gỗ đặt trên bàn gỗ; `rate` < 1 cho tiếng trầm, nặng hơn. */
const wood = (rate: number): Partial<Record<SoundName, Clip>> => ({
  move: { files: numbered('board/move', 5), rate, spread: 0.04 },
  capture: { files: numbered('board/capture', 2), rate, spread: 0.04 },
  select: { files: numbered('board/select', 2), rate, gain: 0.6 },
});

const THEMES: Record<SoundTheme, Partial<Record<SoundName, Clip>>> = {
  chess: wood(1),
  // Quân cờ tướng là đĩa gỗ to bản: trầm hơn quân cờ vua. Quân cờ thú nhỏ, nhẹ: cao hơn một chút.
  xiangqi: wood(0.86),
  'animal-chess': wood(1.1),
  caro: { move: { files: numbered('caro/move', 1), spread: 0.08 } },
  'o-an-quan': {
    drop: { files: numbered('oaq/drop', 7), spread: 0.05, gain: 0.65 },
    pickup: { files: numbered('oaq/pickup', 4) },
    capture: { files: numbered('oaq/capture', 3) },
  },
  'eight-ball': {
    ball: { files: numbered('pool/ball', 1), spread: 0.07 },
    cue: { files: numbered('pool/cue', 1), spread: 0.03 },
    cushion: { files: numbered('pool/cushion', 5), spread: 0.05 },
    pocket: { files: numbered('pool/pocket', 4) },
  },
};

/** Nhạc nền: phát lần lượt, nghỉ một quãng giữa hai bản. Danh sách rỗng hoặc file lỗi thì dùng nhạc tổng hợp. */
const MUSIC_FILES = [`${SOUND_DIR}/music/guzheng-solo.mp3`, `${SOUND_DIR}/music/karst-mountains.mp3`];
const MUSIC_GAP_MS = 6000;
/** Bản thu nhạc to hơn nhạc tổng hợp nhiều: hạ xuống để làm nền dưới tiếng hiệu ứng. */
const MUSIC_FILE_LEVEL = 0.3;

export interface PlayOptions {
  /** Độ mạnh 0..1 (va chạm nhẹ hay mạnh). Mặc định 1. */
  intensity?: number;
  /** Phát trễ bao nhiêu giây. */
  delay?: number;
}

interface Engine {
  ctx: AudioContext;
  sfx: GainNode;
  music: GainNode;
  /** Đường vọng nhẹ cho nhạc nền. */
  echo: GainNode;
  noise: AudioBuffer;
}

const SFX_LEVEL = 0.9;
const MUSIC_LEVEL = 0.75;
/** Cùng một âm không phát chồng trong khoảng này (giây), tránh rè khi nhiều va chạm trùng nhau. */
const MIN_GAP = 0.008;

let engine: Engine | null = null;
let soundOn = false;
let musicOn = false;
let installed = false;
let theme: SoundTheme | null = null;
/** File đã giải mã, theo đường dẫn. `requested` gồm cả file đang tải và file lỗi, để không tải lại. */
const buffers = new Map<string, AudioBuffer>();
const requested = new Set<string>();
const lastPlayed = new Map<SoundName, number>();
const lastVariant = new Map<SoundName, number>();

function boot(): Engine | null {
  if (engine) return engine;
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  // Chặn đỉnh để nhiều âm cộng lại không bị vỡ tiếng.
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -10, knee: 12, ratio: 8, attack: 0.003, release: 0.2 });
  limiter.connect(ctx.destination);
  const sfx = new GainNode(ctx, { gain: SFX_LEVEL });
  sfx.connect(limiter);
  const music = new GainNode(ctx, { gain: 0 });
  music.connect(limiter);
  const echo = new GainNode(ctx, { gain: 0.28 });
  const delay = new DelayNode(ctx, { delayTime: 0.3125, maxDelayTime: 1 });
  const feedback = new GainNode(ctx, { gain: 0.32 });
  const damp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2200 });
  echo.connect(delay);
  delay.connect(damp);
  damp.connect(feedback);
  feedback.connect(delay);
  damp.connect(music);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  engine = { ctx, sfx, music, echo, noise };
  loadClips();
  return engine;
}

/** Tải các file của âm dùng chung và của game đang mở (mỗi file một lần). */
function loadClips(): void {
  if (!engine) return;
  const { ctx } = engine;
  const clips = [...Object.values(SHARED), ...Object.values(theme ? THEMES[theme] : {})];
  for (const path of clips.flatMap((clip) => clip.files)) {
    if (requested.has(path)) continue;
    requested.add(path);
    loadBuffer(ctx, path)
      .then((buffer) => buffers.set(path, buffer))
      .catch((err: unknown) => console.warn(`Không tải được âm thanh ${path}, dùng âm tổng hợp:`, err));
  }
}

/** Chọn bộ tiếng của game đang mở. */
export function setSoundTheme(next: SoundTheme): void {
  theme = next;
  loadClips();
}

async function loadBuffer(ctx: AudioContext, path: string): Promise<AudioBuffer> {
  const response = await fetch(asset(path));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return ctx.decodeAudioData(await response.arrayBuffer());
}

/** Trình duyệt chỉ cho phát tiếng sau thao tác của người dùng: tạo / mở khóa AudioContext ở thao tác đầu tiên. */
function install(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const unlock = () => {
    const current = boot();
    if (!current) return;
    if (current.ctx.state !== 'running' && !document.hidden) void current.ctx.resume();
    syncMusic();
  };
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'touchend']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
  // Rời tab thì dừng hẳn (cả nhạc), quay lại thì chạy tiếp.
  document.addEventListener('visibilitychange', () => {
    if (!engine) return;
    if (document.hidden) {
      void engine.ctx.suspend();
      song.player?.pause();
    } else {
      void engine.ctx.resume();
      if (song.streaming) resumeStream();
    }
  });
}

export function setSoundEnabled(on: boolean): void {
  install();
  soundOn = on;
}

export function setMusicEnabled(on: boolean): void {
  install();
  musicOn = on;
  syncMusic();
}

/** Phát một hiệu ứng. Không làm gì nếu âm thanh đang tắt hoặc người dùng chưa thao tác lần nào. */
export function play(name: SoundName, options: PlayOptions = {}): void {
  if (!soundOn || !engine || document.hidden) return;
  const { ctx } = engine;
  const at = ctx.currentTime + (options.delay ?? 0);
  const last = lastPlayed.get(name);
  if (last !== undefined && Math.abs(at - last) < MIN_GAP) return;
  lastPlayed.set(name, at);
  const intensity = Math.min(1, Math.max(0, options.intensity ?? 1));
  const clip = (theme && THEMES[theme][name]) ?? SHARED[name];
  const ready = clip?.files.filter((path) => buffers.has(path)) ?? [];
  if (!clip || ready.length === 0) {
    SYNTHS[name](engine, at, intensity);
    return;
  }
  // Không lặp lại đúng bản thu vừa phát khi còn bản khác.
  let variant = Math.floor(Math.random() * ready.length);
  if (ready.length > 1 && variant === lastVariant.get(name)) variant = (variant + 1) % ready.length;
  lastVariant.set(name, variant);
  const source = new AudioBufferSourceNode(ctx, {
    buffer: buffers.get(ready[variant]!)!,
    playbackRate: (clip.rate ?? 1) * vary(1, clip.spread ?? 0),
  });
  const amp = new GainNode(ctx, { gain: (clip.gain ?? 1) * (0.1 + 0.9 * intensity) });
  source.connect(amp);
  amp.connect(engine.sfx);
  source.start(at);
}

/**
 * Công tắc âm thanh / nhạc dùng chung cho mọi game, nhớ trong localStorage; đồng thời chọn bộ tiếng của game.
 * Nhạc tắt khi rời màn chơi.
 */
export function useAudioSettings(game: SoundTheme) {
  const [sound, setSound] = usePersistentState('vnplay.sound', true);
  const [music, setMusic] = usePersistentState('vnplay.music', true);
  useEffect(() => setSoundTheme(game), [game]);
  useEffect(() => setSoundEnabled(sound), [sound]);
  useEffect(() => {
    setMusicEnabled(music);
    return () => setMusicEnabled(false);
  }, [music]);
  return { sound, setSound, music, setMusic };
}

// ---------- Hiệu ứng tổng hợp ----------

interface ToneSpec {
  type?: OscillatorType;
  from: number;
  /** Tần số cuối (trượt cao độ); bỏ trống = giữ nguyên. */
  to?: number;
  dur: number;
  gain: number;
  attack?: number;
  out?: AudioNode;
}

/** Một nốt: dao động có trượt cao độ, vào nhanh rồi tắt dần. */
function tone(e: Engine, t: number, spec: ToneSpec): void {
  const osc = new OscillatorNode(e.ctx, { type: spec.type ?? 'sine', frequency: spec.from });
  osc.frequency.setValueAtTime(spec.from, t);
  if (spec.to !== undefined && spec.to !== spec.from) osc.frequency.exponentialRampToValueAtTime(spec.to, t + spec.dur);
  const amp = new GainNode(e.ctx, { gain: 0 });
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(spec.gain, t + Math.min(spec.attack ?? 0.004, spec.dur / 2));
  amp.gain.exponentialRampToValueAtTime(0.0001, t + spec.dur);
  osc.connect(amp);
  amp.connect(spec.out ?? e.sfx);
  osc.start(t);
  osc.stop(t + spec.dur + 0.03);
}

/** Một tiếng "cạch / xoạt": nhiễu trắng qua bộ lọc, tắt rất nhanh. */
function burst(e: Engine, t: number, spec: { dur: number; gain: number; type: BiquadFilterType; freq: number; q?: number }): void {
  const source = new AudioBufferSourceNode(e.ctx, { buffer: e.noise });
  const filter = new BiquadFilterNode(e.ctx, { type: spec.type, frequency: spec.freq, Q: spec.q ?? 1 });
  const amp = new GainNode(e.ctx, { gain: 0 });
  amp.gain.setValueAtTime(spec.gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + spec.dur);
  source.connect(filter);
  filter.connect(amp);
  amp.connect(e.sfx);
  source.start(t, Math.random() * 0.5, spec.dur + 0.03);
}

/** Lệch cao độ ngẫu nhiên ±`spread` để các tiếng lặp lại không giống hệt nhau. */
const vary = (value: number, spread = 0.06) => value * (1 + (Math.random() * 2 - 1) * spread);

/** Chuỗi nốt lần lượt, dùng cho các tín hiệu thắng / thua / chiếu. */
function notes(e: Engine, t: number, pitches: number[], step: number, spec: { type?: OscillatorType; dur: number; gain: number }): void {
  pitches.forEach((pitch, i) => {
    const last = i === pitches.length - 1;
    tone(e, t + i * step, { type: spec.type ?? 'triangle', from: pitch, dur: last ? spec.dur * 2.4 : spec.dur, gain: spec.gain, attack: 0.008 });
  });
}

/** Quân gỗ đặt xuống bàn. */
function knock(e: Engine, t: number, weight: number): void {
  burst(e, t, { dur: 0.028, gain: 0.4 * weight, type: 'bandpass', freq: vary(1700), q: 1.1 });
  tone(e, t, { from: vary(200), to: 110, dur: 0.075, gain: 0.5 * weight });
}

const SYNTHS: Record<SoundName, (e: Engine, t: number, k: number) => void> = {
  click: (e, t) => tone(e, t, { from: 900, to: 640, dur: 0.05, gain: 0.2 }),
  select: (e, t) => tone(e, t, { type: 'triangle', from: 560, to: 620, dur: 0.07, gain: 0.26 }),
  move: (e, t) => knock(e, t, 0.9),
  capture: (e, t) => {
    knock(e, t, 0.8);
    burst(e, t + 0.075, { dur: 0.05, gain: 0.5, type: 'bandpass', freq: 1200, q: 0.9 });
    tone(e, t + 0.075, { from: 160, to: 70, dur: 0.13, gain: 0.7 });
  },
  check: (e, t) => notes(e, t, [880, 1174.7], 0.1, { dur: 0.1, gain: 0.16 }),
  start: (e, t) => notes(e, t, [523.3, 784], 0.09, { dur: 0.1, gain: 0.12 }),
  undo: (e, t) => tone(e, t, { from: 470, to: 330, dur: 0.09, gain: 0.12 }),
  win: (e, t) => notes(e, t, [523.3, 659.3, 784, 1046.5], 0.12, { dur: 0.16, gain: 0.2 }),
  lose: (e, t) => notes(e, t, [392, 311.1, 261.6], 0.17, { type: 'sine', dur: 0.2, gain: 0.2 }),
  draw: (e, t) => notes(e, t, [587.3, 440], 0.16, { dur: 0.18, gain: 0.16 }),
  // Ô ăn quan: bốc nắm sỏi (vài tiếng lách cách) và thả từng viên.
  pickup: (e, t) => {
    for (let i = 0; i < 4; i++) {
      burst(e, t + i * 0.022 + Math.random() * 0.008, { dur: 0.018, gain: 0.5, type: 'bandpass', freq: vary(3200, 0.25), q: 2.5 });
    }
  },
  drop: (e, t) => {
    burst(e, t, { dur: 0.014, gain: 0.3, type: 'bandpass', freq: vary(2600, 0.15), q: 2 });
    tone(e, t, { from: vary(1350, 0.12), to: 820, dur: 0.04, gain: 0.22 });
  },
  // Bi-a: `k` là độ mạnh của cú chạm.
  cue: (e, t, k) => {
    burst(e, t, { dur: 0.022, gain: 0.15 + 0.4 * k, type: 'bandpass', freq: 950, q: 0.8 });
    tone(e, t, { from: 330, to: 150, dur: 0.07, gain: 0.15 + 0.45 * k });
  },
  ball: (e, t, k) => {
    burst(e, t, { dur: 0.012 + 0.008 * k, gain: 0.06 + 0.55 * k, type: 'bandpass', freq: vary(2700), q: 2.4 });
    tone(e, t, { from: vary(2050), to: 1700, dur: 0.03, gain: 0.04 + 0.3 * k, attack: 0.001 });
  },
  cushion: (e, t, k) => {
    burst(e, t, { dur: 0.05, gain: 0.05 + 0.3 * k, type: 'lowpass', freq: 420 });
    tone(e, t, { from: vary(150), to: 80, dur: 0.1, gain: 0.08 + 0.42 * k });
  },
  pocket: (e, t) => {
    burst(e, t, { dur: 0.13, gain: 0.4, type: 'lowpass', freq: 650 });
    tone(e, t, { from: 230, to: 85, dur: 0.2, gain: 0.5 });
    knock(e, t + 0.14, 0.45);
    knock(e, t + 0.23, 0.28);
  },
  foul: (e, t) => {
    tone(e, t, { type: 'triangle', from: 196, to: 185, dur: 0.16, gain: 0.2 });
    tone(e, t + 0.19, { type: 'triangle', from: 155.6, to: 147, dur: 0.26, gain: 0.2 });
  },
};

// ---------- Nhạc nền ----------
// Nhạc tự sinh trên thang ngũ cung, chậm và thưa: một câu nhạc 16 bước được nhắc lại có biến tấu (A A' B A),
// kèm nốt nền đổi theo từng ô nhịp. Lịch phát bám đồng hồ của AudioContext nên không lệch nhịp.

const STEP = 60 / 72 / 2;
const STEPS_PER_PHRASE = 16;
/** Đô Rê Fa Sol La, tính bằng nửa cung từ Đô. */
const SCALE = [0, 2, 5, 7, 9];
const TOP_DEGREE = 9;
/** Nốt nền mỗi ô nhịp: Đô, La, Fa, Sol. */
const ROOTS = [130.81, 110, 87.31, 98];

type Phrase = (number | null)[];

const pitchOf = (degree: number) => 261.63 * 2 ** ((SCALE[degree % 5]! + 12 * Math.floor(degree / 5)) / 12);

function writePhrase(target: Phrase, from: number, start: number): void {
  let degree = start;
  for (let i = from; i < STEPS_PER_PHRASE; i++) {
    const chance = i % 4 === 0 ? 0.9 : i % 2 === 0 ? 0.5 : 0.22;
    if (Math.random() < chance) {
      degree = Math.min(TOP_DEGREE, Math.max(0, degree + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]!));
      target[i] = degree;
    } else {
      target[i] = null;
    }
  }
}

function newPhrase(): Phrase {
  const phrase: Phrase = new Array<number | null>(STEPS_PER_PHRASE).fill(null);
  writePhrase(phrase, 0, 2 + Math.floor(Math.random() * 5));
  return phrase;
}

/** Bản biến tấu: giữ nửa đầu, viết lại phần đuôi. */
function varied(phrase: Phrase): Phrase {
  const copy = phrase.slice();
  const anchor = phrase.slice(0, 12).reverse().find((degree) => degree !== null) ?? 4;
  writePhrase(copy, 12, anchor);
  return copy;
}

const song = {
  /** Nhạc tổng hợp: bộ hẹn giờ xếp lịch nốt. */
  timer: null as number | null,
  next: 0,
  step: 0,
  phrases: [] as Phrase[],
  /** Nhạc từ file: trình phát (giữ lại giữa các lần bật / tắt để phát tiếp đúng chỗ) và bản đang phát. */
  player: null as HTMLAudioElement | null,
  streaming: false,
  track: 0,
  gap: null as number | null,
  broken: MUSIC_FILES.length === 0,
};

function playStep(e: Engine, step: number, t: number): void {
  const inPhrase = step % STEPS_PER_PHRASE;
  const phraseIndex = Math.floor(step / STEPS_PER_PHRASE) % 4;
  if (inPhrase === 0 && phraseIndex === 0) {
    // Sang đoạn mới: giữ câu chính thêm một vòng rồi mới đổi, câu B luôn mới.
    const section = Math.floor(step / (STEPS_PER_PHRASE * 4));
    const main = section % 2 === 0 || !song.phrases[0] ? newPhrase() : song.phrases[0];
    song.phrases = [main, varied(main), newPhrase(), main];
  }
  if (inPhrase % 8 === 0) {
    const root = ROOTS[Math.floor(step / 8) % ROOTS.length]!;
    const length = STEP * 8;
    for (const [ratio, gain] of [[1, 0.05], [1.5, 0.028], [2, 0.022]] as const) {
      const osc = new OscillatorNode(e.ctx, { type: 'sine', frequency: root * ratio });
      const amp = new GainNode(e.ctx, { gain: 0 });
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(gain, t + 0.5);
      amp.gain.setValueAtTime(gain, t + length - 0.6);
      amp.gain.linearRampToValueAtTime(0, t + length + 0.4);
      osc.connect(amp);
      amp.connect(e.music);
      osc.start(t);
      osc.stop(t + length + 0.45);
    }
  }
  const degree = song.phrases[phraseIndex]?.[inPhrase];
  if (degree === null || degree === undefined) return;
  const pitch = pitchOf(degree);
  const level = (inPhrase % 4 === 0 ? 0.1 : 0.075) * (0.75 + Math.random() * 0.25);
  // Tiếng gảy: vào tức thì, ngân dài rồi tắt.
  for (const [type, ratio, gain, dur] of [['triangle', 1, level, 1.5], ['sine', 2, level * 0.3, 0.5]] as const) {
    const osc = new OscillatorNode(e.ctx, { type, frequency: pitch * ratio });
    const amp = new GainNode(e.ctx, { gain: 0 });
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(gain, t + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp);
    amp.connect(e.music);
    amp.connect(e.echo);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }
}

function fadeMusic(e: Engine, level: number, seconds: number): void {
  const now = e.ctx.currentTime;
  e.music.gain.cancelScheduledValues(now);
  e.music.gain.setTargetAtTime(level, now, seconds / 3);
}

function startGenerated(e: Engine): void {
  song.next = e.ctx.currentTime + 0.2;
  song.step = 0;
  song.timer = window.setInterval(() => {
    if (e.ctx.state !== 'running') return;
    const now = e.ctx.currentTime;
    if (song.next < now) song.next = now + 0.05; // vừa quay lại tab: không phát dồn các nốt đã lỡ
    while (song.next < now + 0.5) {
      playStep(e, song.step++, song.next);
      song.next += STEP;
    }
  }, 120);
}

function playTrack(): void {
  const { player } = song;
  if (!player) return;
  player.src = asset(MUSIC_FILES[song.track % MUSIC_FILES.length]!);
  void player.play().catch(() => undefined); // lỗi tải file đã có sự kiện 'error' lo
}

/** Phát tiếp bản đang dở, hoặc sang bản kế nếu bản trước đã hết. */
function resumeStream(): void {
  const { player } = song;
  if (!player || song.gap !== null) return;
  if (!player.src || player.ended) playTrack();
  else void player.play().catch(() => undefined);
}

function startStream(e: Engine): void {
  song.streaming = true;
  if (!song.player) {
    const player = new Audio();
    player.preload = 'auto';
    const level = new GainNode(e.ctx, { gain: MUSIC_FILE_LEVEL });
    e.ctx.createMediaElementSource(player).connect(level);
    level.connect(e.music);
    player.addEventListener('ended', () => {
      song.track++;
      song.gap = window.setTimeout(() => {
        song.gap = null;
        if (song.streaming && !document.hidden) playTrack();
      }, MUSIC_GAP_MS);
    });
    player.addEventListener('error', () => {
      console.warn(`Không tải được nhạc nền ${player.src}, dùng nhạc tổng hợp.`);
      song.broken = true;
      song.streaming = false;
      if (musicOn && song.timer === null) startGenerated(e);
    });
    song.player = player;
    song.track = Math.floor(Math.random() * MUSIC_FILES.length);
  }
  resumeStream();
}

function syncMusic(): void {
  const e = engine;
  if (!e) return;
  const playing = song.timer !== null || song.streaming;
  if (musicOn && !playing) {
    fadeMusic(e, MUSIC_LEVEL, 1.2);
    if (song.broken) startGenerated(e);
    else startStream(e);
  } else if (!musicOn && playing) {
    fadeMusic(e, 0, 0.5);
    if (song.timer !== null) window.clearInterval(song.timer);
    song.timer = null;
    if (song.streaming) {
      song.streaming = false;
      if (song.gap !== null) window.clearTimeout(song.gap);
      song.gap = null;
      // Dừng sau khi tiếng đã mờ hẳn; nếu người chơi bật lại ngay thì thôi không dừng.
      window.setTimeout(() => !song.streaming && song.player?.pause(), 600);
    }
  }
}
