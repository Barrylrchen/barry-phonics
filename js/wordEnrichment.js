/**
 * wordEnrichment.js — Barry 老師 Phonics 音標拼讀教室
 * 為 4 種新互動題型提供安全降級（word.xxx ?? fallback）演算法、
 * 6 大易混淆音嘴型小撇步、不發音字母偵測與徽章獎勵定義。
 */

export const VOWEL_CATEGORIES = new Set(['short_vowel', 'long_vowel', 'r_controlled']);

/** 精選多音節單字音節與重音覆寫表（其餘單字自動走 deriveSyllables 降級） */
const SYLLABLE_OVERRIDES = {
  heavy:    { syllables: [{ text: 'hea', phonemeIds: ['h', 'eh'] }, { text: 'vy', phonemeIds: ['v', 'ii'] }], stressIndex: 0 },
  happy:    { syllables: [{ text: 'hap', phonemeIds: ['h', 'ae', 'p'] }, { text: 'py', phonemeIds: ['p', 'ii'] }], stressIndex: 0 },
  about:    { syllables: [{ text: 'a', phonemeIds: ['schwa'] }, { text: 'bout', phonemeIds: ['b', 'au', 't'] }], stressIndex: 1 },
  sofa:     { syllables: [{ text: 'so', phonemeIds: ['s', 'ou'] }, { text: 'fa', phonemeIds: ['f', 'schwa'] }], stressIndex: 0 },
  panda:    { syllables: [{ text: 'pan', phonemeIds: ['p', 'ae', 'n'] }, { text: 'da', phonemeIds: ['d', 'schwa'] }], stressIndex: 0 },
  banana:   { syllables: [{ text: 'ba', phonemeIds: ['b', 'schwa'] }, { text: 'na', phonemeIds: ['n', 'ae'] }, { text: 'na', phonemeIds: ['n', 'schwa'] }], stressIndex: 1 },
  open:     { syllables: [{ text: 'o', phonemeIds: ['ou'] }, { text: 'pen', phonemeIds: ['p', 'schwa', 'n'] }], stressIndex: 0 },
  pencil:   { syllables: [{ text: 'pen', phonemeIds: ['p', 'eh', 'n'] }, { text: 'cil', phonemeIds: ['s', 'schwa', 'l'] }], stressIndex: 0 },
  lemon:    { syllables: [{ text: 'le', phonemeIds: ['l', 'eh'] }, { text: 'mon', phonemeIds: ['m', 'schwa', 'n'] }], stressIndex: 0 },
  circus:   { syllables: [{ text: 'cir', phonemeIds: ['s', 'er'] }, { text: 'cus', phonemeIds: ['k', 'schwa', 's'] }], stressIndex: 0 },
  paper:    { syllables: [{ text: 'pa', phonemeIds: ['p', 'ei'] }, { text: 'per', phonemeIds: ['p', 'er'] }], stressIndex: 0 },
  puppy:    { syllables: [{ text: 'pup', phonemeIds: ['p', 'uh', 'p'] }, { text: 'py', phonemeIds: ['p', 'ii'] }], stressIndex: 0 },
  baby:     { syllables: [{ text: 'ba', phonemeIds: ['b', 'ei'] }, { text: 'by', phonemeIds: ['b', 'ii'] }], stressIndex: 0 },
  rabbit:   { syllables: [{ text: 'rab', phonemeIds: ['r', 'ae', 'b'] }, { text: 'bit', phonemeIds: ['b', 'ih', 't'] }], stressIndex: 0 },
  hobby:    { syllables: [{ text: 'hob', phonemeIds: ['h', 'aa', 'b'] }, { text: 'by', phonemeIds: ['b', 'ii'] }], stressIndex: 0 },
  tiger:    { syllables: [{ text: 'ti', phonemeIds: ['t', 'ai'] }, { text: 'ger', phonemeIds: ['g', 'er'] }], stressIndex: 0 },
  letter:   { syllables: [{ text: 'let', phonemeIds: ['l', 'eh', 't'] }, { text: 'ter', phonemeIds: ['t', 'er'] }], stressIndex: 0 },
  butter:   { syllables: [{ text: 'but', phonemeIds: ['b', 'uh', 't'] }, { text: 'ter', phonemeIds: ['t', 'er'] }], stressIndex: 0 },
  ladder:   { syllables: [{ text: 'lad', phonemeIds: ['l', 'ae', 'd'] }, { text: 'der', phonemeIds: ['d', 'er'] }], stressIndex: 0 },
  bigger:   { syllables: [{ text: 'big', phonemeIds: ['b', 'ih', 'g'] }, { text: 'ger', phonemeIds: ['g', 'er'] }], stressIndex: 0 },
  coffee:   { syllables: [{ text: 'cof', phonemeIds: ['k', 'aw', 'f'] }, { text: 'fee', phonemeIds: ['f', 'ii'] }], stressIndex: 0 },
  photo:    { syllables: [{ text: 'pho', phonemeIds: ['f', 'ou'] }, { text: 'to', phonemeIds: ['t', 'ou'] }], stressIndex: 0 },
  dolphin:  { syllables: [{ text: 'dol', phonemeIds: ['d', 'aa', 'l'] }, { text: 'phin', phonemeIds: ['f', 'ih', 'n'] }], stressIndex: 0 },
  visit:    { syllables: [{ text: 'vi', phonemeIds: ['v', 'ih'] }, { text: 'sit', phonemeIds: ['z', 'ih', 't'] }], stressIndex: 0 },
  city:     { syllables: [{ text: 'ci', phonemeIds: ['s', 'ih'] }, { text: 'ty', phonemeIds: ['t', 'ii'] }], stressIndex: 0 },
  zebra:    { syllables: [{ text: 'ze', phonemeIds: ['z', 'ii'] }, { text: 'bra', phonemeIds: ['b', 'r', 'schwa'] }], stressIndex: 0 },
  music:    { syllables: [{ text: 'mu', phonemeIds: ['m', 'y', 'uu'] }, { text: 'sic', phonemeIds: ['z', 'ih', 'k'] }], stressIndex: 0 },
  summer:   { syllables: [{ text: 'sum', phonemeIds: ['s', 'uh', 'm'] }, { text: 'mer', phonemeIds: ['m', 'er'] }], stressIndex: 0 },
  hammer:   { syllables: [{ text: 'ham', phonemeIds: ['h', 'ae', 'm'] }, { text: 'mer', phonemeIds: ['m', 'er'] }], stressIndex: 0 },
  sunny:    { syllables: [{ text: 'sun', phonemeIds: ['s', 'uh', 'n'] }, { text: 'ny', phonemeIds: ['n', 'ii'] }], stressIndex: 0 },
  dinner:   { syllables: [{ text: 'din', phonemeIds: ['d', 'ih', 'n'] }, { text: 'ner', phonemeIds: ['n', 'er'] }], stressIndex: 0 },
  sorry:    { syllables: [{ text: 'sor', phonemeIds: ['s', 'aa', 'r'] }, { text: 'ry', phonemeIds: ['r', 'ii'] }], stressIndex: 0 },
  carry:    { syllables: [{ text: 'car', phonemeIds: ['k', 'ae', 'r'] }, { text: 'ry', phonemeIds: ['r', 'ii'] }], stressIndex: 0 },
  yellow:   { syllables: [{ text: 'yel', phonemeIds: ['y', 'eh', 'l'] }, { text: 'low', phonemeIds: ['l', 'ou'] }], stressIndex: 0 },
  giant:    { syllables: [{ text: 'gi', phonemeIds: ['jh', 'ai'] }, { text: 'ant', phonemeIds: ['schwa', 'n', 't'] }], stressIndex: 0 },
  vision:   { syllables: [{ text: 'vi', phonemeIds: ['v', 'ih'] }, { text: 'sion', phonemeIds: ['zh', 'schwa', 'n'] }], stressIndex: 0 },
  treasure: { syllables: [{ text: 'trea', phonemeIds: ['t', 'r', 'eh'] }, { text: 'sure', phonemeIds: ['zh', 'er'] }], stressIndex: 0 },
  measure:  { syllables: [{ text: 'mea', phonemeIds: ['m', 'eh'] }, { text: 'sure', phonemeIds: ['zh', 'er'] }], stressIndex: 0 },
  pleasure: { syllables: [{ text: 'plea', phonemeIds: ['p', 'l', 'eh'] }, { text: 'sure', phonemeIds: ['zh', 'er'] }], stressIndex: 0 },
  decision: { syllables: [{ text: 'de', phonemeIds: ['d', 'ih'] }, { text: 'ci', phonemeIds: ['s', 'ih'] }, { text: 'sion', phonemeIds: ['zh', 'schwa', 'n'] }], stressIndex: 1 },
  garage:   { syllables: [{ text: 'ga', phonemeIds: ['g', 'schwa'] }, { text: 'rage', phonemeIds: ['r', 'aa', 'zh'] }], stressIndex: 1 },
  mother:   { syllables: [{ text: 'mo', phonemeIds: ['m', 'uh'] }, { text: 'ther', phonemeIds: ['th_voiced', 'er'] }], stressIndex: 0 },
  father:   { syllables: [{ text: 'fa', phonemeIds: ['f', 'aa'] }, { text: 'ther', phonemeIds: ['th_voiced', 'er'] }], stressIndex: 0 },
  brother:  { syllables: [{ text: 'bro', phonemeIds: ['b', 'r', 'uh'] }, { text: 'ther', phonemeIds: ['th_voiced', 'er'] }], stressIndex: 0 }
};

