/**
 * Barry 老師 Phonics 音標拼讀教室 — Google 試算表雲端回傳腳本（選配）
 *
 * 【設定步驟（3 分鐘完成，永久免費）】
 * 1. 開啟一個新的 Google 試算表（Google Sheets），命名為「Barry老師_Phonics練習紀錄」。
 * 2. 點選上方選單「擴充功能」→「Apps Script」。
 * 3. 刪除編輯器內預設程式碼，完整貼上本檔案全部內容，按 Ctrl+S 儲存。
 * 4. 點選右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式」：
 *    - 執行身分：我（你的 Google 帳號）
 *    - 誰可以存取：所有人（Anyone）
 * 5. 點選「部署」並授權，複製產生的「網頁應用程式網址（https://script.google.com/macros/s/.../exec）」。
 * 6. 回到 Barry 老師 Phonics 網頁 → 點右上角「👤 學生登入／設定」→「☁️ Google 試算表雲端回傳」貼上網址即完成！
 */

function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    locked = lock.tryLock(15000);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('練習紀錄') || ss.insertSheet('練習紀錄');

    // 首次自動建立標題列
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        '提交時間',
        '班級',
        '座號',
        '姓名',
        '練習模式',
        '答對題數',
        '總題數',
        '正確率(%)',
        '最高連勝',
        '解鎖徽章',
        '本次錯字'
      ]);
      sheet.getRange(1, 1, 1, 11).setFontWeight('bold').setBackground('#FFF3E6');
      sheet.setFrozenRows(1);
    }

    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var data = JSON.parse(raw);

    sheet.appendRow([
      new Date(),
      data.className || '',
      data.seatNo || '',
      data.studentName || '遊客',
      data.modeLabel || data.mode || '',
      Number(data.score || 0),
      Number(data.total || 0),
      Number(data.pct || 0),
      Number(data.bestStreak || 0),
      data.stickerName || '',
      Array.isArray(data.wrongWords) ? data.wrongWords.join(', ') : (data.wrongWords || '')
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    if (locked) {
      lock.releaseLock();
    }
  }
}

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, service: 'Barry Phonics Sheets Sync Ready' }))
    .setMimeType(ContentService.MimeType.JSON);
}
