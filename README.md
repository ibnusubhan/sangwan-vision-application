# Sangwan Vision Application

Aplikasi web *full-stack* untuk antarmuka inspeksi visual dan monitoring berbasis **React, Vite, TypeScript, dan Node.js (`tsx`)**. Dirancang untuk memisahkan *frontend* dashboard inspeksi dari *backend/server* agar mudah dijalankan di lokal maupun di-deploy ke server internal.

## Fitur Utama
- **Antarmuka Inspeksi Visual:** Dashboard web responsif dengan React, Vite, dan TypeScript.
- **Backend & Server Ringan:** Menjalankan TypeScript langsung menggunakan `tsx` (kompatibel dengan manajemen proses seperti PM2).
- **Konfigurasi Terpisah:** Pengaturan port (misalnya port `3050` di server) dan variabel lingkungan diatur melalui `.env` berdasarkan `.env.example`.

## Tech Stack
- **Frontend:** React, Vite, TypeScript, Tailwind CSS plugin
- **Backend / Runtime:** Node.js, TypeScript (`tsx`), Bun lockfile (`bun.lock`)
- **Tooling:** TypeScript compiler (`tsconfig.json`), Vite (`vite.config.ts`)

## Menjalankan di Lokal
1. Install dependensi (gunakan `--legacy-peer-deps` jika terjadi konflik *peer dependency* pada `vite` / `esbuild`):
   ```bash
   npm install --legacy-peer-deps


Salin file konfigurasi lingkungan:
Copy-Item .env.example .env
Jalankan mode pengembangan:
npm run dev
Build untuk produksi:
npm run build
