// content/zoom.js — sumber caption Zoom web client untuk content/captions.js.
// SEMUA selector DOM Zoom ada di file ini. Sumber: DOM overlay caption yang
// dikirim user (web client 2026-12), komponen caption di bundle
// @zoom/meetingsdk 6.10.5 (dist/ui/main-client.js — UI yang sama dengan web
// client), dan rekon github.com/wanderingstan/openmeetings
// (packages/calls/providers/zoom-selectors.js). Kalau caption Zoom berhenti
// tersimpan atau bahasanya tak tersetel, perbaiki di sini.
//
// Web client jalan di dua bentuk: langsung di dokumen /wc/<id>/join, atau di
// dalam iframe same-origin `#webclient` milik shell PWA (/wc/<id>/start).
// Script ini dipasang di semua frame (all_frames); frame shell diam saja.
(() => {
  const Z = globalThis.MeetZoomText;

  const q = (sels, root = document) => {
    for (const s of sels) {
      try {
        const el = root.querySelector(s);
        if (el) return el;
      } catch { /* selector tidak valid — lewati */ }
    }
    return null;
  };

  // Overlay caption: box → content → satu baris per ucapan. Zoom MENGULANG id
  // `live-transcription-subtitle` di setiap baris (satu per pesan, key React
  // = id pesan), jadi baris dicari dengan selector atribut, bukan #id yang
  // cuma menemukan baris pertama.
  const BOX = '.live-transcription-subtitle__box';
  const ROW = '[id="live-transcription-subtitle"]';
  // Teks asli. Baris terjemahan memakai __yellowitem dan sengaja dilewati.
  const ITEM = '.live-transcription-subtitle__item';
  const SPEAKER = '.live-transcription-subtitle__speaker-name';
  // Gear di atas overlay (aria-label "Caption settings") → menu portal di
  // body; item bahasa bicara memuat kode pendek ("EN") dan membuka daftar
  // bahasa berupa menuitemradio.
  const GEAR = 'button.live-transcription-subtitle__settings-btn';
  const MENU = '.live-transcription-subtitle__menu';
  const MENU_ITEM = '.live-transcription-subtitle__menu-item';
  const LANG_SHORT = '.live-transcription-subtitle__lang-short';
  const LANG_LIST = '.new-LT__language-dropdown [role="menuitemradio"]';
  // Dialog "Set the caption language" (pertama kali menyalakan caption, dan
  // konfirmasi setiap bahasa bicara diganti). Pemilihnya react-select dengan
  // classNamePrefix "transcription-language"; daftar opsinya di-portal ke body.
  const DIALOG = '.lt-select-language';
  const RS_CONTROL = '[class*="transcription-language__control"]';
  const RS_VALUE = '[class*="transcription-language__single-value"]';
  const RS_OPEN = ['[class*="transcription-language__dropdown-indicator"]', RS_CONTROL];
  const RS_OPTION = '[class*="transcription-language__option"]';
  // Item menu More: tombol grid (UI 2026-10) atau item dropdown (UI 2026-07).
  const MORE_ITEM = 'button, a, [role="menuitem"], .dropdown-item';
  const MORE_BUTTON = [
    'button.more-button__dropdown-toggle',
    'button[aria-label^="More meeting control" i]',
    'button[aria-label="More" i]',
  ];
  const SHOW_RE = /^(show captions|tampilkan (teks|takarir|subtitle|keterangan))$/i;
  const HIDE_RE = /^(hide captions|sembunyikan (teks|takarir|subtitle|keterangan))$/i;
  const SUBMENU_RE = /^(captions|teks|takarir|subtitle|keterangan)$/i;
  const SAVE_RE = /^(save|simpan|ok|confirm|konfirmasi)$/i;
  // Item menu gear untuk bahasa BICARA (yang menentukan bahasa transkrip),
  // bukan bahasa terjemahan "My Caption Language".
  const SPEAKING_RE = /speaking|spoken|pengantar|diucapkan|^caption language|^bahasa teks$/i;
  const TRANSLATE_RE = /my caption language|bahasa teks saya|translat|terjemah/i;

  const label = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim();
  const text = (el) => (el.textContent || el.getAttribute('aria-label') || '').trim();
  const byLabel = (root, sel, re) => [...root.querySelectorAll(sel)].find((el) => re.test(label(el))) ?? null;
  const later = (ms) => new Promise((r) => setTimeout(r, ms));

  // Frame shell PWA: rapatnya ada di iframe #webclient, yang punya salinan
  // script ini sendiri. Tanpa penjagaan, shell ikut melapor "tidak in-call"
  // untuk rapat yang sama lewat port kedua.
  const isShell = () => !!document.querySelector('iframe#webclient');

  function meetingId() {
    return isShell() ? null : Z.meetingIdFrom(location.pathname);
  }

  // #wc-footer tetap di DOM saat bar kontrol tersembunyi (mouse diam) — hanya
  // diberi class footer__hidden.
  function inCall() {
    return !isShell() && !!q(['#wc-footer', 'button.footer__leave-btn', 'button[aria-label="Leave" i]']);
  }

  // Box ada selama caption menyala, juga saat belum ada yang bicara — jadi
  // "region ada" berarti CC nyala, dan auto-CC tak membuka menu More lagi
  // hanya karena ruangan sedang hening. Baris lepas = layout tanpa box.
  function captionsRegion() {
    return document.querySelector(BOX) ?? document.querySelector(ROW);
  }

  // Satu baris = satu pesan yang teksnya terus diganti selama orangnya bicara.
  // State gulungan per elemen baris; objek state-nya diganti setiap ucapan
  // baru, dan objek itulah `key` segmen — jadi ucapan baru di baris yang sama
  // (atau pembicara lain di elemen yang dipakai ulang) mendapat segmen baru.
  const rows = new WeakMap();
  function readCaptions(region) {
    const els = region.matches(ROW) ? [region] : [...region.querySelectorAll(ROW)];
    const out = [];
    for (const row of els) {
      const items = row.querySelectorAll(ITEM);
      const line = [...items].map((i) => i.textContent.trim()).join(' ').replace(/\s+/g, ' ').trim();
      if (!line) continue;
      const who = speaker(row);
      let st = rows.get(row);
      if (!st || st.shown !== line || st.speaker !== who) {
        const r = st && st.speaker !== who ? { fresh: true, before: '', shown: line } : Z.roll(st, line);
        if (r.fresh) st = { before: r.before, shown: r.shown, speaker: who };
        else Object.assign(st, { before: r.before, shown: r.shown });
        rows.set(row, st);
      }
      out.push({ key: st, speaker: who, text: Z.fullText(st) });
    }
    return out;
  }

  // Web client 2026-12 menulis nama di baris; versi lama hanya avatar (alt).
  function speaker(row) {
    const name = row.querySelector(SPEAKER)?.textContent.trim();
    if (name) return name;
    const alt = row.querySelector('img')?.getAttribute('alt')?.trim();
    return alt && !/^(avatar|profile|user|image)\b/i.test(alt) ? alt : '';
  }

  // ── Bahasa caption ─────────────────────────────────────────────────────
  // Zoom mentranskrip dalam SATU bahasa bicara per rapat (bawaan English) —
  // bahasa itu yang harus sama dengan settings.captionLang, kalau tidak
  // ucapan Indonesia ditulis sebagai kata Inggris acak. Disetel sekali per
  // rapat (seperti content/captionlang.js di Meet): bahasa yang user ganti
  // sendiri sesudahnya tidak dibalik.
  let want = Z.lang('id');
  let langDone = false;
  let langTries = 0;
  let busy = false;
  // Dialog bahasa hanya disentuh kalau KITA yang memunculkannya (Show
  // Captions atau pilihan di menu gear). Dialog yang user buka sendiri berisi
  // pilihannya sendiri — mengubahnya berarti membalik keputusan user.
  let expectDialogUntil = 0;
  const expectDialog = () => { expectDialogUntil = Date.now() + 10000; };

  // Listener dulu, snapshot belakangan (pola captionlang.js): snapshot get()
  // bisa lebih tua dari onChanged yang mendarat selagi get berjalan.
  let changed = false;
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== 'local' || !c.settings) return;
    const next = c.settings.newValue?.captionLang;
    if (next === c.settings.oldValue?.captionLang) return;
    changed = true;
    want = Z.lang(next);
    langDone = false; // pilihan baru harus diterapkan walau yang lama sudah
    langTries = 0;
  });
  chrome.storage.local.get('settings')
    .then((d) => { if (!changed) want = Z.lang(d.settings?.captionLang); })
    .catch(() => {});

  function clickSave(dlg) {
    (byLabel(dlg, 'button', SAVE_RE) ?? dlg.querySelector('button.zm-btn--primary, button.zmu-btn--primary'))?.click();
  }

  // Dialog bahasa: pilih bahasa di react-select (dropdown indicator membuka
  // menu tanpa bergantung pada fokus — tab rapat sering tak berfokus), lalu
  // Save. Dialog tanpa pemilih (konfirmasi) langsung di-Save.
  async function dialogStep(dlg) {
    // Satu dialog per harapan: dialog berikutnya (yang user buka sendiri
    // beberapa detik kemudian) bukan milik kita lagi.
    expectDialogUntil = 0;
    const ctrl = dlg.querySelector(RS_CONTROL);
    const value = ctrl?.querySelector(RS_VALUE)?.textContent.trim() ?? '';
    if (!ctrl || want.re.test(value)) { clickSave(dlg); return; }
    q(RS_OPEN, dlg)?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    await later(300);
    const opts = [...document.querySelectorAll(RS_OPTION)];
    const i = Z.pickLabel(opts.map(text), want.re);
    if (i >= 0) opts[i].click();
    await later(300);
    // Bahasa tak tersedia (host membatasi daftar): Save tetap ditekan supaya
    // caption menyala dengan bahasa yang ada, bukan dialog yang menggantung.
    if (dlg.isConnected) clickSave(dlg);
  }

  // Gear caption → baca kode bahasa bicara → kalau beda, pilih dari daftar.
  // Zoom lalu memunculkan dialog konfirmasi (ditangani dialogStep) atau
  // langsung menerapkannya; tick berikutnya memeriksa ulang kodenya.
  async function langStep() {
    const gear = document.querySelector(GEAR);
    if (!gear) return;
    langTries++;
    // Caption disembunyikan (captionhide.js): menu gear ikut tersembunyi, tapi
    // daftar bahasanya kelas bersama dengan menu caption di toolbar, jadi
    // hanya disembunyikan selama langkah ini — tak muncul sekilas di layar.
    const veil = gear.getClientRects().length ? null : document.createElement('style');
    if (veil) {
      veil.textContent = '.new-LT__language-dropdown { visibility: hidden !important; }';
      document.documentElement.append(veil);
    }
    try {
      await pickSpeakingLanguage(gear);
    } finally {
      veil?.remove();
    }
  }

  async function pickSpeakingLanguage(gear) {
    gear.click();
    await later(300);
    const items = [...document.querySelectorAll(`${MENU} ${MENU_ITEM}`)]
      .filter((i) => i.querySelector(LANG_SHORT) && !TRANSLATE_RE.test(i.textContent));
    const item = items.find((i) => SPEAKING_RE.test(i.textContent.replace(i.querySelector(LANG_SHORT).textContent, '').trim()))
      ?? items[0];
    const closeMenus = () => {
      if (document.querySelector(MENU) || document.querySelector(LANG_LIST)) gear.click();
    };
    if (!item) { closeMenus(); return; }
    if (item.querySelector(LANG_SHORT).textContent.trim().toUpperCase() === want.short) {
      langDone = true;
      closeMenus();
      return;
    }
    // Item non-tombol = bahasa dikunci host; peserta tak bisa mengubahnya.
    if (item.tagName !== 'BUTTON') { langDone = true; closeMenus(); return; }
    expectDialog();
    item.click();
    await later(300);
    const opts = [...document.querySelectorAll(LANG_LIST)];
    const i = Z.pickLabel(opts.map(text), want.re);
    if (i >= 0) opts[i].click();
    else closeMenus();
    await later(400);
    const dlg = document.querySelector(DIALOG);
    if (dlg) await dialogStep(dlg);
  }

  async function langTick() {
    if (busy || !inCall()) return;
    busy = true;
    try {
      const dlg = document.querySelector(DIALOG);
      if (dlg) {
        if (Date.now() < expectDialogUntil) await dialogStep(dlg);
      } else if (!langDone && langTries < 3) {
        await langStep();
      }
    } finally {
      busy = false;
    }
  }

  const timer = setInterval(() => {
    if (!chrome.runtime?.id) { clearInterval(timer); return; } // script yatim
    langTick();
  }, 2000);

  // ── Menyalakan caption ─────────────────────────────────────────────────
  // More → "Show Captions" (→ dialog bahasa pertama kali, diurus langTick).
  // Satu langkah per panggilan; captions.js memanggilnya sekali per tick. Menu
  // yang kita buka dan ternyata tak berisi item caption (host mematikan
  // caption) ditutup lagi, lalu berhenti mencoba.
  let menuOpenedByUs = false;
  let on = false;
  let gaveUp = false;
  function closeMenu() {
    if (menuOpenedByUs) q(MORE_BUTTON)?.click();
    menuOpenedByUs = false;
  }
  function enableCaptions() {
    if (gaveUp || document.querySelector(DIALOG)) return;
    if (byLabel(document, MORE_ITEM, HIDE_RE)) { on = true; closeMenu(); return; }
    const show = byLabel(document, MORE_ITEM, SHOW_RE);
    if (show) { expectDialog(); show.click(); menuOpenedByUs = false; return; }
    if (menuOpenedByUs) {
      const sub = byLabel(document, '.dropdown-item, [role="menuitem"]', SUBMENU_RE);
      if (sub) { sub.click(); return; }
      closeMenu();
      gaveUp = true;
      return;
    }
    const more = q(MORE_BUTTON);
    if (more) { more.click(); menuOpenedByUs = true; }
  }

  globalThis.CaptionSource = {
    meetingId,
    inCall,
    captionsRegion,
    readCaptions,
    // Status CC hanya diketahui setelah menu More pernah memperlihatkan
    // "Hide Captions". Setiap klik Zoom punya arah sendiri (Show/Hide), jadi
    // mengulang saat status tak diketahui aman — beda dengan toggle `c` Meet.
    ccState: () => (on ? true : null),
    retryUnknownCc: true,
    enableCaptions,
    maxCcTries: 8,
    // Zoom tak punya pilihan "Sumber transkrip": caption selalu dicoba.
    followsSourceSetting: false,
    // Disembunyikan content/captionhide.js: seluruh overlay (box + gear) di
    // mode melayang maupun tersemat, plus menu gear-nya — menu itu hanya
    // terbuka oleh langStep saat caption disembunyikan.
    hideSelectors: [
      '.live-transcription-subtitle__overlay-container',
      '.live-transcription-subtitle__pin-container',
      '.live-transcription-subtitle__frame',
      BOX,
      `${MENU}--portal`,
    ],
    // Judul tab Zoom generik ("Zoom") — '' = jangan ubah judul tersimpan.
    meetingTitle: () => '',
    onSessionOpen() {
      menuOpenedByUs = false; on = false; gaveUp = false;
      langDone = false; langTries = 0; expectDialogUntil = 0;
    },
  };
})();
