// lib/chromestt.js — STT bawaan Chrome: Web Speech API on-device (Chrome 139+).
// Classic script (globalThis.MeetChromeStt), dipakai offscreen + panel.
// Audio tidak keluar dari komputer dan tak butuh server/API key, tapi engine-nya
// hanya mendengarkan track yang SEDANG diputar: rekaman yang sudah tersimpan
// ditranskrip dengan memutarnya ulang secara senyap, dalam waktu nyata.
(() => {
  const SR = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;

  // Kode bahasa di Settings ('id', 'en', kosong) → tag BCP-47 yang diminta paket
  // bahasa on-device. Web Speech tidak punya deteksi bahasa otomatis, jadi
  // kosong jatuh ke Indonesia — bahasa rapat yang paling sering.
  const REGION = { id: 'id-ID', en: 'en-US', ms: 'ms-MY', jv: 'jv-ID', su: 'su-ID', ja: 'ja-JP',
    ko: 'ko-KR', zh: 'zh-CN', ar: 'ar-SA', nl: 'nl-NL', de: 'de-DE', fr: 'fr-FR', es: 'es-ES' };
  function speechLang(code) {
    const c = String(code ?? '').trim();
    if (!c) return 'id-ID';
    if (c.includes('-')) return c;
    return REGION[c.toLowerCase()] ?? c;
  }

  // 'available' | 'downloadable' | 'downloading' | 'unavailable'. Status ini
  // dihitung PER ORIGIN: paket yang sudah terpasang untuk situs lain tetap
  // terbaca 'downloadable' di extension sampai extension sendiri memanggil
  // install() (dari klik user — panel, satu origin dengan offscreen).
  async function availability(lang) {
    const C = SR();
    if (!C?.available) return 'unavailable';
    return C.available({ langs: [lang], processLocally: true });
  }

  const packMissing = (lang) => `Paket bahasa ${lang} untuk STT bawaan Chrome belum terpasang — `
    + 'pasang di Settings → Transkrip audio.';
  // Error yang tak akan sembuh dengan start ulang. Sisanya (no-speech, aborted,
  // network) diakhiri 'end' dan sesi dimulai lagi.
  const FATAL = {
    'language-not-supported': packMissing,
    'not-allowed': () => 'Chrome menolak speech recognition (not-allowed).',
    'service-not-allowed': () => 'Speech recognition on-device tidak tersedia di Chrome ini.',
    'audio-capture': () => 'Audio untuk speech recognition tidak bisa dibaca (audio-capture).',
  };

  // Dengarkan satu track audio sampai stop(). clock() = posisi audio saat ini
  // dalam ms, relatif ke awal yang diinginkan pemanggil — dicatat saat sebuah
  // ucapan PERTAMA terdengar (hasil interim), bukan saat finalnya datang
  // beberapa detik kemudian.
  // Sesi Web Speech berakhir sendiri (jeda panjang, batas internal), jadi sesi
  // baru dimulai lagi selama track masih hidup. Sesi yang mati < 1 detik lima
  // kali beruntun dianggap rusak — tanpa rem itu loop start/end memakan CPU
  // sepanjang rapat tanpa menghasilkan apa pun.
  function listen(track, { lang, clock }) {
    const C = SR();
    const segments = [];
    let error = null;
    let stopping = false;
    let rec = null;
    let quickEnds = 0;
    let onEnded;
    const ended = new Promise((r) => { onEnded = r; });
    let onFailed;
    const failed = new Promise((r) => { onFailed = r; });
    const fail = (msg) => {
      if (error) return;
      error = msg;
      stopping = true;
      onFailed(msg);
    };

    const run = () => {
      const startedAt = Date.now();
      const starts = new Map(); // indeks hasil di sesi ini → ms awal ucapan
      const emitted = new Set();
      rec = new C();
      Object.assign(rec, { lang, processLocally: true, continuous: true, interimResults: true });
      rec.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (!starts.has(i)) starts.set(i, clock());
          const r = e.results[i];
          if (!r.isFinal || emitted.has(i)) continue;
          emitted.add(i);
          const text = (r[0]?.transcript ?? '').trim();
          if (text) segments.push({ start: Math.max(0, starts.get(i)) / 1000, text });
        }
      };
      rec.onerror = (e) => {
        const f = FATAL[e.error];
        if (f) fail(f(lang));
      };
      rec.onend = () => {
        if (stopping || track.readyState !== 'live') return onEnded();
        quickEnds = Date.now() - startedAt < 1000 ? quickEnds + 1 : 0;
        if (quickEnds >= 5) {
          fail('Speech recognition Chrome berhenti terus-menerus tanpa hasil.');
          return onEnded();
        }
        try { run(); } catch (err) { fail(err.message); onEnded(); }
      };
      rec.start(track);
    };

    if (!C) {
      fail('Browser ini tidak punya speech recognition.');
      onEnded();
    } else {
      try { run(); } catch (err) { fail(err.message); onEnded(); }
    }

    return {
      failed,
      // Ucapan terakhir baru jadi final setelah engine mendengar jeda sesudahnya;
      // stop() yang datang lebih dulu membuangnya (teruji: kalimat penutup
      // rekaman hilang). Jadi engine dibiarkan mendengar `tailMs` hening dulu.
      // Final yang masih diproses datang sebelum 'end' — ditunggu, tapi tak
      // tanpa batas: engine yang macet tak boleh menahan transkrip seluruh rapat.
      async stop(timeoutMs = 5000, tailMs = 2000) {
        if (!stopping && tailMs) await new Promise((r) => setTimeout(r, tailMs));
        if (!stopping) {
          stopping = true;
          try { rec?.stop(); } catch { onEnded(); }
        }
        await Promise.race([ended, new Promise((r) => setTimeout(r, timeoutMs))]);
        return { segments, error };
      },
    };
  }

  // Satu potongan rekaman (webm berdiri sendiri) → {segments} | {error}, dengan
  // start per segmen dalam detik dari awal potongan — bentuk yang sama dengan
  // hasil STT HTTP, jadi mergeSttChunks berlaku apa adanya.
  // Diputar SENYAP: elemen audio dialirkan ke MediaStreamDestination saja,
  // tidak ke speaker (createMediaElementSource memindahkan keluarannya).
  async function transcribeBlob(blob, lang) {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    const ctx = new AudioContext();
    try {
      const dst = ctx.createMediaStreamDestination();
      ctx.createMediaElementSource(audio).connect(dst);
      await ctx.resume();
      const l = listen(dst.stream.getAudioTracks()[0], { lang, clock: () => audio.currentTime * 1000 });
      const played = new Promise((resolve, reject) => {
        audio.onended = resolve;
        audio.onerror = () => reject(new Error('Potongan audio tidak bisa diputar: '
          + (audio.error?.message || 'file rusak')));
      });
      try {
        await audio.play();
        // Error fatal (paket bahasa belum ada) muncul di detik pertama — tak
        // perlu menunggu potongan 10 menit habis diputar untuk tahu hasilnya nol.
        await Promise.race([played, l.failed]);
      } catch (e) {
        await l.stop(0, 0);
        return { error: e.message };
      } finally {
        audio.pause();
      }
      const r = await l.stop();
      return r.error ? { error: r.error } : { segments: r.segments };
    } finally {
      ctx.close().catch(() => {});
      URL.revokeObjectURL(url);
    }
  }

  globalThis.MeetChromeStt = { speechLang, availability, listen, transcribeBlob, packMissing };
})();
