// panel/panel.js — render live transcript, riwayat, settings dari storage.
const M = globalThis.MeetMerge;
const view = document.getElementById('view');
// Bar Simpan Settings; kosong (dan tersembunyi lewat CSS) di tab lain.
const footer = document.getElementById('footer');
let tab = 'live';
let viewingId = null; // di tab Riwayat: meeting yang sedang dibuka
let status = { id: null, inCall: false, captionsOn: false, lastSegmentAt: 0, captionsOnAt: 0 };
let recState = { recording: false, transcribing: false, saving: false, done: 0, total: 0, error: null };
// Label status siklus rekam yang sedang selesai. saving = Stop menyimpan arsip
// tanpa STT (Meet bermode caption & platform lain) — bukan "Mentranskrip…".
const busyLabel = () => (recState.saving ? 'Menyimpan rekaman…'
  : recState.total ? `Mentranskrip… ${recState.done}/${recState.total}` : 'Mentranskrip…');
// Firefox tidak punya tabCapture — rekam audio mustahil di sana, jadi seluruh
// UI-nya (bar rekam di tab Live, sumber "Rekam audio" + blok STT di Settings)
// disembunyikan. Tombol audio di Riwayat TIDAK perlu digate: syaratnya
// audioMeta milik meeting itu, dan di Firefox tak pernah ada audio tersimpan.
const HAS_AUDIO = !!chrome.tabCapture;

let settingsCache = {};
async function loadSettings() { settingsCache = (await chrome.storage.local.get('settings')).settings ?? {}; }

// Dipakai bersama popup — lihat lib/ui.js.
const { el, mkBtn, mkDropdown } = globalThis.MeetUi;

// Minta izin host sekaligus untuk semua base URL: dua request permintaan
// berurutan di satu klik kehilangan user activation di antara dialog (throw
// "must be called during a user gesture") — satu dialog gabungan menghindari
// itu. Dipakai Simpan, Tes AI/STT, dan Generate transkrip; wajib dipanggil
// sebelum await lain di handler klik.
// invalidUrl ditandai di objek error, bukan dicocokkan dari teks pesannya:
// pemanggil harus bisa membedakan "URL-nya salah, jangan simpan" dari "izin
// ditolak, tetap simpan" — dan pencocokan awalan teks diam-diam gagal begitu
// ada pesan baru yang tidak memakai awalan itu.
const badUrl = (m) => Object.assign(new Error(m), { invalidUrl: true });
async function ensureOrigins(bases) {
  const patterns = [];
  for (const b of bases) {
    // new URL() saja terlalu longgar: "localhost:8080/v1" (skema lupa diketik)
    // ikut parse jadi protocol "localhost:" + hostname kosong, lolos ke
    // permissions.request sebagai pattern rusak. Wajib http/https + hostname.
    let u;
    try { u = new URL(b); } catch { u = null; }
    if (!u || !/^https?:$/.test(u.protocol) || !u.hostname) throw badUrl(`URL tidak valid: ${b}`);
    // Match pattern Chrome tidak mengenal literal IPv6 sama sekali — pattern
    // "http://[::1]/*" ditolak permissions.request, dan penolakan itu tampil
    // sebagai "izin ditolak" yang menyesatkan. Katakan sebabnya.
    if (u.hostname.startsWith('[')) {
      throw badUrl(`Alamat IPv6 tidak didukung Chrome: ${b}. Pakai 127.0.0.1 atau nama host.`);
    }
    // Match pattern Chrome tidak boleh berisi port — pakai hostname saja
    // (pattern tanpa port otomatis mencakup semua port, mis. localhost:20128).
    const p = `${u.protocol}//${u.hostname}/*`;
    if (p !== 'https://api.openai.com/*') patterns.push(p);
  }
  if (!patterns.length) return;
  if (!await chrome.permissions.request({ origins: [...new Set(patterns)] }).catch(() => false)) {
    throw new Error(`Izin akses ${patterns.join(', ')} ditolak.`);
  }
}

// Side panel tidak punya console yang dilihat user, dan halaman Errors di
// chrome://extensions cuma menampilkan stack minified milik vendor TANPA baris
// pesannya — persis bagian yang dibutuhkan untuk tahu apa yang salah. Jadi
// pesan + stack ditempelkan ke panel sendiri, bisa disorot dan disalin.
function reportError(what, e) {
  let box = document.getElementById('crash');
  if (!box) {
    box = el('div', 'error');
    box.id = 'crash';
    document.body.prepend(box);
  }
  box.textContent = `${what}: ${e?.message || e}\n${e?.stack ?? ''}`;
}
// Rejection tanpa handler adalah justru yang paling tidak terlihat: tidak ada
// jejaknya di UI sama sekali, cuma di halaman Errors.
addEventListener('unhandledrejection', (ev) => reportError('Promise gagal', ev.reason));
addEventListener('error', (ev) => reportError('Error', ev.error ?? ev.message));

function selectTab(name) {
  tab = name;
  viewingId = null;
  document.querySelectorAll('nav button').forEach((x) => x.classList.toggle('active', x.dataset.tab === name));
}

document.querySelectorAll('nav button').forEach((b) =>
  b.addEventListener('click', () => {
    // Hanya Settings yang dilindungi: menggambar ulang di sana membuang semua
    // editan yang belum disimpan (Template MoM, API key) tanpa peringatan.
    // Tab lain HARUS boleh digambar ulang — daftar Riwayat tidak punya jalur
    // refresh lain, jadi memblokirnya membuat meeting baru tak pernah muncul
    // sampai user memantul ke tab lain dan kembali.
    if (b.dataset.tab === tab && tab === 'settings') return;
    selectTab(b.dataset.tab);
    render();
  })
);

