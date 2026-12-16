/** @type {import('next').NextConfig} */
// Font mọi route dựng PDF phải mang theo (đọc bằng đường dẫn lúc chạy, tracing không tự thấy):
// Be Vietnam Pro (Latin/Việt) + 4 font CJK tĩnh do `npm run pdf:fonts` (prebuild) tải về — i18n W18,
// lib/pdf/cjk-font.ts. Thiếu file CJK thì PDF tiếng Nhật/Hàn/Trung mất glyph IM LẶNG.
const PDF_FONT_FILES = [
  './public/fonts/be-vietnam-pro-400.ttf',
  './public/fonts/be-vietnam-pro-700.ttf',
  './data/pdf-fonts/*.ttf',
];

const nextConfig = {
  trailingSlash: false,
  // @react-pdf/renderer (PDF luận giải qua email, lib/pdf/luan-giai.tsx) dựng
  // font chuẩn qua subpath import map (`#standard-fonts/Helvetica`) — bundler
  // của Next KHÔNG resolve đúng map đó (đã đo: bundle bằng esbuild ném
  // `Cannot find module '#standard-fonts/Helvetica'`), trong khi resolver gốc
  // của Node đọc đúng `exports` trong package.json. Để NGOÀI bundle thì route
  // gọi thẳng `require()`/`import` lúc chạy, y hệt Node chạy trực tiếp — đã
  // xác minh bằng bản transpile-only (không bundle) chạy ra PDF thật.
  serverExternalPackages: ['@react-pdf/renderer'],
  // PDF luận giải nhúng font Be Vietnam Pro (đọc thẳng từ đĩa bằng đường dẫn
  // fs, xem lib/pdf/luan-giai.tsx) — không có dòng này thì lượt dò file của
  // Next có thể KHÔNG mang 2 file .ttf vào gói hàm serverless (chúng nằm
  // trong `public/`, phục vụ tĩnh qua CDN, không mặc định có mặt trong FS lúc
  // hàm chạy). Thiếu font ⇒ rơi về Helvetica ⇒ mất dấu tiếng Việt HOÀN TOÀN,
  // đúng lỗi đã cắn (xem docs/nhat-ky/2026-09.md, "PDF câm dấu").
  outputFileTracingIncludes: {
    // Hồ sơ Nghiệm Chứng (gz) + manifest đọc bằng fs lúc chạy — lib/nghiem-chung/store.ts.
    '/nghiem-chung': ['./data/nghiem-chung/manifest.json', './data/kho/hub.tsv.gz'],
    // Thư viện người nổi tiếng (lib/kho): bảng slug cũ + thư viện bộ ghép + 6 file engine đọc bằng fs lúc chạy (cờ kho.trang).
    '/nghiem-chung/[slug]': [
      './data/nghiem-chung/**',
      './public/laso-chart.js',
      './data/kho/slug-cu.json',
      './lib/composer/data/**',
      './public/tuvi-ansao-engine.js',
      './public/tuvi-laso-format.js',
      './public/tools-shared/pchip.js',
      './public/tools-shared/vn-timezone.js',
      './public/tools-shared/noi-sinh.js',
      './public/tools-shared/am-duong.js',
      './public/tools-shared/celeb-photo.js',
    ],
    '/sitemap-nghiem-chung': ['./data/nghiem-chung/manifest.json', './data/kho/hub.tsv.gz'],
    '/xac-dinh-gio-sinh': ['./data/nghiem-chung/manifest.json', './data/kho/hub.tsv.gz'],
    '/xac-dinh-gio-sinh/[slug]': [
      './data/nghiem-chung/**',
      './public/laso-chart.js',
      './data/kho/slug-cu.json',
      './lib/composer/data/**',
      './public/tuvi-ansao-engine.js',
      './public/tuvi-laso-format.js',
      './public/tools-shared/pchip.js',
      './public/tools-shared/vn-timezone.js',
      './public/tools-shared/noi-sinh.js',
      './public/tools-shared/am-duong.js',
      './public/tools-shared/celeb-photo.js',
    ],
    '/sitemap-xac-dinh-gio-sinh': ['./data/nghiem-chung/manifest.json', './data/kho/hub.tsv.gz'],
    // /sitemap.xml (index) đếm số tệp sitemap của kho từ hub.tsv.gz khi cờ kho.trang BẬT.
    '/api/sitemap': ['./data/kho/hub.tsv.gz'],
    // /<locale>/ngay-tot/** (W33b): từ điển khung `i18n/*.json` (+ vi.json cho khoá nhúng nav) và văn dài `ngay-tot.js` đọc bằng fs lúc chạy.
    '/ngay-tot-i18n/[locale]/[[...path]]': [
      './i18n/*.json',
      './public/tools-shared/i18n-long/*/ngay-tot.js',
    ],
    // IndexNow + llms theo ngôn ngữ đọc i18n/*.json và manifest bằng fs lúc chạy (W10).
    '/api/cron/indexnow': ['./i18n/*.json', './data/nghiem-chung/manifest.json', './data/kho/hub.tsv.gz'],
    '/llms/[locale]': ['./i18n/availability.json', './data/nghiem-chung/manifest.json'],
    '/llms-full/[locale]': ['./i18n/availability.json', './data/nghiem-chung/manifest.json'],
    // Từ điển đa ngôn ngữ đọc bằng fs lúc chạy — app/i18n-render (lib/i18n/dict.mjs).
    '/i18n-render/[locale]/[[...path]]': ['./i18n/*.json'],
    // W33a: `/<locale>/la-so/<slug>` dựng khung từ từ điển + lớp ngoài renderLocalized (cùng file).
    '/la-so/[slug]': ['./i18n/*.json'],
    // W30f-8: prompt truyện tiền kiếp đọc bản dịch tên/danh xưng (file client trong `public/`) bằng fs lúc chạy — lib/i18n/long-server.ts.
    '/api/chan-dung-tien-kiep': ['./public/tools-shared/i18n-long/*/past-life-ten.js'],
    '/api/duyen-no-tien-kiep': ['./public/tools-shared/i18n-long/*/past-life-ten.js'],
    // W30f-9: rail chat (`runAgent`) nối tên/danh xưng đã dịch của nhân vật tiền kiếp vào tin user.
    '/api/v1/chat': ['./public/tools-shared/i18n-long/*/past-life-ten.js'],
    // Pha B: bộ ghép luận giải đọc thư viện 6,4 MB + cách cục bằng fs, và 6 file engine trong public/ (lib/composer/index.ts).
    '/api/lasotuvi': [
      './lib/composer/data/**',
      './public/tuvi-ansao-engine.js',
      './public/tuvi-laso-format.js',
      './public/tools-shared/pchip.js',
      './public/tools-shared/vn-timezone.js',
      './public/tools-shared/noi-sinh.js',
      './public/tools-shared/am-duong.js',
    ],
    // Trang Luận Giải Tử Vi (23 chương một lượt) — cùng bộ ghép, cùng dữ liệu.
    '/api/luan-giai-tuvi': [
      './lib/composer/data/**',
      './public/tuvi-ansao-engine.js',
      './public/tuvi-laso-format.js',
      './public/tools-shared/pchip.js',
      './public/tools-shared/vn-timezone.js',
      './public/tools-shared/noi-sinh.js',
      './public/tools-shared/am-duong.js',
    ],
    // PDF + email PDF của trang Luận Giải Tử Vi: soạn lại bằng composer (dữ liệu + engine) RỒI dựng PDF (2 file .ttf).
    '/api/luan-giai-tuvi/pdf': [
      './lib/composer/data/**',
      './public/tuvi-ansao-engine.js',
      './public/tuvi-laso-format.js',
      './public/tools-shared/pchip.js',
      './public/tools-shared/vn-timezone.js',
      './public/tools-shared/noi-sinh.js',
      './public/tools-shared/am-duong.js',
      ...PDF_FONT_FILES,
    ],
    '/api/luan-giai-tuvi/email-pdf': [
      './lib/composer/data/**',
      './public/tuvi-ansao-engine.js',
      './public/tuvi-laso-format.js',
      './public/tools-shared/pchip.js',
      './public/tools-shared/vn-timezone.js',
      './public/tools-shared/noi-sinh.js',
      './public/tools-shared/am-duong.js',
      ...PDF_FONT_FILES,
    ],
    // Đợt 4 (mua lẻ PayPal): tạo đơn KIỂM trước bằng composer (không bán lá số không dựng được bản đủ); capture và
    // webhook PayPal soạn lại + dựng PDF đính kèm thư xác nhận (lib/billing/ltv-delivery.ts).
    '/api/luan-giai-tuvi/order': [
      './lib/composer/data/**',
      './public/tuvi-ansao-engine.js',
      './public/tuvi-laso-format.js',
      './public/tools-shared/pchip.js',
      './public/tools-shared/vn-timezone.js',
      './public/tools-shared/noi-sinh.js',
      './public/tools-shared/am-duong.js',
    ],
    '/api/luan-giai-tuvi/order/capture': [
      './lib/composer/data/**',
      './public/tuvi-ansao-engine.js',
      './public/tuvi-laso-format.js',
      './public/tools-shared/pchip.js',
      './public/tools-shared/vn-timezone.js',
      './public/tools-shared/noi-sinh.js',
      './public/tools-shared/am-duong.js',
      ...PDF_FONT_FILES,
    ],
    '/api/paypal-webhook': [
      './lib/composer/data/**',
      './public/tuvi-ansao-engine.js',
      './public/tuvi-laso-format.js',
      './public/tools-shared/pchip.js',
      './public/tools-shared/vn-timezone.js',
      './public/tools-shared/noi-sinh.js',
      './public/tools-shared/am-duong.js',
      ...PDF_FONT_FILES,
    ],
    '/api/luan-giai/email-pdf': PDF_FONT_FILES,
    // Cùng lý do: các route dưới cũng dựng PDF (resend-pdf · gửi PDF vào kênh chat
    // từ web và từ webhook 4 kênh) — lib/pdf/paid-reports.ts.
    '/api/luan-giai/resend-pdf': PDF_FONT_FILES,
    '/api/channels/send-pdf': PDF_FONT_FILES,
    // Tải PDF cho trình duyệt nhúng trong app (Zalo/FB) — PDF đã mua + PDF từ bản chụp báo cáo.
    '/api/luan-giai/pdf': PDF_FONT_FILES,
    '/api/reports/pdf': PDF_FONT_FILES,
    '/api/channels/zalo': PDF_FONT_FILES,
    '/api/channels/telegram': PDF_FONT_FILES,
    '/api/channels/messenger': PDF_FONT_FILES,
    '/api/channels/whatsapp': PDF_FONT_FILES,
  },
  async rewrites() {
    return [
      { source: '/',                    destination: '/index-sample-v3.html' },
      // 2026-09-26: `/app` = màn chat kiểu ChatGPT; bảng điều khiển cũ (vận
      // hôm nay + danh mục) chuyển sang `/app/cong-cu`.
      { source: '/app',                 destination: '/app-chat.html'        },
      { source: '/app/cong-cu',         destination: '/app-home.html'        },
      { source: '/app/bao-cao',         destination: '/app-bao-cao.html'     },
      { source: '/app/la-so',           destination: '/app-luan-giai.html'   },
      { source: '/app/luan-giai',       destination: '/app-luan-giai.html'   },
      { source: '/app/luan-giai-tuvi',  destination: '/app-luan-giai-tuvi.html' },
      // Trang đích quảng cáo (Google Search) — nhận ngày sinh rồi chuyển sang /app/luan-giai.
      { source: '/xem/luan-giai',       destination: '/xem-luan-giai.html'   },
      { source: '/app/chu-trinh-cuoc-doi', destination: '/app-chu-trinh-cuoc-doi.html' },
      { source: '/app/van-han-nam',     destination: '/app-van-han-nam.html' },
      { source: '/app/bat-tu',          destination: '/app-bat-tu.html'      },
      { source: '/app/xem-tuoi',        destination: '/app-xem-tuoi.html'    },
      { source: '/app/xem-lam-an',      destination: '/app-xem-tuoi.html'    },
      { source: '/app/tuong-hop',       destination: '/app-xem-tuoi.html'    },
      { source: '/app/sinh-con',        destination: '/app-sinh-con.html'    },
      { source: '/app/dat-ten',         destination: '/app-dat-ten.html'     },
      { source: '/app/dat-ten-dn',      destination: '/app-dat-ten-dn.html'  },
      { source: '/app/ngu-hanh-ten',    destination: '/app-ngu-hanh-ten.html'},
      { source: '/app/chon-ngay',       destination: '/app-chon-ngay.html'   },
      { source: '/app/kim-lau',         destination: '/app-kim-lau.html'     },
      { source: '/app/dien-tuong',      destination: '/app-dien-tuong.html'  },
      { source: '/app/nhan-tuong',      destination: '/app-nhan-tuong.html'  },
      { source: '/app/thu-tuong',       destination: '/app-thu-tuong.html'   },
      { source: '/app/but-tuong',       destination: '/app-but-tuong.html'   },
      { source: '/app/thanh-tuong',     destination: '/app-thanh-tuong.html' },
      { source: '/app/thanh-tuong-pro', destination: '/app-thanh-tuong-pro.html' },
      { source: '/app/phong-thuy',      destination: '/app-phong-thuy.html'  },
      { source: '/app/ban-lam-viec',    destination: '/app-ban-lam-viec.html' },
      { source: '/app/cua-hang-phong-thuy', destination: '/app-cua-hang-phong-thuy.html' },
      { source: '/app/bat-trach',       destination: '/app-bat-trach.html'   },
      { source: '/app/nap-am',          destination: '/app-nap-am.html'      },
      { source: '/app/so-dep',          destination: '/app-so-dep.html'      },
      { source: '/app/than-so-hoc',     destination: '/app-than-so-hoc.html' },
      { source: '/app/kinh-dich',       destination: '/app-kinh-dich.html'   },
      { source: '/app/mai-hoa',         destination: '/app-mai-hoa.html'     },
      { source: '/app/ky-mon',          destination: '/app-ky-mon.html'      },
      { source: '/app/ban-do-sao',      destination: '/app-ban-do-sao.html'  },
      { source: '/app/cong-so',         destination: '/app-cong-so.html'     },
      { source: '/app/tai-khoan',       destination: '/app-tai-khoan.html'   },
      { source: '/app/so-la-so',        destination: '/app-so-la-so.html'    },
      // "Cả nhà mình" GĐ3 (docs/DAC-TRUNG-PLAN.md) — vào từ thanh "Cả nhà" trong chat.
      { source: '/app/ca-nha',          destination: '/app-ca-nha.html'      },
      // hellobot-ui-redesign (2026-09-24): 5 đích của tabbar/sidebar mới.
      // /app/ho-so và /app/tai-khoan CÙNG một file — app-tai-khoan.html đã tự
      // khai SHELL_ACTIVE='ho-so' từ trước, không cần fork trang.
      { source: '/app/ho-so',           destination: '/app-tai-khoan.html'   },
      { source: '/app/thay',            destination: '/app-thay.html'        },
      // Đợt 3: trang chi tiết một thầy — file tĩnh, tự đọc lại `id` qua query.
      { source: '/app/thay/:id',        destination: '/app-thay-chi-tiet.html?id=:id' },
      { source: '/app/tro-chuyen',      destination: '/app-tro-chuyen.html'  },
      // Nạp Lượng dùng LẠI topup.html (đã là trang chốt gói/thanh toán chuẩn,
      // không nạp shell.js) — tránh fork một nguồn giá thứ hai. Bọc nó vào
      // khung sidebar/tabbar là việc của đợt sau (topup.html hiện đứng riêng,
      // giống hệt cách "Nạp thêm" trong rail vẫn trỏ thẳng /topup.html).
      { source: '/app/nap-luong',       destination: '/topup.html?shellTab=1' },
      { source: '/app/hoang-dao',       destination: '/app-hoang-dao.html'   },
      { source: '/app/ngay-tot',        destination: '/app-ngay-tot.html'    },
      { source: '/app/luc-nham',        destination: '/app-luc-nham.html'    },
      { source: '/app/combo-laso-tubinh', destination: '/app-combo-laso-tubinh.html' },
      { source: '/app/combo-tron-bo', destination: '/app-combo-tron-bo.html' },
      { source: '/app/chan-dung-vo-chong', destination: '/app-chan-dung-vo-chong.html' },
      { source: '/app/chan-dung-tien-kiep', destination: '/app-chan-dung-tien-kiep.html' },
      { source: '/app/duyen-no-tien-kiep', destination: '/app-duyen-no-tien-kiep.html' },
      { source: '/app/nguoi-khac', destination: '/app-nguoi-khac.html' },
      { source: '/app/day-con', destination: '/app-day-con.html' },
      { source: '/app/huong-nghiep-tre', destination: '/app-huong-nghiep-tre.html' },
      { source: '/app/gio-sinh', destination: '/app-gio-sinh.html' },
      { source: '/app/nhan-mach', destination: '/app-nhan-mach.html' },
      { source: '/app/da-lieu-ai', destination: '/app-da-lieu-ai.html' },
      { source: '/app/kieu-toc', destination: '/app-kieu-toc.html' },
      { source: '/app/mau-sac-hop-menh', destination: '/app-mau-sac-hop-menh.html' },
      { source: '/app/personal-color', destination: '/app-personal-color.html' },
      { source: '/app/trang-diem', destination: '/app-trang-diem.html' },
      { source: '/app/trang-phuc-theo-ngay', destination: '/app-trang-phuc-theo-ngay.html' },
      { source: '/app/tarot', destination: '/app-tarot.html' },
      { source: '/app/oracle', destination: '/app-oracle.html' },
      { source: '/app/boi-bai-tay', destination: '/app-boi-bai-tay.html' },
      { source: '/app/khi-sac', destination: '/app-khi-sac.html' },
      { source: '/la-so',               destination: '/la-so.html'           },
      { source: '/menh-kho',            destination: '/menh-kho.html'        },
      { source: '/cong-cu',             destination: '/cong-cu.html'         },
      { source: '/about',               destination: '/about.html'           },
      { source: '/contact',             destination: '/contact.html'         },
      { source: '/resources',           destination: '/resources.html'       },
      { source: '/phuong-phap',         destination: '/phuong-phap.html'     },
      { source: '/payment-success',     destination: '/payment-success.html' },
      { source: '/auth-callback',       destination: '/auth-callback.html'   },
      { source: '/tai-lieu/:slug',      destination: '/tai-lieu.html'        },
      { source: '/tai-lieu/sach/:slug', destination: '/sach-detail.html'     },
      // /sitemap.xml nay là SITEMAPINDEX trỏ 6 file con ngay dưới đây — chia
      // theo nhóm để LỌC ĐƯỢC trong GSC, không phải để crawl nhanh hơn.
      { source: '/sitemap.xml',         destination: '/api/sitemap'          },
      { source: '/sitemap-trang.xml',   destination: '/sitemap-trang'        },
      { source: '/sitemap-noi-dung.xml', destination: '/sitemap-noi-dung'    },
      { source: '/sitemap-nghiem-chung.xml', destination: '/sitemap-nghiem-chung' },
      { source: '/sitemap-xac-dinh-gio-sinh.xml', destination: '/sitemap-xac-dinh-gio-sinh' },
      // Tệp phần 2… của kho người nổi tiếng: Search Console từ chối nộp tay URL có `?p=` ("Couldn't fetch") ⇒ khai báo bằng đường dẫn SẠCH,
      // rewrite về cùng route với `?p=N` (đường `?p=` cũ vẫn chạy). Chỉ chữ số — không nuốt `sitemap-xac-dinh-gio-sinh-abc.xml`.
      { source: '/sitemap-nghiem-chung-:p(\\d+).xml', destination: '/sitemap-nghiem-chung?p=:p' },
      { source: '/sitemap-xac-dinh-gio-sinh-:p(\\d+).xml', destination: '/sitemap-xac-dinh-gio-sinh?p=:p' },
      { source: '/sitemap-i18n-:locale.xml', destination: '/sitemap-i18n/:locale' },
      // llms.txt theo ngôn ngữ (W10). `llms-full-` đứng TRƯỚC: `:locale` của `llms-:locale` ăn được cả `full-ja`.
      { source: '/llms-full-:locale.txt', destination: '/llms-full/:locale' },
      { source: '/llms-:locale.txt',      destination: '/llms/:locale'      },
      { source: '/sitemap-seo.xml',     destination: '/sitemap-seo'          },
      { source: '/sitemap-van-han.xml', destination: '/sitemap-van-han'      },
      { source: '/sitemap-la-so.xml',   destination: '/sitemap-la-so'        },
      { source: '/sitemap-la-so-pregen.xml', destination: '/sitemap-la-so-pregen' },
      { source: '/sitemap-ngay-tot.xml', destination: '/sitemap-ngay-tot'    },
      { source: '/sitemap-hubs.xml',    destination: '/sitemap-hubs'         },
      { source: '/sitemap-pregen.xml',  destination: '/sitemap-pregen'       },
      { source: '/khao-luan/:slug',     destination: '/api/khao-luan?slug=:slug' },
      // Link "Tải PDF" mẫu — proxy qua domain riêng để không lộ project ref Supabase.
      { source: '/tai-mau/:file',       destination: '/api/tai-mau?file=:file'   },
      { source: '/tu-vi/:slug',         destination: '/api/tu-vi?slug=:slug'     },
      { source: '/phong-thuy',          destination: '/api/tu-vi-hub?cat=phong-thuy'   },
      { source: '/xem-tuong',           destination: '/api/tu-vi-hub?cat=xem-tuong'    },
      { source: '/chon-ngay',           destination: '/api/tu-vi-hub?cat=chon-ngay'    },
      { source: '/lam-dep',             destination: '/api/tu-vi-hub?cat=lam-dep'      },
      { source: '/dat-ten',             destination: '/api/tu-vi-hub?cat=dat-ten'      },
      { source: '/kien-thuc-tuvi',      destination: '/api/tu-vi-hub?cat=kien-thuc-tuvi' },
      // Phân trang hub theo ĐƯỜNG DẪN, không dùng ?page=N.
      // Lý do là độ chắc chắn, không phải thẩm mỹ: dạng này dùng ĐÚNG cơ chế
      // "destination mang sẵn query" mà `/tu-vi/:slug` đã chứng minh chạy trên
      // prod. Còn `?page=N` phải trông vào việc Next merge query TỪ NGOÀI vào
      // destination — hành vi tôi không kiểm được từ container (prod chặn
      // mạng, preview khoá sau SSO, và `next dev` thì bỏ luôn query của
      // destination nên không dùng để kết luận được). Hỏng kiểu đó lại còn im
      // lặng: mọi trang cứ hiện trang 1, không báo lỗi gì.
      { source: '/phong-thuy/trang/:page',     destination: '/api/tu-vi-hub?cat=phong-thuy&page=:page'     },
      { source: '/xem-tuong/trang/:page',      destination: '/api/tu-vi-hub?cat=xem-tuong&page=:page'      },
      { source: '/chon-ngay/trang/:page',      destination: '/api/tu-vi-hub?cat=chon-ngay&page=:page'      },
      { source: '/lam-dep/trang/:page',        destination: '/api/tu-vi-hub?cat=lam-dep&page=:page'        },
      { source: '/dat-ten/trang/:page',        destination: '/api/tu-vi-hub?cat=dat-ten&page=:page'        },
      { source: '/kien-thuc-tuvi/trang/:page', destination: '/api/tu-vi-hub?cat=kien-thuc-tuvi&page=:page' },
    ];
  },
  async redirects() {
    return [
      // ── 2026-12 "Gọn 0 token": sản phẩm duy nhất là Luận Giải Tử Vi (bộ ghép rule-based, 0 token model) ──
      // Luận Giải cũ (12 cung, LLM) + Chu Trình Cuộc Đời (đại vận, LLM) đều đã nằm TRỌN trong 23 chương của
      // /app/luan-giai-tuvi ⇒ 308 (gộp hẳn, đổi tín hiệu index). Bản tiếng nước ngoài cũng về bản vi: thư viện
      // composer chỉ có tiếng Việt. Redirects chạy TRƯỚC proxy.ts và rewrites ⇒ file HTML cũ còn trên đĩa (ẩn, không xoá).
      { source: '/app/luan-giai', destination: '/app/luan-giai-tuvi', permanent: true },
      { source: '/app/la-so', destination: '/app/luan-giai-tuvi', permanent: true },
      { source: '/app/chu-trinh-cuoc-doi', destination: '/app/luan-giai-tuvi', permanent: true },
      { source: '/:locale(en|ja|ko|zh-tw|zh-cn)/app/luan-giai', destination: '/app/luan-giai-tuvi', permanent: true },
      { source: '/:locale(en|ja|ko|zh-tw|zh-cn)/app/la-so', destination: '/app/luan-giai-tuvi', permanent: true },
      { source: '/:locale(en|ja|ko|zh-tw|zh-cn)/app/chu-trinh-cuoc-doi', destination: '/app/luan-giai-tuvi', permanent: true },
      // Hỏi Thầy (chat, LLM) ẨN: /app và /app/tro-chuyen về Luận Giải Tử Vi. 307 (permanent:false) CỐ Ý — bật lại
      // Hỏi Thầy chỉ cần gỡ mấy dòng này, trình duyệt/Google không nhớ redirect tạm. Rewrite /app → app-chat.html giữ nguyên.
      { source: '/app', destination: '/app/luan-giai-tuvi', permanent: false },
      { source: '/app/tro-chuyen', destination: '/app/luan-giai-tuvi', permanent: false },
      { source: '/:locale(en|ja|ko|zh-tw|zh-cn)/app', destination: '/app/luan-giai-tuvi', permanent: false },
      { source: '/:locale(en|ja|ko|zh-tw|zh-cn)/app/tro-chuyen', destination: '/app/luan-giai-tuvi', permanent: false },
      { source: '/app/xem-tuong', destination: '/app/dien-tuong', permanent: false },
      // Gộp cụm kim lâu về MỘT URL. Trang trụ /kim-lau chứa đủ công cụ + công
      // thức + bảng tra + hoá giải; để /tools/kim-lau.html sống song song là tự
      // dựng lại đúng cặp URL triệt nhau vừa phải gỡ ở #358.
      { source: '/tools/kim-lau.html', destination: '/kim-lau', permanent: true },
      // Trang cũ 24-phần (public/luan-giai.html) → bản đang bán thật (13 phần,
      // /app/luan-giai) — quyết định của Henry (2026-09-14, xem plan productize
      // luận giải). `permanent:true` ⇒ Next trả 308 (không phải 301 thô — Next
      // dùng 307/308 để giữ nguyên method của request gốc, xem docs), search
      // engine coi 308 tương đương 301 khi gộp tín hiệu index/backlink.
      // Redirects chạy TRƯỚC filesystem/`/public` (docs Next), nên rule này
      // chặn hẳn `public/luan-giai.html` — file đó xoá luôn trong cùng lượt
      // này, không để lại 4200+ dòng chết không ai đọc được.
      { source: '/luan-giai.html', destination: '/app/luan-giai-tuvi', permanent: true },
      // Retire 3 trang standalone giàu nội dung (xem-tuoi.html, xem-lam-an.html,
      // tu-binh.html) — Henry, 2026-09-19. Cùng khuôn với /luan-giai.html: 308,
      // chặn TRƯỚC filesystem nên an toàn xoá file .html cùng lượt. Redirect cả
      // path .html LẪN path đẹp cũ (rewrite '/xem-tuoi'→'/xem-tuoi.html' đã gỡ ở
      // rewrites() phía trên, không còn ai phục vụ '/xem-tuoi' nếu thiếu dòng này).
      { source: '/xem-tuoi.html',   destination: '/app/xem-tuoi',   permanent: true },
      { source: '/xem-tuoi',        destination: '/app/xem-tuoi',   permanent: true },
      { source: '/xem-lam-an.html', destination: '/app/xem-lam-an', permanent: true },
      { source: '/xem-lam-an',      destination: '/app/xem-lam-an', permanent: true },
      { source: '/tu-binh.html',    destination: '/app/bat-tu',     permanent: true },
      // Trang DNA "Cách hệ thống hoạt động" — dọn về URL sạch để nộp sitemap
      // + llms.txt + JSON-LD (canonical/og:url dùng /phuong-phap, không còn
      // .html). Link cũ trỏ .html vẫn còn ở vài nơi ngoài site (backlink,
      // social) nên giữ redirect 308 thay vì xoá thẳng.
      { source: '/phuong-phap.html', destination: '/phuong-phap',    permanent: true },
      // `/blog.html` (client fetch, 0 link cho AI crawler thấy — xem
      // app/van-dap/route.ts) → hub SSR mới. GSC 28 ngày cả site chỉ 16 nhấp
      // (11 về trang chủ) nên gần như không có equity để mất; `/blog` (rewrite
      // cũ trỏ .html) cũng dọn về cùng đích, khỏi còn hai đường vào một nội
      // dung đã xoá.
      { source: '/blog.html', destination: '/van-dap', permanent: true },
      { source: '/blog',      destination: '/van-dap', permanent: true },
      // `khao-luan.html` (bản client-render CŨ, không lọc publish_status —
      // đã bị SSR route `/api/khao-luan` thay thế từ trước nhưng file tĩnh
      // vẫn còn phục vụ được thẳng ở `/khao-luan.html`) — xoá file, chặn
      // bằng redirect trước filesystem, cùng khuôn các dòng trên.
      { source: '/khao-luan.html', destination: '/van-dap', permanent: true },
      // 5 trang tướng học/phong thủy /tools/*.html trùng chức năng với bản
      // shell /app/* (cùng API, cùng tool_id — đóng vai khách bắt được
      // 2026-09-25: khách tưởng nhầm là hai dịch vụ khác nhau, một bản còn ghi
      // sai "Miễn Phí"). `tool_pricing.page_path` của các tool này đã là NULL
      // từ trước (không dòng nào trỏ về đây) — an toàn chặn trước filesystem.
      { source: '/tools/tuong-mat-ai.html',  destination: '/app/dien-tuong',  permanent: true },
      { source: '/tools/nhan-tuong-ai.html', destination: '/app/nhan-tuong', permanent: true },
      { source: '/tools/thu-tuong-ai.html',  destination: '/app/thu-tuong',  permanent: true },
      { source: '/tools/thanh-tuong-ai.html',destination: '/app/thanh-tuong',permanent: true },
      { source: '/tools/phong-thuy.html',    destination: '/app/phong-thuy', permanent: true },
      // Dọn trang trùng + mồ côi (Henry chốt 2026-09-26, docs/UX-AUDIT-PLAN.md mục 5):
      // mọi /tools/*.html có bản shell /app/* cùng tool_id → 308 về /app/* rồi xoá
      // file (chặn TRƯỚC filesystem như các dòng trên). /tools/*.html CHƯA có bản
      // /app/* (an-sao, cach-cuc, dai-van, han-nam, sao-nam, tu-tru, van-thang,
      // la-ban-phong-thuy, xlook…) giữ nguyên — không phải trùng.
      { source: '/tools/ban-lam-viec.html',         destination: '/app/ban-lam-viec', permanent: true },
      { source: '/tools/bat-trach.html',            destination: '/app/bat-trach', permanent: true },
      { source: '/tools/boi-bai-tay.html',          destination: '/app/boi-bai-tay', permanent: true },
      { source: '/tools/but-tuong-ai.html',         destination: '/app/but-tuong', permanent: true },
      { source: '/tools/chan-dung-tien-kiep.html',  destination: '/app/chan-dung-tien-kiep', permanent: true },
      { source: '/tools/chan-dung-vo-chong.html',   destination: '/app/chan-dung-vo-chong', permanent: true },
      { source: '/tools/chon-ngay-tot.html',        destination: '/app/chon-ngay', permanent: true },
      { source: '/tools/cong-so.html',              destination: '/app/cong-so', permanent: true },
      { source: '/tools/cua-hang-phong-thuy.html',  destination: '/app/cua-hang-phong-thuy', permanent: true },
      { source: '/tools/da-lieu-ai.html',           destination: '/app/da-lieu-ai', permanent: true },
      { source: '/tools/dat-ten-con.html',          destination: '/app/dat-ten', permanent: true },
      { source: '/tools/dat-ten-doanh-nghiep.html', destination: '/app/dat-ten-dn', permanent: true },
      { source: '/tools/day-con.html',              destination: '/app/day-con', permanent: true },
      { source: '/tools/hoang-dao.html',            destination: '/app/hoang-dao', permanent: true },
      { source: '/tools/huong-nghiep-tre.html',     destination: '/app/huong-nghiep-tre', permanent: true },
      { source: '/tools/huong-nha-phong-thuy.html', destination: '/app/bat-trach', permanent: true },
      { source: '/tools/khi-sac-ai.html',           destination: '/app/khi-sac', permanent: true },
      { source: '/tools/kieu-toc-ai.html',          destination: '/app/kieu-toc', permanent: true },
      { source: '/tools/kinh-dich.html',            destination: '/app/kinh-dich', permanent: true },
      { source: '/tools/ky-mon.html',               destination: '/app/ky-mon', permanent: true },
      { source: '/tools/luc-nham.html',             destination: '/app/luc-nham', permanent: true },
      { source: '/tools/mai-hoa.html',              destination: '/app/mai-hoa', permanent: true },
      { source: '/tools/mau-sac-hop-menh.html',     destination: '/app/mau-sac-hop-menh', permanent: true },
      { source: '/tools/nap-am.html',               destination: '/app/nap-am', permanent: true },
      { source: '/tools/ngay-tot.html',             destination: '/app/ngay-tot', permanent: true },
      { source: '/tools/ngu-hanh-ten.html',         destination: '/app/ngu-hanh-ten', permanent: true },
      { source: '/tools/nguoi-khac.html',           destination: '/app/nguoi-khac', permanent: true },
      { source: '/tools/nhan-mach.html',            destination: '/app/nhan-mach', permanent: true },
      { source: '/tools/oracle.html',               destination: '/app/oracle', permanent: true },
      { source: '/tools/personal-color.html',       destination: '/app/personal-color', permanent: true },
      { source: '/tools/so-dep.html',               destination: '/app/so-dep', permanent: true },
      { source: '/tools/tarot.html',                destination: '/app/tarot', permanent: true },
      { source: '/tools/than-so-hoc.html',          destination: '/app/than-so-hoc', permanent: true },
      { source: '/tools/thanh-tuong-pro.html',      destination: '/app/thanh-tuong-pro', permanent: true },
      { source: '/tools/trang-diem-ai.html',        destination: '/app/trang-diem', permanent: true },
      { source: '/tools/trang-phuc-theo-ngay.html', destination: '/app/trang-phuc-theo-ngay', permanent: true },
      { source: '/tools/tuong-hop.html',            destination: '/app/tuong-hop', permanent: true },
      { source: '/tools/xem-tuoi-sinh-con.html',    destination: '/app/sinh-con', permanent: true },
      // Trang mồ côi (0 link vào) + bản cũ của trang đang sống.
      { source: '/index-old.html',       destination: '/',               permanent: true },
      { source: '/index-sample-v2.html', destination: '/',               permanent: true },
      { source: '/chat-v2.html',         destination: '/app/tro-chuyen', permanent: true },
      { source: '/tuvi-chat.html',       destination: '/app/tro-chuyen', permanent: true },
      { source: '/la-so-v2.html',        destination: '/app/luan-giai',  permanent: true },
      { source: '/la-so-v2',             destination: '/app/luan-giai',  permanent: true },
      { source: '/profile.html',         destination: '/app/ho-so',      permanent: true },
      { source: '/profile',              destination: '/app/ho-so',      permanent: true },
      { source: '/upload.html',          destination: '/',               permanent: true },
      { source: '/compare.html',         destination: '/',               permanent: true },
      // Bản tĩnh cũ của 6 hub — path đẹp (/phong-thuy…) đã do /api/tu-vi-hub phục vụ.
      { source: '/phong-thuy.html',      destination: '/phong-thuy',     permanent: true },
      { source: '/xem-tuong.html',       destination: '/xem-tuong',      permanent: true },
      { source: '/chon-ngay.html',       destination: '/chon-ngay',      permanent: true },
      { source: '/lam-dep.html',         destination: '/lam-dep',        permanent: true },
      { source: '/dat-ten.html',         destination: '/dat-ten',        permanent: true },
      { source: '/kien-thuc-tuvi.html',  destination: '/kien-thuc-tuvi', permanent: true },
    ];
  },
};

export default nextConfig;
