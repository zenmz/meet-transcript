// content/selectors.js — SEMUA selector DOM Meet ada di file ini, tidak di tempat lain.
// DOM Meet di-obfuscate dan berubah tiap beberapa bulan. Kalau transkrip berhenti
// terisi, perbaiki selector di sini. Urutan selector: paling spesifik dulu,
// fallback berbasis aria/struktur di belakang.
(() => {
  const q = (sels, root = document) => {
    for (const s of sels) {
      try {
        const el = root.querySelector(s);
        if (el) return el;
      } catch { /* selector tidak valid di browser lama — lewati */ }
    }
    return null;
  };

  // Diekspor juga: captionhide.js memakainya sebagai selector CSS untuk
  // menyembunyikan container yang sama.
  const CAPTION_REGION = [
    'div[jsname="dsyhDe"]',        // container caption (build 2024-2025)
    'div[aria-label="Captions"]',  // fallback aria (UI English)
    'div[aria-label="Teks"]',      // fallback aria (UI Indonesia)
    '.a4cQT',                      // class container lama
  ];
  function captionsRegion() {
    return q(CAPTION_REGION);
  }

  function captionBlocks(region) {
    // Struktur per 2026-07 (diverifikasi di Meet asli):
    //   div.nMcdL           = block satu giliran bicara
    //     div.adE6rb        = header: img avatar + span.NWpY1d nama
    //     div.ygicle        = teks caption
    // Tombol "Jump to bottom" (div.IMKgW) ada di luar block → tak ikut ke-scrape.
    const blocks = region.querySelectorAll('div.nMcdL');
    if (blocks.length) return [...blocks];
    // Build lama: div[jsname="tgaKEf"] = elemen teks; parent = block.
    const texts = region.querySelectorAll('div[jsname="tgaKEf"]');
    if (texts.length) return [...texts].map((t) => t.parentElement);
    // Fallback struktural terakhir (lemah): anak langsung region yang punya avatar.
    return [...region.children].filter((c) => c.querySelector('img'));
  }

  // Teks elemen tanpa elemen UI: tombol (region caption UI 2026-12 memuat
  // tombol "Summarize captions") dan ikon Google Symbols aria-hidden yang
  // ligaturnya berupa teks ("summarize_auto_2", "close") — tanpa ini keduanya
  // tersimpan sebagai ucapan / nama pembicara.
  const UI_NOISE = 'img, button, i, [role="button"], [aria-hidden="true"]';
  function plainText(el) {
    if (!el.querySelector(UI_NOISE)) return el.textContent.trim();
    const clone = el.cloneNode(true);
    clone.querySelectorAll(UI_NOISE).forEach((n) => n.remove());
    return clone.textContent.trim();
  }

  function blockSpeaker(block) {
    const el = q(['.NWpY1d', '.KcIKyf', '.zs7s8d'], block);
    if (el) return plainText(el);
    // Fallback struktural: sibling setelah avatar = nama.
    const img = block.querySelector('img');
    const sib = img && img.nextElementSibling;
    return (sib && plainText(sib)) || 'Unknown';
  }

  function blockText(block) {
    const el = q(['.ygicle', 'div[jsname="tgaKEf"]'], block);
    if (el) return plainText(el);
    // Fallback: teks block minus header (avatar+nama) & elemen UI.
    return plainText(block).replace(blockSpeaker(block), '').trim();
  }

  // Pemilih bahasa caption. Ada DI DALAM region caption (diverifikasi di DOM
  // Meet 2026-10-01), jadi ikut tersembunyi saat hideCaptions aktif — dan
  // itulah alasan pilihannya dipindah ke popup. .click() programatik tetap
  // bekerja pada elemen display:none, jadi tetap bisa disetir dari sana.
  function langCombobox() {
    return q([
      'div[jsname="oYxtQd"][role="combobox"]',
      '[role="combobox"][aria-label*="language" i]',
      '[role="combobox"][aria-label*="bahasa" i]',
    ]);
  }

  // Label bahasa ADALAH string DOM Meet, jadi tempatnya di sini bersama selector
  // lain. Dijangkarkan ke AWAL label: /indonesia/i polos juga cocok dengan
  // "Javanese (Indonesia)" dan akan memilih bahasa yang salah. Dua ejaan per
  // bahasa karena label mengikuti bahasa UI Meet, bukan bahasa captionnya:
  // "Indonesian (Indonesia)" di UI Inggris, "Inggris (…)" di UI Indonesia.
  const LANG_PATTERN = {
    id: /^(bahasa\s+)?indonesian?\b/i,
    en: /^(english|inggris)\b/i,
  };

  // Opsi bahasa sudah ada di DOM walau menu tertutup. Dicocokkan lewat LABEL,
  // bukan class: nama class Meet berubah tiap beberapa bulan, nama bahasa
  // tidak. Yang TERPENDEK menang — "English" mengalahkan "English (Australia)"
  // dan "English (India)" yang sama-sama cocok.
  function langOption(re) {
    const hits = [...document.querySelectorAll('[role="option"]')]
      .map((o) => [o, o.textContent.trim()])
      .filter(([, t]) => re.test(t));
    hits.sort((a, b) => a[1].length - b[1].length);
    return hits[0]?.[0] ?? null;
  }

  // Tombol CC di bar kontrol. UI 2026-12: "Captions and translation" membuka
  // panel (aria-haspopup="dialog"); "Turn on captions" ada di DALAM panel dan
  // labelnya tak pernah berganti walau caption sudah nyala. UI lama: tombol
  // toggle langsung yang labelnya berganti "Turn on/off captions".
  // Yang generik dibatasi ke luar dialog & region caption: querySelector
  // memilih yang pertama di DOM, dan tombol "Turn on captions" di panel atau
  // "Summarize captions" di region bisa mendahului tombol bar kontrol.
  function ccButton() {
    return q([
      'button[aria-label="Captions and translation" i]',
      'button[aria-label^="Teks dan terjemahan" i]',
      'button[jsname="r8qRAd"]',
      'button[aria-label*="caption" i]:not([role="dialog"] *):not([aria-label*="summar" i])',
      'button[aria-label*="teks" i]:not([role="dialog"] *):not([aria-label*="ringkas" i])',
    ]);
  }

  // true/false = status CC terbaca dari tombolnya; null = tak bisa dipastikan
  // (tombol tak ketemu / tak punya penanda). captions.js hanya mengulang
  // percobaan menyalakan CC kalau hasilnya pasti false: shortcut `c` adalah
  // toggle, menekannya lagi saat status tak diketahui bisa MEMATIKAN caption.
  function ccState() {
    const b = ccButton();
    if (!b) return null;
    const pressed = b.getAttribute('aria-pressed');
    if (pressed === 'true') return true;
    if (pressed === 'false') return false;
    const label = b.getAttribute('aria-label') || '';
    if (/turn off|hide|matikan|nonaktifkan|sembunyikan/i.test(label)) return true;
    if (/turn on|show|aktifkan|tampilkan/i.test(label)) return false;
    return null;
  }

  // Menyalakan CC, satu langkah per panggilan (attempt = percobaan ke-n).
  // Tiga percobaan pertama shortcut `c` Meet: sama di UI lama dan baru, tak
  // bergantung label tombol (UI 2026-12 menyembunyikan toggle-nya di balik
  // panel), dan yang pertama sering terbuang karena Meet belum menerima
  // shortcut sesaat setelah masuk call. Shortcut bisa dimatikan user di
  // setelan Meet, jadi sesudahnya jatuh ke tombol: toggle lama diklik
  // langsung; UI panel dibuka dulu, lalu "Turn on captions" di dalamnya
  // diklik pada percobaan berikutnya.
  const CC_KEY_TRIES = 3;
  function enableCaptions(attempt = 0) {
    if (attempt < CC_KEY_TRIES) {
      const opts = { key: 'c', code: 'KeyC', keyCode: 67, which: 67, bubbles: true, cancelable: true };
      (document.body ?? document).dispatchEvent(new KeyboardEvent('keydown', opts));
      (document.body ?? document).dispatchEvent(new KeyboardEvent('keyup', opts));
      return;
    }
    const b = ccButton();
    if (!b) return;
    if (b.getAttribute('aria-haspopup') !== 'dialog') { b.click(); return; }
    const turnOn = q([
      '[role="dialog"] button[aria-label*="turn on captions" i]',
      '[role="dialog"] button[aria-label*="aktifkan teks" i]',
    ]);
    if (turnOn) turnOn.click();
    else if (b.getAttribute('aria-expanded') !== 'true') b.click();
  }

  function inCall() {
    return !!q([
      'button[jsname="CQylAd"]',
      'button[aria-label*="leave call" i]',
      'button[aria-label*="keluar dari panggilan" i]',
    ]);
  }

  // String KOSONG = "tidak tahu, jangan ubah judul yang sudah tersimpan".
  // Jangan pernah mengarang judul dari location.pathname: script ini jalan di
  // seluruh meet.google.com, dan saat pindah ruang / keluar call pathname sudah
  // menunjuk ruang BERIKUTNYA (atau /landing) sementara flush terakhir masih
  // milik ruang sebelumnya — saveSegments akan menimpa judul aslinya dengan
  // kode ruang lain. Trailing " - Google Meet" ikut dibuang supaya cocok dengan
  // titleFromTab di service worker (dua jalur, satu bentuk judul).
  function meetingTitle() {
    const t = document.title
      .replace(/^Meet\s*[-–—]\s*/, '')
      .replace(/\s*[-–—]\s*Google Meet\s*$/, '')
      .trim();
    return t && t !== 'Meet' ? t : '';
  }

  globalThis.MeetSelectors = {
    captionsRegion, captionBlocks, blockSpeaker, blockText,
    ccState, enableCaptions, inCall, meetingTitle, CAPTION_REGION,
    langCombobox, langOption, LANG_PATTERN,
  };

  // Sumber caption untuk content/captions.js (Zoom: content/zoom.js).
  // session.js dimuat sesudah file ini, jadi MeetSession dibaca saat dipanggil.
  globalThis.CaptionSource = {
    meetingId: () => globalThis.MeetSession.meetingIdFrom(location.pathname),
    inCall,
    captionsRegion,
    // Satu block Meet = satu giliran bicara yang elemennya stabil: elemen itu
    // sendiri kunci segmennya.
    readCaptions: (region) => captionBlocks(region).filter(Boolean)
      .map((b) => ({ key: b, speaker: blockSpeaker(b), text: blockText(b) })),
    ccState,
    // `c` adalah toggle: status yang tak terbaca hanya mendapat satu percobaan.
    retryUnknownCc: false,
    enableCaptions,
    maxCcTries: 6,
    followsSourceSetting: true,
    // content/captionhide.js. CAPTION_REGION ditulis untuk q() (cocok pertama
    // menang); sebagai CSS semuanya berlaku sekaligus — aman karena style-nya
    // hanya terpasang selama in-call.
    hideSelectors: CAPTION_REGION,
    meetingTitle,
    onSessionOpen() {},
  };
})();
