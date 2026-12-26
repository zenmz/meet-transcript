import { test } from 'node:test';
import assert from 'node:assert/strict';

// SpeechRecognition palsu: tiap instance dicatat, test yang menembakkan event.
const made = [];
class FakeSR {
  constructor() { made.push(this); this.started = 0; }
  start(track) { this.track = track; this.started++; }
  stop() { queueMicrotask(() => this.onend?.()); }
  result(index, transcript, isFinal) {
    const results = [];
    results[index] = Object.assign([{ transcript }], { isFinal });
    this.onresult({ resultIndex: index, results: Object.assign(results, { length: index + 1 }) });
  }
}
globalThis.SpeechRecognition = FakeSR;
await import('../lib/chromestt.js');
await import('../lib/stt.js');
const { listen, speechLang } = globalThis.MeetChromeStt;
const { sttEndpoint } = globalThis.MeetStt;

const liveTrack = () => ({ readyState: 'live' });

test('speechLang: kode Settings → tag paket bahasa; kosong → Indonesia', () => {
  assert.equal(speechLang('id'), 'id-ID');
  assert.equal(speechLang('EN'), 'en-US');
  assert.equal(speechLang('pt-BR'), 'pt-BR');
  assert.equal(speechLang(''), 'id-ID');
  assert.equal(speechLang(undefined), 'id-ID');
});

test('sttEndpoint chrome: tanpa URL & tanpa key (tak ada izin host, key chat tak bocor)', () => {
  const r = sttEndpoint({ sttMode: 'chrome', baseUrl: 'https://x/v1', apiKey: 'k', sttBaseUrl: 'http://localhost:8765/v1', sttApiKey: 's' });
  assert.deepEqual(r, { mode: 'chrome', baseUrl: '', apiKey: '', model: '', language: 'id' });
});

test('listen: start segmen = saat ucapan pertama terdengar (interim), bukan saat final datang', async () => {
  made.length = 0;
  let now = 0;
  const l = listen(liveTrack(), { lang: 'id-ID', clock: () => now });
  const r = made[0];
  assert.equal(r.processLocally, true);
  assert.equal(r.lang, 'id-ID');
  now = 2000; r.result(0, 'selamat', false);
  now = 5000; r.result(0, 'selamat pagi semuanya', true);
  now = 9000; r.result(1, 'mulai', true);
  const out = await l.stop(100, 0);
  assert.deepEqual(out, { segments: [{ start: 2, text: 'selamat pagi semuanya' }, { start: 9, text: 'mulai' }], error: null });
});

test('listen: sesi yang berakhir sendiri dimulai lagi selama track hidup, hasilnya tetap terkumpul', async () => {
  made.length = 0;
  const l = listen(liveTrack(), { lang: 'id-ID', clock: () => 1000 });
  made[0].result(0, 'satu', true);
  made[0].onend(); // engine menutup sesi (jeda panjang)
  assert.equal(made.length, 2);
  made[1].result(0, 'dua', true); // indeks hasil mulai dari 0 lagi di sesi baru
  const out = await l.stop(100, 0);
  assert.deepEqual(out.segments.map((s) => s.text), ['satu', 'dua']);
});

test('listen: paket bahasa belum terpasang → gagal sekali, tidak start ulang', async () => {
  made.length = 0;
  const l = listen(liveTrack(), { lang: 'id-ID', clock: () => 0 });
  let failed = null;
  l.failed.then((m) => { failed = m; });
  made[0].onerror({ error: 'language-not-supported' });
  made[0].onend();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(made.length, 1);
  assert.match(failed, /Paket bahasa id-ID/);
  assert.match((await l.stop(10, 0)).error, /Paket bahasa id-ID/);
});

test('listen: sesi yang langsung mati berulang kali dihentikan, bukan loop tanpa akhir', async () => {
  made.length = 0;
  const l = listen(liveTrack(), { lang: 'id-ID', clock: () => 0 });
  for (let i = 0; i < 10 && made[i]; i++) made[i].onend();
  assert.equal(made.length, 5);
  assert.match((await l.stop(10, 0)).error, /berhenti terus-menerus/);
});
