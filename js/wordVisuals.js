/**
 * wordVisuals.js — Barry 老師 Phonics 拼讀教室
 * 為 345 個單字提供溫暖明亮風格的插畫動圖卡片（支援 6 種情境動態：sail / bounce / float / wiggle / zoom / drive）
 * 每次「開啟新字時」與「發音結束後」各優雅動一次。
 */

/**
 * 345 字專屬視覺對應表：[圖示, 動態類型, 暖色系場景]
 * 動態類型：sail(航行搖擺) | bounce(彈跳) | float(飄浮) | wiggle(搖擺) | zoom(閃亮放大) | drive(滑行衝刺)
 * 場景色系：ocean | sunny | meadow | cozy | magic | berry | sky
 */
const WORD_VISUAL_MAP = {
  // ===== 短母音 =====
  cap: ['🧢', 'wiggle', 'sky'],
  hat: ['👒', 'wiggle', 'sunny'],
  tap: ['🚰', 'wiggle', 'ocean'],
  mad: ['😠', 'wiggle', 'berry'],
  can: ['🥫', 'zoom', 'cozy'],
  man: ['👨', 'bounce', 'cozy'],
  cat: ['🐱', 'bounce', 'sunny'],
  bag: ['🎒', 'wiggle', 'cozy'],
  map: ['🗺️', 'zoom', 'meadow'],
  bed: ['🛏️', 'float', 'cozy'],
  pen: ['🖊️', 'wiggle', 'sky'],
  red: ['🔴', 'zoom', 'berry'],
  ten: ['🔟', 'zoom', 'sunny'],
  desk: ['🪑', 'zoom', 'cozy'],
  bread: ['🍞', 'zoom', 'cozy'],
  head: ['🙂', 'wiggle', 'sunny'],
  heavy: ['🏋️', 'bounce', 'cozy'],
  kit: ['🧰', 'zoom', 'cozy'],
  bit: ['🧩', 'zoom', 'magic'],
  pin: ['📌', 'bounce', 'berry'],
  fin: ['🦈', 'sail', 'ocean'],
  hid: ['🙈', 'wiggle', 'cozy'],
  pig: ['🐷', 'bounce', 'berry'],
  sit: ['🪑', 'bounce', 'cozy'],
  milk: ['🥛', 'zoom', 'sky'],
  gym: ['🤸', 'bounce', 'sunny'],
  hop: ['🐇', 'bounce', 'meadow'],
  not: ['🚫', 'wiggle', 'berry'],
  cod: ['🐟', 'sail', 'ocean'],
  rob: ['🦝', 'drive', 'cozy'],
  hot: ['🔥', 'wiggle', 'berry'],
  mop: ['🧹', 'wiggle', 'ocean'],
  pot: ['🍲', 'zoom', 'cozy'],
  clock: ['⏰', 'wiggle', 'sunny'],
  watch: ['⌚', 'zoom', 'sky'],
  cub: ['🐻', 'bounce', 'cozy'],
  tub: ['🛁', 'sail', 'ocean'],
  cut: ['✂️', 'wiggle', 'berry'],
  cup: ['☕', 'zoom', 'cozy'],
  sun: ['☀️', 'float', 'sunny'],
  bus: ['🚌', 'drive', 'sunny'],
  love: ['❤️', 'zoom', 'berry'],
  come: ['🏃', 'drive', 'meadow'],
  son: ['👦', 'bounce', 'sunny'],

  // ===== 長母音與雙母音 =====
  cake: ['🎂', 'zoom', 'berry'],
  cape: ['🦸', 'float', 'magic'],
  hate: ['😤', 'wiggle', 'berry'],
  tape: ['📼', 'zoom', 'cozy'],
  made: ['🛠️', 'wiggle', 'cozy'],
  cane: ['🦯', 'wiggle', 'cozy'],
  mane: ['🦁', 'wiggle', 'sunny'],
  rain: ['🌧️', 'float', 'ocean'],
  train: ['🚂', 'drive', 'cozy'],
  day: ['🌤️', 'float', 'sunny'],
  play: ['🎮', 'bounce', 'magic'],
  bee: ['🐝', 'float', 'sunny'],
  tree: ['🌳', 'wiggle', 'meadow'],
  sheep: ['🐑', 'bounce', 'meadow'],
  tea: ['🍵', 'float', 'meadow'],
  leaf: ['🍃', 'float', 'meadow'],
  these: ['👉', 'wiggle', 'sunny'],
  theme: ['🎨', 'zoom', 'magic'],
  happy: ['😄', 'bounce', 'sunny'],
  kite: ['🪁', 'float', 'sky'],
  bite: ['🦷', 'wiggle', 'berry'],
  pine: ['🌲', 'wiggle', 'meadow'],
  fine: ['👍', 'zoom', 'sunny'],
  hide: ['🫣', 'wiggle', 'magic'],
  bike: ['🚲', 'drive', 'meadow'],
  night: ['🌙', 'float', 'magic'],
  light: ['💡', 'zoom', 'sunny'],
  pie: ['🥧', 'zoom', 'cozy'],
  sky: ['⛅', 'float', 'sky'],
  hope: ['🌟', 'float', 'sunny'],
  note: ['📝', 'wiggle', 'cozy'],
  code: ['💻', 'zoom', 'sky'],
  robe: ['👘', 'wiggle', 'magic'],
  home: ['🏠', 'zoom', 'cozy'],
  boat: ['⛵', 'sail', 'ocean'],
  coat: ['🧥', 'wiggle', 'cozy'],
  goat: ['🐐', 'bounce', 'meadow'],
  snow: ['❄️', 'float', 'sky'],
  bowl: ['🥣', 'zoom', 'cozy'],
  cube: ['🧊', 'zoom', 'sky'],
  tube: ['🧪', 'wiggle', 'ocean'],
  cute: ['🥰', 'bounce', 'berry'],
  flute: ['🪈', 'wiggle', 'magic'],
  moon: ['🌕', 'float', 'magic'],
  food: ['🍱', 'zoom', 'cozy'],
  pool: ['🏊', 'sail', 'ocean'],
  blue: ['🔵', 'zoom', 'sky'],
  glue: ['🧴', 'wiggle', 'sky'],
  new: ['✨', 'zoom', 'sunny'],
  book: ['📖', 'zoom', 'cozy'],
  look: ['👀', 'wiggle', 'sky'],
  cook: ['👨‍🍳', 'wiggle', 'cozy'],
  good: ['👌', 'zoom', 'meadow'],
  foot: ['🦶', 'bounce', 'cozy'],
  wood: ['🪵', 'zoom', 'cozy'],
  put: ['📥', 'bounce', 'sky'],
  push: ['🫸', 'drive', 'sunny'],
  saw: ['🪚', 'wiggle', 'cozy'],
  draw: ['🖍️', 'wiggle', 'magic'],
  law: ['⚖️', 'wiggle', 'cozy'],
  pause: ['⏸️', 'zoom', 'sky'],
  cause: ['💡', 'zoom', 'sunny'],
  walk: ['🚶', 'drive', 'meadow'],
  talk: ['🗣️', 'wiggle', 'sunny'],
  dog: ['🐶', 'bounce', 'cozy'],
  out: ['🚪', 'drive', 'meadow'],
  loud: ['📢', 'wiggle', 'berry'],
  house: ['🏡', 'zoom', 'cozy'],
  mouse: ['🐭', 'bounce', 'cozy'],
  cloud: ['☁️', 'float', 'sky'],
  cow: ['🐄', 'bounce', 'meadow'],
  now: ['⏱️', 'zoom', 'sunny'],
  brown: ['🟤', 'zoom', 'cozy'],
  coin: ['🪙', 'zoom', 'sunny'],
  oil: ['🫗', 'wiggle', 'sunny'],
  boil: ['♨️', 'float', 'berry'],
  point: ['☝️', 'wiggle', 'sunny'],
  boy: ['👦', 'bounce', 'sky'],
  toy: ['🧸', 'bounce', 'cozy'],
  joy: ['🎉', 'bounce', 'sunny'],
  about: ['💬', 'float', 'sky'],
  sofa: ['🛋️', 'zoom', 'cozy'],
  panda: ['🐼', 'bounce', 'meadow'],
  banana: ['🍌', 'wiggle', 'sunny'],
  open: ['📂', 'zoom', 'sunny'],
  pencil: ['✏️', 'wiggle', 'sunny'],
  lemon: ['🍋', 'zoom', 'sunny'],
  circus: ['🎪', 'bounce', 'berry'],

  // ===== 單一子音 =====
  park: ['🏞️', 'zoom', 'meadow'],
  pan: ['🍳', 'wiggle', 'cozy'],
  pet: ['🐾', 'bounce', 'cozy'],
  pink: ['🩷', 'zoom', 'berry'],
  paper: ['📄', 'float', 'sky'],
  apple: ['🍎', 'bounce', 'berry'],
  puppy: ['🐶', 'bounce', 'cozy'],
  ball: ['⚽', 'bounce', 'meadow'],
  big: ['🐘', 'zoom', 'cozy'],
  bat: ['🦇', 'float', 'magic'],
  baby: ['👶', 'bounce', 'berry'],
  best: ['🏆', 'zoom', 'sunny'],
  rabbit: ['🐰', 'bounce', 'meadow'],
  hobby: ['🎨', 'wiggle', 'magic'],
  top: ['🪀', 'wiggle', 'berry'],
  tiger: ['🐯', 'bounce', 'sunny'],
  table: ['🪑', 'zoom', 'cozy'],
  tent: ['⛺', 'zoom', 'meadow'],
  time: ['🕒', 'wiggle', 'sky'],
  letter: ['✉️', 'float', 'cozy'],
  butter: ['🧈', 'zoom', 'sunny'],
  dad: ['👨', 'bounce', 'cozy'],
  duck: ['🦆', 'sail', 'ocean'],
  door: ['🚪', 'wiggle', 'cozy'],
  drum: ['🥁', 'bounce', 'berry'],
  deep: ['🌊', 'sail', 'ocean'],
  ladder: ['🪜', 'bounce', 'cozy'],
  middle: ['🎯', 'zoom', 'sunny'],
  kid: ['🧒', 'bounce', 'sunny'],
  key: ['🔑', 'wiggle', 'sunny'],
  camp: ['🏕️', 'zoom', 'meadow'],
  cold: ['🥶', 'wiggle', 'sky'],
  black: ['⬛', 'zoom', 'cozy'],
  sock: ['🧦', 'wiggle', 'berry'],
  back: ['🔙', 'drive', 'sky'],
  game: ['🎲', 'bounce', 'magic'],
  gift: ['🎁', 'bounce', 'berry'],
  gold: ['🥇', 'zoom', 'sunny'],
  green: ['🟢', 'zoom', 'meadow'],
  frog: ['🐸', 'bounce', 'meadow'],
  egg: ['🥚', 'wiggle', 'cozy'],
  bigger: ['🦕', 'zoom', 'meadow'],
  fan: ['🪭', 'wiggle', 'sky'],
  fast: ['⚡', 'drive', 'sunny'],
  five: ['5️⃣', 'zoom', 'sunny'],
  off: ['📴', 'wiggle', 'cozy'],
  coffee: ['☕', 'float', 'cozy'],
  phone: ['📱', 'wiggle', 'sky'],
  photo: ['📷', 'zoom', 'cozy'],
  dolphin: ['🐬', 'sail', 'ocean'],
  van: ['🚐', 'drive', 'sky'],
  vest: ['🦺', 'zoom', 'sunny'],
  vet: ['🩺', 'wiggle', 'ocean'],
  visit: ['🧳', 'drive', 'cozy'],
  give: ['🤲', 'zoom', 'sunny'],
  have: ['👜', 'zoom', 'cozy'],
  glove: ['🧤', 'wiggle', 'berry'],
  sad: ['😢', 'float', 'sky'],
  sand: ['🏖️', 'sail', 'sunny'],
  swim: ['🏊', 'sail', 'ocean'],
  glass: ['🥛', 'zoom', 'sky'],
  class: ['🏫', 'zoom', 'cozy'],
  city: ['🏙️', 'zoom', 'sky'],
  face: ['😊', 'wiggle', 'sunny'],
  ice: ['🧊', 'zoom', 'sky'],
  zoo: ['🦒', 'bounce', 'meadow'],
  zip: ['🤐', 'wiggle', 'sky'],
  zebra: ['🦓', 'drive', 'meadow'],
  buzz: ['🐝', 'float', 'sunny'],
  jazz: ['🎷', 'wiggle', 'magic'],
  nose: ['👃', 'wiggle', 'cozy'],
  rose: ['🌹', 'wiggle', 'berry'],
  hand: ['✋', 'wiggle', 'sunny'],
  hen: ['🐔', 'bounce', 'cozy'],
  hill: ['⛰️', 'zoom', 'meadow'],
  help: ['🤝', 'zoom', 'sunny'],
  who: ['❓', 'wiggle', 'magic'],
  whole: ['🌕', 'zoom', 'sunny'],
  whose: ['🔎', 'wiggle', 'sky'],
  mom: ['👩', 'zoom', 'berry'],
  mat: ['🧘', 'zoom', 'meadow'],
  meat: ['🥩', 'zoom', 'berry'],
  music: ['🎵', 'float', 'magic'],
  mask: ['😷', 'wiggle', 'sky'],
  summer: ['🏖️', 'float', 'sunny'],
  hammer: ['🔨', 'wiggle', 'cozy'],
  net: ['🥅', 'wiggle', 'meadow'],
  nine: ['9️⃣', 'zoom', 'sunny'],
  nest: ['🪺', 'zoom', 'meadow'],
  sunny: ['🌞', 'float', 'sunny'],
  dinner: ['🍽️', 'zoom', 'cozy'],
  knee: ['🦵', 'bounce', 'cozy'],
  knife: ['🔪', 'wiggle', 'cozy'],
  knock: ['✊', 'wiggle', 'cozy'],
  leg: ['🦵', 'bounce', 'cozy'],
  lip: ['👄', 'wiggle', 'berry'],
  lake: ['🏞️', 'sail', 'ocean'],
  lamp: ['🛋️', 'zoom', 'sunny'],
  bell: ['🔔', 'wiggle', 'sunny'],
  tall: ['🦒', 'zoom', 'meadow'],
  doll: ['🪆', 'bounce', 'berry'],
  run: ['🏃', 'drive', 'meadow'],
  rat: ['🐀', 'drive', 'cozy'],
  rock: ['🪨', 'bounce', 'cozy'],
  sorry: ['🙏', 'wiggle', 'sky'],
  carry: ['📦', 'bounce', 'cozy'],
  write: ['✍️', 'wiggle', 'cozy'],
  wrist: ['⌚', 'wiggle', 'sky'],
  wrap: ['🎁', 'zoom', 'berry'],
  wet: ['💧', 'float', 'ocean'],
  win: ['🏆', 'bounce', 'sunny'],
  wind: ['💨', 'drive', 'sky'],
  web: ['🕸️', 'wiggle', 'magic'],
  whale: ['🐋', 'sail', 'ocean'],
  white: ['⚪', 'zoom', 'sky'],
  wheel: ['🛞', 'drive', 'cozy'],
  when: ['📅', 'zoom', 'sky'],
  yes: ['✅', 'bounce', 'meadow'],
  yellow: ['🟡', 'zoom', 'sunny'],
  yard: ['🏡', 'zoom', 'meadow'],
  yell: ['📣', 'wiggle', 'berry'],
  young: ['🌱', 'bounce', 'meadow'],
  yam: ['🍠', 'zoom', 'cozy'],
  yawn: ['🥱', 'float', 'cozy'],
  jam: ['🍓', 'zoom', 'berry'],
  jet: ['✈️', 'drive', 'sky'],
  jump: ['🦘', 'bounce', 'meadow'],
  job: ['💼', 'zoom', 'cozy'],
  giant: ['🗿', 'zoom', 'cozy'],
  gem: ['💎', 'zoom', 'magic'],
  bridge: ['🌉', 'zoom', 'sky'],
  badge: ['🏅', 'zoom', 'sunny'],

  // ===== 複合子音 =====
  ship: ['🚢', 'sail', 'ocean'],
  shop: ['🏪', 'zoom', 'cozy'],
  fish: ['🐠', 'sail', 'ocean'],
  dish: ['🍽️', 'zoom', 'cozy'],
  shoe: ['👟', 'drive', 'sky'],
  shell: ['🐚', 'sail', 'ocean'],
  brush: ['🖌️', 'wiggle', 'magic'],
  vision: ['👁️', 'zoom', 'magic'],
  treasure: ['💰', 'zoom', 'sunny'],
  measure: ['📏', 'wiggle', 'sky'],
  pleasure: ['😊', 'float', 'sunny'],
  decision: ['🧭', 'wiggle', 'sky'],
  beige: ['🧥', 'zoom', 'cozy'],
  garage: ['🚗', 'drive', 'cozy'],
  chin: ['🧔', 'wiggle', 'cozy'],
  chop: ['🪓', 'wiggle', 'cozy'],
  rich: ['💎', 'zoom', 'sunny'],
  much: ['🧺', 'zoom', 'cozy'],
  lunch: ['🥪', 'zoom', 'cozy'],
  catch: ['🧤', 'bounce', 'meadow'],
  match: ['🔥', 'wiggle', 'berry'],
  thin: ['📏', 'wiggle', 'sky'],
  bath: ['🛁', 'sail', 'ocean'],
  math: ['➕', 'zoom', 'sky'],
  path: ['🛤️', 'drive', 'meadow'],
  think: ['💭', 'float', 'magic'],
  thank: ['🙏', 'zoom', 'sunny'],
  tooth: ['🦷', 'zoom', 'sky'],
  this: ['👇', 'bounce', 'sunny'],
  that: ['👉', 'wiggle', 'sunny'],
  them: ['👥', 'bounce', 'cozy'],
  with: ['🤝', 'zoom', 'sunny'],
  mother: ['👩‍👧', 'zoom', 'berry'],
  father: ['👨‍👦', 'zoom', 'sky'],
  brother: ['🧑‍🤝‍🧑', 'bounce', 'meadow'],
  sing: ['🎤', 'wiggle', 'magic'],
  king: ['👑', 'zoom', 'sunny'],
  ring: ['💍', 'zoom', 'sunny'],
  song: ['🎶', 'float', 'magic'],
  long: ['🐍', 'wiggle', 'meadow'],
  bank: ['🏦', 'zoom', 'cozy'],
  drink: ['🧃', 'zoom', 'sunny'],

  // ===== R 控制母音 =====
  car: ['🚗', 'drive', 'berry'],
  far: ['🔭', 'zoom', 'sky'],
  star: ['⭐', 'float', 'sunny'],
  dark: ['🌃', 'float', 'magic'],
  card: ['🃏', 'wiggle', 'magic'],
  farm: ['🚜', 'drive', 'meadow'],
  shark: ['🦈', 'sail', 'ocean'],
  her: ['👩', 'wiggle', 'berry'],
  term: ['🗓️', 'zoom', 'sky'],
  bird: ['🐦', 'float', 'sky'],
  girl: ['👧', 'bounce', 'berry'],
  shirt: ['👕', 'wiggle', 'sky'],
  turn: ['↩️', 'wiggle', 'sunny'],
  nurse: ['👩‍⚕️', 'zoom', 'ocean'],
  hurt: ['🩹', 'wiggle', 'berry'],
  fork: ['🍴', 'wiggle', 'cozy'],
  corn: ['🌽', 'zoom', 'sunny'],
  horn: ['📯', 'wiggle', 'sunny'],
  short: ['📏', 'wiggle', 'cozy'],
  sport: ['🏀', 'bounce', 'sunny'],
  store: ['🏬', 'zoom', 'cozy'],
  more: ['➕', 'zoom', 'sunny'],
  floor: ['🪵', 'zoom', 'cozy'],
  chair: ['🪑', 'zoom', 'cozy'],
  hair: ['💇', 'wiggle', 'berry'],
  pair: ['🧦', 'wiggle', 'sky'],
  fair: ['🎡', 'float', 'magic'],
  care: ['💝', 'zoom', 'berry'],
  share: ['🍰', 'zoom', 'cozy'],
  bear: ['🐻', 'bounce', 'cozy'],
  wear: ['👗', 'wiggle', 'berry'],
  near: ['📍', 'bounce', 'berry'],
  hear: ['👂', 'wiggle', 'sunny'],
  dear: ['💌', 'float', 'berry'],
  clear: ['💎', 'zoom', 'sky'],
  year: ['📆', 'zoom', 'sunny'],
  deer: ['🦌', 'bounce', 'meadow'],
  cheer: ['📣', 'bounce', 'sunny'],
  here: ['📍', 'bounce', 'berry']
};

