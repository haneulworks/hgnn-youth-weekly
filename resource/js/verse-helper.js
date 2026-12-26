/* =========================================================
   말씀 입력 도우미 (admin/index.html '오늘의 말씀')
   - 성경·장·절을 고르면 '성경 구절' 칸을 채우고 갓피아 링크를 만듦
   - 복사한 본문을 붙여넣으면 고른 절만 남겨 '1) …' 형식으로 정리
   - 성경 본문은 저장하거나 불러오지 않음
   - admin.js 의 fillForm() 이 verseHelper.sync() 를 호출함
========================================================= */
const verseHelper = (() => {
  // 이름|갓피아 책 코드|장 수
  const OLD = '창세기|gen|50,출애굽기|exo|40,레위기|lev|27,민수기|num|36,신명기|deu|34,여호수아|jos|24,사사기|jdg|21,룻기|rut|4,사무엘상|1sa|31,사무엘하|2sa|24,열왕기상|1ki|22,열왕기하|2ki|25,역대상|1ch|29,역대하|2ch|36,에스라|ezr|10,느헤미야|neh|13,에스더|est|10,욥기|job|42,시편|psa|150,잠언|pro|31,전도서|ecc|12,아가|sng|8,이사야|isa|66,예레미야|jer|52,예레미야애가|lam|5,에스겔|ezk|48,다니엘|dan|12,호세아|hos|14,요엘|jol|3,아모스|amo|9,오바댜|oba|1,요나|jnh|4,미가|mic|7,나훔|nam|3,하박국|hab|3,스바냐|zep|3,학개|hag|2,스가랴|zec|14,말라기|mal|4';
  const NEW = '마태복음|mat|28,마가복음|mrk|16,누가복음|luk|24,요한복음|jhn|21,사도행전|act|28,로마서|rom|16,고린도전서|1co|16,고린도후서|2co|13,갈라디아서|gal|6,에베소서|eph|6,빌립보서|php|4,골로새서|col|4,데살로니가전서|1th|5,데살로니가후서|2th|3,디모데전서|1ti|6,디모데후서|2ti|4,디도서|tit|3,빌레몬서|phm|1,히브리서|heb|13,야고보서|jas|5,베드로전서|1pe|5,베드로후서|2pe|3,요한일서|1jn|5,요한이서|2jn|1,요한삼서|3jn|1,유다서|jud|1,요한계시록|rev|22';
  const parse = (s) => s.split(',').map((b) => {
    const [name, code, chapters] = b.split('|');
    return { name, code, chapters: Number(chapters), unit: code === 'psa' ? '편' : '장' };
  });
  const GROUPS = [['구약', parse(OLD)], ['신약', parse(NEW)]];
  const BOOKS = GROUPS.flatMap(([, books]) => books);

  const el = (id) => document.getElementById(id);
  const bookEl = el('refBook');
  const chapEl = el('refChap');
  const fromEl = el('refFrom');
  const toEl = el('refTo');
  const linkEl = el('refLink');
  const msgEl = el('verseMsg');
  const bibleEl = document.querySelector('#weekForm [name="bible"]');
  const verseEl = document.querySelector('#weekForm [name="verse"]');

  GROUPS.forEach(([label, books]) => {
    const group = document.createElement('optgroup');
    group.label = label;
    books.forEach((b) => group.append(new Option(b.name, b.code)));
    bookEl.append(group);
  });

  const currentBook = () => BOOKS.find((b) => b.code === bookEl.value);

  function currentRange() {
    const from = Number(fromEl.value) || 1;
    const to = Number(toEl.value) || from;
    return to < from ? [from, from] : [from, to];
  }

  function refText() {
    const book = currentBook();
    if (!book) return '';
    const [from, to] = currentRange();
    return `${book.name} ${chapEl.value}${book.unit} ${from}${to > from ? `-${to}` : ''}절`;
  }

  function renderChapters() {
    const book = currentBook();
    chapEl.innerHTML = '';
    if (book) for (let i = 1; i <= book.chapters; i++) chapEl.append(new Option(`${i}${book.unit}`, i));
    [chapEl, fromEl, toEl].forEach((input) => { input.disabled = !book; });
  }

  function renderLink() {
    const book = currentBook();
    linkEl.hidden = !book;
    if (!book) return;
    const chap = chapEl.value;
    const [from] = currentRange();
    linkEl.textContent = `갓피아에서 ${refText()} 보기 ↗`;
    linkEl.href = `https://www.godpia.com/read/reading.asp?ver=gae&vol=${book.code}&chap=${chap}&sec=${from}&goSec=gae_${book.code}_${chap}_${from}`;
  }

  function showMsg(text, type) {
    msgEl.hidden = !text;
    msgEl.textContent = text;
    msgEl.className = `adm-msg ${type || ''}`.trim();
  }

  // 사용자가 직접 골랐을 때만 '성경 구절' 칸을 바꿈
  function onPick() {
    if (currentBook()) bibleEl.value = refText();
    renderLink();
    showMsg('');
  }

  // 줄 앞의 절 번호로 나누고, 고른 절만 남김
  function tidy(text) {
    const [from, to] = currentRange();
    const verses = {};
    let cur = null; // 지금 읽는 절 (null: 번호가 아직 없음, -1: 본문이 끝남)
    let lead = '';  // 첫 번호 앞에 나온 글 (번호를 빼고 복사한 경우)
    text.replace(/\u00a0/g, ' ').split(/\r?\n/).forEach((raw) => {
      const line = raw.trim();
      if (!line) return;
      if (/\(\d{4}-\d{2}-\d{2}\)/.test(line)) { cur = -1; return; } // 본문 아래 설교 목록
      const m = line.match(/^(\d{1,3})[).:]?\s*(.*)$/);
      if (m) {
        cur = Number(m[1]);
        if (lead && cur > 1) verses[cur - 1] = lead;
        lead = '';
        verses[cur] = m[2];
      } else if (cur > 0) verses[cur] += ` ${line}`;
      else if (cur === null) lead += `${lead ? ' ' : ''}${line}`;
    });

    const lines = [];
    const missing = [];
    for (let i = from; i <= to; i++) {
      // 본문 중간의 각주 번호 '2)' 는 제거
      const verse = (verses[i] || '').replace(/\d+\)/g, '').replace(/\s+/g, ' ').trim();
      if (verse) lines.push(from === to ? verse : `${i}) ${verse}`);
      else missing.push(i);
    }
    return { text: lines.join('\n'), missing, numbered: cur !== null };
  }

  function onPaste(e) {
    // 성경을 안 골랐거나, 이미 있는 본문 일부에 붙여넣을 때는 그대로 둠
    const replacingAll = verseEl.selectionEnd - verseEl.selectionStart === verseEl.value.length;
    if (!currentBook() || (verseEl.value.trim() && !replacingAll)) return;

    const pasted = e.clipboardData.getData('text');
    const result = tidy(pasted);
    if (!result.text) {
      showMsg(result.numbered
        ? '고른 절을 찾지 못해 그대로 넣었어요. 장과 절을 확인해 주세요.'
        : '절 번호가 없어서 그대로 넣었어요.', 'is-warn');
      return;
    }
    e.preventDefault();
    verseEl.value = result.text;
    if (result.missing.length) showMsg(`${result.missing.join(', ')}절이 빠져 있어요. 복사한 범위를 확인해 주세요.`, 'is-warn');
    else showMsg(`${refText()}만 골라 정리했어요.`, 'is-ok');
  }

  // 폼을 열 때: 저장된 성경 구절을 읽어 선택칸을 맞춤 (구절 칸은 바꾸지 않음)
  function sync() {
    const m = bibleEl.value.trim().match(/^(\S+)\s*(\d+)\s*[장편]\s*(\d+)(?:\s*[-~]\s*(\d+))?\s*절$/);
    const book = m && BOOKS.find((b) => b.name === m[1] && Number(m[2]) >= 1 && Number(m[2]) <= b.chapters);
    bookEl.value = book ? book.code : '';
    renderChapters();
    if (book) chapEl.value = String(Number(m[2]));
    fromEl.value = book ? m[3] : '';
    toEl.value = (book && m[4]) || '';
    renderLink();
    showMsg('');
  }

  bookEl.addEventListener('change', () => {
    renderChapters();
    fromEl.value = currentBook() ? '1' : '';
    toEl.value = '';
    onPick();
  });
  [chapEl, fromEl, toEl].forEach((input) => input.addEventListener('input', onPick));
  verseEl.addEventListener('paste', onPaste);
  sync();

  return { sync };
})();
