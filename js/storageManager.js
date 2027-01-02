/**
 * StorageManager — localStorage 持久化、多班級進度管理、三區學習歷程、6 關 300 字測驗與師生換機碼（免後端）
 *
 * 換機碼格式：{TYPE}1-{FLAG}{BASE64URL}-{CHECKSUM4}
 *   TYPE: TCH (老師全部班級) | CLS (單一班級交接/學生範圍派發) | STU (學生個人紀錄)
 *   FLAG: z (deflate-raw 壓縮) | r (未壓縮 UTF-8 降級)
 *   CHECKSUM4: 4 碼 FNV-1a 十六進位校驗碼
 */

const STORAGE_KEY = 'phonics_classroom_v1';
const SCHEMA_VERSION = 3;
const EXAM_STAGE_COUNT = 6;
const EXAM_STAGE_SIZE = 50;
const MAX_LOCAL_STUDENTS = 40;

function nowTs() {
  return Date.now();
}

function makeId(prefix = 'cls') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function defaultBookmark() {
  return {
    category: 'short_vowel',
    phonemeId: 'ae',
    spellingFilter: 'ALL',
    wordId: 'cap',
    viewMode: 'card',
    phoneticSystem: 'kk',
    speechRate: 1.0
  };
}

function defaultTeachingUsage(phonemeCount) {
  return {
    explored: '0'.repeat(phonemeCount), // 44 chars of '0'|'1'
    heardWords: [],                     // unique word IDs heard in teaching view
    blendCount: 0
  };
}

function defaultPracticeUsage() {
  return {
    roundsCompleted: 0,
    questionsSolved: 0,
    firstTryCorrect: 0
  };
}

function defaultExamStages() {
  return Array.from({ length: EXAM_STAGE_COUNT }, () => ({
    answers: '.'.repeat(EXAM_STAGE_SIZE), // '.'=未答, '2'=一次全對(2分), '1'=訂正過關(1分)
    completedAt: null
  }));
}

function defaultCertProfile() {
  return {
    studentName: '',
    classLabel: '',
    teacherNote: ''
  };
}

function normalizeModeStats(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!v || typeof v !== 'object') continue;
    out[k] = {
      rounds: Math.max(0, Number(v.rounds) || 0),
      solved: Math.max(0, Number(v.solved) || 0),
      firstTry: Math.max(0, Number(v.firstTry) || 0)
    };
  }
  return out;
}

function normalizeStickers(raw) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter(x => typeof x === 'string' && x.trim()))];
}

function createStudentProfile(phonemeCount, overrides = {}) {
  const className = String(overrides.className || '').trim();
  const seatNo = String(overrides.seatNo || '').trim();
  const name = String(overrides.name || '自學學生').trim() || '自學學生';
  return {
    id: overrides.id || makeId('stu'),
    className,
    seatNo,
    name,
    phoneticSystem: overrides.phoneticSystem === 'ipa' ? 'ipa' : 'kk',
    speechRate: Number(overrides.speechRate) === 0.75 ? 0.75 : 1.0,
    stats: (overrides.stats && typeof overrides.stats === 'object') ? { ...overrides.stats } : {},
    wrongWordIds: Array.isArray(overrides.wrongWordIds) ? [...new Set(overrides.wrongWordIds.filter(Boolean))] : [],
    wrongPhonemeIds: Array.isArray(overrides.wrongPhonemeIds) ? [...new Set(overrides.wrongPhonemeIds.filter(Boolean))] : [],
    syncedClass: overrides.syncedClass || null,
    teachingUsage: normalizeTeachingUsage(overrides.teachingUsage, phonemeCount),
    practiceUsage: normalizePracticeUsage(overrides.practiceUsage),
    examStages: normalizeExamStages(overrides.examStages),
    certProfile: {
      ...defaultCertProfile(),
      ...(overrides.certProfile || {}),
      studentName: (overrides.certProfile && overrides.certProfile.studentName) || name,
      classLabel: (overrides.certProfile && overrides.certProfile.classLabel) || (className ? `${className}${seatNo ? ` ${seatNo}號` : ''}` : '')
    },
    // 新增選填欄位（與舊紀錄完全相容）
    streakCount: Math.max(0, Number(overrides.streakCount) || 0),
    bestStreak: Math.max(0, Number(overrides.bestStreak) || 0),
    stickers: normalizeStickers(overrides.stickers),
    modeStats: normalizeModeStats(overrides.modeStats),
    updatedAt: overrides.updatedAt || nowTs(),
    lastExportedAt: overrides.lastExportedAt || null
  };
}

function normalizeBitString(str, len, allowedRe, fillChar) {
  if (typeof str !== 'string') return fillChar.repeat(len);
  const cleaned = str.replace(allowedRe, '');
  if (cleaned.length >= len) return cleaned.slice(0, len);
  return cleaned.padEnd(len, fillChar);
}

function normalizeTeachingUsage(raw, phonemeCount) {
  const def = defaultTeachingUsage(phonemeCount);
  if (!raw || typeof raw !== 'object') return def;
  return {
    explored: normalizeBitString(raw.explored, phonemeCount, /[^01]/g, '0'),
    heardWords: Array.isArray(raw.heardWords) ? [...new Set(raw.heardWords.filter(Boolean))] : [],
    blendCount: Math.max(0, Number(raw.blendCount) || 0)
  };
}

function normalizePracticeUsage(raw) {
  const def = defaultPracticeUsage();
  if (!raw || typeof raw !== 'object') return def;
  return {
    roundsCompleted: Math.max(0, Number(raw.roundsCompleted) || 0),
    questionsSolved: Math.max(0, Number(raw.questionsSolved) || 0),
    firstTryCorrect: Math.max(0, Number(raw.firstTryCorrect) || 0)
  };
}

function normalizeExamStages(raw) {
  const def = defaultExamStages();
  if (!Array.isArray(raw)) return def;
  return def.map((fallback, idx) => {
    const item = raw[idx];
    if (!item || typeof item !== 'object') return fallback;
    return {
      answers: normalizeBitString(item.answers, EXAM_STAGE_SIZE, /[^.12]/g, '.'),
      completedAt: item.completedAt || null
    };
  });
}

