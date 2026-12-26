// content/captionhide.js — sembunyikan caption Meet & Zoom dari layar (bawaan
// ON; checkbox Settings `hideCaptions` mematikannya) TANPA mematikan CC: container
// caption diberi `display: none`, DOM-nya tetap hidup dan terus bermutasi
// (rendering tidak memengaruhi MutationObserver), jadi observer di captions.js
// tetap mengisi transkrip. display:none, BUKAN visibility:hidden: Meet mengukur
// tinggi container caption untuk menata tile video — visibility:hidden
// menyisakan ruang kosong seukuran caption, display:none membuat tingginya 0
// sehingga tata letaknya sama seperti CC mati (diverifikasi user 2026-09-09).
// Selector & inCall datang dari CaptionSource platformnya (content/selectors.js
// untuk Meet, content/zoom.js untuk Zoom) — keduanya dimuat sebelum file ini.
(() => {
  const P = globalThis.CaptionSource;
  const style = document.createElement('style');
  style.textContent = P.hideSelectors.join(', ') + ' { display: none !important; }';
  let on = true; // undefined / settings lama → bawaan sembunyikan

  // Style hanya terpasang saat DALAM call. Di landing/lobby tak ada caption,
  // dan selector Meet ditulis untuk q() (cocok pertama menang) — sebagai CSS
  // semuanya berlaku sekaligus, jadi fallback aria/class lama tak perlu diberi
  // kesempatan salah sasaran di halaman yang tak relevan.
  // Dilepas hanya setelah 2 tick (≈4 detik) berturut-turut di luar call: tombol
  // keluar berkedip saat Meet menukar layout (lihat session.js LEAVE_TICKS), dan
  // melepasnya di kedipan itu memunculkan caption + menata ulang tile sekejap —
  // persis yang dihindari display:none.
  let goneTicks = 0;
  // tick = dipanggil timer 2 detik. Panggilan dari perubahan settings tak ikut
  // menghitung kedipan: ia hanya melepas style kalau user mematikan opsinya.
  const sync = (tick = false) => {
    if (on && P.inCall()) {
      goneTicks = 0;
      if (!style.isConnected) document.documentElement.append(style);
    } else if (!on || (tick && ++goneTicks >= 2)) {
      style.remove();
    }
  };

  // Listener dulu, snapshot belakangan. Snapshot get() bisa lebih tua dari
  // onChanged yang mendarat selagi get berjalan (user menekan Simpan saat
  // halaman dimuat) — kalau sudah ada perubahan, snapshot itu basi, abaikan.
  let changed = false;
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== 'local' || !c.settings) return;
    changed = true;
    on = c.settings.newValue?.hideCaptions !== false;
    sync();
  });
  chrome.storage.local.get('settings').then((d) => {
    if (!changed) on = d.settings?.hideCaptions !== false;
    sync();
  }).catch(() => sync());

  // Tiap 2 detik: ikuti inCall, dan script YATIM (extension di-reload/update
  // saat call berjalan) melepas style-nya sendiri — listener di atas sudah
  // mati bersama context-nya, dan tanpa ini caption terkunci tersembunyi
  // sampai tab di-reload, tak terjangkau checkbox Settings mana pun.
  const timer = setInterval(() => {
    if (!chrome.runtime?.id) { clearInterval(timer); style.remove(); return; }
    sync(true);
  }, 2000);
})();
