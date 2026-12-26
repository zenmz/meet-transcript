# 🎙️ Meet Transcript

<p align="center">
  <img src="icons/icon128.png" width="112" alt="Meet Transcript">
</p>

**Ekstensi Chrome & Firefox untuk Transkripsi Google Meet & Zoom Web, Rekaman Meeting Web (Teams, Webex, Slack, Discord, Zoom) & Pembuatan Notulen (MoM) Otomatis**

---

**Meet Transcript** adalah ekstensi Google Chrome yang terintegrasi langsung pada *side panel* Google Meet. Ekstensi ini menangkap transkrip caption secara *real-time* selama rapat berlangsung dan secara otomatis merangkumnya menjadi *Minutes of Meeting* (MoM). Rekaman audio ditranskrip setelah perekaman dihentikan (mode *Rekam audio*) atau kapan pun Anda menekan **Generate transkrip**.

Selain Google Meet, **Microsoft Teams web**, **Webex web app**, **huddle Slack di peramban**, **panggilan suara Discord di peramban** (`discord.com/channels/…`), dan **meeting Zoom di web client** (`zoom.us/wc/…`) juga dapat direkam. Rekaman di platform-platform itu disimpan sebagai arsip, dan transkrip audionya dibuat lewat STT hanya bila Anda menekan **Generate transkrip** di Riwayat — tanpa nama pembicara. **Zoom web juga dibaca caption-nya**: ekstensi menyalakan caption Zoom dan menyimpannya ke transkrip seperti di Meet. Di Teams, Webex, Slack, dan Discord caption tidak dibaca dan perekaman dihentikan manual.

