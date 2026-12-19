# IMPERIAL SKIN STUDIO

Website hosting skin Minecraft Java Edition untuk **Imperial Hardcore**, dirancang untuk mengunggah file skin PNG (`64x64` atau `64x32`) dan menghasilkan **direct HTTPS PNG URL** yang kompatibel dengan perintah `/skin set` dan `/skin url` pada plugin **SkinsRestorer**.

## Kompatibilitas SkinsRestorer

Berdasarkan dokumentasi resmi SkinsRestorer (15.x):
- URL harus mengarah langsung ke file gambar `.png` publik tanpa login (`Content-Type: image/png`, HTTP `200`).
- Perintah resmi untuk URL skin adalah `/skin url "<URL>" classic` (atau `slim`).
- Server yang mengaktifkan shortcut juga mendukung `/skin set "<URL>"`.
- Imperial Skin Studio menggunakan Cloudinary (secara default) dengan `format=png` dan `resource_type=image`, menghasilkan URL permanen `https://res.cloudinary.com/<cloud_name>/image/upload/.../<id>.png`.

## Struktur Proyek

```text
imperial-skin-studio/
├── index.html          # Struktur halaman utama
├── css/
│   └── style.css       # Tema Imperial Hardcore (dark crimson, mobile-first)
├── js/
│   ├── skin-viewer.js  # Preview 3D interaktif 0-dependency (64x64 & 64x32)
│   └── app.js          # Validasi PNG, upload API, copy URL & toast
├── api/
│   ├── upload.js       # Vercel serverless API (validasi binary + Cloudinary)
│   └── health.js       # Cek status konfigurasi tanpa membocorkan secret
├── vercel.json         # Routing & security headers
├── package.json        # Metadata proyek Node.js (>=18)
└── .env.example        # Contoh environment variables
```

## Cara Deploy di Vercel (Dari HP / PC)

1. Buat akun gratis di [Cloudinary](https://cloudinary.com/), lalu catat:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
2. Upload semua isi folder ini ke repository **GitHub** baru (bisa lewat browser HP mode *Desktop Site* atau aplikasi Git/Termux).
3. Buka [Vercel](https://vercel.com/), pilih **Add New → Project**, lalu import repository GitHub tadi.
4. Sebelum klik **Deploy**, buka **Environment Variables** dan tambahkan:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
   - `CLOUDINARY_FOLDER` = `imperial-skins` (opsional)
5. Klik **Deploy**. Setelah selesai, website langsung aktif dan URL skin yang dihasilkan bersifat permanen.
6. Cek kesiapan backend dengan membuka `https://domain-kamu.vercel.app/api/health`.

## Keamanan

- Validasi MIME type **dan** binary signature PNG (`89 50 4E 47 0D 0A 1A 0A`).
- Validasi dimensi PNG langsung dari header `IHDR` di server (`64x64` atau `64x32`).
- Penamaan file acak (`crypto.randomUUID()`).
- Batas ukuran file maksimal `512 KB` (bisa diubah lewat `MAX_FILE_SIZE_BYTES`).
- Rate limiting per IP (`10 upload / 10 menit`).
- Menolak URL eksternal sebagai pengganti upload file.
- Semua API Secret hanya dibaca di server (`api/upload.js`).