function createClassRecord(name, phonemeCount, overrides = {}) {
  return {
    id: overrides.id || makeId('cls'),
    name: name || '示範班級',
    progress: normalizeBitString(overrides.progress, phonemeCount, /[^012]/g, '0'),
    note: overrides.note || '',
    bookmark: { ...defaultBookmark(), ...(overrides.bookmark || {}) },
    weakPhonemes: { ...(overrides.weakPhonemes || {}) },
    teachingUsage: normalizeTeachingUsage(overrides.teachingUsage, phonemeCount),
    practiceUsage: normalizePracticeUsage(overrides.practiceUsage),
    examStages: normalizeExamStages(overrides.examStages),
    certProfile: { ...defaultCertProfile(), ...(overrides.certProfile || {}) },
    streakCount: Math.max(0, Number(overrides.streakCount) || 0),
    bestStreak: Math.max(0, Number(overrides.bestStreak) || 0),
    stickers: normalizeStickers(overrides.stickers),
    modeStats: normalizeModeStats(overrides.modeStats),
    updatedAt: overrides.updatedAt || nowTs(),
    lastExportedAt: overrides.lastExportedAt || null
  };
}

function fnv1aHex4(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) & 0xffff).toString(16).padStart(4, '0').toUpperCase();
}

function bytesToBase64Url(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url) {
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function compressDeflateRaw(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const res = new Response(cs.readable);
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('此瀏覽器不支援解壓縮此換機碼，請改用新版瀏覽器或 .json 備份檔。');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const res = new Response(ds.readable);
  return new Uint8Array(await res.arrayBuffer());
}

export class StorageManager {
  constructor(phonemes) {
    this.phonemes = phonemes;
    this.phonemeIds = phonemes.map(p => p.id);
    this.phonemeIndex = new Map(this.phonemeIds.map((id, idx) => [id, idx]));
    this._guestProfile = createStudentProfile(this.phonemeIds.length, {
      id: 'guest',
      name: '遊客',
      className: '體驗模式'
    });
    this.data = this._load();
  }

  _defaultState() {
    const n = this.phonemeIds.length;
    const first = createClassRecord('示範班級', n, { id: 'cls_default' });
    return {
      schemaVersion: SCHEMA_VERSION,
      role: 'teacher',
      activeClassId: first.id,
      classes: [first],
      student: createStudentProfile(n, { id: 'stu_default', name: '自學學生' }),
      // 新增選填欄位：本機 40 人學生紀錄庫、遊客狀態與 Google 試算表回傳網址
      studentRoster: [],
      activeStudentId: null,
      guestMode: false,
      cloudConfig: {
        sheetsWebhookUrl: ''
      }
    };
  }

  _normalizeProgress(str) {
    return normalizeBitString(str, this.phonemeIds.length, /[^012]/g, '0');
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this._defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return this._defaultState();

      const n = this.phonemeIds.length;
      const def = this._defaultState();
      const classes = Array.isArray(parsed.classes) && parsed.classes.length > 0
        ? parsed.classes.map(c => createClassRecord(c.name, n, c))
        : def.classes;

      const activeClassId = classes.some(c => c.id === parsed.activeClassId)
        ? parsed.activeClassId
        : classes[0].id;

      const stuRaw = parsed.student || {};
      const stu = createStudentProfile(n, stuRaw);
      if (stu.syncedClass && stu.syncedClass.progress) {
        stu.syncedClass.progress = this._normalizeProgress(stu.syncedClass.progress);
      }

      const roster = Array.isArray(parsed.studentRoster)
        ? parsed.studentRoster.slice(0, MAX_LOCAL_STUDENTS).map(item => {
            const sp = createStudentProfile(n, item);
            if (sp.syncedClass && sp.syncedClass.progress) {
              sp.syncedClass.progress = this._normalizeProgress(sp.syncedClass.progress);
            }
            return sp;
          })
        : [];

      const activeStudentId = roster.some(s => s.id === parsed.activeStudentId)
        ? parsed.activeStudentId
        : null;

      const cloudConfig = {
        sheetsWebhookUrl: String(parsed.cloudConfig?.sheetsWebhookUrl || '').trim()
      };

      return {
        schemaVersion: SCHEMA_VERSION,
        role: parsed.role === 'student' ? 'student' : 'teacher',
        activeClassId,
        classes,
        student: stu,
        studentRoster: roster,
        activeStudentId,
        guestMode: Boolean(parsed.guestMode),
        cloudConfig
      };
    } catch {
      return this._defaultState();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota / private browsing storage restrictions
    }
  }

  /** 取得目前作用中紀錄載體（老師為目前班級、遊客為暫存檔、登入學生為 40 人紀錄庫對應檔案） */
  _activeProfile() {
    if (this.data.role === 'teacher') return this.getActiveClass();
    return this.getStudent();
  }

  // ==================== 角色與全域偏好 ====================

  getRole() {
    return this.data.role;
  }

  setRole(role) {
    this.data.role = role === 'student' ? 'student' : 'teacher';
    this.save();
  }

  getActiveClass() {
    return this.data.classes.find(c => c.id === this.data.activeClassId) || this.data.classes[0];
  }

  getClasses() {
    return this.data.classes;
  }

  getStudent() {
    if (this.data.guestMode) {
      return this._guestProfile;
    }
    if (this.data.activeStudentId) {
      const found = this.data.studentRoster.find(s => s.id === this.data.activeStudentId);
      if (found) return found;
    }
    return this.data.student;
  }

  isGuestMode() {
    return this.data.role === 'student' && Boolean(this.data.guestMode);
  }

  getStudentRoster() {
    return this.data.studentRoster || [];
  }

  getMaxLocalStudents() {
    return MAX_LOCAL_STUDENTS;
  }

  getActiveStudentLabel() {
    if (this.data.role !== 'student') return '';
    if (this.data.guestMode) return '🎈 遊客體驗中';
    const stu = this.getStudent();
    const parts = [];
    if (stu.className) parts.push(`${stu.className}班`);
    if (stu.seatNo) parts.push(`${stu.seatNo}號`);
    parts.push(stu.name || '自學學生');
    return parts.join(' ');
  }

  /**
   * 班級＋座號＋姓名登入（若本機 40 人庫已有紀錄即自動切換，否則建立新檔）
   */
  loginStudent({ className = '', seatNo = '', name = '' }) {
    const cls = String(className || '').trim().replace(/班$/, '');
    const seat = String(seatNo || '').trim().replace(/號$/, '');
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return { ok: false, message: '請輸入學生姓名喔！' };
    }

    const roster = this.data.studentRoster;
    const existing = roster.find(
      s => s.className === cls && s.seatNo === seat && s.name === cleanName
    );
    if (existing) {
      this.data.activeStudentId = existing.id;
      this.data.guestMode = false;
      this.data.role = 'student';
      existing.updatedAt = nowTs();
      this.save();
      return { ok: true, isNew: false, student: existing, message: `歡迎回來，${this.getActiveStudentLabel()}！` };
    }

    if (roster.length >= MAX_LOCAL_STUDENTS) {
      return {
        ok: false,
        message: `本機紀錄庫已達上限 ${MAX_LOCAL_STUDENTS} 人，請先匯出 JSON 備份或刪除舊紀錄再新增。`
      };
    }

    const created = createStudentProfile(this.phonemeIds.length, {
      className: cls,
      seatNo: seat,
      name: cleanName
    });
    roster.unshift(created);
    this.data.activeStudentId = created.id;
    this.data.guestMode = false;
    this.data.role = 'student';
    this.save();
    return { ok: true, isNew: true, student: created, message: `已建立新檔案：${this.getActiveStudentLabel()}！` };
  }

  switchStudentById(studentId) {
    const found = this.data.studentRoster.find(s => s.id === studentId);
    if (!found) return false;
    this.data.activeStudentId = found.id;
    this.data.guestMode = false;
    this.data.role = 'student';
    found.updatedAt = nowTs();
    this.save();
    return true;
  }

  enterGuestMode() {
    this._guestProfile = createStudentProfile(this.phonemeIds.length, {
      id: 'guest',
      name: '遊客',
      className: '體驗模式'
    });
    this.data.guestMode = true;
    this.data.role = 'student';
    this.save();
  }

  deleteStudentFromRoster(studentId) {
    const idx = this.data.studentRoster.findIndex(s => s.id === studentId);
    if (idx === -1) return false;
    this.data.studentRoster.splice(idx, 1);
    if (this.data.activeStudentId === studentId) {
      this.data.activeStudentId = this.data.studentRoster[0]?.id || null;
    }
    this.save();
    return true;
  }

  // ==================== 連勝、徽章與各模式統計（選填欄位擴充） ====================

  getGamificationState() {
    const prof = this._activeProfile();
    return {
      streakCount: Math.max(0, Number(prof.streakCount) || 0),
      bestStreak: Math.max(0, Number(prof.bestStreak) || 0),
      stickers: normalizeStickers(prof.stickers),
      modeStats: normalizeModeStats(prof.modeStats)
    };
  }

  updateStreak(isFirstTryCorrect) {
    const prof = this._activeProfile();
    if (isFirstTryCorrect) {
      prof.streakCount = (Number(prof.streakCount) || 0) + 1;
      prof.bestStreak = Math.max(Number(prof.bestStreak) || 0, prof.streakCount);
    } else {
      prof.streakCount = 0;
    }
    prof.updatedAt = nowTs();
    if (!this.isGuestMode()) this.save();
    return { streakCount: prof.streakCount, bestStreak: prof.bestStreak };
  }

  unlockSticker(stickerId) {
    if (!stickerId) return false;
    const prof = this._activeProfile();
    if (!Array.isArray(prof.stickers)) prof.stickers = [];
    const isNew = !prof.stickers.includes(stickerId);
    if (isNew) {
      prof.stickers.push(stickerId);
      prof.updatedAt = nowTs();
      if (!this.isGuestMode()) this.save();
    }
    return isNew;
  }

  recordModeStats(modeKey, { solved = 0, firstTry = 0, roundDone = false } = {}) {
    if (!modeKey) return;
    const prof = this._activeProfile();
    if (!prof.modeStats || typeof prof.modeStats !== 'object') prof.modeStats = {};
    if (!prof.modeStats[modeKey]) {
      prof.modeStats[modeKey] = { rounds: 0, solved: 0, firstTry: 0 };
    }
    prof.modeStats[modeKey].solved += Math.max(0, Number(solved) || 0);
    prof.modeStats[modeKey].firstTry += Math.max(0, Number(firstTry) || 0);
    if (roundDone) prof.modeStats[modeKey].rounds += 1;
    prof.updatedAt = nowTs();
    if (!this.isGuestMode()) this.save();
  }

  // ==================== 選配 Google 試算表雲端回傳 ====================

  static validateSheetsWebhookUrl(url) {
    const clean = String(url || '').trim();
    if (!clean) return { ok: true, empty: true, url: '' };
    if (/^https:\/\/docs\.google\.com\/spreadsheets\//i.test(clean)) {
      return {
        ok: false,
        reason: 'sheet_page_url',
        message: '這是試算表網頁連結，請改貼 Apps Script 部署後的網頁應用程式網址（結尾為 /exec）'
      };
    }
    if (!/^https:\/\/script\.google\.com\//i.test(clean)) {
      return {
        ok: false,
        reason: 'invalid_host',
        message: '網址需為 Google Apps Script 網頁應用程式（https://script.google.com/macros/s/.../exec）'
      };
    }
    if (/\/dev(\?.*)?$/i.test(clean) || /\/edit(\?.*)?$/i.test(clean)) {
      return {
        ok: false,
        reason: 'not_exec_url',
        message: '請勿貼上測試版（/dev）或編輯器（/edit）網址，請貼上「新增部署作業」產生的 /exec 網址'
      };
    }
    if (!/^https:\/\/script\.google\.com\/(a\/macros\/[^/]+\/|macros\/)s\/[^/]+\/exec(\?.*)?$/i.test(clean)) {
      return {
        ok: false,
        reason: 'invalid_format',
        message: '網址格式不完整，正確格式應類似 https://script.google.com/macros/s/.../exec'
      };
    }
    return { ok: true, empty: false, url: clean };
  }

  getSheetsWebhookUrl() {
    return String(this.data.cloudConfig?.sheetsWebhookUrl || '').trim();
  }

  setSheetsWebhookUrl(url) {
    if (!this.data.cloudConfig) this.data.cloudConfig = { sheetsWebhookUrl: '' };
    this.data.cloudConfig.sheetsWebhookUrl = String(url || '').trim();
    this.save();
  }

  async syncRoundToGoogleSheets(payload, overrideUrl = null) {
    const rawUrl = overrideUrl !== null ? overrideUrl : this.getSheetsWebhookUrl();
    const check = StorageManager.validateSheetsWebhookUrl(rawUrl);
    if (!check.ok) {
      return { sent: false, reason: check.reason, message: check.message };
    }
    if (check.empty) {
      return { sent: false, reason: 'not_configured' };
    }
    const stu = this.getStudent();
    const body = {
      className: this.data.role === 'teacher' ? this.getActiveClass().name : (this.isGuestMode() ? '遊客' : (stu.className || '')),
      seatNo: this.data.role === 'student' && !this.isGuestMode() ? (stu.seatNo || '') : '',
      studentName: this.data.role === 'teacher' ? '老師課堂示範' : (this.isGuestMode() ? '遊客體驗' : (stu.name || '自學學生')),
      ...payload
    };
    try {
      // 使用 text/plain 屬於 CORS 簡單請求（免 OPTIONS preflight），
      // Apps Script 設為「所有人 Anyone」時會經 302 回傳可讀取的 JSON { ok: true }
      const res = await fetch(check.url, {
        method: 'POST',
        mode: 'cors',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body)
      });
      const text = await res.text();
      let parsed = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
      if (!res.ok) {
        return { sent: false, reason: 'http_error', message: `伺服器回傳 HTTP ${res.status}` };
      }
      if (parsed && parsed.ok === false) {
        return { sent: false, reason: 'script_error', message: parsed.error || 'Apps Script 執行發生錯誤' };
      }
      if (parsed && parsed.ok === true) {
        return { sent: true, verified: true };
      }
      // 若回傳 HTML（例如被導向 Google 登入頁或授權提醒）代表尚未設為「所有人」存取
      if (/<!doctype|<html/i.test(text)) {
        return {
          sent: false,
          reason: 'auth_required',
          message: '回傳結果為網頁而非 JSON，請確認部署權限「誰可以存取」已設為「所有人（Anyone）」'
        };
      }
      return { sent: true, verified: false };
    } catch {
      return {
        sent: false,
        reason: 'network_or_cors',
        message: '無法連線至 Google 試算表，請檢查網路，並確認 Apps Script 部署權限為「所有人（Anyone）」且網址結尾為 /exec'
      };
    }
  }

  async testGoogleSheetsConnection(overrideUrl = null) {
    const rawUrl = overrideUrl !== null ? overrideUrl : this.getSheetsWebhookUrl();
    const check = StorageManager.validateSheetsWebhookUrl(rawUrl);
    if (!check.ok) {
      return { ok: false, step: 'validate', message: check.message };
    }
    if (check.empty) {
      return { ok: false, step: 'validate', message: '請先貼上 Google Apps Script 網頁應用程式網址（/exec）。' };
    }

    // 步驟 1：GET 檢查 doGet() 是否可公開存取並回傳就緒 JSON
    try {
      const getRes = await fetch(check.url, { method: 'GET', mode: 'cors', redirect: 'follow' });
      const getText = await getRes.text();
      let getJson = null;
      try {
        getJson = JSON.parse(getText);
      } catch {
        getJson = null;
      }
      if (!getRes.ok || !getJson || getJson.ok !== true) {
        return {
          ok: false,
          step: 'get',
          message: 'GET 檢查失敗：請確認已貼上完整 google-sheets-script.gs 並將部署權限設為「所有人（Anyone）」。'
        };
      }
    } catch {
      return {
        ok: false,
        step: 'get',
        message: '無法連線至網址：請檢查網路連線，並確認部署「誰可以存取」設為「所有人（Anyone）」且結尾為 /exec。'
      };
    }

    // 步驟 2：POST 寫入一筆測試紀錄驗證 doPost() 寫入試算表權限
    const postRes = await this.syncRoundToGoogleSheets({
      className: '系統測試',
      seatNo: '00',
      studentName: '連線測試（可刪除）',
      mode: 'connection_test',
      modeLabel: '🧪 試算表連線測試',
      score: 10,
      total: 10,
      pct: 100,
      bestStreak: 10,
      stickerName: '✅ 連線成功',
      wrongWords: []
    }, check.url);

    if (!postRes.sent) {
      return {
        ok: false,
        step: 'post',
        message: `GET 通過但 POST 寫入失敗：${postRes.message || postRes.reason}`
      };
    }
    return {
      ok: true,
      step: 'post',
      message: '🎉 測試成功！已實際寫入一筆「🧪 試算表連線測試」紀錄，請開啟 Google 試算表「練習紀錄」分頁確認。'
    };
  }

  getCurrentPrefs() {
    if (this.data.role === 'teacher') {
      const cls = this.getActiveClass();
      return {
        phoneticSystem: cls.bookmark.phoneticSystem || 'kk',
        speechRate: cls.bookmark.speechRate || 1.0
      };
    }
    const stu = this.getStudent();
    return {
      phoneticSystem: stu.phoneticSystem || 'kk',
      speechRate: stu.speechRate || 1.0
    };
  }

  setCurrentPrefs({ phoneticSystem, speechRate }) {
    if (this.data.role === 'teacher') {
      const cls = this.getActiveClass();
      if (phoneticSystem) cls.bookmark.phoneticSystem = phoneticSystem;
      if (speechRate) cls.bookmark.speechRate = speechRate;
      cls.updatedAt = nowTs();
    } else {
      const stu = this.getStudent();
      if (phoneticSystem) stu.phoneticSystem = phoneticSystem;
      if (speechRate) stu.speechRate = speechRate;
      stu.updatedAt = nowTs();
    }
    if (!this.isGuestMode()) this.save();
  }

  // ==================== 老師多班級管理 ====================

  setActiveClass(classId) {
    if (!this.data.classes.some(c => c.id === classId)) return false;
    this.data.activeClassId = classId;
    this.save();
    return true;
  }

  createClass(name) {
    const clean = (name || '').trim() || `新班級 ${this.data.classes.length + 1}`;
    const cls = createClassRecord(clean, this.phonemeIds.length);
    this.data.classes.push(cls);
    this.data.activeClassId = cls.id;
    this.save();
    return cls;
  }

  renameClass(classId, newName) {
    const cls = this.data.classes.find(c => c.id === classId);
    const clean = (newName || '').trim();
    if (!cls || !clean) return false;
    cls.name = clean;
    cls.updatedAt = nowTs();
    this.save();
    return true;
  }

  duplicateClass(classId) {
    const src = this.data.classes.find(c => c.id === classId);
    if (!src) return null;
    const copy = createClassRecord(`${src.name} (複製)`, this.phonemeIds.length, {
      progress: src.progress,
      note: src.note,
      bookmark: { ...src.bookmark },
      weakPhonemes: { ...src.weakPhonemes },
      teachingUsage: {
        explored: src.teachingUsage.explored,
        heardWords: [...src.teachingUsage.heardWords],
        blendCount: src.teachingUsage.blendCount
      },
      practiceUsage: { ...src.practiceUsage },
      examStages: src.examStages.map(st => ({ ...st }))
    });
    this.data.classes.push(copy);
    this.data.activeClassId = copy.id;
    this.save();
    return copy;
  }

  deleteClass(classId) {
    if (this.data.classes.length <= 1) return false;
    const idx = this.data.classes.findIndex(c => c.id === classId);
    if (idx === -1) return false;
    this.data.classes.splice(idx, 1);
    if (this.data.activeClassId === classId) {
      this.data.activeClassId = this.data.classes[0].id;
    }
    this.save();
    return true;
  }

  updateBookmark(partial) {
    const cls = this.getActiveClass();
    cls.bookmark = { ...cls.bookmark, ...partial };
    cls.updatedAt = nowTs();
    this.save();
  }

  updateClassNote(classId, note) {
    const cls = this.data.classes.find(c => c.id === classId) || this.getActiveClass();
    cls.note = String(note || '').slice(0, 240);
    cls.updatedAt = nowTs();
    this.save();
  }

  // ==================== 44 音素教學進度 ====================

  getPhonemeStatus(phonemeId, classObj = null) {
    const idx = this.phonemeIndex.get(phonemeId);
    if (idx === undefined) return 0;
    const target = classObj || (this.data.role === 'teacher' ? this.getActiveClass() : this.getStudent().syncedClass);
    if (!target || !target.progress) return 0;
    return parseInt(target.progress[idx] || '0', 10) || 0;
  }

  setPhonemeStatus(phonemeId, status) {
    const idx = this.phonemeIndex.get(phonemeId);
    if (idx === undefined) return;
    const s = Math.max(0, Math.min(2, Number(status) || 0));
    const cls = this.getActiveClass();
    cls.progress = cls.progress.slice(0, idx) + String(s) + cls.progress.slice(idx + 1);
    cls.updatedAt = nowTs();
    this.save();
  }

  cyclePhonemeStatus(phonemeId) {
    const cur = this.getPhonemeStatus(phonemeId, this.getActiveClass());
    const next = (cur + 1) % 3;
    this.setPhonemeStatus(phonemeId, next);
    return next;
  }

  getProgressSummary(classObj = null) {
    const target = classObj || this.getActiveClass();
    const prog = target?.progress || '';
    let done = 0;
    let inProgress = 0;
    for (let i = 0; i < prog.length; i++) {
      if (prog[i] === '2') done++;
      else if (prog[i] === '1') inProgress++;
    }
    return { done, inProgress, total: this.phonemeIds.length };
  }

  getTaughtPhonemeIds() {
    const target = this.data.role === 'teacher' ? this.getActiveClass() : this.getStudent().syncedClass;
    if (!target || !target.progress) return [];
    const out = [];
    for (let i = 0; i < this.phonemeIds.length; i++) {
      const ch = target.progress[i];
      if (ch === '1' || ch === '2') out.push(this.phonemeIds[i]);
    }
    return out;
  }

  getActiveScopeLabel() {
    if (this.data.role === 'teacher') {
      return this.getActiveClass().name;
    }
    const sc = this.getStudent().syncedClass;
    return sc ? sc.name : null;
  }

  // ==================== 三區使用紀錄（教學區 / 練習區 / 測驗區） ====================

  recordTeachingActivity({ phonemeId = null, wordId = null, blended = false } = {}) {
    const prof = this._activeProfile();
    const tu = prof.teachingUsage;
    let changed = false;

    if (phonemeId && this.phonemeIndex.has(phonemeId)) {
      const idx = this.phonemeIndex.get(phonemeId);
      if (tu.explored[idx] !== '1') {
        tu.explored = tu.explored.slice(0, idx) + '1' + tu.explored.slice(idx + 1);
        changed = true;
      }
    }
    if (wordId && !tu.heardWords.includes(wordId)) {
      tu.heardWords.push(wordId);
      changed = true;
    }
    if (blended) {
      tu.blendCount += 1;
      changed = true;
    }
    if (changed) {
      prof.updatedAt = nowTs();
      this.save();
    }
  }

  getTeachingUsageSummary() {
    const prof = this._activeProfile();
    const tu = prof.teachingUsage;
    let exploredCount = 0;
    for (let i = 0; i < tu.explored.length; i++) {
      if (tu.explored[i] === '1') exploredCount++;
    }
    // 老師模式下，若有手動標記已教/進行中音素，也取兩者聯集避免證書顯示落差
    if (this.data.role === 'teacher') {
      const prog = prof.progress || '';
      let unionCount = 0;
      for (let i = 0; i < this.phonemeIds.length; i++) {
        if (tu.explored[i] === '1' || prog[i] === '1' || prog[i] === '2') unionCount++;
      }
      exploredCount = unionCount;
    }
    return {
      exploredPhonemes: exploredCount,
      totalPhonemes: this.phonemeIds.length,
      heardWordsCount: tu.heardWords.length,
      blendCount: tu.blendCount
    };
  }

  recordPracticeResult({ phonemeIds = [], wordId = null, hadError = false, solvedNow = false }) {
    const uniquePids = [...new Set(phonemeIds.filter(id => this.phonemeIndex.has(id)))];
    const prof = this._activeProfile();

    if (solvedNow) {
      prof.practiceUsage.questionsSolved += 1;
      if (!hadError) prof.practiceUsage.firstTryCorrect += 1;
    }

    if (this.data.role === 'teacher') {
      const cls = this.getActiveClass();
      if (hadError) {
        for (const pid of uniquePids) {
          cls.weakPhonemes[pid] = (cls.weakPhonemes[pid] || 0) + 1;
        }
      }
      cls.updatedAt = nowTs();
      this.save();
      return;
    }

    const stu = this.getStudent();
    for (const pid of uniquePids) {
      if (!stu.stats[pid]) stu.stats[pid] = { a: 0, c: 0 };
      stu.stats[pid].a += 1;
      if (!hadError) stu.stats[pid].c += 1;
      if (hadError && !stu.wrongPhonemeIds.includes(pid)) {
        stu.wrongPhonemeIds.push(pid);
      }
    }
    if (wordId) {
      if (hadError) {
        if (!stu.wrongWordIds.includes(wordId)) stu.wrongWordIds.push(wordId);
      } else {
        stu.wrongWordIds = stu.wrongWordIds.filter(id => id !== wordId);
      }
    }
    stu.updatedAt = nowTs();
    if (!this.isGuestMode()) this.save();
  }

  recordPracticeRoundComplete() {
    const prof = this._activeProfile();
    prof.practiceUsage.roundsCompleted += 1;
    prof.updatedAt = nowTs();
    if (!this.isGuestMode()) this.save();
  }

  getPracticeUsageSummary() {
    const prof = this._activeProfile();
    const pu = prof.practiceUsage;
    const accuracy = pu.questionsSolved > 0
      ? Math.round((pu.firstTryCorrect / pu.questionsSolved) * 100)
      : 0;
    return {
      roundsCompleted: pu.roundsCompleted,
      questionsSolved: pu.questionsSolved,
      firstTryCorrect: pu.firstTryCorrect,
      accuracy
    };
  }

  getStudentMasterySummary() {
    const stu = this.getStudent();
    let totalAttempts = 0;
    let totalCorrect = 0;
    let practicedPhonemes = 0;
    for (const st of Object.values(stu.stats || {})) {
      if (st.a > 0) {
        practicedPhonemes++;
        totalAttempts += st.a;
        totalCorrect += st.c;
      }
    }
    const accuracy = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
    return {
      practicedPhonemes,
      totalAttempts,
      accuracy,
      wrongWordsCount: (stu.wrongWordIds || []).length,
      wrongPhonemesCount: (stu.wrongPhonemeIds || []).length
    };
  }

  clearStudentWrongBank() {
    const stu = this.getStudent();
    stu.wrongWordIds = [];
    stu.wrongPhonemeIds = [];
    stu.updatedAt = nowTs();
    if (!this.isGuestMode()) this.save();
  }

  // ==================== 6 關 300 字進階測驗紀錄 ====================

  getExamStageRecord(stageIdx) {
    const prof = this._activeProfile();
    const st = prof.examStages[stageIdx] || { answers: '.'.repeat(EXAM_STAGE_SIZE), completedAt: null };
    return this._summarizeExamStage(st, stageIdx);
  }

  getAllExamStageRecords() {
    const prof = this._activeProfile();
    return prof.examStages.map((st, idx) => this._summarizeExamStage(st, idx));
  }

  _summarizeExamStage(st, stageIdx) {
    const ans = st.answers || '.'.repeat(EXAM_STAGE_SIZE);
    let done = 0;
    let score = 0;
    let firstTry = 0;
    let corrected = 0;
    let nextIdx = -1;

    for (let i = 0; i < EXAM_STAGE_SIZE; i++) {
      const ch = ans[i] || '.';
      if (ch === '2') {
        done++;
        firstTry++;
        score += 2;
      } else if (ch === '1') {
        done++;
        corrected++;
        score += 1;
      } else if (nextIdx === -1) {
        nextIdx = i;
      }
    }
    return {
      stageIndex: stageIdx,
      answers: ans,
      done,
      total: EXAM_STAGE_SIZE,
      score,
      maxScore: EXAM_STAGE_SIZE * 2,
      firstTry,
      corrected,
      completed: done >= EXAM_STAGE_SIZE,
      nextIndex: nextIdx === -1 ? 0 : nextIdx,
      completedAt: st.completedAt || null
    };
  }

  recordExamAnswer(stageIdx, questionIdx, points) {
    if (stageIdx < 0 || stageIdx >= EXAM_STAGE_COUNT) return;
    if (questionIdx < 0 || questionIdx >= EXAM_STAGE_SIZE) return;
    const prof = this._activeProfile();
    const st = prof.examStages[stageIdx];
    const ch = points >= 2 ? '2' : '1';
    st.answers = st.answers.slice(0, questionIdx) + ch + st.answers.slice(questionIdx + 1);

    const summary = this._summarizeExamStage(st, stageIdx);
    if (summary.completed && !st.completedAt) {
      st.completedAt = nowTs();
    }
    prof.updatedAt = nowTs();
    this.save();
    return summary;
  }

  /** 手動清除單一關卡紀錄重來（不影響其他 5 關與教學／練習區紀錄） */
  resetExamStage(stageIdx) {
    if (stageIdx < 0 || stageIdx >= EXAM_STAGE_COUNT) return;
    const prof = this._activeProfile();
    prof.examStages[stageIdx] = {
      answers: '.'.repeat(EXAM_STAGE_SIZE),
      completedAt: null
    };
    prof.updatedAt = nowTs();
    this.save();
  }

  getCertProfile() {
    const prof = this._activeProfile();
    const cp = prof.certProfile || defaultCertProfile();
    const stu = this.getStudent();
    return {
      studentName: cp.studentName || (this.data.role === 'student' ? (stu.name || '自學學生') : ''),
      classLabel: cp.classLabel || (this.data.role === 'teacher' ? this.getActiveClass().name : (stu.className ? `${stu.className}班${stu.seatNo ? ` ${stu.seatNo}號` : ''}` : (stu.syncedClass?.name || '個人自學'))),
      teacherNote: cp.teacherNote || ''
    };
  }

  updateCertProfile(partial) {
    const prof = this._activeProfile();
    prof.certProfile = { ...(prof.certProfile || defaultCertProfile()), ...partial };
    prof.updatedAt = nowTs();
    this.save();
  }

  // ==================== 換機碼編碼 / 解碼 / 匯入 ====================

  _compactTeachingUsage(tu) {
    return {
      e: tu.explored,
      w: tu.heardWords.length,
      b: tu.blendCount
    };
  }

  _expandTeachingUsage(c) {
    if (!c) return defaultTeachingUsage(this.phonemeIds.length);
    return {
      explored: normalizeBitString(c.e, this.phonemeIds.length, /[^01]/g, '0'),
      heardWords: Array.from({ length: Math.max(0, Number(c.w) || 0) }, (_, i) => `w${i}`),
      blendCount: Math.max(0, Number(c.b) || 0)
    };
  }

  _compactPracticeUsage(pu) {
    return [pu.roundsCompleted, pu.questionsSolved, pu.firstTryCorrect];
  }

  _expandPracticeUsage(arr) {
    if (!Array.isArray(arr)) return defaultPracticeUsage();
    return {
      roundsCompleted: Math.max(0, Number(arr[0]) || 0),
      questionsSolved: Math.max(0, Number(arr[1]) || 0),
      firstTryCorrect: Math.max(0, Number(arr[2]) || 0)
    };
  }

  _compactExamStages(stages) {
    return stages.map(st => [st.answers, st.completedAt || 0]);
  }

  _expandExamStages(arr) {
    if (!Array.isArray(arr)) return defaultExamStages();
    return Array.from({ length: EXAM_STAGE_COUNT }, (_, idx) => {
      const item = arr[idx];
      if (!Array.isArray(item)) return { answers: '.'.repeat(EXAM_STAGE_SIZE), completedAt: null };
      return {
        answers: normalizeBitString(item[0], EXAM_STAGE_SIZE, /[^.12]/g, '.'),
        completedAt: item[1] ? Number(item[1]) : null
      };
    });
  }

  _compactClass(cls) {
    return {
      i: cls.id,
      n: cls.name,
      p: cls.progress,
      m: cls.note || '',
      b: [
        cls.bookmark.category,
        cls.bookmark.phonemeId,
        cls.bookmark.spellingFilter,
        cls.bookmark.wordId,
        cls.bookmark.viewMode,
        cls.bookmark.phoneticSystem,
        cls.bookmark.speechRate
      ],
      w: cls.weakPhonemes || {},
      tu: this._compactTeachingUsage(cls.teachingUsage),
      pu: this._compactPracticeUsage(cls.practiceUsage),
      ex: this._compactExamStages(cls.examStages),
      u: cls.updatedAt || nowTs()
    };
  }

  _expandClass(c) {
    const b = Array.isArray(c.b) ? c.b : [];
    return createClassRecord(c.n, this.phonemeIds.length, {
      id: c.i || makeId('cls'),
      progress: this._normalizeProgress(c.p),
      note: c.m || '',
      bookmark: {
        category: b[0] || 'short_vowel',
        phonemeId: b[1] || 'ae',
        spellingFilter: b[2] || 'ALL',
        wordId: b[3] || 'cap',
        viewMode: b[4] || 'card',
        phoneticSystem: b[5] || 'kk',
        speechRate: Number(b[6]) || 1.0
      },
      weakPhonemes: c.w || {},
      teachingUsage: this._expandTeachingUsage(c.tu),
      practiceUsage: this._expandPracticeUsage(c.pu),
      examStages: this._expandExamStages(c.ex),
      updatedAt: c.u || nowTs()
    });
  }

  async encodeTransferCode(kind, classId = null) {
    const ts = nowTs();
    let payload;
    if (kind === 'TCH') {
      payload = {
        v: 1,
        k: 'TCH',
        t: ts,
        a: this.data.activeClassId,
        c: this.data.classes.map(c => this._compactClass(c))
      };
      this.data.classes.forEach(c => { c.lastExportedAt = ts; });
      this.save();
    } else if (kind === 'CLS') {
      const cls = this.data.classes.find(c => c.id === classId) || this.getActiveClass();
      payload = {
        v: 1,
        k: 'CLS',
        t: ts,
        c: this._compactClass(cls)
      };
      cls.lastExportedAt = ts;
      this.save();
    } else if (kind === 'STU') {
      const stu = this.getStudent();
      payload = {
        v: 1,
        k: 'STU',
        t: ts,
        s: {
          n: stu.name,
          ps: stu.phoneticSystem,
          sr: stu.speechRate,
          st: stu.stats,
          ww: stu.wrongWordIds,
          wp: stu.wrongPhonemeIds,
          tu: this._compactTeachingUsage(stu.teachingUsage),
          pu: this._compactPracticeUsage(stu.practiceUsage),
          ex: this._compactExamStages(stu.examStages),
          cp: stu.certProfile,
          sc: stu.syncedClass ? {
            n: stu.syncedClass.name,
            p: stu.syncedClass.progress,
            m: stu.syncedClass.note || '',
            u: stu.syncedClass.updatedAt || ts
          } : null
        }
      };
      stu.lastExportedAt = ts;
      this.save();
    } else {
      throw new Error('未知的換機碼類型');
    }

    const rawBytes = new TextEncoder().encode(JSON.stringify(payload));
    const compressed = await compressDeflateRaw(rawBytes);
    const useCompressed = compressed && compressed.length < rawBytes.length;
    const flag = useCompressed ? 'z' : 'r';
    const b64 = bytesToBase64Url(useCompressed ? compressed : rawBytes);
    const body = `${kind}1-${flag}${b64}`;
    const check = fnv1aHex4(body);
    return `${body}-${check}`;
  }

  async decodeTransferCode(codeInput) {
    const cleaned = String(codeInput || '').replace(/\s+/g, '');
    const match = cleaned.match(/^(TCH|CLS|STU)1-([zr])([A-Za-z0-9\-_]+)-([A-Fa-f0-9]{4})$/);
    if (!match) {
      throw new Error('換機碼格式不正確，請確認是否完整複製（開頭應為 TCH1-、CLS1- 或 STU1-）。');
    }

    const [, kind, flag, b64, check] = match;
    const body = `${kind}1-${flag}${b64}`;
    const expectedCheck = fnv1aHex4(body);
    if (check.toUpperCase() !== expectedCheck) {
      throw new Error('換機碼校驗失敗（可能有缺字或貼錯），請重新複製整段換機碼。');
    }

    const bytes = base64UrlToBytes(b64);
    const jsonBytes = flag === 'z' ? await decompressDeflateRaw(bytes) : bytes;
    const payload = JSON.parse(new TextDecoder().decode(jsonBytes));

    if (!payload || payload.k !== kind) {
      throw new Error('換機碼內容損毀或類型不符。');
    }

    let summary = '';
    const dateStr = payload.t ? new Date(payload.t).toLocaleString('zh-TW', { hour12: false }) : '未知時間';
    if (kind === 'TCH') {
      const names = (payload.c || []).map(x => x.n).join('、');
      summary = `老師全部班級碼｜共 ${(payload.c || []).length} 個班級（${names}）｜更新於 ${dateStr}`;
    } else if (kind === 'CLS') {
      const prog = this._normalizeProgress(payload.c?.p || '');
      const taught = [...prog].filter(ch => ch === '1' || ch === '2').length;
      summary = `單一班級進度碼｜班級「${payload.c?.n || '未命名'}」｜已標記 ${taught}/44 音素｜更新於 ${dateStr}`;
    } else {
      const ww = (payload.s?.ww || []).length;
      const practiced = Object.keys(payload.s?.st || {}).length;
      const exStages = this._expandExamStages(payload.s?.ex);
      const exDone = exStages.filter((st, idx) => this._summarizeExamStage(st, idx).completed).length;
      summary = `學生個人換機碼｜已練 ${practiced} 音素、錯題 ${ww} 字、測驗完賽 ${exDone}/6 關｜更新於 ${dateStr}`;
    }

    return { kind, payload, summary };
  }

  _mergeExamStages(localStages, incomingStages) {
    return localStages.map((loc, idx) => {
      const inc = incomingStages[idx];
      if (!inc) return loc;
      const locSum = this._summarizeExamStage(loc, idx);
      const incSum = this._summarizeExamStage(inc, idx);
      if (incSum.done > locSum.done || (incSum.done === locSum.done && incSum.score > locSum.score)) {
        return inc;
      }
      return loc;
    });
  }

  applyTransferImport(decoded, mode = 'merge') {
    const { kind, payload } = decoded;

    if (kind === 'TCH') {
      const incoming = (payload.c || []).map(c => this._expandClass(c));
      if (incoming.length === 0) throw new Error('換機碼內沒有班級資料。');

      if (mode === 'overwrite') {
        this.data.classes = incoming;
        this.data.activeClassId = incoming.some(c => c.id === payload.a) ? payload.a : incoming[0].id;
      } else {
        for (const inc of incoming) {
          const existingIdx = this.data.classes.findIndex(c => c.id === inc.id || c.name === inc.name);
          if (existingIdx !== -1) {
            const cur = this.data.classes[existingIdx];
            if ((inc.updatedAt || 0) >= (cur.updatedAt || 0)) {
              this.data.classes[existingIdx] = { ...inc, id: cur.id };
            }
          } else {
            this.data.classes.push(inc);
          }
        }
      }
      this.data.role = 'teacher';
      this.save();
      return `已${mode === 'overwrite' ? '覆蓋' : '合併'}匯入 ${incoming.length} 個班級進度！`;
    }

    if (kind === 'CLS') {
      const cls = this._expandClass(payload.c);
      if (this.data.role === 'student' && mode !== 'as_teacher') {
        this.data.student.syncedClass = {
          name: cls.name,
          progress: cls.progress,
          note: cls.note,
          updatedAt: cls.updatedAt
        };
        this.data.student.updatedAt = nowTs();
        this.save();
        return `已同步「${cls.name}」的已教音素範圍！現在可在練習區選擇「本班已教音素」。`;
      }

      const existingIdx = this.data.classes.findIndex(c => c.id === cls.id || c.name === cls.name);
      if (existingIdx !== -1 && mode === 'overwrite') {
        this.data.classes[existingIdx] = { ...cls, id: this.data.classes[existingIdx].id };
        this.data.activeClassId = this.data.classes[existingIdx].id;
      } else if (existingIdx !== -1) {
        const copy = { ...cls, id: makeId('cls'), name: `${cls.name} (匯入)` };
        this.data.classes.push(copy);
        this.data.activeClassId = copy.id;
      } else {
        this.data.classes.push(cls);
        this.data.activeClassId = cls.id;
      }
      this.data.role = 'teacher';
      this.save();
      return `已匯入班級「${cls.name}」的教學進度！`;
    }

    if (kind === 'STU') {
      const s = payload.s || {};
      const stu = this.getStudent();
      const incTu = this._expandTeachingUsage(s.tu);
      const incPu = this._expandPracticeUsage(s.pu);
      const incEx = this._expandExamStages(s.ex);

      if (mode === 'overwrite') {
        stu.name = s.n || stu.name;
        stu.phoneticSystem = s.ps || 'kk';
        stu.speechRate = Number(s.sr) || 1.0;
        stu.stats = s.st || {};
        stu.wrongWordIds = Array.isArray(s.ww) ? s.ww : [];
        stu.wrongPhonemeIds = Array.isArray(s.wp) ? s.wp : [];
        stu.teachingUsage = incTu;
        stu.practiceUsage = incPu;
        stu.examStages = incEx;
        if (s.cp) stu.certProfile = { ...defaultCertProfile(), ...s.cp };
        stu.syncedClass = s.sc ? {
          name: s.sc.n,
          progress: this._normalizeProgress(s.sc.p),
          note: s.sc.m || '',
          updatedAt: s.sc.u || nowTs()
        } : null;
      } else {
        for (const [pid, st] of Object.entries(s.st || {})) {
          if (!stu.stats[pid]) stu.stats[pid] = { a: 0, c: 0 };
          stu.stats[pid].a += st.a || 0;
          stu.stats[pid].c += st.c || 0;
        }
        stu.wrongWordIds = [...new Set([...(stu.wrongWordIds || []), ...(s.ww || [])])];
        stu.wrongPhonemeIds = [...new Set([...(stu.wrongPhonemeIds || []), ...(s.wp || [])])];
        // 合併教學區探索位元
        let mergedExp = '';
        for (let i = 0; i < this.phonemeIds.length; i++) {
          mergedExp += (stu.teachingUsage.explored[i] === '1' || incTu.explored[i] === '1') ? '1' : '0';
        }
        stu.teachingUsage.explored = mergedExp;
        stu.teachingUsage.blendCount = Math.max(stu.teachingUsage.blendCount, incTu.blendCount);
        if (incTu.heardWords.length > stu.teachingUsage.heardWords.length) {
          stu.teachingUsage.heardWords = incTu.heardWords;
        }
        stu.practiceUsage.roundsCompleted = Math.max(stu.practiceUsage.roundsCompleted, incPu.roundsCompleted);
        stu.practiceUsage.questionsSolved = Math.max(stu.practiceUsage.questionsSolved, incPu.questionsSolved);
        stu.practiceUsage.firstTryCorrect = Math.max(stu.practiceUsage.firstTryCorrect, incPu.firstTryCorrect);
        stu.examStages = this._mergeExamStages(stu.examStages, incEx);
        if (s.sc) {
          stu.syncedClass = {
            name: s.sc.n,
            progress: this._normalizeProgress(s.sc.p),
            note: s.sc.m || '',
            updatedAt: s.sc.u || nowTs()
          };
        }
      }
      stu.updatedAt = nowTs();
      this.data.role = 'student';
      this.save();
      return `已${mode === 'overwrite' ? '覆蓋' : '合併'}還原學生三區學習歷程、6 關測驗與錯題本！`;
    }

    throw new Error('不支援的匯入類型');
  }

  exportJsonBackup() {
    const ts = nowTs();
    this.data.classes.forEach(c => { c.lastExportedAt = ts; });
    this.data.student.lastExportedAt = ts;
    this.save();
    return JSON.stringify(this.data, null, 2);
  }

  importJsonBackup(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.classes)) {
      throw new Error('備份檔格式不正確。');
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    this.data = this._load();
    this.save();
    return `已從 JSON 備份還原 ${this.data.classes.length} 個班級與學生紀錄！`;
  }

  async buildClassShareUrl(classId = null) {
    const code = await this.encodeTransferCode('CLS', classId);
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#cls=${encodeURIComponent(code)}`;
  }

  static extractHashClassCode() {
    const hash = window.location.hash || '';
    const match = hash.match(/^#cls=(.+)$/);
    return match ? decodeURIComponent(match[1]) : null;
  }
}
