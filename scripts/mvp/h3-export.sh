#!/bin/sh
# Ekspor data H3 dari database produksi ke h3-export.json.
# Jalankan di server, dari folder matchlab:  sh scripts/mvp/h3-export.sh [tanggal-mulai-uji] [seed]
#   tanggal-mulai-uji : hanya lowongan yang dibuat sejak tanggal ini (default 2026-12-28) — memisahkan data demo/QA.
#   seed              : pengacak urutan label A, B, C (default matchlab-h3). Jangan diubah setelah form dibagikan.
# Opsional, hanya lowongan tertentu (slug = bagian akhir link /apply/<slug>, dipisah koma):
#   JOBS="staf-acara-abc123,asisten-lab-def456" sh scripts/mvp/h3-export.sh 2026-12-20
set -eu
SINCE="${1:-2026-12-28}"
SEED="${2:-matchlab-h3}"
JOBS="${JOBS:-}"
cd "$(dirname "$0")/../.."
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -v ON_ERROR_STOP=1 -v since="$1" -v seed="$2" -v jobs="$3" -f -' \
  sh "$SINCE" "$SEED" "$JOBS" < scripts/mvp/h3-export.sql > h3-export.json
echo "Selesai: $(pwd)/h3-export.json ($(wc -c < h3-export.json) byte)"
echo "Unggah file ini ke Google Drive Anda (jangan dibagikan: berisi kunci peringkat AI)."