/** 依動態類型產生搭配網頁溫暖風格的 SVG 裝飾背景 */
function buildSceneDecorSvg(motion) {
  if (motion === 'sail') {
    return `<svg class="vis-decor vis-waves" viewBox="0 0 180 42" aria-hidden="true">
      <path d="M0,22 Q15,10 30,22 T60,22 T90,22 T120,22 T150,22 T180,22 L180,42 L0,42 Z" fill="rgba(56,189,248,0.28)"/>
      <path d="M0,30 Q15,20 30,30 T60,30 T90,30 T120,30 T150,30 T180,30 L180,42 L0,42 Z" fill="rgba(14,165,233,0.22)"/>
    </svg>`;
  }
  if (motion === 'drive') {
    return `<svg class="vis-decor vis-speed" viewBox="0 0 180 40" aria-hidden="true">
      <line x1="18" y1="28" x2="162" y2="28" stroke="rgba(234,88,12,0.22)" stroke-width="4" stroke-linecap="round" stroke-dasharray="14 10"/>
    </svg>`;
  }
  if (motion === 'bounce') {
    return `<div class="vis-shadow" aria-hidden="true"></div>`;
  }
  return `<div class="vis-sparkles" aria-hidden="true"><span>✦</span><span>✧</span></div>`;
}

