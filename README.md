# Sangwan Vision Application

Aplikasi web *full-stack* untuk antarmuka inspeksi visual dan monitoring berbasis **React, Vite, TypeScript, dan Node.js (`tsx`)**. Dirancang untuk memisahkan *frontend* dashboard inspeksi dari *backend/server* agar mudah dijalankan di lokal maupun di-deploy ke server internal.

## Fitur Utama
- **Antarmuka Inspeksi Visual:** Dashboard web responsif dengan Vite + TypeScript.
- **Server & API Ringan:** Menjalankan backend TypeScript langsung menggunakan `tsx` (mendukung manajemen proses seperti PM2).
- **Konfigurasi Fleksibel:** Pengaturan port dan variabel lingkungan terpisah lewat `.env` (mengacu pada `.env.example`).

## Tech Stack
- **Frontend:** React, Vite, TypeScript
- **Backend / Runtime:** Node.js, TypeScript (`tsx`), Bun lockfile (`bun.lock`)
- **Tooling:** ESLint / TypeScript compiler (`tsconfig.json`)

## Menjalankan di Lokal
1. Install dependensi:
   ```bash
   npm install



### Poles Tambahan Biar Makin Menjual di CV & Upwork
* **Tambah bagian *Screenshots / Demo*:** Buat folder `docs/` (atau `assets/`), masukkan 1–2 tangkapan layar UI yang sudah disensor dari data sensitif, lalu panggil dengan `![Dashboard](docs/ui-preview.png)`.
* **Samakan bahasa:** Kalau targetmu rekruter/klien luar (Upwork), pakai bahasa Inggris di `README.md` utama dan taruh ringkasan singkat di bagian *About* repo.
* **Lengkapi metadata GitHub:** Isi **Description** 1 kalimat, **Topics** (`react`, `vite`, `typescript`, `nodejs`, `computer-vision`), dan **Pin** repo ini di profil `ibnusubhan`.

### Cara Update ke GitHub
```powershell
git add README.md
git commit -m "docs: polish README with stack, setup, and operational notes"
git push origin main