/**
 * 安全取得單字的音節切分與重音位置（支援 word.syllables ?? fallback）
 */
export function getWordSyllables(wordObj, phonemeMap) {
  if (!wordObj) return { syllables: [], stressIndex: 0 };

  if (Array.isArray(wordObj.syllables) && wordObj.syllables.length > 0) {
    const stressIndex = Math.max(0, Math.min(wordObj.syllables.length - 1, Number(wordObj.stressIndex ?? 0)));
    return { syllables: wordObj.syllables, stressIndex };
  }

  const override = SYLLABLE_OVERRIDES[wordObj.id];
  if (override) {
    return {
      syllables: override.syllables.map(s => ({ ...s, phonemeIds: [...s.phonemeIds] })),
      stressIndex: override.stressIndex
    };
  }

  // 自動降級：依 segments 中的母音音素數量切分
  const segs = Array.isArray(wordObj.segments) ? wordObj.segments : [];
  const isVowelSeg = (seg) => {
    if (!seg || seg.type === 'silent' || !seg.phonemeId) return false;
    const p = phonemeMap.get(seg.phonemeId);
    return p ? VOWEL_CATEGORIES.has(p.category) : VOWEL_CATEGORIES.has(seg.type);
  };

  const vowelIndices = [];
  segs.forEach((seg, idx) => {
    if (isVowelSeg(seg)) vowelIndices.push(idx);
  });

  if (vowelIndices.length <= 1) {
    return {
      syllables: [{
        text: wordObj.word,
        phonemeIds: segs.filter(s => s.type !== 'silent' && s.phonemeId).map(s => s.phonemeId)
      }],
      stressIndex: 0
    };
  }

  // 多母音自動分群：把兩個母音間的子音盡量歸到下一個音節當聲母
  const syllables = [];
  let cursor = 0;
  for (let v = 0; v < vowelIndices.length; v++) {
    const vIdx = vowelIndices[v];
    const nextVIdx = v < vowelIndices.length - 1 ? vowelIndices[v + 1] : segs.length;
    let endExclusive;
    if (v === vowelIndices.length - 1) {
      endExclusive = segs.length;
    } else {
      const gap = nextVIdx - vIdx - 1;
      // 保留最後 1 個子音給下一音節當起音
      endExclusive = gap >= 2 ? vIdx + 2 : vIdx + 1;
    }
    const chunk = segs.slice(cursor, endExclusive);
    syllables.push({
      text: chunk.map(s => s.text).join(''),
      phonemeIds: chunk.filter(s => s.type !== 'silent' && s.phonemeId).map(s => s.phonemeId)
    });
    cursor = endExclusive;
  }

  // 推論重音：找第一個非 schwa 的音節
  let stressIndex = 0;
  for (let i = 0; i < syllables.length; i++) {
    const hasOnlySchwa = syllables[i].phonemeIds.some(id => id === 'schwa') &&
      !syllables[i].phonemeIds.some(id => id !== 'schwa' && VOWEL_CATEGORIES.has(phonemeMap.get(id)?.category));
    if (!hasOnlySchwa) {
      stressIndex = i;
      break;
    }
  }
  return { syllables, stressIndex };
}