Seluruh data rapat disimpan secara lokal di peramban (*browser*) Anda. Tanpa server perantara, dan Anda memiliki kendali penuh atas *endpoint* STT (Speech-to-Text) maupun LLM (Large Language Model) yang digunakan — termasuk *server* Whisper di jaringan Anda sendiri. Baca bagian [Keamanan & Privasi](#-keamanan--privasi) untuk mengetahui persis data apa yang keluar pada tiap mode.

## ✨ Fitur Utama

* **Popup Aksi Cepat:** Klik ikon ekstensi membuka popup ringkas — **Rekam** (audio / audio + video), **Mikrofon** (centang on/off), **Bahasa caption** (Indonesia / English), **Tampilkan detail** (membuka side panel), dan **Riwayat meet** yang membuka rapat pilihan langsung di halaman detailnya. Ikon **gear** di samping judul popup membuka side panel langsung di **Settings**.
* **Multi-Sumber Transkripsi:** Dengan **Sumber transkrip** = *Rekam audio*, *caption* bawaan Google Meet (menyertakan nama pembicara) dan rekaman audio *tab* (via STT) digabung dalam satu linimasa rapat, diurutkan menurut waktu.
* **Rekam Video (Opsional):** Rekam isi *tab* Meet sebagai satu fail `.webm` (720p, VP9, ±250 MB/jam) lewat menu klik kanan **Rekam audio + video meeting**. Di mode *Caption Meet* rekaman ini hanya arsip — transkrip tetap dari caption, audionya tidak dikirim ke STT kecuali Anda menekan **Generate transkrip**.
* **Rekam Mikrofon (Opsional):** Bawaan hanya suara peserta lain (audio *tab*) yang terekam. Nyalakan **Mikrofon** dari popup ikon — atau centang **Rekam mikrofon** di Settings, keduanya kunci yang sama — agar suara Anda ikut dicampur ke rekaman audio dan video; izin mikrofon diminta sekali lewat jendela kecil. Dapat dinyalakan **di tengah rekaman**: mic langsung bergabung tanpa memutus rekaman yang sedang jalan (bagian sebelum itu tetap tanpa mic). Mematikannya di tengah rekaman tidak bisa — hentikan rekamannya dulu.
* **Endpoint STT Milik Anda:** Arahkan ke *server* Whisper pribadi (whisper.cpp, faster-whisper) di jaringan sendiri, atau ke *endpoint* STT API mana pun yang OpenAI-compatible.
* **Pembuatan MoM Otomatis:** Menghasilkan *context*, *discussion*, peserta, dan *action items* menggunakan *endpoint* LLM yang kompatibel dengan OpenAI (misal: `gpt-4o-mini`). *Template* dapat dikustomisasi.
* **Fleksibilitas Tanpa API Key:** Anda dapat menyalin *prompt* beserta transkrip ke *clipboard*, atau mengirimkannya secara otomatis ke Google Gemini atau ChatGPT di *tab* baru tanpa memerlukan integrasi API.
* **Manajemen Riwayat Lokal:** Transkrip, MoM, dan setelan tersimpan di `chrome.storage.local`; potongan audio di IndexedDB. Ekspor riwayat ke `.txt` atau `.md` kapan saja.
* **Backup & Restore:** Tombol **Export backup (.zip)** di Settings menyimpan data teks (riwayat, MoM, setelan) ke satu fail ZIP — **bukan** fail rekaman: audio & video tidak ikut karena bisa ratusan MB per rekaman, unduh sendiri dari entri Riwayat → **Unduh**. **Import backup** memulihkan data teks itu — termasuk setelah *uninstall*/pindah komputer — dan **menghapus rekaman yang tersimpan saat itu**.
* **Sadar Rapat Berulang:** Rapat *recurring* memakai link (kode ruang) yang sama — setiap sesi tetap menjadi entri Riwayat terpisah. Jeda lebih dari 30 menit setelah rapat berakhir dianggap sesi baru; keluar-masuk sebentar tetap tersambung ke sesi yang sama.
* **Penyelamatan Audio Cerdas:** Potongan audio disimpan ke IndexedDB selama proses perekaman. Jika terjadi kesalahan konfigurasi STT, Anda cukup melakukan "Transkrip ulang" tanpa kehilangan data audio.
* **Transkrip Audio Manual:** Rekaman yang tidak ditranskrip otomatis (Meet bermode *Caption Meet*, Teams, Webex, Slack, Discord, Zoom) menampilkan tombol **Generate transkrip** di Riwayat selama audionya masih tersimpan. Tanpa audio tersimpan, tombol itu tidak muncul.
* **Siklus Hidup Otomatis (Google Meet):** Perekaman berhenti otomatis saat rapat selesai (keluar panggilan, pindah ruang, atau *tab* rekaman ditutup). Menutup *tab* lain yang ikut bergabung ke ruang yang sama tidak menghentikan rekaman.
* **Caption Tersembunyi (Bawaan):** Tampilan caption di layar Meet dan Zoom disembunyikan tanpa mematikan CC — tile video tetap penuh, transkrip tetap terisi di panel. Ingin melihat caption lagi? Matikan **Sembunyikan caption di layar Meet & Zoom** di Settings.
* **Bahasa Caption dari Popup:** Pemilih bahasa milik Meet berada di dalam area caption, jadi ikut tersembunyi oleh butir di atas. Pilihan **Indonesia** (bawaan) / **English** di popup menerapkannya langsung ke Meet, sekali tiap panggilan — pergantian manual di UI Meet tetap dihormati.
* **Rekam Discord Web:** Panggilan suara di `discord.com/channels/…` ikut bisa direkam (audio, atau audio + video tab). Hanya versi web — aplikasi desktop Discord di luar jangkauan ekstensi.
* **Rekam Zoom Web:** Meeting di web client Zoom (`zoom.us/wc/<id>/join`, `/start`, atau bentuk lama `/wc/join/<id>`) ikut bisa direkam — termasuk `app.zoom.us` dan subdomain *vanity* perusahaan. Mulai rekam dari **popup ikon** atau pintasan `Alt+Shift+R` / `Alt+Shift+V`; menu klik kanan tidak didaftarkan untuk Zoom. Link `zoom.us/j/<id>` bukan halaman web client — ia meluncurkan aplikasi desktop, yang audionya tidak ada di tab. Zoom for Government (`zoomgov.com`) di luar cakupan.
* **Caption Zoom Web:** Di web client Zoom, ekstensi menyalakan caption sendiri (menu **More → Show Captions**) dan menyimpan teksnya beserta nama pembicara ke rapat yang sama dengan rekamannya, tampil di *tab* **Live**. Caption harus diizinkan host; kalau menu tidak memuat *Show Captions*, ekstensi berhenti mencoba. Rekaman Zoom ikut berhenti otomatis saat Anda keluar dari meeting.
* **Bahasa Caption Zoom:** Zoom mentranskrip dalam satu *bahasa bicara* per rapat (bawaannya English). Ekstensi menyetelnya ke **Bahasa caption** di Settings/popup — di dialog bahasa saat caption pertama dinyalakan, atau lewat menu gear caption bila Zoom sudah mengingat bahasa lain. Sekali per rapat (maks. 3 percobaan); bahasa yang Anda ganti sendiri sesudahnya tidak dibalik. Pilihan ini berlaku untuk **semua peserta**, dan tidak bisa diubah bila host mengunci bahasa caption.
* **Rekam Teams, Webex, dan Slack Web:** Mulai rekam dari **popup ikon** atau pintasan `Alt+Shift+R` / `Alt+Shift+V` (menu klik kanan tidak didaftarkan). URL tab harus memuat id rapat:
  * **Teams** (`teams.microsoft.com`, `teams.live.com`, `teams.cloud.microsoft`): id thread `19:meeting_…@thread.v2` (di hash web client, link undangan `/l/meetup-join/…`, atau launcher) atau link pendek `/meet/<angka>`. Satu rapat yang dibuka lewat dua bentuk link itu menjadi dua entri Riwayat.
  * **Webex** (`<situs>.webex.com`): `MTID=m<hex>` di link undangan, id hex di halaman *join*, atau *personal room* `/meet/<nama>` / `/join/<nama>`. `web.webex.com` (aplikasi Webex di peramban) belum dikenali.
  * **Slack** (`app.slack.com`): jendela huddle `/huddle/<workspace>/<channel>` atau tampilan channel `/client/<workspace>/<channel>` — huddle tidak punya id sendiri, jadi satu channel/DM = satu entri, seperti Discord.
  * Bentuk URL ketiga platform saat **sudah di dalam panggilan** belum diverifikasi dengan rapat sungguhan. Kalau tombol Rekam menolak, pesannya menyebut URL tab — kirim URL itu agar bentuknya ditambahkan.

---

## 🚀 Panduan Instalasi

Ekstensi ini berjalan pada **Chrome 116+** — termasuk browser Chromium lain (Edge, Brave, Opera, Vivaldi) — dan **Firefox 128+**. Di Chromium dipasang melalui mode *Developer*; di Firefox langsung dari [Firefox Add-ons resmi](https://addons.mozilla.org/en-US/firefox/addon/meet-transcript/). **Versi Firefox caption-only**: tanpa rekam audio/STT, karena Firefox tidak memiliki API `tabCapture`. (Panel samping sendiri sudah ada sejak Chrome 114, tetapi pemulihan status rekaman memakai `chrome.runtime.getContexts` yang baru tersedia di 116.) Tidak memerlukan proses *build* atau instalasi melalui Chrome Web Store.

### Metode 1: Melalui Rilis ZIP (Direkomendasikan)

1. Buka halaman **[Releases](../../releases)** dan unduh aset `meet-transcript-vX.Y.Z.zip` terbaru. *(Paket ini bersih — hanya fail ekstensi, tanpa docs/test, di bawah 1 MB.)*
2. Ekstrak fail ZIP ke direktori permanen di komputer Anda (hindari folder *Downloads*).
3. Buka URL `chrome://extensions` di Google Chrome (Edge: `edge://extensions`, Brave: `brave://extensions`, Opera: `opera://extensions`).
4. Aktifkan **Developer mode** (sakelar di sudut kanan atas).
5. Klik **Load unpacked**, lalu pilih folder **`meet-transcript`** di dalam hasil ekstraksi — folder yang isinya langsung `manifest.json`, bukan folder pembungkusnya.
6. Sematkan (*pin*) ikon Meet Transcript di *toolbar* Anda.

> **Untuk Update:** Unduh ZIP versi terbaru, timpa (*replace*) fail di folder lama, lalu klik ikon **Reload** (🔄) pada kartu ekstensi di halaman konfigurasi.

### Metode 2: Melalui Git Clone (Untuk Developer)

```bash
git clone https://github.com/zenmz/meet-transcript.git
```

Buka `chrome://extensions` → **Load unpacked** → pilih folder hasil *clone*. Untuk memperbarui ekstensi, jalankan perintah `git pull`, lalu klik **Reload**.

> [!NOTE]
> Peringatan "Disable developer mode extensions" yang muncul saat Chrome dijalankan adalah perilaku normal untuk ekstensi di luar Web Store. Anda dapat mengabaikannya. Jangan klik "Remove".

### Firefox

Pasang langsung dari Add-ons resmi Mozilla: **[Meet Transcript di Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/meet-transcript/)** → klik **Add to Firefox**. Update berjalan otomatis. Setelah terpasang, klik ikon Meet Transcript di *toolbar* untuk membuka/menutup *sidebar*.

> [!NOTE]
> Versi Firefox **caption-only**: fitur Perekaman Audio & Mode STT di bawah tidak tersedia (Firefox tidak punya API `tabCapture`). Transkrip dari *caption* Google Meet dan Zoom web (termasuk penyetelan bahasa caption dan caption tersembunyi), Riwayat, MoM, dan Kirim ke Gemini/ChatGPT berfungsi penuh.
>
> Untuk pengembangan: salin folder repo, di salinan itu timpa `manifest.json` dengan isi `manifest.firefox.json`, lalu muat via `about:debugging` → *This Firefox* → *Load Temporary Add-on* (hilang saat Firefox ditutup).

---

## 📖 Penggunaan Dasar (Quick Start)

1. **Mulai Rapat:** Bergabunglah ke Google Meet. Ekstensi mengaktifkan *Closed Captions* (CC) secara otomatis lewat pintasan `c` Meet (diulang beberapa kali bila belum menyala, lalu lewat tombol **Captions and translation**). Caption **tidak tampil di layar** (disembunyikan bawaan) — cek *tab* **Live** di panel untuk memastikan transkrip masuk. Jika kosong, tekan `c` di Meet atau buka **Captions and translation** → **Turn on captions**. CC yang Anda matikan sendiri di tengah rapat tidak dinyalakan ulang.
2. **Buka Panel:** Klik ikon ekstensi → popup muncul → **Tampilkan detail** membuka *side panel*, atau ikon **gear** untuk langsung ke **Settings** (Firefox: klik ikon langsung membuka *sidebar*). *Tab* **Live** akan mulai terisi secara otomatis — juga untuk caption Zoom web.
3. **Rekam Audio/Video (Opsional):** Klik ikon ekstensi → **Rekam** → *Audio saja* atau *Audio + video*. Bisa juga lewat klik kanan di halaman, atau pintasan `Alt+Shift+R` / `Alt+Shift+V`.
4. **Hasilkan MoM:** Setelah rapat selesai, buka *tab* **Riwayat** → pilih rapat → buka dropdown **Generate MoM** → **Generate MoM** (atau **Kirim ke Gemini** / **Kirim ke ChatGPT** tanpa API key). Dropdown **Copy** berisi *Copy transkrip* / *Copy Prompt+Transkrip*; dropdown **Unduh** berisi *.txt*, *.md*, dan audio/video rekaman bila ada.

**Konfigurasi Awal (Settings):**
*Settings* dibagi menjadi bagian yang bisa dilipat; judul tiap bagian menampilkan setelan aktifnya, dan satu tombol **Simpan** ada di bilah bawah panel (di luar area gulir).

| Bagian | Isi |
| --- | --- |
| **Transkrip rapat** | Sumber transkrip Google Meet (*Caption Meet* / *Rekam audio → STT*), bahasa caption, sembunyikan caption |
| **Rekaman** | Rekam mikrofon + **Izinkan mikrofon** (Chrome saja) |
| **Transkrip audio (STT)** | Mode STT (*Bawaan Chrome* — bawaan / *STT API*), bahasa STT, paket bahasa (mode Chrome), **Tes STT** (Chrome saja) |
| **MoM & AI** | Base URL, API key, Model, *Template* MoM (wajib memuat `{{transcript}}` — Simpan memperingatkan bila hilang), **Tes AI** |
| **Backup** | Export/Import backup |

STT dipakai untuk transkrip audio — otomatis (Meet bermode *Rekam audio*) maupun lewat **Generate transkrip**. **Tes STT** dan **Tes AI** masing-masing hanya menguji bagiannya sendiri. Izin akses ke alamat STT diminta saat Simpan di mode *Rekam audio*, saat **Tes STT**, atau saat pertama kali menekan **Generate transkrip**.

---

## 🎙️ Perekaman Audio & Mode STT (Chrome/Chromium saja)

Anda dapat merekam audio *tab* dan mentranskripsikannya via STT, baik secara mandiri maupun bersamaan dengan fitur *caption* bawaan Meet. Fitur di seksi ini tidak tersedia di Firefox.

### Cara Merekam Audio

1. Buka menu **Settings** → konfigurasikan **Mode STT**. Transkrip otomatis saat Stop hanya berjalan untuk Google Meet dengan **Sumber transkrip** = *Rekam audio*. Rekaman lain — Meet bermode *Caption Meet*, Teams, Webex, Slack, Discord, dan Zoom — disimpan sebagai arsip audio/video; buka entrinya di **Riwayat** lalu klik **Generate transkrip** bila butuh transkrip audionya (tombol hanya muncul selama audionya masih tersimpan).
2. Di dalam panggilan, mulai rekam lewat salah satu dari tiga jalur: **popup ikon ekstensi** → *Rekam*, **klik kanan** di halaman, atau pintasan keyboard. Pilihan *Audio + video* ikut merekam tampilan *tab* (720p VP9, ±250 MB/jam, diunduh sebagai satu fail `.webm` lewat tombol **Unduh video** di Riwayat).
3. Di Google Meet dan Zoom web, perekaman berhenti otomatis saat Anda keluar panggilan. **Di Teams, Webex, Slack, dan Discord tidak** — tidak ada pelacak sesi di sana, jadi hentikan sendiri lewat popup, panel, pintasan `Alt+Shift+S`, atau klik kanan → **Stop rekam** (Meet/Discord saja). Setelah Stop, status **Menyimpan rekaman…** (arsip) atau **Mentranskrip…** (transkrip otomatis) tampil sampai rekaman selesai diproses.

**Catatan Penting:**

* Karena batasan keamanan Chrome, `tabCapture` menuntut izin per-*tab* yang hanya diberikan oleh *invocation* ekstensi: klik ikon (popup), klik *context menu*, atau pintasan keyboard. Tombol di *side panel* maupun tombol yang disuntik ke halaman **tidak** memenuhi syarat itu — Chrome menolaknya dengan *"Extension has not been invoked for the current page"*. Karena itulah tombol **Rekam** hidup di popup, bukan di panel; panel hanya memegang **Stop rekam**.
* Pintasan bawaan: `Alt+Shift+R` (audio), `Alt+Shift+V` (audio + video), `Alt+Shift+S` (stop). Dapat diubah di `chrome://extensions/shortcuts`. Berguna di Discord, yang menelan *event* `contextmenu` sehingga menu klik kanan bawaan peramban tidak muncul (`Shift`+klik kanan memaksanya muncul).
* Bawaan: hanya suara peserta lain (*tab audio*) yang direkam. Centang **Rekam mikrofon** di *Settings* agar suara Anda ikut, lalu klik **Izinkan mikrofon** sekali untuk memberi izin (kalau belum, jendela izin muncul otomatis saat rekaman dimulai; rekaman *tab* tetap jalan dan mic bergabung begitu disetujui). Tanpa headset, suara peserta dari speaker bisa ikut terekam lewat mic (dobel).
* Setiap 10 menit, potongan audio disimpan ke IndexedDB untuk mencegah kehilangan data jika peramban tertutup mendadak. Potongan tersebut dapat diunduh kapan saja melalui tombol **Unduh audio** sebagai fail `.webm` terpisah (membutuhkan izin *"Download multiple files"* pada Chrome bila lebih dari satu potongan).
* Hanya **5 rekaman terakhir** yang disimpan. Saat rekaman baru dimulai, rekaman tertua di luar lima itu dihapus — audio beserta videonya.

### Pilihan Mode STT (Speech-to-Text)

| Mode (label di UI) | Kebutuhan | Audio dikirim ke | Deskripsi |
| --- | --- | --- | --- |
| **Bawaan Chrome (on-device)** | Chrome 139+, paket bahasa (sekali unduh) | 🔒 Tidak ke mana-mana — diproses di komputer | **[Default]** Tanpa server & API key. Rekaman *Rekam audio* ditranskrip **sambil direkam**; **Generate transkrip** memutar ulang rekaman tanpa suara, jadi butuh waktu **sepanjang rekamannya** |
| **STT API** | Endpoint OpenAI-compatible (`/audio/transcriptions`) | 🌐 Endpoint tersebut | Layanan cloud (mis. Groq `https://api.groq.com/openai/v1`, OpenAI) **atau server Whisper lokal Anda sendiri** (mis. `http://localhost:8765/v1`, tanpa API key). Menyediakan opsi Model & Bahasa STT. |

Setelan lama bermode *Whisper lokal* otomatis menjadi **STT API** dengan URL yang sama (URL kosong = `http://localhost:8765/v1`).

**Paket bahasa mode Chrome:** klik **Pasang paket bahasa** di bagian *Transkrip audio (STT)* (Chrome mengunduhnya sekali). Chrome hanya mau mengunduh dari klik, jadi pasang dulu sebelum merekam dengan *Rekam audio* — transkrip live tidak bisa memasangnya sendiri. **Generate transkrip** memasangnya otomatis bila belum ada. Bahasa STT kosong = Indonesia (`id-ID`); mode ini tidak punya deteksi bahasa otomatis.

> [!WARNING]
> Pada mode **STT API**, kalau **STT Base URL** dibiarkan kosong, ekstensi jatuh ke *Base URL* LLM Anda dan memakai **API key LLM** — audio rapat akan dikirim ke endpoint chat (default `https://api.openai.com/v1`). Isi STT Base URL secara eksplisit.

---

## 🔒 Keamanan & Privasi

Ekstensi ini dirancang dengan pendekatan *privacy-first*:

* **Penyimpanan Lokal:** API Key Anda disimpan secara eksklusif di `chrome.storage.local` perangkat Anda dan tidak pernah dikomit ke repositori. Tidak ada telemetri maupun analitik di dalam ekstensi ini.
* **STT Bawaan Chrome:** pengenalan suara memakai mode *on-device* (`processLocally`) — audio tidak dikirim ke server Google maupun pihak lain. Bila paket bahasanya belum terpasang, transkrip gagal dengan pesan jelas; ekstensi **tidak** jatuh diam-diam ke pengenalan suara *cloud*.
* **STT API:** audio dikirim ke URL yang **Anda sendiri** isi di *STT Base URL* — layanan cloud, atau server Whisper lokal. Ekstensi **tidak** memeriksa apakah URL itu benar-benar lokal — pastikan isinya memang server yang Anda maksud.
* **Caption Zoom:** teks caption dibaca dari halaman Zoom dan disimpan lokal seperti caption Meet; tidak ada audio yang dikirim untuk itu.
* **Transparansi Endpoint:** MoM dihasilkan melalui *endpoint* pilihan Anda. Pastikan *endpoint* yang Anda konfigurasikan sesuai dengan kebijakan keamanan data perusahaan atau tim Anda.
* **Copy Prompt / Kirim ke Gemini / Kirim ke ChatGPT:** ketiganya menyalin **seluruh transkrip** ke clipboard, dan tombol Gemini/ChatGPT menempelkannya ke `gemini.google.com` / `chatgpt.com` — artinya seluruh isi rapat masuk ke akun Google/OpenAI Anda. Jangan gunakan untuk rapat yang isinya tidak boleh keluar.
* **Fail Backup:** ZIP hasil **Export backup** memuat **API key Anda dalam teks polos** beserta seluruh transkrip. Simpan failnya di tempat yang aman dan jangan dibagikan.

---

## 🛠️ Pemecahan Masalah (Troubleshooting)

* **Transkrip tidak muncul meskipun tombol CC Meet aktif:** (caption sendiri tidak tampil di layar karena disembunyikan bawaan — matikan **Sembunyikan caption di layar Meet** di Settings kalau ingin memastikan secara visual.) Google mungkin telah memperbarui struktur DOM Meet. Ekstensi akan menampilkan peringatan jika *caption* aktif namun teks tidak terbaca selama 30 detik. (Bagi *developer*, perbarui penyeleksi pada `content/selectors.js`).
* **Tab Live menunjuk rapat lama, atau perekaman tidak berhenti sendiri:** Google Meet adalah aplikasi SPA — pindah ruang dan keluar panggilan hanya mengganti URL pada dokumen yang sama. Pelacakan sesi ditangani `content/session.js` (murni, diuji pada `test/session.test.mjs`). Ruang Meet dikenali dalam bentuk `meet.google.com/<kode>`, `/meet/<kode>`, dan `/_meet/<kode>`.
* **Tombol Rekam menolak "Buka halaman ruang … dulu":** URL tab tidak dikenali sebagai halaman rapat. Pesannya menyebut URL tab — kirim URL itu agar bentuknya ditambahkan (lihat daftar bentuk URL di bagian *Fitur Utama*).
* **Transkrip audio kosong / berisi `[transkrip gagal]`:** Panel menampilkan ringkasan penyebabnya, mis. *"3/14 potongan gagal ditranskrip: HTTP 404 …"*. Periksa URL *endpoint* atau model STT di pengaturan Anda — pastikan alamatnya memang server STT, bukan layanan lain di port yang sama. Setelah diperbaiki, klik **Transkrip ulang** (atau **Generate transkrip** untuk rekaman yang belum pernah ditranskrip) pada riwayat rapat terkait (audio asli masih tersimpan).
* **Caption tetap tampil setelah ekstensi di-*reload*:** *Content script* di *tab* yang sudah terbuka menjadi yatim saat ekstensi dimuat ulang, dan ia sengaja melepas sendiri gaya penyembunyi caption (kalau tidak, caption terkunci tersembunyi dan tak terjangkau Settings). Muat ulang *tab* Meet-nya.
* **Bahasa caption tidak berganti:** Ekstensi mencoba maksimal 3 kali per panggilan lalu berhenti. Kalau Google mengubah struktur pemilih bahasa, perbaiki `langCombobox()`/`langOption()` di `content/selectors.js`; untuk Zoom, selector gear/dialog bahasa ada di `content/zoom.js`.
* **Peringatan "Belum ada suara masuk":** Tanpa opsi **Rekam mikrofon**, sistem hanya menangkap suara peserta lain. Jika tidak ada orang lain yang berbicara, maka tidak ada audio yang diproses.
* **Tombol Stop hilang / rekaman tampak berhenti sendiri:** sudah diperbaiki. *Service worker* MV3 mati setelah ±30 detik menganggur, dan status rekaman dulu hanya hidup di memorinya — di luar Meet tidak ada *content script* yang menjaganya hidup, jadi UI kembali ke keadaan "tidak merekam" sementara rekamannya jalan terus. Status sekarang ditanyakan ke dokumen *offscreen* tiap *service worker* bangun. Kalau tombolnya tetap tak muncul, `Alt+Shift+S` selalu bekerja.
* **Log Eror:** Jika terjadi kesalahan pada *side panel*, pesan *error* dan *stack trace* dapat disorot dan disalin langsung dari antarmuka panel.

---

## 💻 Pengembangan (Development)

Proyek ini dibangun tanpa *build step* yang kompleks (tanpa `npm install`), menggunakan JavaScript *vanilla* (Manifest V3) yang dioptimalkan.

**Struktur Direktori:**

* `background/` : *Service worker*, manajemen status, penyimpanan, dan siklus hidup.
* `content/` : Logika injeksi DOM Meet & Zoom (`selectors.js`, `session.js`, `captions.js`, `captionhide.js`, `captionlang.js`, `zoom.js`, `zoomtext.js`). **Semua** penyeleksi DOM Meet tinggal di `selectors.js` — termasuk pola label bahasa — dan semua penyeleksi Zoom di `zoom.js`. `captions.js` dipakai bersama kedua platform.
* `panel/` : Antarmuka pengguna (*Live*, *Riwayat*, *Settings*).
* `popup/` : Popup ikon toolbar (Rekam, Bahasa caption, Riwayat) — satu-satunya permukaan UI yang boleh memulai `tabCapture`.
* `offscreen/` : Modul perekaman audio/video *tab* dan orkestrasi STT (service worker MV3 bisa mati di tengah unggahan panjang).
* `lib/` : Utilitas inti (`openai.js`, `stt.js`, `chromestt.js` — STT bawaan Chrome/Web Speech *on-device*, `audiostore.js`/IndexedDB, `merge.js`, `ui.js` — helper DOM yang dipakai panel dan popup).
* `manifest.firefox.json` : manifest untuk build Firefox (`sidebar_action`, *event page*, tanpa `tabCapture`/`offscreen`) — versinya wajib sama dengan `manifest.json`.
* `test/` · `scripts/` · `icons/` · `docs/` : pengujian Node, skrip rilis, ikon, dan catatan desain internal.

**Menjalankan Pengujian (Testing):**

```bash
node --test test/*.test.mjs
```

**Membuat Rilis (Khusus Maintainer):**

Membutuhkan `node` (skrip membaca versi dari `manifest.json`) dan `gh` CLI yang sudah login.

1. Perbarui `"version"` di `manifest.json` **dan** `manifest.firefox.json` (skrip menolak jalan bila beda).
2. Lakukan *commit* dan `git push`.
3. Jalankan skrip rilis:

```bash
./scripts/pack.sh --release
```

*(Skrip membangun ZIP Chrome lalu memublikasikannya ke GitHub Releases — ZIP hanya untuk Chrome/Chromium. Rilis Firefox terpisah dan tanpa ZIP di GitHub: jalankan `./scripts/pack.sh --firefox` untuk membangun `dist/meet-transcript-firefox-vX.Y.Z.zip` (diperiksa `web-ext lint` dulu), lalu upload sebagai versi baru di [AMO Developer Hub](https://addons.mozilla.org/developers/) — pengguna Firefox mendapat update otomatis dari [halaman add-on](https://addons.mozilla.org/en-US/firefox/addon/meet-transcript/).)*

---

## 📄 Lisensi

[MIT](LICENSE) © zenmz
