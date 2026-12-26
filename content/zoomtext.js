// content/zoomtext.js — bagian pure caption Zoom web client (diuji di node).
// Classic script (globalThis), sama seperti session.js.
(() => {
  // Harus sama dengan ZOOM_RE di service worker: rekaman dan caption satu
  // rapat wajib menulis ke record yang sama (`zoom-<nomor>`).
  const ZOOM_RE = /^\/wc\/(?:join\/)?(\d+)(?:\/(?:join|start))?/;

  function meetingIdFrom(pathname) {
    const m = String(pathname ?? '').match(ZOOM_RE);
    return m ? `zoom-${m[1]}` : null;
  }

  const words = (s) => String(s ?? '').split(/\s+/).filter(Boolean);
  // Pembanding kata: huruf kecil tanpa tanda baca — ASR Zoom menambah/mengganti
  // koma & titik saat kalimatnya berkembang ("Halo" → "Halo,").
  const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const same = (a, b) => norm(a) === norm(b);

  // Overlap minimal (kata) supaya "kepala kalimat tergulung keluar" dibedakan
  // dari ucapan baru yang kebetulan sama-sama diawali "ya"/"oke".
  const MIN_OVERLAP = 3;

  // Satu baris caption Zoom menampilkan SATU teks yang terus diperbarui. Tiap
  // pembaruan adalah salah satu dari:
  // 1. ucapan yang sama bertambah panjang / dikoreksi ASR → awalnya sama;
  // 2. ucapan yang sama tapi kepalanya tergulung keluar (Zoom memotong awal
  //    teks yang terlalu panjang) → diawali EKOR teks sebelumnya;
  // 3. ucapan baru.
  // state = { before, shown }: `shown` teks yang terakhir tampil, `before`
  // bagian ucapan ini yang sudah tergulung keluar. Teks lengkap = before+shown.
  // Hasil `fresh` = ucapan baru → pemanggil membuat segmen baru.
  function roll(state, next) {
    const nw = words(next);
    const shown = nw.join(' ');
    const pw = words(state?.shown);
    if (!pw.length) return { before: '', shown, fresh: true };

    // (1) Awal sama. Ekor boleh dikoreksi: sampai 2 kata terakhir teks lama
    // boleh berbeda (1 kata untuk teks pendek), dan teks yang memendek juga
    // dianggap koreksi.
    let cp = 0;
    while (cp < pw.length && cp < nw.length && same(pw[cp], nw[cp])) cp++;
    const slack = pw.length >= 4 ? 2 : 1;
    if (cp >= 1 && cp >= Math.min(pw.length, nw.length) - slack) {
      return { before: state.before, shown, fresh: false };
    }

    // (2) Kepala tergulung: cari potongan ekor teks lama yang menjadi awal
    // teks baru. Kata terakhir teks lama boleh sudah dikoreksi.
    for (let i = 1; i <= pw.length - MIN_OVERLAP; i++) {
      let m = 0;
      while (i + m < pw.length && m < nw.length && same(pw[i + m], nw[m])) m++;
      if (m >= MIN_OVERLAP && pw.length - (i + m) <= 1) {
        const before = [state.before, ...pw.slice(0, i)].filter(Boolean).join(' ');
        return { before, shown, fresh: false };
      }
    }

    // (3) Ucapan baru.
    return { before: '', shown, fresh: true };
  }

  const fullText = (state) => [state.before, state.shown].filter(Boolean).join(' ');

  globalThis.MeetZoomText = { meetingIdFrom, roll, fullText };
})();