/**
 * 6 組最小配對辨音擂台設定＋國一友善嘴型／氣流小撇步
 */
export const MINIMAL_PAIR_GROUPS = [
  {
    id: 'conf_ae_eh',
    label: '/æ/ vs /ɛ/',
    title: '短母音 a / e 大對決',
    phonemes: ['ae', 'eh'],
    mouthTips: {
      ae: '🍎 嘴巴張大像咬大蘋果，嘴角往兩側拉開，發響亮短促的「ㄝ」',
      eh: '😊 嘴巴放鬆扁一點（約一指寬），輕輕短促發「ㄝ」'
    },
    compareTip: '👄 秘訣：/æ/ 嘴巴張大像咬大蘋果 vs /ɛ/ 嘴巴放鬆扁一點！',
    pairs: [
      ['cap', 'bed'], ['hat', 'head'], ['bat', 'bed'],
      ['man', 'pen'], ['cat', 'red'], ['tap', 'ten'],
      ['mad', 'red'], ['bag', 'desk'], ['map', 'pen']
    ]
  },
  {
    id: 'conf_ih_ii',
    label: '/ɪ/ vs /iː/',
    title: '長短音 i / ee 大對決',
    phonemes: ['ih', 'ii'],
    mouthTips: {
      ih: '😌 嘴角放鬆不拉開，短促輕輕發介於「一」和「ㄝ」之間的音',
      ii: '😁 嘴角往兩邊用力微笑拉長，發飽滿長音「一——」'
    },
    compareTip: '👄 秘訣：/ɪ/ 放鬆短促「一」 vs /iː/ 微笑拉長「一——」！',
    pairs: [
      ['bit', 'bee'], ['sit', 'sheep'], ['pig', 'bee'],
      ['kit', 'tea'], ['pin', 'tree'], ['fin', 'leaf'],
      ['hid', 'these'], ['milk', 'sheep'], ['bit', 'theme']
    ]
  },
  {
    id: 'conf_th_s',
    label: '/θ/ vs /s/',
    title: '咬舌音 th vs 平舌音 s',
    phonemes: ['th_voiceless', 's'],
    mouthTips: {
      th_voiceless: '👅 舌尖輕輕伸到上下排牙齒中間「輕咬」，從縫隙吹氣（不震動）',
      s: '🐍 牙齒輕合、舌頭縮在牙齒後面，像小蛇一樣「嘶——」吹氣'
    },
    compareTip: '👄 秘訣：/θ/ 要輕咬舌尖吹氣 vs /s/ 舌頭藏在牙齒後面「嘶」！',
    pairs: [
      ['thin', 'sad'], ['thin', 'swim'], ['bath', 'class'],
      ['math', 'glass'], ['path', 'sand'], ['think', 'swim'],
      ['thank', 'sand'], ['tooth', 'face']
    ]
  },
  {
    id: 'conf_r_l',
    label: '/r/ vs /l/',
    title: '捲舌音 r vs 舌邊音 l',
    phonemes: ['r', 'l'],
    mouthTips: {
      r: '🌀 嘴唇微微向前嘟圓，舌頭往後捲起「不能碰到上顎」',
      l: '👆 舌尖穩穩頂住上排門牙後方的牙齦，氣流從舌頭兩旁出來'
    },
    compareTip: '👄 秘訣：/r/ 嘟嘴捲舌不碰上顎 vs /l/ 舌尖頂住上門牙後方！',
    pairs: [
      ['run', 'leg'], ['rat', 'lamp'], ['rock', 'lake'],
      ['write', 'lip'], ['wrap', 'bell'], ['wrist', 'tall'],
      ['sorry', 'doll'], ['carry', 'lake']
    ]
  },
  {
    id: 'conf_p_b',
    label: '/p/ vs /b/',
    title: '雙唇清音 p vs 濁音 b',
    phonemes: ['p', 'b'],
    mouthTips: {
      p: '💨 雙唇閉緊爆破送出「強氣流」（衛生紙會飛起來），摸喉嚨【不震動】',
      b: '🔔 雙唇同樣閉緊爆破，氣流較弱，摸喉嚨【會明顯震動】'
    },
    compareTip: '👄 秘訣：/p/ 氣流強、喉嚨不震動 vs /b/ 喉嚨會震動！',
    pairs: [
      ['pan', 'bat'], ['park', 'ball'], ['pet', 'best'],
      ['pink', 'big'], ['paper', 'baby'], ['puppy', 'hobby'],
      ['apple', 'rabbit']
    ]
  },
  {
    id: 'conf_t_d',
    label: '/t/ vs /d/',
    title: '齒齦清音 t vs 濁音 d',
    phonemes: ['t', 'd'],
    mouthTips: {
      t: '💨 舌尖輕頂上牙齦後彈開送氣，摸喉嚨【不震動】',
      d: '🔔 舌尖同位置彈開，發音時摸喉嚨【會明顯震動】'
    },
    compareTip: '👄 秘訣：/t/ 輕快送氣不震動 vs /d/ 喉嚨要震動！',
    pairs: [
      ['top', 'dad'], ['tent', 'duck'], ['time', 'deep'],
      ['table', 'door'], ['tiger', 'drum'], ['letter', 'ladder'],
      ['butter', 'middle']
    ]
  }
];

