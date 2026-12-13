-- ============================================================
-- KHO HỒ SƠ — dữ liệu theo người của thư viện người nổi tiếng
-- (docs/luat/thu-vien-nguoi-noi-tieng.md §3). 1 dòng / người của celeb_births.
--
-- Sinh từ pipeline của hororacle (data/kho/{t0,m3,wd,gio-an-sao} + bóc Haiku/P4), nạp bằng
-- scripts/kho/nap-db.mjs (idempotent, mặc định DRY-RUN). Trang đọc 1 dòng theo qid.
--
-- Migration AN TOÀN: chỉ tạo bảng RỖNG, không hàm, không đụng bảng khác ⇒ chạy TRƯỚC deploy được.
-- RLS bật, KHÔNG policy + REVOKE ⇒ chỉ service_role (route server) chạm được (như nc_ho_so).
-- PRIMARY KEY (qid) là UNIQUE đỡ cho upsert `on_conflict=qid` — thiếu nó thì merge-duplicates vô hiệu IM LẶNG.
-- ============================================================

CREATE TABLE IF NOT EXISTS kho_ho_so (
  qid        TEXT PRIMARY KEY CHECK (qid ~ '^Q[0-9]{1,12}$'),
  t0         JSONB,      -- sự kiện tầng 0 (của người + anh chị em): mảng RawEvent
  m3         JSONB,      -- sự kiện M3 (top 10.000): mảng RawEvent, thường NULL
  wd         JSONB,      -- Wikidata không năm: { "P26": [[giáTrị, nhãn, sitelinks, kếtThúc]] }
  -- GIỜ AN SAO (hororacle `docs/giao-app-tuvi.md`, file data/kho/gio-an-sao.tsv.gz) — lá số của người này dựng TỪ ĐÂY, không tự suy:
  nguon       TEXT CHECK (nguon IN ('adb', 'doan')),  -- adb = Rodden AA/A, dùng giờ ghi nhận quy về giờ VN; doan = engine đoán giờ
  ngay_an_sao DATE,                                    -- ngày VN dùng an sao (adb: đã đổi, ±1 ngày so với birth_date; doan: = birth_date)
  gio_vn      TEXT CHECK (gio_vn ~ '^[0-9]{1,2}:[0-9]{2}$'),  -- giờ VN HH:MM (chỉ adb)
  gio_idx     SMALLINT CHECK (gio_idx BETWEEN 0 AND 11),      -- canh dùng an sao (0 Tý … 11 Hợi)
  menh        TEXT,                                    -- địa chi cung Mệnh (để đối chiếu engine)
  cuc         TEXT,                                    -- tên cục
  than        TEXT,                                    -- địa chi cung Thân (NULL nếu không có)
  boc        JSONB,      -- bóc Haiku/P4 đã vá bản vi (~3,5k người): { nguon, su_kien, duDuLieu?, chon?, t0x? }
  nguon_ver  TEXT NOT NULL,                       -- commit hororacle sinh ra dòng này
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE kho_ho_so ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kho_ho_so FROM public, anon, authenticated;
