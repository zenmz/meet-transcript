// content/zoom.js — sumber caption Zoom web client untuk content/captions.js.
// SEMUA selector DOM Zoom ada di file ini. Sumber: rekon DOM web client
// app.zoom.us 2026-07…10 (github.com/wanderingstan/openmeetings,
// packages/calls/providers/zoom-selectors.js) — belum diverifikasi di rapat
// tim sendiri. Kalau caption Zoom berhenti tersimpan, perbaiki di sini.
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

  const SUBTITLE = '#live-transcription-subtitle';
  const ROW = '.live-transcription-subtitle__box';
  const ITEM = '.live-transcription-subtitle__item';
  // Item menu More: tombol grid (UI 2026-10) atau item dropdown (UI 2026-07).
  const MENU_ITEM = 'button, a, [role="menuitem"], .dropdown-item';
  const MORE_BUTTON = [
    'button.more-button__dropdown-toggle',
    'button[aria-label^="More meeting control" i]',
    'button[aria-label="More" i]',
  ];
  const SHOW_RE = /^(show captions|tampilkan (teks|takarir|subtitle|keterangan))$/i;
  const HIDE_RE = /^(hide captions|sembunyikan (teks|takarir|subtitle|keterangan))$/i;
  const SUBMENU_RE = /^(captions|teks|takarir|subtitle|keterangan)$/i;
  const SAVE_RE = /^(save|simpan)$/i;

  const label = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim();
  const byLabel = (root, sel, re) => [...root.querySelectorAll(sel)].find((el) => re.test(label(el))) ?? null;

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
    return !!q(['#wc-footer', 'button.footer__leave-btn', 'button[aria-label="Leave" i]']);
  }

  // Overlay caption hanya ada selama caption tampil.
  function captionsRegion() {
    return document.querySelector(SUBTITLE);
  }

  // Satu baris overlay = satu teks yang terus diganti (bukan daftar ucapan
  // seperti Meet). State gulungan per elemen baris; objek state-nya diganti
  // setiap ucapan baru, dan objek itulah `key` segmen — jadi ucapan baru di
  // baris yang sama mendapat segmen baru, bukan menimpa yang lama.
  const rows = new WeakMap();
  function readCaptions(region) {
    const els = region.querySelectorAll(ROW);
    const out = [];
    for (const row of els.length ? els : [region]) {
      const items = row.querySelectorAll(ITEM);
      const text = (items.length ? [...items].map((i) => i.textContent.trim()).join(' ') : row.textContent)
        .replace(/\s+/g, ' ').trim();
      if (!text) continue;
      let st = rows.get(row);
      if (!st || st.shown !== text) {
        const r = Z.roll(st, text);
        if (r.fresh) st = { before: r.before, shown: r.shown };
        else Object.assign(st, { before: r.before, shown: r.shown });
        rows.set(row, st);
      }
      out.push({ key: st, speaker: speaker(row), text: Z.fullText(st) });
    }
    return out;
  }

  // Zoom tak menulis nama di overlay — hanya avatar (alt) atau inisial.
  function speaker(row) {
    const alt = row.querySelector('img')?.getAttribute('alt')?.trim();
    if (alt && !/^(avatar|profile|user|image)\b/i.test(alt)) return alt;
    return row.querySelector('.zmu-data-selector-item__icon')?.textContent.trim() ?? '';
  }

  // Menyalakan caption: More → "Show Captions" (→ dialog bahasa pertama kali
  // → Save). Satu langkah per panggilan; captions.js memanggilnya sekali per
  // tick. Menu yang kita buka dan ternyata tak berisi item caption (host
  // mematikan caption) ditutup lagi, lalu berhenti mencoba.
  let menuOpenedByUs = false;
  let on = false;
  let gaveUp = false;
  function closeMenu() {
    if (menuOpenedByUs) q(MORE_BUTTON)?.click();
    menuOpenedByUs = false;
  }
  function enableCaptions() {
    if (gaveUp) return;
    const dlg = document.querySelector('.lt-select-language');
    if (dlg) { byLabel(dlg, 'button', SAVE_RE)?.click(); return; }
    if (byLabel(document, MENU_ITEM, HIDE_RE)) { on = true; closeMenu(); return; }
    const show = byLabel(document, MENU_ITEM, SHOW_RE);
    if (show) { show.click(); menuOpenedByUs = false; return; }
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
    // Judul tab Zoom generik ("Zoom") — '' = jangan ubah judul tersimpan.
    meetingTitle: () => '',
    onSessionOpen() { menuOpenedByUs = false; on = false; gaveUp = false; },
  };
})();