chrome.runtime.onMessage.addListener((msg) => {
  // Dibuka dari popup selagi panel ini SUDAH terbuka: tak ada init kedua yang
  // membaca get-active, jadi perpindahannya datang sebagai pesan.
  if (msg.type === 'open-panel-tab') {
    chrome.runtime.sendMessage({ type: 'panel-tab-consumed' }).catch(() => {});
    // Gear popup saat panel SUDAH di Settings: jangan gambar ulang — itu
    // membuang editan yang belum disimpan (aturan yang sama dengan tab nav).
    if (msg.tab === 'settings' && tab === 'settings') return;
    selectTab(msg.tab);
    if (msg.id) viewingId = msg.id;
    render();
    return;
  }
  if (msg.type === 'status') {
    // Ganti meeting = keluhan rekaman meeting sebelumnya tidak berlaku lagi.
    // recState.error satu slot global tanpa pemilik, jadi tanpa ini error dari
    // ruang A tercat di atas tab Live ruang B — dan pesan seperti "Bukan halaman
    // meeting aktif" menempel sampai sesi panel berakhir.
    if (msg.id !== status.id) recState.error = null;
    status = msg;
    if (tab === 'live') render();
  } else if (msg.type === 'meeting-updated') {
    if ((tab === 'live' && msg.id === status.id) || (tab === 'history' && msg.id === viewingId)) render();
  } else if (msg.type === 'ai-inject') {
    // Hasil "Kirim ke Gemini/ChatGPT". Gagal → dicat di view meeting lewat
    // momErrors (kotak yang sama dengan error MoM); sukses → tak ada kabar,
    // tab AI-nya sendiri sudah jadi buktinya. Tanpa `id` = laporan mentah dari
    // content script di tab AI (broadcast sampai ke sini juga) — yang dipakai
    // adalah terusan dari SW yang membawa id meeting.
    if (msg.ok || !msg.id) return;
    momErrors.set(msg.id, `Kirim ke AI gagal: ${msg.error} Prompt sudah ada di clipboard — paste manual di tab AI.`);
    if ((tab === 'live' && msg.id === status.id) || (tab === 'history' && msg.id === viewingId)) render();
  } else if (msg.type === 'rec-state') {
    // Cache audio-meta dibuang hanya saat siklus rekam/transkrip BERGANTI
    // status. Dibuang tiap pesan berarti tiap audio-progress (satu per chunk,
    // plus tiap kabar unduh model) memaksa satu indexedDB.open lagi.
    const wasActive = recState.recording || recState.transcribing;
    if (wasActive !== (msg.recording || msg.transcribing)) audioMetaKey = null;
    recState = { recording: msg.recording, transcribing: msg.transcribing, saving: !!msg.saving,
      done: msg.done ?? 0, total: msg.total ?? 0,
      // 'error' in msg, bukan msg.error ?? null: broadcast progress tidak
      // membawa field error sama sekali, dan menganggapnya null menghapus
      // peringatan yang baru saja terbit (mis. "belum ada suara masuk") begitu
      // chunk pertama mulai ditranskrip. Yang menghapus hanya rekaman baru,
      // yang memang mengirim error: null secara eksplisit.
      error: 'error' in msg ? msg.error : recState.error };
    // View meeting di tab Riwayat ikut dirender ulang: "Transkrip ulang"
    // dijalankan dari SANA, dan progres/error-nya cuma datang lewat pesan ini.
    // Tanpa ini tombolnya duduk disabled "Mentranskrip…" tanpa kabar apa pun,
    // dan kalau offscreen error, errornya tak pernah tampil sama sekali.
    // Daftar riwayat sengaja tidak ikut — rerender-nya melempar scroll ke atas.
    if (tab === 'live' || (tab === 'history' && viewingId)) render();
  }
});

async function getMeeting(id) {
  return (await chrome.storage.local.get('meeting:' + id))['meeting:' + id] ?? null;
}

const safeName = (s) => s.replace(/[\/\\:*?"<>|]/g, '-');

// Prompt MoM lengkap (template + transkrip) untuk paste ke AI web tanpa API key.
const promptText = (meeting) => M.fillTemplate(
  settingsCache.momTemplate || M.DEFAULT_MOM_TEMPLATE,
  M.formatTranscript(meeting.segments));

function download(name, data) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'text/plain' }));
  a.download = safeName(name);
  a.click();
  // Revoke ditunda: dialog "Save as" baru membaca blob setelah click() kembali.
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Tiap chunk adalah file webm berdiri sendiri (satu MediaRecorder per chunk),
// jadi tidak digabung: menyambung dua webm menghasilkan file berheader ganda
// yang di kebanyakan player cuma terbaca potongan pertamanya. Diunduh terpisah
// dan dinomori supaya urutannya jelas.
// Satu meeting bisa punya beberapa rekaman, dan nama file harus membedakannya
// — tanpa `suffix`, rekaman kedua turun sebagai "Judul (1).webm" dari Chrome
// dan tak ada tanda rekaman mana itu.
async function downloadAudio(meeting, rec, suffix) {
  const saved = await globalThis.MeetAudioStore.loadAudio(rec.recId);
  if (!saved?.blobs?.length) return 0;
  // Kepemilikan dicek ULANG di sini, bukan cuma lewat gate tombolnya: gate itu
  // membaca daftar rekaman yang di-cache, dan view meeting di tab Riwayat tidak
  // dirender ulang saat arsip recurring me-retag meetingId sebuah rekaman.
  if (saved.meetingId !== meeting.id) return 0;
  // Dinomori dengan indeks ASLI potongan, bukan posisi di array: kalau ada
  // potongan yang gagal tersimpan, penomoran berurutan membuat file-file itu
  // tidak lagi cocok dengan slot 10 menit di transkrip.
  saved.blobs.forEach((blob, i) => download(
    saved.blobs.length > 1
      ? `${meeting.title}${suffix}-${String((saved.indices?.[i] ?? i) + 1).padStart(2, '0')}.webm`
      : `${meeting.title}${suffix}.webm`,
    blob));
  return saved.blobs.length;
}

// Kebalikan audio: part video BUKAN file berdiri sendiri — gabungan berurutan
// seluruh part = satu file webm valid, jadi diunduh sebagai SATU file.
// "-video" di nama: hindari tabrakan dengan unduhan audio satu-file.
async function downloadVideo(meeting, rec, suffix) {
  const saved = await globalThis.MeetAudioStore.loadVideo(rec.recId);
  if (!saved?.blobs?.length) return false;
  if (saved.meetingId !== meeting.id) return false; // alasan sama dengan downloadAudio
  download(`${meeting.title}${suffix}-video.webm`, new Blob(saved.blobs, { type: 'video/webm' }));
  return true;
}

// Epoch guard: render async saling balapan (klik tab vs broadcast SW);
// pass yang kalah cepat tidak boleh menimpa DOM pass yang lebih baru.
let renderEpoch = 0;
let lastRenderedKey = null; // view terakhir yang digambar renderMeeting (id|live)
let audioMeta = null;       // daftar rekaman (listRecordings) terakhir, atau null
let audioMetaKey = null;    // view key yang menghasilkannya (null = wajib tanya lagi)
const momErrors = new Map(); // meetingId → pesan error MoM terakhir

async function render() {
  const epoch = ++renderEpoch;
  if (tab === 'live') return renderMeeting(status.id, true, epoch);
  if (tab === 'history') return viewingId ? renderMeeting(viewingId, false, epoch) : renderHistory(epoch);
  return renderSettings(epoch);
}