/**
 * 🧱 聽音積木拼回單字：從 word.blocks ?? deriveSpellingBlocks 產出積木序列
 * 支援 Magic e（如 a_e, i_e, o_e, u_e, e_e）合成單一魔法積木，並保留實際拼字順序！
 */
export function getSpellingBlocks(wordObj) {
  if (!wordObj) return [];
  if (Array.isArray(wordObj.blocks) && wordObj.blocks.length > 0) {
    return wordObj.blocks.map((b, i) => ({ ...b, blockIdx: i }));
  }

  const segs = Array.isArray(wordObj.segments) ? wordObj.segments : [];
  const startIdx = segs.findIndex(s => s.mark === 'split_start');
  const endIdx = segs.findIndex(s => s.mark === 'split_end');

  // 若為標準 Magic e（split_start 與 split_end 之間夾 1 個子音）
  if (startIdx !== -1 && endIdx > startIdx) {
    const blocks = [];
    for (let i = 0; i < segs.length; i++) {
      if (i === endIdx) continue; // 已合併至 Magic e 積木
      const seg = segs[i];
      if (i === startIdx) {
        const endSeg = segs[endIdx];
        blocks.push({
          text: `${seg.text}_${endSeg.text}`,
          displayText: `${seg.text}_${endSeg.text}`,
          phonemeId: seg.phonemeId,
          type: seg.type,
          isMagicE: true,
          splitVowel: seg.text,
          splitEnd: endSeg.text,
          segIndices: [startIdx, endIdx]
        });
      } else {
        blocks.push({
          text: seg.text,
          displayText: seg.text,
          phonemeId: seg.phonemeId || null,
          type: seg.type,
          isMagicE: false,
          segIndices: [i]
        });
      }
    }
    return blocks.map((b, i) => ({ ...b, blockIdx: i }));
  }

  // 一般單字：每個 segment 一塊積木（若有尾端獨立 silent e，併入單字提示或保留為灰色小積木）
  return segs.map((seg, idx) => ({
    text: seg.text,
    displayText: seg.text,
    phonemeId: seg.phonemeId || null,
    type: seg.type,
    isSilent: seg.type === 'silent' || !seg.phonemeId,
    isMagicE: false,
    segIndices: [idx],
    blockIdx: idx
  }));
}

