/**
 * PracticeView — Barry 老師 Phonics 音標拼讀教室互動練習區
 * 完整保留原有 3 種題型（局部挖空、字母群配對、完整音素拆解），
 * 並擴充 4 種「從發音到拼回單字」新題型：
 *   1. 🧱 聽音積木拼回單字 (reverse_spelling) ⭐核心
 *   2. 🥁 音節與重音拍打 (syllable)
 *   3. 🎧 最小配對辨音擂台 (minimal_pair)
 *   4. 🚦 字典解密：綠燈規則 vs 灰燈例外 (decoder)
 * 內建：連勝火花、可愛徽章解鎖、答錯 2 次提示燈安全網、錯題一鍵轉發音拼回模式與 Google 試算表選配回傳。
 */

import { drawMagicArch } from './teachingView.js?v=6';
import {
  renderWordVisualHtml,
  renderMysteryVisualHtml,
  triggerVisualCardMotion
} from './wordVisuals.js?v=2';
import {
  VOWEL_CATEGORIES,
  MINIMAL_PAIR_GROUPS,
  STREAK_MESSAGES,
  getWordSyllables,
  getSpellingBlocks,
  assembleBlocksToPreview,
  buildDistractorBlocks,
  getSilentLetterInfo,
  pickUnlockedSticker
} from './wordEnrichment.js?v=1';

const CONFUSABLE_SCOPES = {
  conf_ae_eh: ['ae', 'eh'],
  conf_ih_ii: ['ih', 'ii'],
  conf_p_b: ['p', 'b'],
  conf_t_d: ['t', 'd'],
  conf_th_s: ['th_voiceless', 's'],
  conf_r_l: ['r', 'l']
};