async function renderMeeting(id, live, epoch) {
  const meeting = id ? await getMeeting(id) : null;
  const viewKey = `${id}|${live}`;
  // Daftar rekaman menentukan item "Unduh audio"/"Unduh video" dan "Transkrip
  // ulang" (5 rekaman terakhir yang disimpan). Diambil SEBELUM replaceChildren
  // supaya rerender 2-detikan tidak membuat action bar + daftar segmen
  // berkedip, dan di-cache per view karena tiap panggilan = satu indexedDB.open.
  // undefined = pembacaan GAGAL (jangan di-cache, tombolnya harus bisa muncul
  // di render berikutnya), null = memang tak ada rekaman (aman di-cache).
  let meta = audioMeta;
  let metaKey = audioMetaKey;
  if (meeting?.source !== 'audio') { meta = null; metaKey = null; }
  else if (audioMetaKey !== viewKey) {
    const res = await globalThis.MeetAudioStore.listRecordings().catch(() => undefined);
    meta = res ?? null;
    metaKey = res === undefined ? null : viewKey;
  }
  if (epoch !== renderEpoch) return; // pass lebih baru sudah jalan
  // Cache baru ditulis SETELAH epoch dicek: pass yang kalah balapan tidak boleh
  // menimpa hasil pass yang lebih baru, walau ia sudah terlanjur membacanya.
  audioMeta = meta;
  audioMetaKey = metaKey;
  const sameView = viewKey === lastRenderedKey;
  lastRenderedKey = viewKey;
  // Navigasi ke view lain: mulai dari bawah (live) / atas (riwayat).
  // Rerender view yang sama: pertahankan posisi baca.
  const stickToBottom = live && (!sameView || view.scrollHeight - view.scrollTop - view.clientHeight < 40);
  const prevTop = sameView ? view.scrollTop : 0;
  view.replaceChildren();
  footer.replaceChildren();

  // Tidak digate "Sumber transkrip": rekam audio/video boleh dipakai di mode
  // caption juga (caption jalan live, rekaman jadi arsip yang bisa ditranskrip
  // manual dari Riwayat). Tanpa bar ini di mode caption, rekaman yang dimulai
  // dari klik kanan tidak punya tombol Stop, progres, maupun tempat errornya
  // muncul.
  if (live && HAS_AUDIO) {
    const bar = el('div', 'actions');
    if (recState.transcribing) {
      bar.append(el('span', 'muted', busyLabel()));
    } else if (recState.recording) {
      const stop = el('button', null, 'Stop rekam');
      stop.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'stop-recording' }));
      bar.append(stop, el('span', 'muted', ' ● merekam'));
    } else {
      // Start TIDAK bisa dari sini: tabCapture butuh izin per-tab yang hanya
      // diberikan invocation activeTab, dan klik di side panel bukan salah
      // satunya — Chrome menolak dengan "Extension has not been invoked for
      // the current page". Tombolnya ada di popup ikon toolbar (popup/popup.js).
      bar.append(el('span', 'muted', 'Mulai rekam dari ikon extension → Rekam.'));
    }
    if (recState.error) bar.append(el('div', 'err', ' ' + recState.error));
    view.append(bar);
  }

  // Teks biasa, bukan card berwarna — permintaan user: tanpa kotak kuning.
  if (settingsCache.transcriptSource !== 'audio' && live && status.inCall && !status.captionsOn) {
    view.append(el('p', 'muted',
      'Caption mati. Nyalakan CC di toolbar Meet supaya transkrip terisi.'));
  }
  const quietSince = Math.max(status.lastSegmentAt || 0, status.captionsOnAt || 0);
  if (settingsCache.transcriptSource !== 'audio' && live && status.inCall && status.captionsOn && quietSince && Date.now() - quietSince > 30000) {
    view.append(el('p', 'muted',
      'Caption nyala tapi tidak ada teks masuk 30 detik terakhir. Kalau ada yang bicara, kemungkinan DOM Meet berubah — perbaiki content/selectors.js.'));
  }

  if (!meeting) {
    view.append(el('p', 'muted',
      // Rekaman tab non-Meet tak punya record "aktif" di view ini (content
      // script cuma melacak ruang Meet), jadi hasilnya mendarat di Riwayat.
      !live ? 'Meeting tidak ditemukan.'
        : 'Tidak ada meeting Meet aktif. Tombol Rekam di atas tetap jalan untuk tab aktif (Discord dsb.) — hasilnya masuk ke Riwayat.'));
    return;
  }

  if (!live) {
    const back = el('button', null, '← Riwayat');
    back.addEventListener('click', () => { viewingId = null; render(); });
    view.append(back);
  }
  view.append(el('h2', null, meeting.title));
  view.append(el('p', 'muted', new Date(meeting.startedAt).toLocaleString()));

  if (momErrors.has(meeting.id)) view.append(el('div', 'error', momErrors.get(meeting.id)));

  // Error rekam/transkrip di atas hanya dicat di bar tab Live. Dicat juga di
  // sini supaya error (mis. "Transkrip kosong") ketemu tombol "Transkrip ulang"
  // di view meeting tersimpan. Digate ke meeting pemilik audio: recState.error
  // satu slot global, tanpa gate ini error rekaman meeting A ikut tercat di
  // meeting caption lama B yang tak punya tombolnya — persis kebingungan yang
  // mau dihilangkan.
  if (!live && recState.error && (audioMeta ?? []).some((r) => r.meetingId === meeting.id)) {
    view.append(el('div', 'err', recState.error));
  }

  // Panel cuma ~350px — tujuh tombol sejajar jadi empat baris. Tiga dropdown
  // (Copy / MoM / Unduh) + Transkrip ulang muat satu baris.
  const actions = el('div', 'actions');
  const btn = (label, fn, box = actions) => mkBtn(label, fn, box);
  // Label balik sendiri: tab Live menggambar ulang tiap 2 detik sehingga
  // tombolnya ter-reset, tapi view meeting di Riwayat tidak — di sana "Disalin ✓"
  // menetap selamanya dan klik berikutnya tak memberi umpan balik apa pun.
  const flash = (b, label, ms = 2000) => {
    const asli = b.dataset.label ?? (b.dataset.label = b.textContent);
    b.textContent = label;
    clearTimeout(Number(b.dataset.timer));
    b.dataset.timer = String(setTimeout(() => { b.textContent = asli; }, ms));
  };
  const dropdown = (key, label) => mkDropdown(actions, key, label);

  const copy = dropdown('copy', 'Copy');
  const copyTo = (text) => async () => {
    try {
      await navigator.clipboard.writeText(text());
      flash(copy.head, 'Disalin ✓');
    } catch {
      flash(copy.head, 'Gagal menyalin');
    }
  };
  copy.item('Copy transkrip', copyTo(() => M.formatTranscript(meeting.segments)));
  // Prompt kosong tak berguna (Gemini auto-submit blank message, copy menyalin
  // blank) — item prompt hanya muncul kalau ada transkrip untuk diisi.
  if (meeting.segments.length) copy.item('Copy Prompt+Transkrip', copyTo(() => promptText(meeting)));

  const mom = dropdown('mom', meeting.mom ? 'Regenerate MoM' : 'Generate MoM');
  mom.item(meeting.mom ? 'Regenerate MoM' : 'Generate MoM', async () => {
    mom.head.textContent = 'Menghasilkan…';
    momErrors.delete(meeting.id);
    const res = await chrome.runtime.sendMessage({ type: 'generate-mom', id: meeting.id })
      .catch(() => null);
    if (!res?.ok) momErrors.set(meeting.id, res?.error ?? 'Gagal menghubungi service worker.');
    render(); // state persisten + render(): epoch-safe, error tetap tampil setelah rerender
  });
  // Jalur tanpa API key: prompt ditempel ke web AI (target di AI_TARGETS, SW).
  // Hanya kalau ada transkrip — prompt kosong = auto-submit pesan blank.
  if (meeting.segments.length) {
    for (const [name, target] of [['Gemini', 'gemini'], ['ChatGPT', 'chatgpt']]) {
      mom.item('Kirim ke ' + name, async () => {
        mom.head.textContent = `Membuka ${name}…`;
        const prompt = promptText(meeting);
        // Clipboard dulu: asuransi kalau injeksi gagal (DOM situs berubah).
        await navigator.clipboard.writeText(prompt).catch(() => {});
        chrome.runtime.sendMessage({ type: 'send-to-ai', target, text: prompt, id: meeting.id });
        // Tab Riwayat tidak rerender sendiri — label harus balik sendiri.
        setTimeout(() => { mom.head.textContent = mom.label; }, 3000);
      });
    }
  }

  const dl = dropdown('unduh', 'Unduh');
  dl.item('Unduh .txt', () => download(`${meeting.title}.txt`, M.formatTranscript(meeting.segments)));
  dl.item('Unduh .md', () => download(`${meeting.title}.md`, M.formatMarkdown(meeting)));
  // Disembunyikan saat rekam/transkrip jalan: itu keputusan cakupan yang
  // disengaja. Membedakan "rekaman yang sedang jalan" dari "rekaman lama
  // meeting ini" di gate ini menambah satu cabang untuk untung tipis, dan SW
  // menolak kliknya juga.
  // Tombol audio disembunyikan selama rekam/transkrip (SW menolak kliknya), tapi
  // di tab Riwayat tidak ada bar progres seperti di Live — tanpa baris ini,
  // "Transkrip ulang" yang diklik dari sini membuat seluruh blok tombol LENYAP
  // tanpa kabar apa pun sampai selesai.
  if (!live && recState.transcribing && (audioMeta ?? []).some((r) => r.meetingId === meeting.id)) {
    actions.append(el('span', 'muted', busyLabel()));
  }
  // Rekaman MILIK meeting ini yang punya isi. Gate audio (count) dan video
  // (videoCount) DIPISAH per rekaman: part video mendarat tiap 60 detik, chunk
  // audio baru tiap rotasi 10 menit — rekaman yang mati di menit 5 punya video
  // tersimpan tapi count audio masih 0, dan gate gabungan menyembunyikan video
  // yang sebenarnya bisa diselamatkan.
  const recs = (audioMeta ?? []).filter((r) => r.meetingId === meeting.id
    && (r.count > 0 || r.videoCount > 0));
  if (recs.length && !recState.recording && !recState.transcribing) {
    // Satu rekaman: label persis seperti sebelum fitur ini ada. Jam mulai cuma
    // muncul kalau memang ada yang perlu dibedakan.
    const many = recs.length > 1;
    const jam = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    for (const r of recs) {
      const tag = many ? ` — ${jam(r.baseTime)}` : '';
      const sfx = many ? `-${jam(r.baseTime).replace(/\D/g, '')}` : '';
      if (r.count > 0) {
        // Chunk disimpan sambil merekam, jadi item ini juga jalur penyelamat
        // kalau rekaman mati di tengah (browser ditutup) atau STT gagal total:
        // audionya tetap utuh sampai potongan terakhir yang sempat ditulis.
        dl.item(`Unduh audio${tag}${r.count > 1 ? ` (${r.count} file)` : ''}`, async () => {
          const n = await downloadAudio(meeting, r, sfx).catch(() => 0);
          flash(dl.head, n ? `Diunduh ✓${n > 1 ? ` (${n} file)` : ''}` : 'Audio tidak ditemukan', 3000);
        });
        // Chrome memblok unduhan beruntun sampai user mengizinkan sekali — tanpa
        // keterangan ini, file ke-2 dst tampak hilang begitu saja. Di dalam
        // menu, di bawah item yang dijelaskannya.
        if (r.count > 1) dl.list.append(el('span', 'muted',
          'Beberapa file: izinkan "Download multiple files" kalau Chrome bertanya.'));
      }
      if (r.videoCount > 0) {
        dl.item(`Unduh video${tag}`, async () => {
          const ok = await downloadVideo(meeting, r, sfx).catch(() => false);
          flash(dl.head, ok ? 'Diunduh ✓' : 'Video tidak ditemukan', 3000);
        });
      }
    }
    // Ada di SEMUA mode: rekaman Meet bermode caption dan platform lain (Teams,
    // Webex, Slack, Discord, Zoom) tidak ditranskrip saat Stop (autoTranscribe di
    // SW), jadi tombol ini satu-satunya jalan ke transkrip audionya. Tanpa
    // potongan audio tersimpan → tak ada tombol.
    const reable = recs.filter((r) => r.count > 0);
    // Rekaman yang belum pernah ditranskrip tidak punya baris audio:<baseTime>:
    // — labelnya "Generate", bukan "ulang" untuk sesuatu yang belum pernah ada.
    const transcribed = (r) => meeting.segments.some((s) => String(s.id ?? '').startsWith(`audio:${r.baseTime}:`));
    const label = (r) => (transcribed(r) ? 'Transkrip ulang' : 'Generate transkrip');
    if (reable.length) {
      const jalankan = async (r, setLabel) => {
        setLabel('Mentranskrip…');
        momErrors.delete(meeting.id);
        // Izin host STT (atau paket bahasa mode Chrome) disiapkan DI SINI, klik
        // ini user gesture-nya — bukan saat Simpan Settings, supaya user mode
        // caption yang tak pernah memakai STT tak ditanya izin localhost.
        // Dipanggil sebelum await lain: gesture hilang setelah round-trip.
        // Sudah siap → resolve tanpa dialog/unduhan.
        const ep = globalThis.MeetStt.sttEndpoint(settingsCache);
        try {
          if (ep.mode === 'chrome') await ensureSpeechPack(globalThis.MeetChromeStt.speechLang(ep.language));
          else await ensureOrigins([ep.baseUrl].filter(Boolean));
        } catch (e) {
          momErrors.set(meeting.id, e.message + ' Transkrip tidak dijalankan — cek Transkrip audio (STT) di Settings.');
          render();
          return;
        }
        const res = await chrome.runtime.sendMessage(
          { type: 'regenerate-transcript', id: meeting.id, recId: r.recId }).catch(() => null);
        if (!res?.ok) {
          momErrors.set(meeting.id, res?.error ?? 'Gagal menghubungi service worker.');
          render();
        }
        // Sukses: hasil datang lewat broadcast meeting-updated, panel rerender sendiri.
      };
      if (reable.length === 1) {
        const reBtn = btn(label(reable[0]), () => {
          reBtn.disabled = true;
          return jalankan(reable[0], (t) => { reBtn.textContent = t; });
        });
      } else {
        // Dropdown, bukan satu tombol per rekaman: tiap baris transkrip sudah
        // ditandai audio:<baseTime>:, jadi transkrip per rekaman hanya
        // mengganti baris miliknya — pilihannya bermakna, bukan sekadar daftar.
        const re = dropdown('retranskrip', reable.some(transcribed) ? 'Transkrip audio' : 'Generate transkrip');
        for (const r of reable) {
          re.item(`${label(r)} — rekaman ${jam(r.baseTime)}`,
            () => jalankan(r, (t) => { re.head.textContent = t; }));
        }
      }
    }
  }
  view.append(actions);

  const list = el('div');
  for (const s of meeting.segments) {
    const seg = el('div', 'seg');
    const head = el('div');
    head.append(el('span', 'who', s.speaker), el('span', 'time', new Date(s.t).toLocaleTimeString()));
    seg.append(head, el('div', null, s.text));
    list.append(seg);
  }
  if (!meeting.segments.length) list.append(el('p', 'muted', 'Belum ada caption masuk.'));
  view.append(list);

  if (meeting.mom) {
    view.append(el('h3', null, 'MoM'));
    view.append(el('div', 'mom', meeting.mom));
  }
  view.scrollTop = stickToBottom ? view.scrollHeight : prevTop;
}