/**
 * 取得單字的插畫設定（永遠有安全降級，不會空白）
 */
export function getWordVisualSpec(wordObj) {
  const id = wordObj?.id || '';
  const entry = WORD_VISUAL_MAP[id];
  if (entry) {
    return { emoji: entry[0], motion: entry[1], theme: entry[2] };
  }
  return { emoji: '✨', motion: 'zoom', theme: 'sunny' };
}

/**
 * 渲染單字插畫動圖卡片 HTML
 */
export function renderWordVisualHtml(wordObj) {
  const { emoji, motion, theme } = getWordVisualSpec(wordObj);
  return `<div class="vis-scene theme-${theme} motion-${motion}">
    <div class="vis-blob" aria-hidden="true"></div>
    <div class="vis-actor">${emoji}</div>
    ${buildSceneDecorSvg(motion)}
    <span class="vis-tap-hint">🔊</span>
  </div>`;
}

/**
 * 渲染最小配對辨音題（作答前不破梗）的聽音雷達動圖
 */
export function renderMysteryVisualHtml() {
  return `<div class="vis-scene theme-sunny motion-wiggle">
    <div class="vis-blob" aria-hidden="true"></div>
    <div class="vis-actor">🎧</div>
    <div class="vis-sparkles" aria-hidden="true"><span>✦</span><span>✧</span></div>
    <span class="vis-tap-hint">🔊</span>
  </div>`;
}

const _visualTimers = new WeakMap();

/**
 * 共用單次動圖觸發器（開啟新題／結束發音後各優雅動一次）
 */
export function triggerVisualCardMotion(containerEl) {
  if (!containerEl) return;
  const scene = containerEl.querySelector('.vis-scene');
  if (!scene) return;
  const prev = _visualTimers.get(containerEl);
  if (prev) clearTimeout(prev);
  scene.classList.remove('is-animating');
  void scene.offsetWidth;
  scene.classList.add('is-animating');
  const timer = setTimeout(() => {
    scene.classList.remove('is-animating');
    _visualTimers.delete(containerEl);
  }, 1150);
  _visualTimers.set(containerEl, timer);
}