/** 將學生目前放入的積木還原為可讀單字預覽（處理 a_e 魔法尾音展開） */
export function assembleBlocksToPreview(placedBlocks) {
  const parts = [];
  let pendingMagicEnd = '';
  for (const blk of placedBlocks) {
    if (!blk) {
      parts.push('＿');
      continue;
    }
    if (blk.isMagicE) {
      parts.push(blk.splitVowel || blk.text.split('_')[0]);
      pendingMagicEnd = blk.splitEnd || blk.text.split('_')[1] || 'e';
    } else {
      parts.push(blk.text);
      if (pendingMagicEnd) {
        parts.push(pendingMagicEnd);
        pendingMagicEnd = '';
      }
    }
  }
  if (pendingMagicEnd) parts.push(pendingMagicEnd);
  return parts.join('');
}

/** 為聽音積木模式產生 2~3 個干擾積木（每個干擾積木都附帶 phonemeId，點擊就能發音） */
export function buildDistractorBlocks(correctBlocks, phonemes, phonemeMap, count = 3) {
  const usedTexts = new Set(correctBlocks.map(b => b.text.toLowerCase()));
  const distractors = [];

  const tryAdd = (text, phonemeId, type, isMagicE = false) => {
    const clean = String(text || '').trim();
    if (!clean || usedTexts.has(clean.toLowerCase())) return false;
    usedTexts.add(clean.toLowerCase());
    distractors.push({
      text: clean,
      displayText: clean,
      phonemeId,
      type,
      isMagicE: isMagicE || clean.includes('_'),
      splitVowel: clean.includes('_') ? clean.split('_')[0] : undefined,
      splitEnd: clean.includes('_') ? clean.split('_')[1] : undefined,
      isDistractor: true
    });
    return true;
  };

  // 優先從正確積木的 confusableIds 挑常見拼法
  const shuffledCorrect = [...correctBlocks].sort(() => Math.random() - 0.5);
  for (const blk of shuffledCorrect) {
    if (distractors.length >= count) break;
    const p = blk.phonemeId ? phonemeMap.get(blk.phonemeId) : null;
    if (!p) continue;
    const confs = [...(p.confusableIds || [])].sort(() => Math.random() - 0.5);
    for (const cid of confs) {
      if (distractors.length >= count) break;
      const cp = phonemeMap.get(cid);
      if (!cp || !Array.isArray(cp.spellings) || cp.spellings.length === 0) continue;
      // 盡量挑與原積木類似結構（有底線對有底線，或短拼法）
      const cand = blk.isMagicE
        ? (cp.spellings.find(s => s.includes('_')) || cp.spellings[0])
        : (cp.spellings.find(s => !s.includes('_')) || cp.spellings[0]);
      tryAdd(cand, cp.id, cp.category, cand.includes('_'));
    }
  }

  // 備援：隨機從全部音素補齊
  const fallbackPool = [...phonemes].sort(() => Math.random() - 0.5);
  for (const p of fallbackPool) {
    if (distractors.length >= count) break;
    if (!p.spellings || p.spellings.length === 0) continue;
    const sp = p.spellings[0];
    tryAdd(sp, p.id, p.category, sp.includes('_'));
  }

  return distractors.slice(0, count);
}