async function renderHistory(epoch) {
  const { meetings = [] } = await chrome.storage.local.get('meetings');
  const items = (await Promise.all(meetings.map(getMeeting))).filter(Boolean);
  if (epoch !== renderEpoch) return;
  lastRenderedKey = null;
  view.replaceChildren();
  footer.replaceChildren();
  if (!items.length) {
    view.append(el('p', 'muted', 'Belum ada riwayat.'));
    return;
  }
  for (const m of items) {
    const item = el('button', 'item');
    item.append(
      el('div', 'who', m.title),
      el('div', 'muted',
        `${new Date(m.startedAt).toLocaleString()} — ${m.segments.length} segmen${m.mom ? ' — MoM ✓' : ''}`)
    );
    item.addEventListener('click', () => { viewingId = m.id; render(); });
    view.append(item);
  }
}

// Bagian Settings yang sedang terbuka — bertahan antar render (Simpan, import,
// pindah tab), supaya bagian yang sedang diisi tidak menutup sendiri.
const openSections = new Set(['meet']);

// Paket bahasa STT bawaan Chrome. install() hanya mau jalan di dalam klik user
// (dialog tidak ada; Chrome langsung mengunduh), jadi dipanggil dari handler
// klik — Pasang paket bahasa di Settings dan Generate transkrip di Riwayat.
async function ensureSpeechPack(lang) {
  const st = await globalThis.MeetChromeStt.availability(lang);
  if (st === 'available') return;
  if (st === 'unavailable') throw new Error(`STT bawaan Chrome tidak mendukung bahasa ${lang} di Chrome ini.`);
  const C = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  if (!await C.install({ langs: [lang], processLocally: true })) {
    throw new Error(`Paket bahasa ${lang} gagal dipasang.`);
  }
}

