import { test } from 'node:test';
import assert from 'node:assert/strict';

await import('../content/zoomtext.js'); // classic script: set globalThis.MeetZoomText
const { meetingIdFrom, roll, fullText, lang, pickLabel } = globalThis.MeetZoomText;

test('lang: nama bahasa Zoom (UI Inggris & Indonesia) dan kode menu gear', () => {
  assert.equal(lang('id').short, 'ID');
  assert.equal(lang('en').short, 'EN');
  assert.equal(lang(undefined).short, 'ID'); // settings kosong = bawaan Indonesia
  assert.ok(lang('id').re.test('Indonesian'));
  assert.ok(lang('id').re.test('Bahasa Indonesia'));
  assert.ok(!lang('id').re.test('Malay'));
  assert.ok(lang('en').re.test('Inggris'));
});

test('pickLabel: terpendek yang cocok, -1 kalau tak ada', () => {
  const opts = ['English (UK)', 'Indonesian', 'English', 'Javanese (Indonesia)'];
  assert.equal(pickLabel(opts, lang('en').re), 2);
  assert.equal(pickLabel(opts, lang('id').re), 1);
  assert.equal(pickLabel(['English', 'Malay'], lang('id').re), -1);
});

// Mengalirkan rangkaian teks yang tampil di SATU baris overlay, seperti
// content/zoom.js: ucapan baru menutup segmen lama.
function feed(texts) {
  const segs = [];
  let st;
  for (const t of texts) {
    const r = roll(st, t);
    if (r.fresh) { st = { before: r.before, shown: r.shown }; segs.push(st); } else Object.assign(st, { before: r.before, shown: r.shown });
  }
  return segs.map(fullText);
}

test('meetingIdFrom: sama dengan id rekaman di service worker', () => {
  assert.equal(meetingIdFrom('/wc/85012345678/join'), 'zoom-85012345678');
  assert.equal(meetingIdFrom('/wc/85012345678/start'), 'zoom-85012345678');
  assert.equal(meetingIdFrom('/wc/join/85012345678'), 'zoom-85012345678');
  assert.equal(meetingIdFrom('/j/85012345678'), null);
  assert.equal(meetingIdFrom('/myhome'), null);
});

test('roll: ucapan yang bertambah panjang tetap satu segmen', () => {
  assert.deepEqual(feed(['Selamat', 'Selamat pagi', 'Selamat pagi semuanya.']), ['Selamat pagi semuanya.']);
});

test('roll: koreksi ASR di ekor & tanda baca tidak memecah segmen', () => {
  assert.deepEqual(
    feed(['kita bahas bank aplikasi', 'Kita bahas bug aplikasi,', 'Kita bahas bug aplikasi, hari ini']),
    ['Kita bahas bug aplikasi, hari ini']);
});

// Zoom memotong awal teks yang terlalu panjang. Tanpa penyambungan, awal
// kalimat hilang dari transkrip.
test('roll: kepala yang tergulung keluar disambung, bukan dibuang', () => {
  assert.deepEqual(
    feed(['satu dua tiga empat lima enam', 'empat lima enam tujuh delapan', 'enam tujuh delapan sembilan sepuluh']),
    ['satu dua tiga empat lima enam tujuh delapan sembilan sepuluh']);
});

test('roll: teks yang tak berhubungan = ucapan baru', () => {
  assert.deepEqual(
    feed(['Rafi tolong cek notifikasi', 'Baik nanti saya cek']),
    ['Rafi tolong cek notifikasi', 'Baik nanti saya cek']);
});