/**
 * 🚦 字典解密：安全取得單字中的「偷懶不發音（灰燈）」字母索引
 * 支援 word.silentIndices ?? fallback 自動解析（kn-, wr-, igh, walk/talk 的 l, mb, wh, silent e）
 */
export function getSilentLetterInfo(wordObj) {
  if (!wordObj) return { letters: [], silentIndices: [], explanations: [] };
  const wordStr = String(wordObj.word || '');
  const letters = [...wordStr];

  if (Array.isArray(wordObj.silentIndices)) {
    return {
      letters,
      silentIndices: [...wordObj.silentIndices],
      explanations: wordObj.silentHints || ['這些灰色字母是不發音的例外字母喔！']
    };
  }

  const silentSet = new Set();
  const explanations = [];
  const segs = Array.isArray(wordObj.segments) ? wordObj.segments : [];
  let charPos = 0;

  for (const seg of segs) {
    const t = String(seg.text || '');
    const lower = t.toLowerCase();
    const len = t.length;

    if (seg.type === 'silent' || !seg.phonemeId) {
      for (let k = 0; k < len; k++) silentSet.add(charPos + k);
      if (seg.mark === 'split_end' && lower === 'e') {
        explanations.push('字尾的 e 是 Magic e（偷懶不發音，但會幫前面母音變長音！）');
      } else {
        explanations.push(`「${t}」在這個字裡是不發音的偷懶字母。`);
      }
    } else if (lower === 'kn' && seg.phonemeId === 'n') {
      silentSet.add(charPos); // k 不發音
      explanations.push('kn- 開頭時，前面的 k 偷懶不發音，只唸 /n/！');
    } else if (lower === 'wr' && seg.phonemeId === 'r') {
      silentSet.add(charPos); // w 不發音
      explanations.push('wr- 開頭時，前面的 w 偷懶不發音，只唸 /r/！');
    } else if (lower === 'igh' && seg.phonemeId === 'ai') {
      silentSet.add(charPos + 1); // g
      silentSet.add(charPos + 2); // h
      explanations.push('igh 組合中，gh 兩個字母偷懶不發音，只發長音 i！');
    } else if (lower === 'al' && seg.phonemeId === 'aw' && /k$/i.test(wordStr.slice(charPos + len))) {
      silentSet.add(charPos + 1); // l 不發音 (walk, talk)
      explanations.push('在 -alk 組合裡，中間的 l 偷懶不發音喔！');
    } else if (lower === 'mb' && seg.phonemeId === 'm') {
      silentSet.add(charPos + 1); // b 不發音
      explanations.push('字尾 -mb 組合時，最後的 b 偷懶不發音！');
    } else if (lower === 'wh' && seg.phonemeId === 'w') {
      silentSet.add(charPos + 1); // h 不發音
      explanations.push('wh- 組合時，後面的 h 偷懶不發音！');
    } else if (lower === 'gh' && seg.type === 'silent') {
      for (let k = 0; k < len; k++) silentSet.add(charPos + k);
      explanations.push('gh 在這裡不發音喔！');
    }

    charPos += len;
  }

  return {
    letters,
    silentIndices: [...silentSet].sort((a, b) => a - b),
    explanations: explanations.length > 0
      ? explanations
      : ['這個字的每個字母都乖乖發音，全部都是綠燈規則字！']
  };
}