async function renderSettings(epoch) {
  const { settings = {} } = await chrome.storage.local.get('settings');
  if (epoch !== renderEpoch) return;
  lastRenderedKey = null;
  view.replaceChildren();
  view.append(el('h2', null, 'Settings'));

  // Satu bagian per urusan, bisa dilipat. Ringkasan setelan aktif tampil di
  // judulnya, jadi bagian yang tertutup tetap terbaca isinya.
  const section = (key, title) => {
    const d = el('details', 'section');
    d.open = openSections.has(key);
    d.addEventListener('toggle', () => { if (d.open) openSections.add(key); else openSections.delete(key); });
    const hint = el('span', 'hint');
    const summary = el('summary');
    summary.append(el('span', 'title', title), hint);
    const body = el('div', 'section-body');
    d.append(summary, body);
    view.append(d);
    return { box: d, body, hint: (t) => { hint.textContent = t ? ' · ' + t : ''; } };
  };
  const optionsOf = (select, pairs) => {
    for (const [value, textContent] of pairs) select.append(Object.assign(document.createElement('option'), { value, textContent }));
    return select;
  };
  const labelOf = (select) => select.selectedOptions[0]?.textContent ?? '';
  const secMeet = section('meet', 'Transkrip rapat');
  const secRec = section('rec', 'Rekaman');
  const secStt = section('stt', 'Transkrip audio (STT)');
  const secAi = section('ai', 'MoM & AI');
  const secBackup = section('backup', 'Backup');
  // Firefox tak bisa merekam: bagian rekaman & STT tak punya arti di sana.
  secRec.box.hidden = !HAS_AUDIO;
  secStt.box.hidden = !HAS_AUDIO;

  // Tiap field dibungkus satu div supaya barisnya (label + input) bisa
  // disembunyikan utuh: field STT yang tidak relevan dengan mode terpilih
  // hanya bikin bingung, dan label yatim lebih buruk lagi.
  const rowOf = new WeakMap();
  const field = (parent, label, input) => {
    const row = el('div');
    row.append(el('label', null, label), input);
    parent.append(row);
    rowOf.set(input, row);
    return input;
  };
  const show = (input, on) => { rowOf.get(input).hidden = !on; };
  const input = (props) => Object.assign(document.createElement('input'), props);
  // Satu tombol tes + baris hasilnya, di bagian yang diujinya.
  const tester = (parent, text, run) => {
    const b = el('button', null, text);
    const out = el('span', 'muted', '');
    b.addEventListener('click', async () => {
      b.disabled = true;
      out.className = 'muted';
      out.textContent = ' Menguji…';
      try {
        out.className = 'ok';
        out.textContent = ' ' + await run();
      } catch (e) {
        out.className = 'err';
        out.textContent = ' ✗ Gagal: ' + (e?.message ?? e);
      } finally {
        // finally, bukan setelah catch: apa pun yang dilempar di dalam catch
        // meninggalkan tombol ini disabled selamanya.
        b.disabled = false;
      }
    });
    const row = el('div', 'actions');
    row.append(b, out);
    parent.append(row);
  };

  // ── Transkrip rapat ────────────────────────────────────────────────────
  const source = field(secMeet.body, 'Sumber transkrip Google Meet', optionsOf(document.createElement('select'),
    [['caption', 'Caption Meet (CC)'], ['audio', 'Rekam audio → STT']]));
  source.value = settings.transcriptSource ?? 'caption';

  // Caption disembunyikan dari layar Meet secara bawaan (content/captionhide.js)
  // — CC tetap nyala, transkrip tetap jalan. Checkbox ini satu-satunya jalan
  // menampilkannya lagi.
  const hideBox = Object.assign(document.createElement('input'),
    { type: 'checkbox', checked: settings.hideCaptions !== false });
  const hideLabel = el('label');
  hideLabel.append(hideBox, 'Sembunyikan caption di layar Meet & Zoom (transkrip tetap jalan)');
  hideLabel.className = 'check';
  // Ditulis LANGSUNG saat diubah, tak menunggu Simpan: jalur Simpan bisa
  // ditolak karena URL LLM yang salah — soal yang tak ada hubungannya dengan
  // menampilkan caption. Digabung ke settings TERSIMPAN, bukan isi form, supaya
  // editan lain yang belum disimpan tidak ikut tertulis.
  hideBox.addEventListener('change', async () => {
    const cur = (await chrome.storage.local.get('settings')).settings ?? {};
    await chrome.storage.local.set({ settings: { ...cur, hideCaptions: hideBox.checked } });
  });
  const hideRow = el('div');
  hideRow.append(hideLabel);

  // Pemilih bahasa milik Meet hidup DI DALAM area caption, jadi ia ikut
  // tersembunyi oleh checkbox di atas. Tanpa kontrol ini bahasa caption tak
  // terjangkau sama sekali di Firefox — popup yang memegangnya di Chrome tidak
  // ada di sana (ikon Firefox membuka sidebar, dan tak ada tabCapture yang
  // membuat popup itu perlu).
  const captionLang = field(secMeet.body, 'Bahasa caption (Meet & Zoom)',
    optionsOf(document.createElement('select'), [['id', 'Indonesia'], ['en', 'English']]));
  captionLang.value = settings.captionLang ?? 'id';
  secMeet.body.append(hideRow);
  secMeet.body.append(el('div', 'muted',
    'Caption: CC Meet wajib menyala selama rapat. Rekam audio: transkrip dibuat dari '
    + 'rekaman lewat STT di bagian Transkrip audio. Caption Zoom web selalu ditangkap, '
    + 'dengan bahasa bicara rapat disetel ke bahasa di atas. Rekaman Teams, Webex, Slack, '
    + 'Discord, dan Zoom disimpan tanpa transkrip audio — buat lewat Riwayat → Generate transkrip.'));
  // Ditulis langsung saat diubah, alasan yang sama dengan hideCaptions di atas.
  captionLang.addEventListener('change', async () => {
    const cur = (await chrome.storage.local.get('settings')).settings ?? {};
    await chrome.storage.local.set({ settings: { ...cur, captionLang: captionLang.value } });
  });

  // Mic opsional (Chrome-only), dicampur ke rekaman tab. Izinnya hanya bisa
  // diminta dari window extension sungguhan yang dibuka SW — tombol di sini
  // untuk setup di awal; kalau belum, SW memintanya sendiri saat rekam mulai.
  const micWrap = el('div');
  const micBox = Object.assign(document.createElement('input'), { type: 'checkbox', checked: !!settings.mic });
  // Ditulis langsung saat diubah, sama seperti hideCaptions & bahasa caption:
  // popup juga menulis kunci ini, dan doSave mengambilnya dari yang tersimpan.
  micBox.addEventListener('change', async () => {
    const cur = (await chrome.storage.local.get('settings')).settings ?? {};
    await chrome.storage.local.set({ settings: { ...cur, mic: micBox.checked } });
  });
  const micLabel = el('label', 'check');
  micLabel.append(micBox, 'Rekam mikrofon');
  const micBtn = el('button', null, 'Izinkan mikrofon');
  micBtn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'open-mic-permission' }).catch(() => {}));
  const micRow = el('div', 'actions');
  micRow.append(micBtn);
  micWrap.append(micLabel, micRow, el('div', 'muted',
    'Tanpa headset, suara peserta dari speaker bisa ikut terekam lewat mic (dobel).'));
  secRec.body.append(micWrap);
  const recHint = () => secRec.hint(micBox.checked ? 'tab + mikrofon' : 'audio tab saja');
  micBox.addEventListener('change', recHint);
  recHint();

  // ── Transkrip audio (STT) ──────────────────────────────────────────────
  const ST = globalThis.MeetStt;
  const MC = globalThis.MeetChromeStt;
  const sttModeSel = field(secStt.body, 'Mode STT', optionsOf(document.createElement('select'), [
    ['chrome', 'Bawaan Chrome (on-device)'],
    ['api', 'STT API'],
  ]));
  sttModeSel.value = ST.sttMode(settings);

  // Info per mode, langsung di bawah dropdown.
  const INFO = {
    chrome: 'Speech recognition bawaan Chrome, diproses di komputer ini — tanpa server '
      + 'dan tanpa API key. Rekaman bersumber Rekam audio ditranskrip sambil direkam. '
      + 'Generate transkrip di Riwayat memutar ulang rekaman tanpa suara, jadi butuh '
      + 'waktu sepanjang rekamannya.',
    api: 'Endpoint OpenAI-compatible (/audio/transcriptions): layanan cloud seperti '
      + 'Groq/OpenAI, atau server whisper lokal milikmu sendiri (mis. '
      + `${ST.WHISPER_DEFAULT}). Server lokal tak butuh API key.`,
  };
  const sttInfo = el('div', 'info');
  secStt.body.append(sttInfo);

  // Paket bahasa mode Chrome: status + tombol pasang (klik = user gesture yang
  // diminta install()).
  const packRow = el('div', 'actions');
  const packStatus = el('span', 'muted', '');
  const packBtn = el('button', null, 'Pasang paket bahasa');
  packRow.append(packStatus, packBtn);
  // Settings lama bermode whisper lokal dengan URL kosong memakai
  // WHISPER_DEFAULT (sttEndpoint) — URL itu ditampilkan, bukan kosong: field
  // kosong di mode API berarti "ikut endpoint chat", dan Simpan akan diam-diam
  // memindahkan audio ke sana.
  const initialUrl = settings.sttBaseUrl
    || (settings.sttMode === 'whisper-local' ? ST.WHISPER_DEFAULT : '');
  const sttBaseUrl = field(secStt.body, 'STT Base URL (kosong = ikut Base URL MoM & AI)',
    input({ value: initialUrl, placeholder: 'https://api.groq.com/openai/v1' }));
  const sttApiKey = field(secStt.body, 'STT API key (kosong = tanpa auth)',
    input({ type: 'password', value: settings.sttApiKey ?? '' }));
  // Whisper lokal lama mengirim 'whisper-1' (field Model-nya tersembunyi):
  // nilai itu yang dibawa ke mode API, bukan model cloud bawaan.
  const sttModel = field(secStt.body, 'Model STT', input({
    value: settings.sttModel ?? (settings.sttMode === 'whisper-local' ? 'whisper-1' : ST.DEFAULT_API_MODEL),
  }));
  const sttLanguage = field(secStt.body, 'Bahasa STT (mis. id, en)',
    input({ value: settings.sttLanguage ?? ST.DEFAULT_LANGUAGE }));
  const speechLang = () => MC.speechLang(sttLanguage.value);
  secStt.body.append(packRow); // di bawah Bahasa: paketnya mengikuti bahasa itu

  // Status dibaca ulang tiap mode/bahasa berubah. Token: jawaban lama yang
  // datang belakangan tak boleh menimpa status bahasa yang baru dipilih.
  let packToken = 0;
  async function refreshPack() {
    const token = ++packToken;
    const lang = speechLang();
    packStatus.className = 'muted';
    packStatus.textContent = ` Paket bahasa ${lang}: memeriksa…`;
    const st = await MC.availability(lang).catch(() => 'unavailable');
    if (token !== packToken) return;
    const TEXT = { available: '✓ terpasang', downloadable: 'belum terpasang',
      downloading: 'sedang diunduh…', unavailable: 'tidak didukung Chrome ini' };
    packStatus.className = st === 'available' ? 'ok' : st === 'unavailable' ? 'err' : 'muted';
    packStatus.textContent = ` Paket bahasa ${lang}: ${TEXT[st] ?? st}`;
    packBtn.hidden = st === 'available' || st === 'unavailable';
  }
  packBtn.addEventListener('click', async () => {
    packBtn.disabled = true;
    packStatus.className = 'muted';
    packStatus.textContent = ` Mengunduh paket bahasa ${speechLang()}…`;
    try {
      await ensureSpeechPack(speechLang());
      await refreshPack();
    } catch (e) {
      packStatus.className = 'err';
      packStatus.textContent = ' ✗ ' + (e?.message ?? e);
    } finally {
      packBtn.disabled = false;
    }
  });
  sttLanguage.addEventListener('change', () => { if (sttModeSel.value === 'chrome') refreshPack(); });

  // Mode menentukan field mana yang relevan. URL/key/model/bahasa tetap
  // tersimpan walau tersembunyi supaya pindah mode bolak-balik tidak
  // menghapus konfigurasi yang sudah benar.
  // Blok STT tampil di Sumber transkrip apa pun (Chrome): "Generate transkrip"
  // di Riwayat memakai STT walau sumbernya caption — rekaman platform selain
  // Meet dan Meet bermode caption hanya bisa ditranskrip lewat tombol itu.
  function applyMode() {
    const m = sttModeSel.value;
    // Field tetap DIBUAT (doSave membaca value-nya, jadi setelan STT yang
    // tersimpan tidak hangus saat Simpan di Firefox) — cuma barisnya yang hilang.
    show(source, HAS_AUDIO);
    show(sttBaseUrl, m === 'api');
    show(sttApiKey, m === 'api');
    show(sttModel, m === 'api');
    // Semua mode memakai bahasa: API mengirimnya ke server, Chrome memilih
    // paket bahasa dengannya. Kosong = deteksi otomatis hanya di API.
    sttLanguage.placeholder = m === 'chrome' ? 'kosong = id' : 'kosong = deteksi otomatis';
    packRow.hidden = m !== 'chrome';
    if (m === 'chrome' && HAS_AUDIO) refreshPack();
    sttInfo.textContent = INFO[m] ? 'ⓘ ' + INFO[m] : '';
    sttInfo.hidden = !INFO[m];
    secStt.hint(labelOf(sttModeSel));
  }
  // Mode Chrome cuma menyembunyikan field API — isinya dibiarkan, jadi pindah
  // mode bolak-balik tak menghapus endpoint yang sudah benar.
  sttModeSel.addEventListener('change', applyMode);
  applyMode();

  // ── MoM & AI ───────────────────────────────────────────────────────────
  const DEFAULT_BASE = globalThis.MeetOpenAI.DEFAULT_BASE_URL;
  const baseUrl = field(secAi.body, 'Base URL (OpenAI-compatible)', input({ value: settings.baseUrl ?? DEFAULT_BASE }));
  const apiKey = field(secAi.body, 'API key', input({ type: 'password', value: settings.apiKey ?? '' }));
  const model = field(secAi.body, 'Model', input({ value: settings.model ?? 'gpt-4o-mini' }));
  const template = field(secAi.body, 'Template MoM ({{transcript}} = transkrip)',
    Object.assign(document.createElement('textarea'), { value: settings.momTemplate ?? M.DEFAULT_MOM_TEMPLATE }));
  const aiHint = () => secAi.hint(model.value.trim() || 'gpt-4o-mini');
  model.addEventListener('input', aiHint);
  aiHint();
  const meetHint = () => secMeet.hint(labelOf(source));
  source.addEventListener('change', meetHint);
  meetHint();

  const normalizedBase = () => (baseUrl.value.trim() || DEFAULT_BASE).replace(/\/+$/, '');
  const sttBaseValue = () => sttBaseUrl.value.trim().replace(/\/+$/, '');
  // Endpoint STT yang akan DIPAKAI menurut isi form (bukan yang tersimpan) —
  // mode api dengan STT Base URL kosong jatuh ke endpoint chat.
  const formStt = () => ST.sttEndpoint({
    sttMode: sttModeSel.value, sttBaseUrl: sttBaseValue(), sttApiKey: sttApiKey.value.trim(),
    baseUrl: normalizedBase(), apiKey: apiKey.value.trim(),
  });
  // Izin host STT diminta saat Simpan hanya di mode Rekam audio, satu-satunya
  // mode yang mentranskrip otomatis saat Stop — tanpa klik, jadi izinnya harus
  // sudah ada. Mode lain meminta izin saat "Generate transkrip" atau "Tes STT"
  // diklik. Firefox tak pernah merekam; mode Chrome tak memakai jaringan.
  const sttBaseForSave = () => (HAS_AUDIO && source.value === 'audio' ? formStt().baseUrl : '');

  // GET /models saja: cukup deteksi typo URL / API key kosong-salah tanpa
  // butuh file audio sungguhan. 404/405/501 tetap dianggap OK (warning) —
  // sebagian server tidak menyediakan /models sama sekali.
  async function probeStt(base, key) {
    const host = new URL(base).hostname;
    let res;
    try {
      res = await fetch(`${base}/models`, {
        ...(key ? { headers: { Authorization: `Bearer ${key}` } } : {}),
        // Server yang menerima koneksi tapi tak pernah menjawab membuat await
        // ini menggantung selamanya — finally tak jalan, tombol macet disabled.
        signal: AbortSignal.timeout(15000),
      });
    } catch (e) {
      if (e?.name === 'TimeoutError') throw new Error(`STT ${host} tidak menjawab dalam 15 detik.`);
      throw new Error(`Tidak bisa terhubung ke STT ${host}.`);
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error(`STT ${host}: HTTP ${res.status} (STT API key salah/kosong?)`);
    }
    if (res.status === 404 || res.status === 405 || res.status === 501) {
      // Sebagian server whisper tidak melayani GET /models sama sekali —
      // 405/501 sama artinya dengan 404 di sini, bukan kegagalan.
      return ` (STT ${host}: endpoint /models tak didukung server — HTTP ${res.status}, cek manual.)`;
    }
    if (!res.ok) throw new Error(`STT ${host}: HTTP ${res.status}`);
    return '';
  }

  // Tes per bagian: STT diuji hanya saat diminta, jadi user caption tak pernah
  // ditanya izin localhost hanya karena menguji API key AI-nya.
  tester(secStt.body, 'Tes STT', async () => {
    if (sttModeSel.value === 'chrome') {
      const lang = speechLang();
      const st = await MC.availability(lang);
      refreshPack();
      if (st === 'unavailable') throw new Error(`STT bawaan Chrome tidak mendukung bahasa ${lang} di Chrome ini.`);
      if (st !== 'available') throw new Error(MC.packMissing(lang));
      return `✓ STT bawaan Chrome siap (${lang}).`;
    }
    const ep = formStt();
    const base = ep.baseUrl.replace(/\/+$/, '');
    await ensureOrigins([base]);
    return `✓ Server STT menjawab.${await probeStt(base, ep.apiKey)}`;
  });
  tester(secAi.body, 'Tes AI', async () => {
    const base = normalizedBase();
    await ensureOrigins([base]);
    await globalThis.MeetOpenAI.testConnection({
      apiKey: apiKey.value.trim(),
      model: model.value.trim() || 'gpt-4o-mini',
      baseUrl: base,
    });
    return '✓ Koneksi OK — URL, API key, dan model valid.';
  });

  const note = el('span', 'muted', '');
  const setNote = (cls, text) => { note.className = cls; note.textContent = ' ' + text; };
  const save = el('button', 'primary', 'Simpan');
  save.addEventListener('click', async () => {
    // Klik ganda memunculkan dua dialog izin dan dua penulisan settings.
    if (save.disabled) return;
    save.disabled = true;
    try {
      await doSave();
    } finally {
      save.disabled = false;
    }
  });

  async function doSave() {
    const base = normalizedBase();
    const sttBase = sttBaseForSave();
    let warning = null;
    try {
      await ensureOrigins(sttBase ? [base, sttBase] : [base]);
    } catch (e) {
      // URL rusak → jangan simpan. Editan lain tetap utuh di form (tidak ada
      // rerender), jadi tinggal perbaiki URL-nya lalu Simpan lagi.
      if (e.invalidUrl) return setNote('err', e.message);
      warning = e.message; // izin ditolak → tetap simpan, tapi beri tahu
    }
    // mic & bahasa caption & hideCaptions ditulis LANGSUNG saat diubah (di sini
    // maupun dari popup), jadi nilai tersimpan yang benar — nilai form bisa basi
    // kalau popup mengubahnya selagi tab Settings ini terbuka.
    const cur = (await chrome.storage.local.get('settings')).settings ?? {};
    await chrome.storage.local.set({
      settings: {
        apiKey: apiKey.value.trim(),
        baseUrl: base,
        model: model.value.trim() || 'gpt-4o-mini',
        momTemplate: template.value,
        transcriptSource: source.value,
        hideCaptions: cur.hideCaptions ?? hideBox.checked,
        // WAJIB ikut: blok ini menulis objek settings UTUH, bukan menggabung ke
        // yang tersimpan — kunci yang tidak disebut di sini hilang tiap Simpan.
        captionLang: cur.captionLang ?? captionLang.value,
        mic: cur.mic ?? micBox.checked,
        sttMode: sttModeSel.value,
        sttModel: sttModel.value.trim() || ST.DEFAULT_API_MODEL,
        sttLanguage: sttLanguage.value.trim(),
        sttBaseUrl: sttBaseValue(),
        sttApiKey: sttApiKey.value.trim(),
      },
    });
    // fillTemplate tanpa placeholder = prompt TANPA transkrip, dan MoM yang
    // dihasilkan tampak sah padahal karangan. Tetap disimpan, tapi diperingatkan.
    const noPlaceholder = !template.value.includes('{{transcript}}');
    // Transkrip live mode Chrome mulai tanpa klik (saat Rekam), jadi paket
    // bahasanya harus sudah terpasang — install() sendiri butuh klik, maka
    // diingatkan di sini, bukan dipasang diam-diam.
    const packNeeded = HAS_AUDIO && source.value === 'audio' && sttModeSel.value === 'chrome'
      && await MC.availability(speechLang()).catch(() => 'unavailable') !== 'available';
    if (warning) setNote('err', `Tersimpan, tapi ${warning} Request bisa gagal.`);
    else if (noPlaceholder) setNote('err', 'Tersimpan, tapi Template MoM tidak memuat {{transcript}} — MoM akan dibuat tanpa transkrip.');
    else if (packNeeded) setNote('err', `Tersimpan, tapi ${MC.packMissing(speechLang())}`);
    else setNote('ok', 'Tersimpan.');
  }

  // Backup data TEKS (riwayat+MoM+settings) ke satu zip, dan import-nya. Satu-
  // satunya jalur selamat data melewati uninstall. Rekaman tidak ikut — lihat
  // exportBackup di lib/backup.js.
  secBackup.hint('transkrip, MoM, Settings');
  const bnote = el('span', 'muted', '');
  const setBnote = (cls, text) => { bnote.className = cls; bnote.textContent = ' ' + text; };
  const exportBtn = el('button', null, 'Export backup (.zip)');
  exportBtn.addEventListener('click', async () => {
    // Digate sama seperti import. Isi zip tak lagi bergantung pada rekaman,
    // tapi `transcribing` tetap relevan: transkrip sedang akan ditulis.
    // `inCall` juga: segmen caption masuk tiap 500 ms, jadi zip-nya memuat
    // transkrip yang terpotong di tengah kalimat.
    if (recState.recording || recState.transcribing || status.inCall) {
      return setBnote('err', '✗ Rekaman/transkrip/meeting sedang berjalan — backup akan memuat data separuh. Tunggu selesai dulu.');
    }
    exportBtn.disabled = true;
    setBnote('muted', 'Menyusun zip…');
    try {
      const zip = await globalThis.MeetBackup.exportBackup();
      download(`meet-transcript-backup-${new Date().toISOString().slice(0, 10)}.zip`, zip);
      // KB di bawah 1 MB: backup teks hampir selalu di bawah itu, dan
      // "0.0 MB" terbaca seperti export yang gagal.
      setBnote('ok', `✓ Backup siap (${zip.size < 1048576
        ? `${Math.max(1, Math.round(zip.size / 1024))} KB`
        : `${(zip.size / 1048576).toFixed(1)} MB`}).`);
    } catch (e) {
      setBnote('err', '✗ Export gagal: ' + (e?.message ?? e));
    } finally {
      exportBtn.disabled = false;
    }
  });
  const importInput = Object.assign(document.createElement('input'),
    { type: 'file', accept: '.zip,application/zip', hidden: true });
  const importBtn = el('button', null, 'Import backup');
  importBtn.addEventListener('click', () => { importInput.value = ''; importInput.click(); });
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    // Import men-clear storage — rekaman/transkrip yang sedang berjalan akan
    // menulis ke record yang barusan dihapus/diganti. Tolak, jangan menunggu.
    // Meeting caption live juga: saveSegments di SW (get → set) tidak
    // diserialisasi dengan clear()+set() import, dan set-nya yang mendarat
    // terakhir menimpa index `meetings` jadi [id aktif] — semua meeting impor
    // lenyap dari Riwayat sementara alert bilang "Import selesai".
    if (recState.recording || recState.transcribing || status.inCall) {
      return setBnote('err', '✗ Rekaman/transkrip/meeting sedang berjalan — stop atau keluar dulu sebelum import.');
    }
    if (!confirm('Import MENGGANTI seluruh data sekarang (riwayat, settings, rekaman tersimpan). Lanjut?')) return;
    importBtn.disabled = true;
    setBnote('muted', 'Mengimpor…');
    try {
      const r = await globalThis.MeetBackup.importBackup(file);
      await loadSettings();
      audioMetaKey = null; // cache meta lama tidak berlaku lagi
      // Rekaman gagal di-restore TIDAK dilaporkan sebagai "import gagal":
      // transkrip & settings sudah masuk, dan menyebutnya gagal membuat user
      // mengira data lamanya masih utuh — padahal sudah tertimpa.
      // Potongan rekaman hanya disebut kalau memang ada (ZIP lama): angka 0 di
      // backup teks terbaca seperti ada yang hilang.
      alert(r.audioError
        ? `Import selesai SEBAGIAN: ${r.meetings} meeting masuk, tapi rekaman audio/video gagal di-restore (${r.audioError}). Data lama sudah tergantikan.`
        : `Import selesai: ${r.meetings} meeting${r.chunks ? `, ${r.chunks} potongan rekaman` : ''}.`);
      // Render ulang WAJIB: form masih berisi nilai pra-import, dan "Simpan"
      // dari form basi itu menimpa settings yang barusan di-import.
      render();
    } catch (e) {
      setBnote('err', '✗ Import gagal: ' + (e?.message ?? e));
    } finally {
      importBtn.disabled = false;
    }
  });
  const backupRow = el('div', 'actions');
  backupRow.append(exportBtn, importBtn, importInput, bnote);
  secBackup.body.append(backupRow, el('div', 'muted',
    'Backup berisi transkrip, MoM, dan Settings — bukan file rekaman. Audio & '
    + 'video tidak ikut karena bisa ratusan MB per rekaman. Unduh sendiri dari '
    + 'entri Riwayat → Unduh. Yang tersimpan hanya 5 rekaman terakhir; lebih '
    + 'tua dari itu terhapus saat rekaman baru mulai. Import backup juga MENGHAPUS '
    + 'rekaman yang tersimpan saat itu.'));

  // Satu Simpan untuk semua bagian, di footer panel (di luar area gulir): tak
  // perlu menggulir ke ujung Settings setelah mengubah satu field di atas.
  const saveBar = el('div', 'savebar');
  saveBar.append(save, note);
  footer.replaceChildren(saveBar);
}

chrome.storage.onChanged.addListener((c, area) => {
  if (area === 'local' && c.settings) { settingsCache = c.settings.newValue ?? {}; if (tab === 'live') render(); }
});

(async () => {
  await loadSettings();
  const a = await chrome.runtime.sendMessage({ type: 'get-active' }).catch(() => null);
  if (a) status = a;
  if (a?.rec) recState = { ...recState, recording: a.rec.recording, transcribing: a.rec.transcribing,
    saving: a.rec.transcribing && a.rec.autoStt === false };
  // Dibuka dari popup: mendarat di tab yang diminta, dan kalau judul meeting
  // yang diklik — langsung di detail meeting itu. viewingId diisi SESUDAH
  // selectTab, yang justru mengosongkannya.
  if (a?.panelTab) selectTab(a.panelTab);
  if (a?.panelMeetingId) viewingId = a.panelMeetingId;
  render();
})();