const MODE_LABELS = {
  partial: '🎯 單字局部挖空',
  grapheme: '🔤 字母（群）配對音標',
  full: '🧩 完整單字音素拆解',
  reverse_spelling: '🧱 聽音積木拼回單字 ⭐核心',
  syllable: '🥁 音節與重音拍打',
  minimal_pair: '🎧 最小配對辨音擂台',
  decoder: '🚦 字典解密：綠燈 vs 灰燈'
};

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class PracticeView {
  constructor({ phonemes, phonemeMap, words, wordMap, audioEngine, storage, getSymbol, getWordPhonetic, showToast, onStatsUpdated }) {
    this.phonemes = phonemes;
    this.phonemeMap = phonemeMap;
    this.words = words;
    this.wordMap = wordMap;
    this.audioEngine = audioEngine;
    this.storage = storage;
    this.getSymbol = getSymbol;
    this.getWordPhonetic = getWordPhonetic;
    this.showToast = showToast;
    this.onStatsUpdated = onStatsUpdated;

    this.state = {
      type: 'reverse_spelling',
      scope: 'all',
      count: 5,
      assistMode: 'practice',
      showPhoneticHint: true,
      questions: [],
      currentIndex: 0,
      score: 0,
      maxStreakInRound: 0,
      selectedOptionId: null,
      selectedTileUid: null,
      wrongRecords: [],
      roundFinished: false,
      roundSynced: false,
      roundStickerResult: null
    };

    this._drag = null;
    this._lastVisualKey = null;
    this._bindEvents();
    this._setupResizeObserver();
    this._syncModeTabs('partial');
  }

  _bindEvents() {
    // 7 模式分頁切換
    const tabsWrap = document.getElementById('prac-mode-tabs');
    if (tabsWrap) {
      tabsWrap.querySelectorAll('.mode-tab').forEach(btn => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.mode;
          document.getElementById('prac-type').value = mode;
          this._syncModeTabs(mode);
          this.startRound();
        });
      });
    }

    document.getElementById('prac-type').addEventListener('change', (e) => {
      this._syncModeTabs(e.target.value);
    });

    document.getElementById('btn-prac-start').addEventListener('click', () => this.startRound());
    document.getElementById('prac-assist').addEventListener('change', () => this._updateAssistUi());

    document.getElementById('btn-prac-play').addEventListener('click', () => this.playPrompt(false));
    document.getElementById('btn-prac-play-slow').addEventListener('click', () => this.playPrompt(true));

    const pracVis = document.getElementById('prac-word-visual');
    if (pracVis) {
      pracVis.addEventListener('click', () => this.playPrompt(false));
      pracVis.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.playPrompt(false);
        }
      });
    }

    document.getElementById('btn-prac-reset').addEventListener('click', () => this.resetCurrentQuestion());
    document.getElementById('btn-prac-return-wrong').addEventListener('click', () => this.returnWrongTiles());
    document.getElementById('btn-prac-hint').addEventListener('click', () => this.useHintLamp());
    document.getElementById('btn-prac-check').addEventListener('click', () => this.checkCurrentQuestion());
    document.getElementById('btn-prac-next').addEventListener('click', () => this.nextQuestion());

    document.getElementById('btn-retry-wrong').addEventListener('click', () => {
      if (this.state.wrongRecords.length > 0) {
        this.startRound(this.state.wrongRecords);
      }
    });

    const retryBuilderBtn = document.getElementById('btn-retry-wrong-builder');
    if (retryBuilderBtn) {
      retryBuilderBtn.addEventListener('click', () => {
        const wrongWords = this.state.wrongRecords
          .map(q => q.wordObj)
          .filter(Boolean);
        const uniqueWords = [...new Map(wrongWords.map(w => [w.id, w])).values()];
        if (uniqueWords.length > 0) {
          document.getElementById('prac-type').value = 'reverse_spelling';
          this._syncModeTabs('reverse_spelling');
          const customQs = uniqueWords.map(w => this._createReverseSpellingQuestion(w));
          this.startRound(customQs, 'reverse_spelling');
        }
      });
    }

    document.getElementById('btn-new-round').addEventListener('click', () => this.startRound());

    // 全域 Pointer Events 用於觸控／滑鼠流暢拖曳（相容音標與積木）
    window.addEventListener('pointermove', (e) => this._onPointerMove(e), { passive: false });
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
    window.addEventListener('pointercancel', () => this._cleanupDrag());
  }

  _syncModeTabs(mode) {
    document.querySelectorAll('#prac-mode-tabs .mode-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
  }

  _setupResizeObserver() {
    const container = document.getElementById('prac-prompt-container');
    if (typeof ResizeObserver !== 'undefined' && container) {
      const ro = new ResizeObserver(() => drawMagicArch(container));
      ro.observe(container);
    }
    window.addEventListener('resize', () => {
      if (!this.state.roundFinished) {
        drawMagicArch(document.getElementById('prac-prompt-container'));
      }
    });
  }

  refreshGamificationPills() {
    const g = this.storage.getGamificationState();
    const streakEl = document.getElementById('prac-streak-pill');
    const stickerEl = document.getElementById('prac-sticker-count');
    if (streakEl) {
      streakEl.textContent = `🔥 連勝：${g.streakCount}`;
      streakEl.classList.toggle('on-fire', g.streakCount >= 3);
    }
    if (stickerEl) {
      stickerEl.textContent = String(g.stickers.length);
    }
  }

  refreshScopeOptions() {
    const scopeEl = document.getElementById('prac-scope');
    const taughtOpt = scopeEl.querySelector('option[value="taught"]');
    const wrongOpt = scopeEl.querySelector('option[value="wrong_bank"]');

    const taughtIds = this.storage.getTaughtPhonemeIds();
    const label = this.storage.getActiveScopeLabel();
    if (taughtOpt) {
      taughtOpt.textContent = label
        ? `📌 本班已教音素：${label} (${taughtIds.length}/44)`
        : `📌 本班已教音素（尚未匯入班級碼）`;
    }

    if (wrongOpt) {
      if (this.storage.getRole() === 'student') {
        const stu = this.storage.getStudent();
        const cnt = (stu.wrongWordIds || []).length;
        wrongOpt.textContent = `🔁 個人錯題本專攻 (${cnt} 字)`;
      } else {
        const weakCnt = Object.keys(this.storage.getActiveClass().weakPhonemes || {}).length;
        wrongOpt.textContent = `🔁 本班弱點音素專攻 (${weakCnt} 音素)`;
      }
    }
    this.refreshGamificationPills();
  }

  _updateAssistUi() {
    this.state.assistMode = document.getElementById('prac-assist').value;
    const hint = document.getElementById('prac-assist-hint');
    if (!hint) return;
    if (this.state.type === 'reverse_spelling') {
      hint.textContent = '🧱 每點一塊積木立刻發音，拖曳或點擊依序拼出單字！';
      hint.style.color = 'var(--primary)';
    } else if (this.state.assistMode === 'practice') {
      hint.textContent = '🎧 練習模式：點擊音標可聽單音';
      hint.style.color = 'var(--primary)';
    } else {
      hint.textContent = '📝 測驗模式：音標選項已靜音，請聽題目發音作答';
      hint.style.color = 'var(--warn)';
    }
  }

  _getScopedPhonemeIds(scope) {
    if (scope === 'all') return this.phonemes.map(p => p.id);
    if (CONFUSABLE_SCOPES[scope]) return [...CONFUSABLE_SCOPES[scope]];
    if (scope === 'taught') return this.storage.getTaughtPhonemeIds();
    if (scope === 'wrong_bank') {
      if (this.storage.getRole() === 'student') {
        return [...(this.storage.getStudent().wrongPhonemeIds || [])];
      }
      return Object.keys(this.storage.getActiveClass().weakPhonemes || {});
    }
    return this.phonemes.filter(p => p.category === scope).map(p => p.id);
  }

  _getCandidateWords(scopedIds) {
    let candidateWords = [];
    if (this.state.scope === 'wrong_bank' && this.storage.getRole() === 'student') {
      const wrongWids = new Set(this.storage.getStudent().wrongWordIds || []);
      candidateWords = this.words.filter(w => wrongWids.has(w.id));
    }
    if (candidateWords.length === 0) {
      const primaryWords = this.words.filter(w => scopedIds.includes(w.primaryPhoneme));
      const secondaryWords = this.words.filter(w =>
        !scopedIds.includes(w.primaryPhoneme) &&
        w.segments.some(seg => seg.phonemeId && scopedIds.includes(seg.phonemeId))
      );
      candidateWords = [...shuffle(primaryWords), ...shuffle(secondaryWords)];
    } else {
      candidateWords = shuffle(candidateWords);
    }
    return candidateWords.length > 0 ? candidateWords : shuffle(this.words);
  }

  /** 智慧誘答選項池（保留既有邏輯） */
  _buildOptionPool(correctIds, scope, qType = 'partial') {
    const uniqueCorrect = [...new Set(correctIds)];

    if (qType === 'full') {
      const isVowel = (pid) => VOWEL_CATEGORIES.has(this.phonemeMap.get(pid)?.category);
      const correctVowels = uniqueCorrect.filter(isVowel);
      const correctCons = uniqueCorrect.filter(pid => !isVowel(pid));

      let vowelTarget;
      let consTarget;
      if (correctVowels.length >= 2) {
        vowelTarget = Math.max(3, correctVowels.length + 1);
        consTarget = Math.max(4, correctCons.length + 1);
      } else if (correctCons.length >= 3) {
        vowelTarget = 2;
        consTarget = Math.max(4, correctCons.length + 1);
      } else {
        vowelTarget = 3;
        consTarget = 3;
      }

      const scopeExtras = CONFUSABLE_SCOPES[scope] || [];
      const fillFamily = (seeds, targetCount, wantVowel) => {
        const pool = new Set(seeds);
        const matchFamily = (pid) => this.phonemeMap.has(pid) && (isVowel(pid) === wantVowel);

        for (const cid of scopeExtras) {
          if (pool.size >= targetCount) break;
          if (matchFamily(cid)) pool.add(cid);
        }

        const confQueues = shuffle(seeds).map(pid =>
          shuffle((this.phonemeMap.get(pid)?.confusableIds || []).filter(matchFamily))
        );
        let progressed = true;
        while (pool.size < targetCount && progressed) {
          progressed = false;
          for (const q of confQueues) {
            while (q.length > 0 && pool.has(q[0])) q.shift();
            if (q.length > 0 && pool.size < targetCount) {
              pool.add(q.shift());
              progressed = true;
            }
          }
        }

        if (pool.size < targetCount && seeds.length > 0) {
          const seedCats = new Set(seeds.map(id => this.phonemeMap.get(id)?.category));
          const sameCat = shuffle(
            this.phonemes.filter(p => seedCats.has(p.category) && matchFamily(p.id)).map(p => p.id)
          );
          for (const id of sameCat) {
            if (pool.size >= targetCount) break;
            pool.add(id);
          }
        }

        if (pool.size < targetCount) {
          const allFamily = shuffle(this.phonemes.filter(p => matchFamily(p.id)).map(p => p.id));
          for (const id of allFamily) {
            if (pool.size >= targetCount) break;
            pool.add(id);
          }
        }
        return [...pool];
      };

      const vowels = fillFamily(correctVowels, vowelTarget, true);
      const cons = fillFamily(correctCons, consTarget, false);
      return shuffle([...vowels, ...cons]);
    }

    const pool = new Set(uniqueCorrect);
    const targetSize = Math.max(uniqueCorrect.length, Math.min(6, Math.max(4, uniqueCorrect.length + 3)));

    if (CONFUSABLE_SCOPES[scope]) {
      for (const cid of CONFUSABLE_SCOPES[scope]) {
        if (pool.size < targetSize) pool.add(cid);
      }
    }
    for (const pid of uniqueCorrect) {
      const conf = this.phonemeMap.get(pid)?.confusableIds || [];
      for (const cid of shuffle(conf)) {
        if (pool.size >= targetSize) break;
        if (this.phonemeMap.has(cid)) pool.add(cid);
      }
    }
    if (pool.size < Math.min(4, targetSize)) {
      const firstCat = this.phonemeMap.get(uniqueCorrect[0])?.category;
      const sameCat = shuffle(this.phonemes.filter(p => p.category === firstCat).map(p => p.id));
      for (const id of sameCat) {
        if (pool.size >= targetSize) break;
        pool.add(id);
      }
    }
    if (pool.size < targetSize) {
      for (const p of shuffle(this.phonemes)) {
        if (pool.size >= targetSize) break;
        pool.add(p.id);
      }
    }
    return shuffle([...pool]);
  }

  // ==================== 4 種新題型出題器 ====================

  _createReverseSpellingQuestion(wordObj) {
    const blocks = getSpellingBlocks(wordObj);
    const distractorCount = blocks.length <= 3 ? 3 : 2;
    const distractors = buildDistractorBlocks(blocks, this.phonemes, this.phonemeMap, distractorCount);
    const tiles = shuffle([
      ...blocks.map((b, i) => ({ ...b, uid: `c_${i}_${b.text}` })),
      ...distractors.map((d, i) => ({ ...d, uid: `d_${i}_${d.text}` }))
    ]);
    const slots = blocks.map((b, i) => ({
      slotIdx: i,
      expectedText: b.text,
      expectedPhoneme: b.phonemeId,
      placedUid: null,
      placedBlock: null,
      locked: false,
      status: 'idle'
    }));
    return {
      qType: 'reverse_spelling',
      wordObj,
      blocks,
      tiles,
      slots,
      solved: false,
      hadError: false,
      wrongAttempts: 0,
      hintUsed: false
    };
  }

  _createSyllableQuestions(candidateWords, count) {
    // 優先選多音節單字（2~3音節），混搭少量 1 音節字讓學生練習分辨
    const multi = shuffle(candidateWords.filter(w => getWordSyllables(w, this.phonemeMap).syllables.length >= 2));
    const single = shuffle(candidateWords.filter(w => getWordSyllables(w, this.phonemeMap).syllables.length === 1));
    const targetMulti = Math.min(multi.length, Math.max(1, Math.ceil(count * 0.75)));
    const picked = shuffle([
      ...multi.slice(0, targetMulti),
      ...single.slice(0, Math.max(0, count - targetMulti))
    ]).slice(0, count);

    return picked.map(w => {
      const info = getWordSyllables(w, this.phonemeMap);
      return {
        qType: 'syllable',
        wordObj: w,
        syllables: info.syllables,
        stressIndex: info.stressIndex,
        phase: 'count', // 'count' -> 'stress' -> 'done'
        clapCount: 0,
        selectedStress: null,
        litIdx: -1,
        solved: false,
        hadError: false,
        wrongAttempts: 0,
        hintUsed: false
      };
    });
  }

  _createMinimalPairQuestions(scope, count) {
    const groups = MINIMAL_PAIR_GROUPS.filter(g => g.id === scope);
    const activeGroups = groups.length > 0 ? groups : MINIMAL_PAIR_GROUPS;
    const questions = [];

    let safety = 0;
    while (questions.length < count && safety < 60) {
      safety++;
      const group = activeGroups[questions.length % activeGroups.length];
      const validPairs = group.pairs
        .map(([idA, idB]) => [this.wordMap.get(idA), this.wordMap.get(idB)])
        .filter(([a, b]) => a && b);

      let pair;
      if (validPairs.length > 0) {
        pair = validPairs[Math.floor(Math.random() * validPairs.length)];
      } else {
        const wA = this.words.find(w => w.primaryPhoneme === group.phonemes[0]);
        const wB = this.words.find(w => w.primaryPhoneme === group.phonemes[1]);
        if (!wA || !wB) continue;
        pair = [wA, wB];
      }

      const [wordA, wordB] = pair;
      const targetIsA = Math.random() < 0.5;
      const targetWord = targetIsA ? wordA : wordB;
      const targetPhoneme = targetIsA ? group.phonemes[0] : group.phonemes[1];
      const cards = shuffle([
        { wordObj: wordA, phonemeId: group.phonemes[0] },
        { wordObj: wordB, phonemeId: group.phonemes[1] }
      ]);

      questions.push({
        qType: 'minimal_pair',
        group,
        wordObj: targetWord,
        targetPhoneme,
        cards,
        lastWrongWordId: null,
        showMouthTip: false,
        solved: false,
        hadError: false,
        wrongAttempts: 0,
        hintUsed: false
      });
    }
    return questions;
  }

  _createDecoderQuestions(candidateWords, count) {
    // 優先從候選字挑含不發音字母的字，不足時從全字庫補齊
    const withSilent = candidateWords.filter(w => getSilentLetterInfo(w).silentIndices.length > 0);
    const allSilent = this.words.filter(w => getSilentLetterInfo(w).silentIndices.length > 0);
    const pool = [...new Map([...shuffle(withSilent), ...shuffle(allSilent)].map(w => [w.id, w])).values()];

    return pool.slice(0, count).map(w => {
      const info = getSilentLetterInfo(w);
      return {
        qType: 'decoder',
        wordObj: w,
        letters: info.letters,
        silentIndices: info.silentIndices,
        explanations: info.explanations,
        foundIndices: [],
        lastWrongIdx: -1,
        solved: false,
        hadError: false,
        wrongAttempts: 0,
        hintUsed: false
      };
    });
  }

  // ==================== 回合啟動與重練 ====================

  startRound(customQuestions = null, forceMode = null) {
    this.audioEngine.stopAll();
    this.refreshScopeOptions();
    this.state.type = forceMode || document.getElementById('prac-type').value;
    this._syncModeTabs(this.state.type);
    this.state.scope = document.getElementById('prac-scope').value;
    this.state.count = parseInt(document.getElementById('prac-count').value, 10) || 5;
    this._updateAssistUi();

    let questions = [];

    if (customQuestions && customQuestions.length > 0) {
      questions = customQuestions.map(q => this._cloneForRetry(q));
    } else {
      let scopedIds = this._getScopedPhonemeIds(this.state.scope);

      if (this.state.scope === 'taught' && scopedIds.length === 0) {
        this.showToast('尚未標記任何已教音素！請先在教學區標記進度，以下暫改以全部分類出題。', 'warn');
        scopedIds = this.phonemes.map(p => p.id);
      } else if (this.state.scope === 'wrong_bank') {
        const stuWrongs = this.storage.getRole() === 'student'
          ? (this.storage.getStudent().wrongWordIds || [])
          : [];
        if (scopedIds.length === 0 && stuWrongs.length === 0) {
          this.showToast('目前尚無累積錯題紀錄，以下暫改以全部分類出題！', 'warn');
          scopedIds = this.phonemes.map(p => p.id);
        }
      }

      const type = this.state.type;
      const candidateWords = this._getCandidateWords(scopedIds);

      if (type === 'reverse_spelling') {
        questions = candidateWords.slice(0, this.state.count).map(w => this._createReverseSpellingQuestion(w));
      } else if (type === 'syllable') {
        questions = this._createSyllableQuestions(candidateWords, this.state.count);
      } else if (type === 'minimal_pair') {
        questions = this._createMinimalPairQuestions(this.state.scope, this.state.count);
      } else if (type === 'decoder') {
        questions = this._createDecoderQuestions(candidateWords, this.state.count);
      } else if (type === 'grapheme') {
        const pairs = [];
        for (const pid of scopedIds) {
          const p = this.phonemeMap.get(pid);
          if (!p) continue;
          for (const sp of p.spellings) pairs.push({ pid, grapheme: sp });
        }
        const pool = [];
        while (pool.length < this.state.count && pairs.length > 0) pool.push(...shuffle(pairs));
        questions = pool.slice(0, this.state.count).map(({ pid, grapheme }) => ({
          qType: 'grapheme',
          targetPhoneme: pid,
          grapheme,
          options: this._buildOptionPool([pid], this.state.scope, 'grapheme'),
          slots: [{ segIdx: 0, expected: pid, filled: null, locked: false, prefilled: false, status: 'idle' }],
          solved: false,
          hadError: false,
          wrongAttempts: 0,
          hintUsed: false
        }));
      } else {
        const pickedWords = candidateWords.slice(0, this.state.count);
        questions = pickedWords.map(w => {
          const activeSegs = w.segments
            .map((seg, idx) => ({ ...seg, idx }))
            .filter(seg => seg.type !== 'silent' && seg.phonemeId);

          let targetIndices = [];
          if (type === 'partial') {
            const primarySeg = activeSegs.find(seg => seg.phonemeId === w.primaryPhoneme && scopedIds.includes(seg.phonemeId));
            const inScope = activeSegs.filter(seg => scopedIds.includes(seg.phonemeId));
            const chosen = primarySeg || inScope[Math.floor(Math.random() * inScope.length)] || activeSegs[0];
            targetIndices = [chosen.idx];
          } else {
            targetIndices = activeSegs.map(seg => seg.idx);
          }

          const slots = activeSegs.map(seg => {
            const isTarget = targetIndices.includes(seg.idx);
            return {
              segIdx: seg.idx,
              expected: seg.phonemeId,
              filled: isTarget ? null : seg.phonemeId,
              locked: !isTarget,
              prefilled: !isTarget,
              status: 'idle'
            };
          });

          const correctIds = slots.filter(sl => !sl.prefilled).map(sl => sl.expected);
          return {
            qType: type,
            wordObj: w,
            options: this._buildOptionPool(correctIds, this.state.scope, type),
            slots,
            solved: false,
            hadError: false,
            wrongAttempts: 0,
            hintUsed: false
          };
        });
      }
    }

    this.state.questions = questions;
    this.state.currentIndex = 0;
    this.state.score = 0;
    this.state.maxStreakInRound = 0;
    this.state.selectedOptionId = null;
    this.state.selectedTileUid = null;
    this.state.wrongRecords = [];
    this.state.roundFinished = false;
    this.state.roundSynced = false;
    this.state.roundStickerResult = null;
    this._lastVisualKey = null;

    document.getElementById('prac-active-area').classList.remove('hidden');
    document.getElementById('prac-summary-area').classList.add('hidden');
    document.getElementById('prac-feedback-banner').classList.add('hidden');
    document.getElementById('prac-streak-banner')?.classList.add('hidden');
    this.renderCurrent();
    // 新題型自動唸一次題目發音（在練習模式下）
    if (this.state.assistMode === 'practice' && ['reverse_spelling', 'minimal_pair', 'syllable'].includes(this.state.type)) {
      setTimeout(() => this.playPrompt(false), 240);
    }
  }

  _cloneForRetry(q) {
    if (q.qType === 'reverse_spelling') return this._createReverseSpellingQuestion(q.wordObj);
    if (q.qType === 'syllable') {
      return { ...q, phase: 'count', clapCount: 0, selectedStress: null, litIdx: -1, solved: false, hadError: false, wrongAttempts: 0, hintUsed: false };
    }
    if (q.qType === 'minimal_pair') {
      return { ...q, lastWrongWordId: null, showMouthTip: false, solved: false, hadError: false, wrongAttempts: 0, hintUsed: false };
    }
    if (q.qType === 'decoder') {
      return { ...q, foundIndices: [], lastWrongIdx: -1, solved: false, hadError: false, wrongAttempts: 0, hintUsed: false };
    }
    return {
      ...q,
      slots: q.slots.map(sl => ({
        ...sl,
        filled: sl.prefilled ? sl.expected : null,
        locked: !!sl.prefilled,
        status: 'idle'
      })),
      solved: false,
      hadError: false,
      wrongAttempts: 0,
      hintUsed: false
    };
  }

  // ==================== 畫面渲染總控 ====================

  renderCurrent() {
    if (this.state.roundFinished) {
      this.renderSummary();
      return;
    }
    const q = this.state.questions[this.state.currentIndex];
    if (!q) return;

    const total = this.state.questions.length;
    document.getElementById('prac-progress-text').textContent = `第 ${this.state.currentIndex + 1} / ${total} 題`;
    document.getElementById('prac-progress-fill').style.width = `${((this.state.currentIndex + 1) / total) * 100}%`;
    document.getElementById('prac-score-text').textContent = `一次答對：${this.state.score}`;
    this.refreshGamificationPills();

    const instMap = {
      grapheme: '請聽發音，將下方正確的音標拖拉（或點擊）填入空格中。',
      partial: '請觀察單字並聆聽發音，將空格處缺少的目標音標填入。',
      full: '請依序將單字每個發音音素的音標填入空格（不發音字母已自動跳過）。',
      reverse_spelling: '先聽單字發音，再依序點選或拖曳下方「字母群積木」把單字拼回來！',
      syllable: q.phase === 'count'
        ? '步驟 1：聽單字發音，點「👏 拍一下」數出這個字有幾個音節（母音群）！'
        : '步驟 2：太棒了！現在請點擊「重音所在（唸得最大聲）」的音節卡片！',
      minimal_pair: '聽聽看老師唸的是哪一個字？點擊正確的大字卡搶答（答錯不扣分喔）！',
      decoder: `請在單字中點出「偷懶不發音（灰燈）」的字母！（提示：共 ${q.silentIndices?.length || 0} 個）`
    };
    document.getElementById('prac-q-badge').textContent = MODE_LABELS[q.qType] || '🎯 互動練習';
    document.getElementById('prac-q-instruction').textContent = instMap[q.qType] || '';

    const optionSection = document.getElementById('prac-option-section');
    const optionTitle = document.getElementById('prac-option-title');
    const checkBtn = document.getElementById('btn-prac-check');
    const resetBtn = document.getElementById('btn-prac-reset');
    const returnWrongBtn = document.getElementById('btn-prac-return-wrong');
    const hintBtn = document.getElementById('btn-prac-hint');
    const nextBtn = document.getElementById('btn-prac-next');

    // 依題型渲染主舞台與選項區
    if (q.qType === 'reverse_spelling') {
      optionSection.classList.remove('hidden');
      optionTitle.textContent = '🧱 字母群積木池（點擊立刻發音並放入，或直接拖曳到上方拼字槽）';
      this._renderReverseSpelling(q);
      resetBtn.classList.remove('hidden');
      returnWrongBtn.classList.remove('hidden');
      returnWrongBtn.disabled = !q.slots.some(sl => sl.status === 'wrong');
      checkBtn.classList.toggle('hidden', q.solved);
    } else if (q.qType === 'syllable') {
      optionSection.classList.add('hidden');
      this._renderSyllable(q);
      resetBtn.classList.toggle('hidden', q.solved);
      returnWrongBtn.classList.add('hidden');
      checkBtn.classList.add('hidden');
    } else if (q.qType === 'minimal_pair') {
      optionSection.classList.add('hidden');
      this._renderMinimalPair(q);
      resetBtn.classList.add('hidden');
      returnWrongBtn.classList.add('hidden');
      checkBtn.classList.add('hidden');
    } else if (q.qType === 'decoder') {
      optionSection.classList.add('hidden');
      this._renderDecoder(q);
      resetBtn.classList.toggle('hidden', q.solved);
      returnWrongBtn.classList.add('hidden');
      checkBtn.classList.add('hidden');
    } else {
      // 原有 3 種題型
      optionSection.classList.remove('hidden');
      optionTitle.textContent = '音標選項池（支援滑鼠／觸控直接拖曳，或先點音標再點空格）';
      this._renderLegacyPhonemeQuestion(q);
      resetBtn.classList.remove('hidden');
      returnWrongBtn.classList.remove('hidden');
      returnWrongBtn.disabled = !q.slots.some(sl => sl.status === 'wrong');
      checkBtn.classList.toggle('hidden', q.solved);
    }

    // 渲染右側單字插畫動圖（開啟新題時動一次；最小配對未答對前顯示聽音雷達不破梗）
    this._syncPracticeVisual(q);

    // 卡關安全網：同一題答錯 2 次以上自動亮出提示燈
    hintBtn.classList.toggle('hidden', q.solved || q.wrongAttempts < 2);

    nextBtn.classList.toggle('hidden', !q.solved);
    nextBtn.textContent = this.state.currentIndex === total - 1 ? '查看結算與徽章 🏆' : '下一題 →';

    const hasWrong = (q.slots && q.slots.some(sl => sl.status === 'wrong'));
    if (!q.solved && !hasWrong && !q.showMouthTip && q.wrongAttempts === 0) {
      document.getElementById('prac-feedback-banner').classList.add('hidden');
    }
  }

  // ==================== 原有 3 題型渲染 ====================

  _renderLegacyPhonemeQuestion(q) {
    const container = document.getElementById('prac-prompt-container');
    if (q.qType === 'grapheme') {
      const p = this.phonemeMap.get(q.targetPhoneme);
      const sl = q.slots[0];
      container.innerHTML = `<div class="seg-col cat-${p.category}">
        <div id="prac-grapheme-card" class="prac-card clickable">${q.grapheme}</div>
        <div class="slot-arrow">▼</div>
        ${this._renderDropSlotHtml(sl, 0)}
      </div>`;
      document.getElementById('prac-grapheme-card').addEventListener('click', () => this.playPrompt(false));
    } else {
      container.innerHTML = q.wordObj.segments.map((seg, segIdx) => {
        const isSilent = seg.type === 'silent' || !seg.phonemeId;
        const catClass = isSilent ? '' : `cat-${seg.type}`;
        const magicAttr = `${seg.mark === 'split_start' ? 'data-magic-start="true"' : ''} ${seg.mark === 'split_end' ? 'data-magic-end="true"' : ''}`;
        const slotIdx = q.slots.findIndex(sl => sl.segIdx === segIdx);
        const sl = slotIdx !== -1 ? q.slots[slotIdx] : null;

        return `<div class="seg-col ${catClass}">
          <div class="prac-card ${isSilent ? 'silent' : ''}" ${magicAttr}>${seg.text}</div>
          ${isSilent
            ? '<div style="margin-top:26px; font-size:0.74rem; font-weight:800; color:#94a3b8;">不發音</div>'
            : `<div class="slot-arrow">▼</div>${this._renderDropSlotHtml(sl, slotIdx)}`
          }
        </div>`;
      }).join('');
    }

    container.querySelectorAll('.drop-slot').forEach(slotEl => {
      slotEl.addEventListener('click', () => this._handleSlotClick(parseInt(slotEl.dataset.slotIdx, 10)));
    });

    this._renderOptionPool(q);
    requestAnimationFrame(() => drawMagicArch(container));
  }

  _renderDropSlotHtml(sl, slotIdx) {
    let stateClass = '';
    let inner = '<span class="placeholder">放入音標</span>';
    if (sl.prefilled) {
      stateClass = 'prefilled';
      inner = `<span class="sym phonetic-font">${this.getSymbol(sl.filled)}</span>`;
    } else if (sl.status === 'correct') {
      stateClass = 'correct';
      inner = `<span class="sym phonetic-font">${this.getSymbol(sl.filled)}</span><span style="font-size:0.75rem; margin-left:3px;">✓</span>`;
    } else if (sl.status === 'wrong') {
      stateClass = 'wrong animate-shake';
      inner = `<span class="sym phonetic-font">${this.getSymbol(sl.filled)}</span><span style="font-size:0.75rem; margin-left:3px;">✕</span>`;
    } else if (sl.filled) {
      stateClass = 'filled';
      inner = `<span class="sym phonetic-font">${this.getSymbol(sl.filled)}</span>`;
    }
    return `<div class="drop-slot ${stateClass}" data-slot-idx="${slotIdx}">${inner}</div>`;
  }

  _renderOptionPool(q) {
    const poolEl = document.getElementById('prac-option-pool');
    poolEl.innerHTML = q.options.map(pid => {
      const selected = this.state.selectedOptionId === pid;
      return `<button type="button" class="option-tile phonetic-font ${selected ? 'selected' : ''}" data-pid="${pid}">
        ${this.getSymbol(pid)}
      </button>`;
    }).join('');

    poolEl.querySelectorAll('.option-tile').forEach(btn => {
      btn.addEventListener('pointerdown', (e) => this._onOptionPointerDown(e, btn, btn.dataset.pid));
    });
  }

  // ==================== 新題型 3：🧱 聽音積木拼回單字 ====================

  _renderReverseSpelling(q) {
    const container = document.getElementById('prac-prompt-container');
    const previewStr = assembleBlocksToPreview(q.slots.map(sl => sl.placedBlock));
    const fullPhonetic = this.getWordPhonetic(q.wordObj);

    container.innerHTML = `<div class="builder-stage">
      <div class="builder-clue-bar">
        <span class="builder-zh-pill">💡 ${q.wordObj.zh}</span>
        ${this.state.showPhoneticHint
          ? `<span class="builder-phonetic-pill phonetic-font">${fullPhonetic}</span>`
          : ''}
        <button id="btn-toggle-builder-phonetic" type="button" class="btn btn-sm">
          ${this.state.showPhoneticHint ? '🙈 隱藏音標提示' : '👁️ 顯示音標提示'}
        </button>
      </div>
      <div class="builder-slots" id="builder-slots-row">
        ${q.slots.map((sl, idx) => {
          const cls = sl.status === 'correct' ? 'correct'
            : (sl.status === 'wrong' ? 'wrong animate-shake'
            : (sl.placedBlock ? 'filled' : ''));
          return `<div class="builder-slot ${cls}" data-bslot="${idx}">
            ${sl.placedBlock
              ? `<span class="bs-text">${sl.placedBlock.displayText}</span>`
              : `<span class="bs-placeholder">第 ${idx + 1} 塊</span>`}
          </div>`;
        }).join('')}
      </div>
      <div class="builder-preview">拼出的單字：<strong>${previewStr}</strong></div>
    </div>`;

    document.getElementById('btn-toggle-builder-phonetic').addEventListener('click', () => {
      this.state.showPhoneticHint = !this.state.showPhoneticHint;
      this.renderCurrent();
    });

    container.querySelectorAll('.builder-slot').forEach(el => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.dataset.bslot, 10);
        this._handleBuilderSlotClick(idx);
      });
    });

    // 渲染積木池
    const usedUids = new Set(q.slots.map(sl => sl.placedUid).filter(Boolean));
    const poolEl = document.getElementById('prac-option-pool');
    poolEl.innerHTML = q.tiles.map(t => {
      const isUsed = usedUids.has(t.uid);
      const isSelected = this.state.selectedTileUid === t.uid;
      return `<button type="button" class="block-tile ${t.isMagicE ? 'magic-e' : ''} ${isSelected ? 'selected' : ''} ${isUsed ? 'used' : ''}" data-uid="${t.uid}">
        ${t.displayText}
      </button>`;
    }).join('');

    poolEl.querySelectorAll('.block-tile').forEach(btn => {
      btn.addEventListener('pointerdown', (e) => {
        const tile = q.tiles.find(t => t.uid === btn.dataset.uid);
        if (tile) this._onBlockPointerDown(e, btn, tile);
      });
    });
  }

  _placeBlockInSlot(slotIdx, tile) {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || q.solved) return;
    const sl = q.slots[slotIdx];
    if (!sl || sl.locked) return;

    // 立即發出該積木對應的音素聲音
    if (tile.phonemeId) {
      this.audioEngine.playPhoneme(tile.phonemeId);
    } else {
      this.audioEngine.playSfx('tap');
    }

    sl.placedUid = tile.uid;
    sl.placedBlock = tile;
    sl.status = 'idle';
    this.state.selectedTileUid = null;
    this.renderCurrent();
  }

  _handleBlockTap(tile) {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || q.solved) return;
    // 找到第一個空白未鎖定槽直接放入（最順手）
    const nextEmpty = q.slots.findIndex(sl => !sl.locked && !sl.placedBlock);
    if (nextEmpty !== -1) {
      this._placeBlockInSlot(nextEmpty, tile);
      return;
    }
    // 槽已滿時仍可聽聲音並選取
    if (tile.phonemeId) this.audioEngine.playPhoneme(tile.phonemeId);
    this.state.selectedTileUid = this.state.selectedTileUid === tile.uid ? null : tile.uid;
    this.renderCurrent();
  }

  _handleBuilderSlotClick(slotIdx) {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || q.solved) return;
    const sl = q.slots[slotIdx];
    if (!sl || sl.locked) return;

    if (this.state.selectedTileUid) {
      const tile = q.tiles.find(t => t.uid === this.state.selectedTileUid);
      if (tile) {
        this._placeBlockInSlot(slotIdx, tile);
        return;
      }
    }
    if (sl.placedBlock) {
      sl.placedUid = null;
      sl.placedBlock = null;
      sl.status = 'idle';
      this.audioEngine.playSfx('tap');
      this.renderCurrent();
    }
  }

  _syncPracticeVisual(q) {
    const visEl = document.getElementById('prac-word-visual');
    if (!visEl) return;
    if (!q || !q.wordObj) {
      visEl.classList.add('hidden');
      this._lastVisualKey = null;
      return;
    }
    visEl.classList.remove('hidden');
    const isMystery = q.qType === 'minimal_pair' && !q.solved;
    const key = `${this.state.currentIndex}:${q.wordObj.id}:${isMystery ? 'm' : 'r'}`;
    if (this._lastVisualKey !== key || !visEl.innerHTML) {
      this._lastVisualKey = key;
      visEl.innerHTML = isMystery ? renderMysteryVisualHtml() : renderWordVisualHtml(q.wordObj);
      triggerVisualCardMotion(visEl);
    }
  }

  _triggerPracticeVisualMotion() {
    const visEl = document.getElementById('prac-word-visual');
    if (visEl && !visEl.classList.contains('hidden')) {
      triggerVisualCardMotion(visEl);
    }
  }

  async _playBuilderHighlightDemo(q) {
    const slots = document.querySelectorAll('#builder-slots-row .builder-slot');
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    for (let i = 0; i < q.blocks.length; i++) {
      const blk = q.blocks[i];
      slots.forEach((el, idx) => el.classList.toggle('blend-lit', idx === i));
      if (blk.phonemeId) {
        await this.audioEngine.playPhoneme(blk.phonemeId);
      }
      await wait(240);
    }
    slots.forEach(el => el.classList.remove('blend-lit'));
    await wait(260);
    await this.audioEngine.playWord(q.wordObj);
    if (this.state.questions[this.state.currentIndex] === q) {
      this._triggerPracticeVisualMotion();
    }
  }

  // ==================== 新題型 1：🥁 音節與重音拍打 ====================

  _renderSyllable(q) {
    const container = document.getElementById('prac-prompt-container');
    if (q.phase === 'count') {
      const dotsHtml = Array.from({ length: q.clapCount }, (_, i) =>
        `<span class="syl-beat-dot">${i + 1}</span>`
      ).join('');
      container.innerHTML = `<div class="syl-stage">
        <div class="syl-word-banner">
          <span class="syl-word-text">${q.wordObj.word}</span>
          <span class="syl-word-zh">${q.wordObj.zh}</span>
        </div>
        <div class="syl-clap-panel">
          <button id="btn-syl-clap" type="button" class="syl-clap-btn">👏 拍一下（已拍 ${q.clapCount} 下）</button>
          <div class="syl-beat-row">${dotsHtml || '<span style="color:var(--text-muted); font-size:0.86rem; font-weight:700;">聽單字有幾個母音群，點上方拍手鈕數出來！</span>'}</div>
          <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
            <button id="btn-syl-clear-clap" type="button" class="btn btn-sm">🔄 重新數</button>
            <button id="btn-syl-confirm-clap" type="button" class="btn btn-lg btn-success">✅ 確認是 ${q.clapCount} 個音節</button>
          </div>
        </div>
      </div>`;

      document.getElementById('btn-syl-clap').addEventListener('click', () => {
        if (q.clapCount < 6) {
          q.clapCount += 1;
          this.audioEngine.playSfx('tap');
          this.renderCurrent();
        }
      });
      document.getElementById('btn-syl-clear-clap').addEventListener('click', () => {
        q.clapCount = 0;
        this.renderCurrent();
      });
      document.getElementById('btn-syl-confirm-clap').addEventListener('click', () => this._checkSyllableCount(q));
      return;
    }

    // 步驟 2（選重音）或完成亮燈
    container.innerHTML = `<div class="syl-stage">
      <div class="syl-word-banner">
        <span class="syl-word-text">${q.wordObj.word}</span>
        <span class="syl-word-zh">${q.wordObj.zh}</span>
        ${q.solved ? `<span class="builder-phonetic-pill phonetic-font">${this.getWordPhonetic(q.wordObj)}</span>` : ''}
      </div>
      <div class="syl-cards-row">
        ${q.syllables.map((s, idx) => {
          const isStressed = idx === q.stressIndex;
          const isLit = q.litIdx === idx;
          const isWrong = q.selectedStress === idx && !isStressed;
          const showStressMark = q.solved && isStressed;
          const sylPh = s.phonemeIds.map(pid => this.getSymbol(pid, false)).join('');
          return `<button type="button" class="syl-card ${showStressMark ? 'stressed' : ''} ${isLit ? 'lit' : ''} ${isWrong ? 'wrong animate-shake' : ''}" data-sidx="${idx}">
            <span>${showStressMark ? 'ˈ' : ''}${s.text}</span>
            ${q.solved ? `<span class="syl-phonetic phonetic-font">/${sylPh}/</span>` : '<span style="font-size:0.76rem; color:var(--text-muted); font-weight:800;">點選重音</span>'}
          </button>`;
        }).join('')}
      </div>
    </div>`;

    if (!q.solved) {
      container.querySelectorAll('.syl-card').forEach(btn => {
        btn.addEventListener('click', () => this._checkSyllableStress(q, parseInt(btn.dataset.sidx, 10)));
      });
    }
  }

  _checkSyllableCount(q) {
    const expected = q.syllables.length;
    const banner = document.getElementById('prac-feedback-banner');
    const fbText = document.getElementById('prac-feedback-text');
    const fbActions = document.getElementById('prac-feedback-actions');

    if (q.clapCount === 0) {
      banner.className = 'feedback-banner warn';
      fbText.textContent = '👏 請先點「拍一下」數出音節數再按確認喔！';
      fbActions.innerHTML = '';
      return;
    }

    if (q.clapCount === expected) {
      this.audioEngine.playSfx('correct');
      if (expected === 1) {
        // 單音節直接過關並亮燈
        q.phase = 'done';
        this._markQuestionSolved(q, `🎉 答對了！「${q.wordObj.word}」只有 1 個音節！ ${this.getWordPhonetic(q.wordObj)}`);
        this._animateSyllableLightUp(q);
      } else {
        q.phase = 'stress';
        banner.className = 'feedback-banner ok';
        fbText.textContent = `👏 拍得很準！共有 ${expected} 個音節！接下來請點選「重音（唸得最響亮）」的音節！`;
        fbActions.innerHTML = '';
        this.renderCurrent();
        this.audioEngine.playWord(q.wordObj);
      }
    } else {
      this._recordWrongAttempt(q, [q.wordObj.primaryPhoneme]);
      banner.className = 'feedback-banner err';
      fbText.textContent = q.clapCount > expected
        ? `💡 拍得稍微多了一點喔！再聽一次「${q.wordObj.word}」，試著少拍幾下！`
        : `💡 還差一點點喔！再聽一次「${q.wordObj.word}」，仔細聽有幾個母音！`;
      fbActions.innerHTML = '';
      q.clapCount = 0;
      this.renderCurrent();
      this.audioEngine.playWord(q.wordObj, 0.75);
    }
  }

  _checkSyllableStress(q, idx) {
    if (q.solved) return;
    if (idx === q.stressIndex) {
      q.phase = 'done';
      q.selectedStress = idx;
      const marked = q.syllables.map((s, i) => (i === q.stressIndex ? `ˈ${s.text}` : s.text)).join('·');
      this._markQuestionSolved(q, `🥁 節奏超準！重音在 ${marked} ${this.getWordPhonetic(q.wordObj)}`);
      this._animateSyllableLightUp(q);
    } else {
      q.selectedStress = idx;
      this._recordWrongAttempt(q, [q.wordObj.primaryPhoneme]);
      const banner = document.getElementById('prac-feedback-banner');
      banner.className = 'feedback-banner err';
      document.getElementById('prac-feedback-text').textContent = '💡 這個音節唸得比較輕喔！再聽一次，找唸得「高一點、用力一點」的音節！';
      document.getElementById('prac-feedback-actions').innerHTML = '';
      this.renderCurrent();
      this.audioEngine.playWord(q.wordObj, 0.75);
    }
  }

  async _animateSyllableLightUp(q) {
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    for (let i = 0; i < q.syllables.length; i++) {
      q.litIdx = i;
      this.renderCurrent();
      await wait(340);
    }
    q.litIdx = -1;
    this.renderCurrent();
    await this.audioEngine.playWord(q.wordObj);
    if (this.state.questions[this.state.currentIndex] === q) {
      this._triggerPracticeVisualMotion();
    }
  }

  // ==================== 新題型 2：🎧 最小配對辨音擂台 ====================

  _renderMinimalPair(q) {
    const container = document.getElementById('prac-prompt-container');
    container.innerHTML = `<div class="mp-stage">
      <div class="mp-vs-tag">🎧 辨音擂台：${q.group.label}（${q.group.title}）</div>
      <div class="mp-arena">
        ${q.cards.map(c => {
          const isTarget = c.wordObj.id === q.wordObj.id;
          const isCorrect = q.solved && isTarget;
          const isWrong = !q.solved && q.lastWrongWordId === c.wordObj.id;
          return `<button type="button" class="mp-card ${isCorrect ? 'correct' : ''} ${isWrong ? 'wrong animate-shake' : ''}" data-wid="${c.wordObj.id}">
            <span class="mp-word">${c.wordObj.word}</span>
            <span class="mp-phoneme phonetic-font">${this.getSymbol(c.phonemeId)}</span>
            <span class="mp-zh">${c.wordObj.zh}</span>
          </button>`;
        }).join('')}
      </div>
      ${q.showMouthTip ? `<div class="mp-mouth-tip">
        <div>${q.group.compareTip}</div>
        <div style="margin-top:6px; font-size:0.86rem; font-weight:700;">
          • ${this.getSymbol(q.group.phonemes[0])}：${q.group.mouthTips[q.group.phonemes[0]]}<br/>
          • ${this.getSymbol(q.group.phonemes[1])}：${q.group.mouthTips[q.group.phonemes[1]]}
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
          ${q.cards.map(c => `<button type="button" class="btn btn-sm" data-compare-wid="${c.wordObj.id}">🔊 聽 ${c.wordObj.word}</button>`).join('')}
        </div>
      </div>` : ''}
    </div>`;

    container.querySelectorAll('.mp-card').forEach(btn => {
      btn.addEventListener('click', () => {
        if (q.solved) {
          const w = this.wordMap.get(btn.dataset.wid);
          if (w) this.audioEngine.playWord(w);
          return;
        }
        this._checkMinimalPair(q, btn.dataset.wid);
      });
    });

    container.querySelectorAll('[data-compare-wid]').forEach(btn => {
      btn.addEventListener('click', () => {
        const w = this.wordMap.get(btn.dataset.compareWid);
        if (w) this.audioEngine.playWord(w, 0.8);
      });
    });
  }

  _checkMinimalPair(q, pickedWordId) {
    if (pickedWordId === q.wordObj.id) {
      q.lastWrongWordId = null;
      q.showMouthTip = true;
      this._markQuestionSolved(q, `🎧 辨音成功！答案是 ${q.wordObj.word} ${this.getWordPhonetic(q.wordObj)}（${q.wordObj.zh}）`);
    } else {
      q.lastWrongWordId = pickedWordId;
      q.showMouthTip = true;
      // 答錯不扣分，給予親切嘴型小撇步
      this._recordWrongAttempt(q, [q.targetPhoneme]);
      const banner = document.getElementById('prac-feedback-banner');
      banner.className = 'feedback-banner warn';
      document.getElementById('prac-feedback-text').textContent = '💛 沒關係不扣分！看看下方「嘴型／氣流小撇步」，再聽一次就一定聽得出來！';
      document.getElementById('prac-feedback-actions').innerHTML = '';
      this.renderCurrent();
      setTimeout(() => this.audioEngine.playWord(q.wordObj, 0.78), 280);
    }
  }

  // ==================== 新題型 4：🚦 字典解密（綠燈規則 vs 灰燈例外） ====================

  _renderDecoder(q) {
    const container = document.getElementById('prac-prompt-container');
    const remain = q.silentIndices.length - q.foundIndices.length;

    container.innerHTML = `<div class="decoder-stage">
      <div class="decoder-legend">
        <span class="decoder-legend-pill green">🟢 綠燈＝正常發音字母</span>
        <span class="decoder-legend-pill gray">⚪ 灰燈＝偷懶不發音字母（剩 ${Math.max(0, remain)} 個）</span>
      </div>
      <div class="syl-word-banner">
        <span class="syl-word-zh">💡 ${q.wordObj.zh}</span>
        ${q.solved ? `<span class="builder-phonetic-pill phonetic-font">${this.getWordPhonetic(q.wordObj)}</span>` : ''}
      </div>
      <div class="decoder-word-row">
        ${q.letters.map((ch, idx) => {
          const isFound = q.foundIndices.includes(idx);
          const isWrong = q.lastWrongIdx === idx;
          return `<button type="button" class="decoder-letter ${isFound ? 'found-silent' : ''} ${isWrong ? 'wrong-tap animate-shake' : ''}" data-lidx="${idx}">
            <span>${ch}</span>
            <span class="dl-light">${isFound ? '⚪ 不發音' : '🟢 發音'}</span>
          </button>`;
        }).join('')}
      </div>
      ${q.solved ? `<div class="mp-mouth-tip" style="text-align:center;">
        🚦 <strong>解密成功！</strong> ${q.explanations.join(' ｜ ')}
      </div>` : ''}
    </div>`;

    if (!q.solved) {
      container.querySelectorAll('.decoder-letter').forEach(btn => {
        btn.addEventListener('click', () => this._checkDecoderTap(q, parseInt(btn.dataset.lidx, 10)));
      });
    }
  }

  _checkDecoderTap(q, idx) {
    if (q.solved || q.foundIndices.includes(idx)) return;
    if (q.silentIndices.includes(idx)) {
      q.foundIndices.push(idx);
      q.lastWrongIdx = -1;
      this.audioEngine.playSfx('correct');

      if (q.foundIndices.length >= q.silentIndices.length) {
        this._markQuestionSolved(q, `🚦 全部抓到了！${q.wordObj.word} ${this.getWordPhonetic(q.wordObj)}（${q.wordObj.zh}）`);
        setTimeout(async () => {
          await this.audioEngine.playWord(q.wordObj);
          if (this.state.questions[this.state.currentIndex] === q) {
            this._triggerPracticeVisualMotion();
          }
        }, 320);
      } else {
        const banner = document.getElementById('prac-feedback-banner');
        banner.className = 'feedback-banner ok';
        document.getElementById('prac-feedback-text').textContent = `👍 抓到 1 個偷懶字母「${q.letters[idx]}」了！還有 ${q.silentIndices.length - q.foundIndices.length} 個喔！`;
        document.getElementById('prac-feedback-actions').innerHTML = '';
        this.renderCurrent();
      }
    } else {
      q.lastWrongIdx = idx;
      this._recordWrongAttempt(q, [q.wordObj.primaryPhoneme]);
      const banner = document.getElementById('prac-feedback-banner');
      banner.className = 'feedback-banner err';
      document.getElementById('prac-feedback-text').textContent = `🟢 字母「${q.letters[idx]}」有乖乖發音喔！聽聽看哪個字母沒唸出來？`;
      document.getElementById('prac-feedback-actions').innerHTML = '';
      this.renderCurrent();
      this.audioEngine.playWord(q.wordObj, 0.8);
    }
  }

  // ==================== 拖曳與點擊互動（支援音標與積木） ====================

  _onOptionPointerDown(e, btnEl, phonemeId) {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || q.solved) return;
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    this._drag = {
      kind: 'phoneme',
      pointerId: e.pointerId,
      phonemeId,
      sourceEl: btnEl,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      ghostEl: null,
      hoveredSlot: null
    };
  }

  _onBlockPointerDown(e, btnEl, tile) {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || q.solved) return;
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    this._drag = {
      kind: 'block',
      pointerId: e.pointerId,
      tile,
      sourceEl: btnEl,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      ghostEl: null,
      hoveredSlot: null
    };
  }

  _onPointerMove(e) {
    if (!this._drag || e.pointerId !== this._drag.pointerId) return;
    const dx = e.clientX - this._drag.startX;
    const dy = e.clientY - this._drag.startY;

    if (!this._drag.dragging && Math.hypot(dx, dy) > 6) {
      this._drag.dragging = true;
      this._drag.sourceEl.classList.add('dragging-source');

      if (this._drag.kind === 'phoneme' && this.state.assistMode === 'practice') {
        this.audioEngine.playPhoneme(this._drag.phonemeId);
      } else if (this._drag.kind === 'block' && this._drag.tile.phonemeId) {
        this.audioEngine.playPhoneme(this._drag.tile.phonemeId);
      }

      const ghost = document.createElement('div');
      ghost.className = 'drag-ghost phonetic-font';
      ghost.textContent = this._drag.kind === 'block'
        ? this._drag.tile.displayText
        : this.getSymbol(this._drag.phonemeId);
      document.body.appendChild(ghost);
      this._drag.ghostEl = ghost;
    }

    if (this._drag.dragging) {
      e.preventDefault();
      this._drag.ghostEl.style.left = `${e.clientX}px`;
      this._drag.ghostEl.style.top = `${e.clientY}px`;

      const slotEl = this._findDropSlotAt(e.clientX, e.clientY, this._drag.kind);
      if (this._drag.hoveredSlot && this._drag.hoveredSlot !== slotEl) {
        this._drag.hoveredSlot.classList.remove('drop-over');
      }
      if (slotEl) slotEl.classList.add('drop-over');
      this._drag.hoveredSlot = slotEl;
    }
  }

  _onPointerUp(e) {
    if (!this._drag || e.pointerId !== this._drag.pointerId) return;
    const drag = this._drag;
    this._cleanupDrag();

    if (drag.kind === 'block') {
      if (drag.dragging && drag.hoveredSlot) {
        const idx = parseInt(drag.hoveredSlot.dataset.bslot, 10);
        this._placeBlockInSlot(idx, drag.tile);
      } else if (!drag.dragging) {
        this._handleBlockTap(drag.tile);
      }
      return;
    }

    if (drag.dragging) {
      if (drag.hoveredSlot) {
        const slotIdx = parseInt(drag.hoveredSlot.dataset.slotIdx, 10);
        this._placePhonemeInSlot(slotIdx, drag.phonemeId);
      }
    } else {
      this._handleOptionTap(drag.phonemeId);
    }
  }

  _findDropSlotAt(x, y, kind) {
    const selector = kind === 'block'
      ? '#prac-prompt-container .builder-slot'
      : '#prac-prompt-container .drop-slot';
    const slots = document.querySelectorAll(selector);
    for (const el of slots) {
      if (el.classList.contains('prefilled') || el.classList.contains('correct')) continue;
      const r = el.getBoundingClientRect();
      if (x >= r.left - 10 && x <= r.right + 10 && y >= r.top - 10 && y <= r.bottom + 10) {
        return el;
      }
    }
    return null;
  }

  _cleanupDrag() {
    if (!this._drag) return;
    if (this._drag.sourceEl) this._drag.sourceEl.classList.remove('dragging-source');
    if (this._drag.ghostEl) this._drag.ghostEl.remove();
    if (this._drag.hoveredSlot) this._drag.hoveredSlot.classList.remove('drop-over');
    this._drag = null;
  }

  _handleOptionTap(phonemeId) {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || q.solved) return;
    if (this.state.assistMode === 'practice') this.audioEngine.playPhoneme(phonemeId);

    const editable = q.slots.map((sl, i) => ({ sl, i })).filter(x => !x.sl.locked);
    const emptyEditable = editable.filter(x => !x.sl.filled);

    if (editable.length === 1) {
      this._placePhonemeInSlot(editable[0].i, phonemeId);
      this.state.selectedOptionId = null;
      return;
    }
    if (emptyEditable.length === 1 && this.state.selectedOptionId === phonemeId) {
      this._placePhonemeInSlot(emptyEditable[0].i, phonemeId);
      this.state.selectedOptionId = null;
      return;
    }

    this.state.selectedOptionId = this.state.selectedOptionId === phonemeId ? null : phonemeId;
    this._renderOptionPool(q);
  }

  _handleSlotClick(slotIdx) {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || q.solved) return;
    const sl = q.slots[slotIdx];
    if (!sl || sl.locked) return;

    if (this.state.selectedOptionId) {
      this._placePhonemeInSlot(slotIdx, this.state.selectedOptionId);
      this.state.selectedOptionId = null;
    } else if (sl.filled) {
      sl.filled = null;
      sl.status = 'idle';
      this.renderCurrent();
    }
  }

  _placePhonemeInSlot(slotIdx, phonemeId) {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || q.solved) return;
    const sl = q.slots[slotIdx];
    if (!sl || sl.locked) return;
    sl.filled = phonemeId;
    sl.status = 'idle';
    this.audioEngine.playSfx('tap');
    this.renderCurrent();
  }

  // ==================== 播放、卡關提示燈、批改與連勝結算 ====================

  async playPrompt(slow = false) {
    const q = this.state.questions[this.state.currentIndex];
    if (!q) return;
    const rate = slow ? 0.68 : this.audioEngine.rate;
    if (q.qType === 'grapheme') {
      await this.audioEngine.playPhoneme(q.targetPhoneme, rate);
    } else if (q.wordObj) {
      await this.audioEngine.playWord(q.wordObj, rate);
      if (this.state.questions[this.state.currentIndex] === q) {
        this._triggerPracticeVisualMotion();
      }
    }
  }

  resetCurrentQuestion() {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || q.solved) return;
    if (q.qType === 'reverse_spelling') {
      q.slots.forEach(sl => {
        if (!sl.locked) {
          sl.placedUid = null;
          sl.placedBlock = null;
          sl.status = 'idle';
        }
      });
    } else if (q.qType === 'syllable') {
      q.clapCount = 0;
      q.selectedStress = null;
    } else if (q.qType === 'decoder') {
      q.lastWrongIdx = -1;
    } else if (q.slots) {
      q.slots.forEach(sl => {
        if (!sl.prefilled) {
          sl.filled = null;
          sl.locked = false;
          sl.status = 'idle';
        }
      });
    }
    this.state.selectedOptionId = null;
    this.state.selectedTileUid = null;
    document.getElementById('prac-feedback-banner').classList.add('hidden');
    this.renderCurrent();
  }

  returnWrongTiles() {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || !q.slots) return;
    q.slots.forEach(sl => {
      if (sl.status === 'wrong') {
        if (q.qType === 'reverse_spelling') {
          sl.placedUid = null;
          sl.placedBlock = null;
        } else {
          sl.filled = null;
        }
        sl.status = 'idle';
      }
    });
    document.getElementById('prac-feedback-banner').classList.add('hidden');
    this.renderCurrent();
  }

  /** 💡 卡關安全網：答錯 2 次後提供精準溫柔提示 */
  useHintLamp() {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || q.solved) return;
    q.hintUsed = true;
    const banner = document.getElementById('prac-feedback-banner');
    const fbText = document.getElementById('prac-feedback-text');
    const fbActions = document.getElementById('prac-feedback-actions');
    banner.className = 'feedback-banner warn';
    fbActions.innerHTML = '';

    if (q.qType === 'reverse_spelling') {
      const targetSlot = q.slots.find(sl => !sl.locked);
      if (targetSlot) {
        fbText.textContent = `💡 提示燈：第 ${targetSlot.slotIdx + 1} 格要放「${targetSlot.expectedText}」喔！（已為你唸出該音素）`;
        if (targetSlot.expectedPhoneme) this.audioEngine.playPhoneme(targetSlot.expectedPhoneme);
      }
    } else if (q.qType === 'syllable') {
      if (q.phase === 'count') {
        fbText.textContent = `💡 提示燈：這個單字共有 ${q.syllables.length} 個音節（${q.syllables.map(s => s.text).join(' - ')}），拍 ${q.syllables.length} 下就對囉！`;
      } else {
        fbText.textContent = `💡 提示燈：重音在第 ${q.stressIndex + 1} 個音節「${q.syllables[q.stressIndex].text}」喔！`;
      }
    } else if (q.qType === 'minimal_pair') {
      const tip = q.group.mouthTips[q.targetPhoneme] || q.group.compareTip;
      fbText.textContent = `💡 提示燈：目標音是 ${this.getSymbol(q.targetPhoneme)} → ${tip}`;
      this.audioEngine.playPhoneme(q.targetPhoneme);
    } else if (q.qType === 'decoder') {
      const missingIdx = q.silentIndices.find(i => !q.foundIndices.includes(i));
      if (missingIdx !== undefined) {
        fbText.textContent = `💡 提示燈：第 ${missingIdx + 1} 個字母「${q.letters[missingIdx]}」是偷懶不發音的灰燈字母喔！`;
      }
    } else {
      const targetSlot = q.slots.find(sl => !sl.locked);
      if (targetSlot) {
        fbText.textContent = `💡 提示燈：這個空格的音標是 ${this.getSymbol(targetSlot.expected)}（${this.phonemeMap.get(targetSlot.expected)?.tip || ''}）`;
        this.audioEngine.playPhoneme(targetSlot.expected);
      }
    }
    this.audioEngine.playSfx('tap');
  }

  _recordWrongAttempt(q, wrongPids = []) {
    q.hadError = true;
    q.wrongAttempts = (q.wrongAttempts || 0) + 1;
    if (!this.state.wrongRecords.includes(q)) {
      this.state.wrongRecords.push(q);
    }
    this.storage.updateStreak(false);
    document.getElementById('prac-streak-banner')?.classList.add('hidden');
    this.storage.recordPracticeResult({
      phonemeIds: wrongPids,
      wordId: q.wordObj ? q.wordObj.id : null,
      hadError: true
    });
    this.refreshScopeOptions();
    if (typeof this.onStatsUpdated === 'function') this.onStatsUpdated();
    this.audioEngine.playSfx('wrong');
  }

  _markQuestionSolved(q, successText, { showBlendDemoBtn = false } = {}) {
    q.solved = true;
    const isFirstTry = !q.hadError;
    if (isFirstTry) this.state.score += 1;

    const { streakCount } = this.storage.updateStreak(isFirstTry);
    if (streakCount > this.state.maxStreakInRound) {
      this.state.maxStreakInRound = streakCount;
    }

    // 連對 3 題以上觸發火花與鼓勵語
    const streakBanner = document.getElementById('prac-streak-banner');
    if (streakBanner) {
      if (isFirstTry && streakCount >= 3) {
        const msg = STREAK_MESSAGES[Math.floor(Math.random() * STREAK_MESSAGES.length)];
        streakBanner.textContent = `🔥 連續答對 ${streakCount} 題！ ${msg}`;
        streakBanner.classList.remove('hidden');
      } else if (!isFirstTry) {
        streakBanner.classList.add('hidden');
      }
    }

    const testedPids = q.qType === 'grapheme'
      ? [q.targetPhoneme]
      : (q.wordObj ? [q.wordObj.primaryPhoneme] : []);

    this.storage.recordPracticeResult({
      phonemeIds: testedPids,
      wordId: q.wordObj ? q.wordObj.id : null,
      hadError: q.hadError,
      solvedNow: true
    });
    this.storage.recordModeStats(q.qType, { solved: 1, firstTry: isFirstTry ? 1 : 0 });
    this.refreshScopeOptions();
    if (typeof this.onStatsUpdated === 'function') this.onStatsUpdated();

    this.audioEngine.playSfx('correct');

    const banner = document.getElementById('prac-feedback-banner');
    const fbText = document.getElementById('prac-feedback-text');
    const fbActions = document.getElementById('prac-feedback-actions');
    banner.className = 'feedback-banner ok';
    fbText.textContent = successText;

    if (showBlendDemoBtn) {
      fbActions.innerHTML = `<button id="btn-prac-demo" type="button" class="btn btn-sm btn-success">🔊 逐音拼讀示範</button>`;
      document.getElementById('btn-prac-demo').addEventListener('click', () => this.playDemo());
    } else {
      fbActions.innerHTML = '';
    }
    this.renderCurrent();
  }

  checkCurrentQuestion() {
    const q = this.state.questions[this.state.currentIndex];
    if (!q || q.solved) return;

    const banner = document.getElementById('prac-feedback-banner');
    const fbText = document.getElementById('prac-feedback-text');
    const fbActions = document.getElementById('prac-feedback-actions');

    // 聽音積木拼回單字檢核
    if (q.qType === 'reverse_spelling') {
      if (q.slots.some(sl => !sl.placedBlock)) {
        banner.className = 'feedback-banner warn';
        fbText.textContent = '⚠️ 還有積木槽沒放滿喔！點下方積木即可依序放入。';
        fbActions.innerHTML = '';
        this.audioEngine.playSfx('wrong');
        return;
      }

      let allCorrect = true;
      const wrongPids = [];
      q.slots.forEach(sl => {
        if (sl.placedBlock.text.toLowerCase() === sl.expectedText.toLowerCase()) {
          sl.status = 'correct';
          sl.locked = true;
        } else {
          sl.status = 'wrong';
          allCorrect = false;
          if (sl.expectedPhoneme) wrongPids.push(sl.expectedPhoneme);
        }
      });

      if (allCorrect) {
        this._markQuestionSolved(
          q,
          `🧱 拼字成功！ ${q.wordObj.word} ${this.getWordPhonetic(q.wordObj)}（${q.wordObj.zh}）`,
          { showBlendDemoBtn: true }
        );
        setTimeout(() => this._playBuilderHighlightDemo(q), 340);
      } else {
        this._recordWrongAttempt(q, wrongPids);
        banner.className = 'feedback-banner err';
        fbText.textContent = '💡 紅色積木不太對喔，正確的積木已為你鎖定！可按「一鍵退回錯卡」再拼一次。';
        fbActions.innerHTML = '';
        this.renderCurrent();
      }
      return;
    }

    // 原有 3 種題型檢核
    if (q.slots.some(sl => !sl.filled)) {
      banner.className = 'feedback-banner warn';
      fbText.textContent = '⚠️ 還有空格尚未填入音標喔！';
      fbActions.innerHTML = '';
      this.audioEngine.playSfx('wrong');
      return;
    }

    let allCorrect = true;
    const wrongPids = [];
    q.slots.forEach(sl => {
      if (sl.prefilled) return;
      if (sl.filled === sl.expected) {
        sl.status = 'correct';
        sl.locked = true;
      } else {
        sl.status = 'wrong';
        allCorrect = false;
        wrongPids.push(sl.expected);
      }
    });

    if (allCorrect) {
      const info = q.qType === 'grapheme'
        ? `${q.grapheme} → ${this.getSymbol(q.targetPhoneme)}`
        : `${q.wordObj.word} ${this.getWordPhonetic(q.wordObj)}（${q.wordObj.zh}）`;
      this._markQuestionSolved(q, `🎉 全對過關！ ${info}`, { showBlendDemoBtn: true });
      setTimeout(() => this.playDemo(), 360);
    } else {
      this._recordWrongAttempt(q, wrongPids);
      banner.className = 'feedback-banner err';
      fbText.textContent = '💡 紅色格子不太正確，正確格已為你鎖定！可按「一鍵退回錯卡」重作。';
      fbActions.innerHTML = '';
      this.renderCurrent();
    }
  }

  async playDemo() {
    const q = this.state.questions[this.state.currentIndex];
    if (!q) return;
    if (q.qType === 'grapheme') {
      await this.audioEngine.playPhoneme(q.targetPhoneme);
    } else if (q.qType === 'reverse_spelling') {
      await this._playBuilderHighlightDemo(q);
    } else if (q.wordObj) {
      await this.audioEngine.playBlending(q.wordObj);
      if (this.state.questions[this.state.currentIndex] === q) {
        this._triggerPracticeVisualMotion();
      }
    }
  }

  nextQuestion() {
    this.audioEngine.stopAll();
    if (this.state.currentIndex < this.state.questions.length - 1) {
      this.state.currentIndex += 1;
      this.state.selectedOptionId = null;
      this.state.selectedTileUid = null;
      document.getElementById('prac-feedback-banner').classList.add('hidden');
      this.renderCurrent();
      if (this.state.assistMode === 'practice' && ['reverse_spelling', 'minimal_pair', 'syllable'].includes(this.state.type)) {
        setTimeout(() => this.playPrompt(false), 240);
      }
    } else {
      this.state.roundFinished = true;
      this.storage.recordPracticeRoundComplete();
      this.storage.recordModeStats(this.state.type, { roundDone: true });
      this.renderSummary();
    }
  }

  renderSummary() {
    document.getElementById('prac-active-area').classList.add('hidden');
    document.getElementById('prac-summary-area').classList.remove('hidden');
    document.getElementById('prac-streak-banner')?.classList.add('hidden');

    const total = this.state.questions.length || 1;
    const score = this.state.score;
    const pct = Math.round((score / total) * 100);

    document.getElementById('summary-stars').textContent = pct >= 90 ? '⭐⭐⭐' : (pct >= 60 ? '⭐⭐' : '⭐');
    document.getElementById('summary-stats').textContent =
      `一次答對：${score} / ${total} 題（正確率 ${pct}%）｜本回最高連勝：${this.state.maxStreakInRound} 題`;

    // 解鎖可愛徽章（正式學生寫入紀錄，遊客模式當場展示效果；避免重繪結算頁重複觸發）
    if (!this.state.roundStickerResult) {
      const gami = this.storage.getGamificationState();
      const totalRounds = this.storage.getPracticeUsageSummary().roundsCompleted;
      const picked = pickUnlockedSticker(gami.stickers, {
        mode: this.state.type,
        pct,
        maxStreakInRound: this.state.maxStreakInRound,
        hadWrongFixed: this.state.wrongRecords.length > 0,
        totalRounds
      });
      if (picked.sticker) {
        this.storage.unlockSticker(picked.sticker.id);
      }
      this.state.roundStickerResult = picked;
    }

    const { sticker, isNew } = this.state.roundStickerResult;
    if (sticker) {
      const box = document.getElementById('summary-sticker-box');
      if (box) {
        box.classList.remove('hidden');
        document.getElementById('summary-sticker-icon').textContent = sticker.icon;
        document.getElementById('summary-sticker-tag').textContent = isNew
          ? (this.storage.isGuestMode() ? '🎉 遊客體驗解鎖徽章' : '🎉 恭喜解鎖新徽章！')
          : '🌟 獲得本回合榮譽徽章';
        document.getElementById('summary-sticker-name').textContent = sticker.name;
        document.getElementById('summary-sticker-desc').textContent = sticker.desc;
      }
      this.refreshGamificationPills();
    }

    // 選配：自動背景回傳至老師的 Google 試算表（每回合僅送出一次，未設定時靜默略過）
    if (!this.state.roundSynced) {
      this.state.roundSynced = true;
      const wrongWordsList = this.state.wrongRecords.map(q => q.wordObj?.word || q.grapheme).filter(Boolean);
      this.storage.syncRoundToGoogleSheets({
        mode: this.state.type,
        modeLabel: MODE_LABELS[this.state.type] || this.state.type,
        score,
        total,
        pct,
        bestStreak: this.state.maxStreakInRound,
        stickerName: sticker ? `${sticker.icon} ${sticker.name}` : '',
        wrongWords: wrongWordsList
      }).then(res => {
        if (res && res.sent) {
          this.showToast('☁️ 本回合練習紀錄已自動回傳至 Barry 老師的 Google 試算表！', 'ok');
        } else if (res && res.reason && res.reason !== 'not_configured') {
          this.showToast(`⚠️ 成績雲端回傳未成功：${res.message || res.reason}（本機紀錄已保存）`, 'warn');
        }
      });
    }

    // 錯題列表與溫柔回鍋按鈕
    const wrongs = this.state.wrongRecords;
    const wrongSec = document.getElementById('summary-wrong-section');
    const retryBtn = document.getElementById('btn-retry-wrong');
    const retryBuilderBtn = document.getElementById('btn-retry-wrong-builder');

    if (wrongs.length > 0) {
      wrongSec.classList.remove('hidden');
      retryBtn.classList.remove('hidden');
      const hasWrongWords = wrongs.some(q => q.wordObj);
      if (retryBuilderBtn) retryBuilderBtn.classList.toggle('hidden', !hasWrongWords);

      const listEl = document.getElementById('summary-wrong-list');
      listEl.innerHTML = wrongs.map((q, idx) => {
        if (q.qType === 'grapheme') {
          return `<div class="wrong-item">
            <div>
              <strong>${q.grapheme}</strong>
              <span class="phonetic-font" style="color:var(--primary); font-weight:800; margin-left:8px;">${this.getSymbol(q.targetPhoneme)}</span>
            </div>
            <button type="button" class="btn btn-sm" data-replay-idx="${idx}">🔊 聽單音</button>
          </div>`;
        }
        return `<div class="wrong-item">
          <div>
            <strong>${q.wordObj.word}</strong>
            <span class="phonetic-font" style="color:var(--primary); font-weight:800; margin-left:8px;">${this.getWordPhonetic(q.wordObj)}</span>
            <span style="color:var(--text-muted); font-size:0.84rem; margin-left:8px;">${q.wordObj.zh}</span>
          </div>
          <button type="button" class="btn btn-sm" data-replay-idx="${idx}">🔊 聽單字</button>
        </div>`;
      }).join('');

      listEl.querySelectorAll('[data-replay-idx]').forEach(btn => {
        btn.addEventListener('click', () => {
          const item = wrongs[parseInt(btn.dataset.replayIdx, 10)];
          if (!item) return;
          if (item.qType === 'grapheme') this.audioEngine.playPhoneme(item.targetPhoneme);
          else if (item.wordObj) this.audioEngine.playWord(item.wordObj);
        });
      });
    } else {
      wrongSec.classList.add('hidden');
      retryBtn.classList.add('hidden');
      if (retryBuilderBtn) retryBuilderBtn.classList.add('hidden');
    }
  }
}