/** 鼓勵連勝標語（連對 3 題以上隨機顯示） */
export const STREAK_MESSAGES = [
  '⚡ 音標小雷達啟動！',
  '🚀 拼讀順風中，超厲害！',
  '🌟 耳朵超靈敏，手感發燙！',
  '🔥 連勝火花爆發中！',
  '🎯 節奏抓得超準，繼續保持！',
  '🏆 你已經快變成拼讀大師了！'
];

/** 可愛徽章獎勵定義（每回合結算依表現解鎖） */
export const STICKER_CATALOG = [
  { id: 'first_round',   icon: '🌱', name: '拼讀小萌芽',   desc: '完成第一回合互動練習！' },
  { id: 'streak_3',      icon: '🔥', name: '三連勝小火苗', desc: '單回合達成連續答對 3 題！' },
  { id: 'perfect_round', icon: '💯', name: '滿分神射手',   desc: '單回合一次全對 100% 過關！' },
  { id: 'syllable_pro',  icon: '🥁', name: '節奏拍拍手',   desc: '完成「音節與重音拍打」回合！' },
  { id: 'minimal_pro',   icon: '🎧', name: '辨音小雷達',   desc: '完成「最小配對辨音擂台」回合！' },
  { id: 'builder_pro',   icon: '🧱', name: '積木拼字王',   desc: '完成「聽音積木拼回單字」回合！' },
  { id: 'decoder_pro',   icon: '🚦', name: '字典小偵探',   desc: '完成「字典解密」回合！' },
  { id: 'comeback_hero', icon: '💪', name: '不放棄勇者',   desc: '把錯題全部訂正過關！' },
  { id: 'five_rounds',   icon: '⭐', name: '五回合常勝軍', desc: '累計完成 5 回合互動練習！' },
  { id: 'ten_rounds',    icon: '👑', name: '雲林拼讀之星', desc: '累計完成 10 回合互動練習！' }
];

/** 根據回合表現決定本次解鎖哪 1 枚新徽章（若皆已解鎖則給予鼓勵徽章） */
export function pickUnlockedSticker(existingStickers = [], { mode, pct, maxStreakInRound, hadWrongFixed, totalRounds }) {
  const owned = new Set(existingStickers || []);
  const candidates = [];

  if (pct === 100) candidates.push('perfect_round');
  if (maxStreakInRound >= 3) candidates.push('streak_3');
  if (mode === 'syllable') candidates.push('syllable_pro');
  if (mode === 'minimal_pair') candidates.push('minimal_pro');
  if (mode === 'reverse_spelling') candidates.push('builder_pro');
  if (mode === 'decoder') candidates.push('decoder_pro');
  if (hadWrongFixed) candidates.push('comeback_hero');
  if (totalRounds >= 10) candidates.push('ten_rounds');
  if (totalRounds >= 5) candidates.push('five_rounds');
  candidates.push('first_round');

  // 優先挑尚未擁有的徽章
  for (const id of candidates) {
    if (!owned.has(id)) {
      return { sticker: STICKER_CATALOG.find(s => s.id === id), isNew: true };
    }
  }
  // 全部相關徽章都有了，回傳一個代表徽章讓學生還是有滿滿成就感
  const fallbackId = candidates[0] || 'first_round';
  return { sticker: STICKER_CATALOG.find(s => s.id === fallbackId), isNew: false };
}
