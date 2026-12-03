# FormasiASN 2026

Portal informasi ketersediaan formasi CPNS 2026 berbasis data resmi **SSCASN BKN**, **statistik pelamar BKN**, **dasar hukum seleksi**, serta **pemantauan 51 portal resmi instansi** (yang sudah maupun belum rilis di SSCASN).

## Arsitektur
- **Frontend**: React 19 + Vite + Tailwind CSS v4 + Lucide Icons
- **Backend & Scraper**: Rust (Axum + Tokio + Reqwest + Serde + Tower-HTTP)
  - Menyajikan REST API (`/api/overview`, `/api/filters`, `/api/instansi`, `/api/instansi/:slug`, `/api/formasi`, `/api/formasi/:id`)
  - Menyajikan static bundle `dist/` dan logo instansi lokal `public/logos/`
- **Legacy / Fallback Scripts**: Node.js (`server/index.js`) & Python (`scripts/*.py`)

## Menjalankan Proyek
```bash
# Build frontend
npm install
npm run build

# Build & jalankan backend Rust
npm run rust:build
npm start
```

Untuk memperbarui data scraping dari SSCASN & portal instansi:
```bash
npm run rust:scrape
```
