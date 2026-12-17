// nav.js — Shared navigation component v21 (W3: hamburger mobile chuyển sang bên trái, khớp app-shell)
(function () {
  var path = window.location.pathname;

  // i18n (docs/i18n/QUY-UOC.md): T(khoá, chữViệt) — chữ do JS này dựng. Trang
  // /<locale>/… được server nhúng từ điển nên có bản dịch NGAY lúc dựng; trang vi
  // không có TVMB_I18N ⇒ trả chữ Việt mặc định, và i18n.js (nạp bất đồng bộ) chỉ lo
  // bộ chọn ngôn ngữ. T ĐỊNH NGHĨA TRƯỚC mọi nhánh return sớm bên dưới.
  var T = function (k, d) { return window.TVMB_I18N ? window.TVMB_I18N.t(k, d) : d; };
  if (!window.TVMB_I18N && !document.querySelector('script[src^="/i18n.js"]')) {
    var i18nS = document.createElement('script');
    i18nS.src = '/i18n.js?v=4';
    i18nS.async = true;
    document.head.appendChild(i18nS);
  }

  // Chế độ bán bản luận giải (app_config 'storefront.reading_mode'): file này tự hỏi /api/storefront và chỉ làm việc khi bật.
  // Nạp ở ĐÂY vì nav.js có mặt trên mọi trang (kể cả `data-icons-only`). Nguồn: lib/config/storefront.ts.
  if (!window.__SF && !document.querySelector('script[src^="/storefront.js"]')) {
    var sfS = document.createElement('script');
    sfS.src = '/storefront.js?v=1';
    document.head.appendChild(sfS);
  }

  // Auto-generated from lucide-static v1.16.0 — 88 icons
  var ICONS = {
    'alert-triangle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg>',
    'anchor': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6v16" /><path d="m19 13 2-1a9 9 0 0 1-18 0l2 1" /><path d="M9 11h6" /><circle cx="12" cy="4" r="2" /></svg>',
    'aperture': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /><path d="m14.31 8 5.74 9.94" /><path d="M9.69 8h11.48" /><path d="m7.38 12 5.74-9.94" /><path d="M9.69 16 3.95 6.06" /><path d="M14.31 16H2.83" /><path d="m16.62 12-5.74 9.94" /></svg>',
    'award': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526" /><circle cx="12" cy="8" r="6" /></svg>',
    'baby': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5" /><path d="M15 12h.01" /><path d="M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1" /><path d="M9 12h.01" /></svg>',
    'bar-chart-3': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v16a2 2 0 0 0 2 2h16" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></svg>',
    'book-open': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7v14" /><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" /></svg>',
    'briefcase': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /><rect width="20" height="14" x="2" y="6" rx="2" /></svg>',
    'building-2': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 12h4" /><path d="M10 8h4" /><path d="M14 21v-3a2 2 0 0 0-4 0v3" /><path d="M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2" /><path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" /></svg>',
    'cake': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8" /><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1" /><path d="M2 21h20" /><path d="M7 8v3" /><path d="M12 8v3" /><path d="M17 8v3" /><path d="M7 4h.01" /><path d="M12 4h.01" /><path d="M17 4h.01" /></svg>',
    'calendar': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /></svg>',
    'calendar-days': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /><path d="M8 14h.01" /><path d="M12 14h.01" /><path d="M16 14h.01" /><path d="M8 18h.01" /><path d="M12 18h.01" /><path d="M16 18h.01" /></svg>',
    'camera': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z" /><circle cx="12" cy="13" r="3" /></svg>',
    'check': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>',
    'check-circle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.801 10A10 10 0 1 1 17 3.335" /><path d="m9 11 3 3L22 4" /></svg>',
    'chevron-down': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6" /></svg>',
    'circle-dot': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="1" /></svg>',
    'clipboard': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="8" height="4" x="8" y="2" rx="1" ry="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /></svg>',
    'clock': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>',
    'compass': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /><path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z" /></svg>',
    'credit-card': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2" /><line x1="2" x2="22" y1="10" y2="10" /></svg>',
    'crown': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z" /><path d="M5 21h14" /></svg>',
    'dollar-sign': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" x2="12" y1="2" y2="22" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>',
    'door-open': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20H2" /><path d="M11 4.562v16.157a1 1 0 0 0 1.242.97L19 20V5.562a2 2 0 0 0-1.515-1.94l-4-1A2 2 0 0 0 11 4.561z" /><path d="M11 4H8a2 2 0 0 0-2 2v14" /><path d="M14 12h.01" /><path d="M22 20h-3" /></svg>',
    'droplet': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z" /></svg>',
    'dumbbell': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z" /><path d="m2.5 21.5 1.4-1.4" /><path d="m20.1 3.9 1.4-1.4" /><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z" /><path d="m9.6 14.4 4.8-4.8" /></svg>',
    'eye': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /><circle cx="12" cy="12" r="3" /></svg>',
    'file-text': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" /><path d="M14 2v5a1 1 0 0 0 1 1h5" /><path d="M10 9H8" /><path d="M16 13H8" /><path d="M16 17H8" /></svg>',
    'flame': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4" /></svg>',
    'flower': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3" /><path d="M12 16.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 1 1 4.5 4.5 4.5 4.5 0 1 1-4.5 4.5" /><path d="M12 7.5V9" /><path d="M7.5 12H9" /><path d="M16.5 12H15" /><path d="M12 16.5V15" /><path d="m8 8 1.88 1.88" /><path d="M14.12 9.88 16 8" /><path d="m8 16 1.88-1.88" /><path d="M14.12 14.12 16 16" /></svg>',
    'gem': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 3 8 9l4 13 4-13-2.5-6" /><path d="M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3z" /><path d="M2 9h20" /></svg>',
    'gift': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13" /><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" /></svg>',
    'folder': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" /></svg>',
    'glasses': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="15" r="4" /><circle cx="18" cy="15" r="4" /><path d="M14 15a2 2 0 0 0-2-2 2 2 0 0 0-2 2" /><path d="M2.5 13 5 7c.7-1.3 1.4-2 3-2" /><path d="M21.5 13 19 7c-.7-1.3-1.5-2-3-2" /></svg>',
    'globe': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" /><path d="M2 12h20" /></svg>',
    'hand': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2" /><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2" /><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8" /><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" /></svg>',
    'handshake': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m11 17 2 2a1 1 0 1 0 3-3" /><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" /><path d="m21 3 1 11h-2" /><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" /><path d="M3 4h8" /></svg>',
    'hash': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="20" y1="9" y2="9" /><line x1="4" x2="20" y1="15" y2="15" /><line x1="10" x2="8" y1="3" y2="21" /><line x1="16" x2="14" y1="3" y2="21" /></svg>',
    'heart': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5" /></svg>',
    'heart-handshake': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19.414 14.414C21 12.828 22 11.5 22 9.5a5.5 5.5 0 0 0-9.591-3.676.6.6 0 0 1-.818.001A5.5 5.5 0 0 0 2 9.5c0 2.3 1.5 4 3 5.5l5.535 5.362a2 2 0 0 0 2.879.052 2.12 2.12 0 0 0-.004-3 2.124 2.124 0 1 0 3-3 2.124 2.124 0 0 0 3.004 0 2 2 0 0 0 0-2.828l-1.881-1.882a2.41 2.41 0 0 0-3.409 0l-1.71 1.71a2 2 0 0 1-2.828 0 2 2 0 0 1 0-2.828l2.823-2.762" /></svg>',
    'home': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" /><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>',
    'hourglass': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 22h14" /><path d="M5 2h14" /><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" /><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" /></svg>',
    'image': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.8" /><path d="m21 15-5-5-9 9" /></svg>',
    'info': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" /></svg>',
    'lamp': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12v6" /><path d="M4.077 10.615A1 1 0 0 0 5 12h14a1 1 0 0 0 .923-1.385l-3.077-7.384A2 2 0 0 0 15 2H9a2 2 0 0 0-1.846 1.23Z" /><path d="M8 20a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z" /></svg>',
    'landmark': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" x2="21" y1="22" y2="22" /><line x1="6" x2="6" y1="18" y2="11" /><line x1="10" x2="10" y1="18" y2="11" /><line x1="14" x2="14" y1="18" y2="11" /><line x1="18" x2="18" y1="18" y2="11" /><polygon points="12 2 20 7 4 7" /></svg>',
    'layout-grid': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" /></svg>',
    'leaf': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" /><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" /></svg>',
    'lightbulb': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" /><path d="M9 18h6" /><path d="M10 22h4" /></svg>',
    'link': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>',
    'lock': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>',
    'mail': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" /><rect x="2" y="4" width="20" height="16" rx="2" /></svg>',
    'menu': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16" /><path d="M4 12h16" /><path d="M4 19h16" /></svg>',
    'message-circle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719" /></svg>',
    'mic': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19v3" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><rect x="9" y="2" width="6" height="13" rx="3" /></svg>',
    'monitor': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="3" rx="2" /><line x1="8" x2="16" y1="21" y2="21" /><line x1="12" x2="12" y1="17" y2="21" /></svg>',
    'moon': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" /></svg>',
    'music': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>',
    'package': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" /><path d="M12 22V12" /><polyline points="3.29 7 12 12 20.71 7" /><path d="m7.5 4.27 9 5.15" /></svg>',
    'palette': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" /><circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /><circle cx="17.5" cy="10.5" r=".5" fill="currentColor" /><circle cx="6.5" cy="12.5" r=".5" fill="currentColor" /><circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /></svg>',
    'pen-line': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 21h8" /><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /></svg>',
    'pin': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5" /><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" /></svg>',
    'qr-code': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="5" height="5" x="3" y="3" rx="1" /><rect width="5" height="5" x="16" y="3" rx="1" /><rect width="5" height="5" x="3" y="16" rx="1" /><path d="M21 16h-3a2 2 0 0 0-2 2v3" /><path d="M21 21v.01" /><path d="M12 7v3a2 2 0 0 1-2 2H7" /><path d="M3 12h.01" /><path d="M12 3h.01" /><path d="M12 16v.01" /><path d="M16 12h1" /><path d="M21 12v.01" /><path d="M12 21v-1" /></svg>',
    'rainbow': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 17a10 10 0 0 0-20 0" /><path d="M6 17a6 6 0 0 1 12 0" /><path d="M10 17a2 2 0 0 1 4 0" /></svg>',
    'rotate-cw': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /></svg>',
    'scale': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1" /><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1" /><path d="M7 21h10" /><path d="M12 3v18" /><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" /></svg>',
    'scissors': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3" /><path d="M8.12 8.12 12 12" /><path d="M20 4 8.12 15.88" /><circle cx="6" cy="18" r="3" /><path d="M14.8 14.8 20 20" /></svg>',
    'scroll-text': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 12h-5" /><path d="M15 8h-5" /><path d="M19 17V5a2 2 0 0 0-2-2H4" /><path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3" /></svg>',
    'search': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21 21-4.34-4.34" /><circle cx="11" cy="11" r="8" /></svg>',
    'settings': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" /><circle cx="12" cy="12" r="3" /></svg>',
    'share-2': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.59" x2="15.42" y1="13.51" y2="17.49" /><line x1="15.41" x2="8.59" y1="6.51" y2="10.49" /></svg>',
    'shield-check': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></svg>',
    'shirt': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z" /></svg>',
    'smile': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /><path d="M8 14s1.5 2 4 2 4-2 4-2" /><line x1="9" x2="9.01" y1="9" y2="9" /><line x1="15" x2="15.01" y1="9" y2="9" /></svg>',
    'spade': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 18v4" /><path d="M2 14.499a5.5 5.5 0 0 0 9.591 3.675.6.6 0 0 1 .818.001A5.5 5.5 0 0 0 22 14.5c0-2.29-1.5-4-3-5.5l-5.492-5.312a2 2 0 0 0-3-.02L5 8.999c-1.5 1.5-3 3.2-3 5.5" /></svg>',
    'sparkles': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z" /><path d="M20 2v4" /><path d="M22 4h-4" /><circle cx="4" cy="20" r="2" /></svg>',
    'star': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" /></svg>',
    'store': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5" /><path d="M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244" /><path d="M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05" /></svg>',
    'sun': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" /></svg>',
    'sunrise': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v8" /><path d="m4.93 10.93 1.41 1.41" /><path d="M2 18h2" /><path d="M20 18h2" /><path d="m19.07 10.93-1.41 1.41" /><path d="M22 22H2" /><path d="m8 6 4-4 4 4" /><path d="M16 18a4 4 0 0 0-8 0" /></svg>',
    'temple': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 8 5H4z" /><path d="M3 8h18" /><path d="M6 8v9M18 8v9" /><path d="M10 17v-5h4v5" /><path d="M3 21h18" /></svg>',
    'tornado': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4H3" /><path d="M18 8H6" /><path d="M19 12H9" /><path d="M16 16h-6" /><path d="M11 20H9" /></svg>',
    'trending-up': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 7h6v6" /><path d="m22 7-8.5 8.5-5-5L2 17" /></svg>',
    'trophy': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978" /><path d="M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978" /><path d="M18 9h1.5a1 1 0 0 0 0-5H18" /><path d="M4 22h16" /><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z" /><path d="M6 9H4.5a1 1 0 0 1 0-5H6" /></svg>',
    'user': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>',
    'users': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>',
    'wallet-cards': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2" /><path d="M3 11h3c.8 0 1.6.3 2.1.9l1.1.9c1.6 1.6 4.1 1.6 5.7 0l1.1-.9c.5-.5 1.3-.9 2.1-.9H21" /></svg>',
    'wallet': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" /><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" /></svg>',
    'waves': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12q2.5 2 5 0t5 0 5 0 5 0" /><path d="M2 19q2.5 2 5 0t5 0 5 0 5 0" /><path d="M2 5q2.5 2 5 0t5 0 5 0 5 0" /></svg>',
    'x': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>',
    'x-circle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /><path d="m15 9-6 6" /><path d="m9 9 6 6" /></svg>',
    'zap': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" /></svg>',
    'volume-2': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z" /><path d="M16 9a5 5 0 0 1 0 6" /><path d="M19.364 18.364a9 9 0 0 0 0-12.728" /></svg>',
    'inbox': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></svg>',
    'pencil': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /><path d="m15 5 4 4" /></svg>',
    'save': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" /><path d="M7 3v4a1 1 0 0 0 1 1h7" /></svg>',
    'film': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M7 3v18" /><path d="M3 7.5h4" /><path d="M3 12h18" /><path d="M3 16.5h4" /><path d="M17 3v18" /><path d="M17 7.5h4" /><path d="M17 16.5h4" /></svg>',
    'siren': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18v-6a5 5 0 1 1 10 0v6" /><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z" /><path d="M21 12h1" /><path d="M18.5 4.5 18 5" /><path d="M2 12h1" /><path d="M12 2v1" /><path d="m4.929 4.929.707.707" /><path d="M12 12v6" /></svg>',
    'trash-2': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 11v6" /><path d="M14 11v6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M3 6h18" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>',
    'stethoscope': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 2v2" /><path d="M5 2v2" /><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1" /><path d="M8 15a6 6 0 0 0 12 0v-3" /><circle cx="20" cy="10" r="2" /></svg>',
    'bot': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8V4H8" /><rect width="16" height="12" x="4" y="8" rx="2" /><path d="M2 14h2" /><path d="M20 14h2" /><path d="M15 13v2" /><path d="M9 13v2" /></svg>',
    'flask-conical': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2" /><path d="M6.453 15h11.094" /><path d="M8.5 2h7" /></svg>',
  };

  function mountIcons(root) {
    var scope = root || document;
    // Pass 1: explicit data-icon="key"
    var nodes = scope.querySelectorAll('[data-icon]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.firstElementChild && el.firstElementChild.tagName.toLowerCase() === 'svg') continue;
      var key = el.getAttribute('data-icon');
      if (ICONS[key]) el.innerHTML = ICONS[key];
    }
    // Pass 2: data-icon-emoji="🔮" (legacy emoji-based)
    var enodes = scope.querySelectorAll('[data-icon-emoji]');
    for (var j = 0; j < enodes.length; j++) {
      var eel = enodes[j];
      if (eel.firstElementChild && eel.firstElementChild.tagName.toLowerCase() === 'svg') continue;
      var emoji = eel.getAttribute('data-icon-emoji');
      var ekey = EMOJI_TO_ICON[emoji];
      if (ekey && ICONS[ekey]) eel.innerHTML = ICONS[ekey];
      else eel.textContent = emoji;
    }
  }
  window.ICONS = ICONS;
  window.mountIcons = mountIcons;

  // Map common emoji → Lucide key for runtime translation of legacy data
  var EMOJI_TO_ICON = {
    '🔮':'sparkles','✨':'sparkles','🔯':'sparkles','💑':'heart-handshake','🤝':'handshake',
    '📊':'bar-chart-3','📈':'trending-up','📉':'trending-up','☀':'sun','☀️':'sun','⚡':'zap','📡':'zap',
    '⚗':'gem','💎':'gem','🗓':'calendar-days','📅':'calendar','📌':'pin','🔄':'rotate-cw','🌀':'tornado',
    '😊':'smile','🙂':'smile','😀':'smile','👁':'eye','👁️':'eye','✋':'hand','🎤':'mic','🎙':'mic','🌅':'sunrise',
    '🧭':'compass','🧿':'compass','🖥':'monitor','🖥️':'monitor','💻':'monitor','🏪':'store','🏠':'home','🏢':'building-2',
    '🎨':'palette','💄':'palette','🖌':'palette','🖌️':'palette','💋':'palette',
    '👗':'shirt','👔':'shirt','👚':'shirt','🧥':'shirt','🧴':'droplet','💧':'droplet',
    // Ký hiệu chiêm tinh/thiên văn dùng làm `tool_pricing.icon` — không phải emoji
    // nên không có trong bảng nào ở trên, mà thiếu thì trang Công Cụ + bảng chi phí
    // đổ ra đúng glyph thô (chính là thứ đang muốn dẹp).
    '☉':'sun','⧇':'layout-grid','⚸':'circle-dot','🖼':'image','🖼️':'image','🏯':'temple','⚖':'scale','⚖️':'scale',
    '👶':'baby','🍼':'baby','❤':'heart','❤️':'heart','💖':'heart','💕':'heart','💚':'heart','💛':'heart','💙':'heart','💜':'heart','🖤':'heart','🤍':'heart','🤎':'heart',
    '📜':'scroll-text','📖':'book-open','📚':'book-open','🔢':'hash','#️⃣':'hash','☯':'aperture','☯️':'aperture',
    '🃏':'wallet-cards','🂠':'spade','✍':'pen-line','✍️':'pen-line','📝':'file-text','📄':'file-text','📃':'file-text',
    '💇':'scissors','✂':'scissors','✂️':'scissors',
    '⚙':'settings','⚙️':'settings','🔍':'search','🔎':'search','🔗':'link','📋':'clipboard','📎':'clipboard',
    '🎂':'cake','💼':'briefcase','💰':'dollar-sign','💵':'dollar-sign','💸':'dollar-sign','💳':'wallet',
    '⚠':'alert-triangle','⚠️':'alert-triangle','❌':'x-circle','✕':'x','❎':'x-circle',
    '✓':'check','✔':'check','✔️':'check','✅':'check-circle',
    '💡':'lightbulb','💬':'message-circle','💭':'message-circle','🗯':'message-circle','🔒':'lock','🔓':'lock','🔐':'lock',
    '🌟':'star','⭐':'star','🌸':'flower','🌺':'flower','🌹':'flower','🌷':'flower','🌻':'flower','🌼':'flower',
    '🌿':'leaf','🍀':'leaf','🌱':'leaf','🌲':'leaf','🌳':'leaf','🍃':'leaf',
    '🔥':'flame','📷':'camera','📸':'camera','🎥':'camera',
    '🚪':'door-open','🌊':'waves','📦':'package','🛍':'package','🛍️':'package','📤':'package','📥':'package','🛏':'package','🛏️':'package','🛋':'package','🛋️':'package',
    '🏮':'lamp','🏆':'trophy','🥇':'trophy','🏅':'award','🎖':'award','🎖️':'award',
    '👑':'crown','🌙':'moon','🌐':'globe','✉':'mail','✉️':'mail','👓':'glasses','💪':'dumbbell','🌈':'rainbow','⚓':'anchor',
    '🎵':'music','🎶':'music','🎼':'music',
    '➡':'chevron-down','➡️':'chevron-down','⬆':'chevron-down','⬇':'chevron-down','⬅':'chevron-down','↗':'chevron-down','↘':'chevron-down','↙':'chevron-down','↖':'chevron-down',
    '🏦':'landmark','🏛':'landmark','🏛️':'landmark','🎁':'gift','🎀':'gift','🎉':'gift','🎊':'gift',
    // Bổ sung cho đợt quét admin. 🧧 (lì xì) không có icon Lucide tương đương
    // nên dùng chung 'gift' — cùng nghĩa quà tặng.
    '🔊':'volume-2','🔉':'volume-2','🔈':'volume-2','📭':'inbox','📬':'inbox','📪':'inbox',
    '✏️':'pencil','✏':'pencil','💾':'save','🎬':'film','🚨':'siren','▶':'film','▶️':'film','📹':'film','📼':'film',
    '🗑':'trash-2','🗑️':'trash-2','🩺':'stethoscope','🤖':'bot','🧪':'flask-conical','🧧':'gift',
    '⏳':'hourglass','⌛':'hourglass','⏰':'hourglass','⏱':'hourglass',
    '👥':'users','👪':'users','👨‍👩‍👧':'users','ℹ':'info','ℹ️':'info','💠':'info',
    '👤':'user','👦':'user','👧':'user','⚧':'user','⚧️':'user','👕':'shirt','🎽':'shirt','🪄':'sparkles',
    '🚫':'x-circle','📁':'folder','🗂':'folder','📂':'folder','📍':'pin','📺':'monitor',
    '📱':'monitor','🖱':'monitor','📒':'book-open','🚿':'droplet',
    // CỐ Ý KHÔNG map 🔴 🟡 🔵 (và các chấm màu khác): ở đó MÀU chính là thông
    // điệp (đèn báo tốt/vừa/xấu). Đổi sang icon đơn sắc ăn currentColor là xoá
    // đúng phần mang nghĩa, đổi xong trông gọn hơn mà đọc không ra gì nữa.
    // Còn sót lại sau đợt chuyển sang Lucide — quét `data-icon-emoji` toàn repo ra
    // 23 glyph chưa có trong bảng, tức mountIcons rơi về nhánh `textContent = emoji`
    // và người dùng vẫn thấy emoji thô trên 15 trang. Bổ sung nốt cho khớp ngữ cảnh
    // dùng thật của từng chỗ (đã đọc câu chữ đứng cạnh, không gán bừa theo hình).
    '📐':'bar-chart-3','💞':'heart-handshake','📆':'calendar-days','🛡':'shield-check','🛡️':'shield-check',
    '⚔':'zap','⚔️':'zap','🔲':'layout-grid','📗':'book-open','📕':'book-open','📘':'book-open',
    '🪑':'briefcase','🎯':'circle-dot','🔧':'settings','🛠':'settings','🛠️':'settings','🛒':'store',
    '🔬':'search','🪴':'leaf','✗':'x','✘':'x','🪮':'scissors','🗺':'compass','🗺️':'compass',
    '💍':'gem','🪞':'aperture','🎭':'palette',
    // Bổ sung cho bộ icon hình dạng khuôn mặt/gọng kính (tools/kieu-toc-ai.html,
    // trang-diem-ai.html…) — dùng qua data-icon-emoji nên THIẾU mục nào là
    // mountIcons() rơi thẳng về textContent=emoji (không có fallback sparkles
    // như iconHtml()), tức lọt nguyên emoji thô ra màn hình.
    '⭕':'circle-dot','⬜':'layout-grid','🫀':'heart','📏':'scroll-text','🥚':'aperture',
    '🫧':'aperture','🕶':'glasses','🕶️':'glasses','😺':'eye','✈':'glasses','✈️':'glasses',
    '🌍':'globe','🌎':'globe','👖':'shirt','👜':'package',
    '🍂':'leaf','🍁':'leaf','🌑':'moon','💆':'smile','⌚':'gem','🍵':'leaf',
    '🔑':'lock','🧹':'trash-2',
  };

  // 🔴 Bảng ICONS chỉ có `viewBox`, KHÔNG có `width`/`height` — cỡ hoàn toàn
  // trông vào CSS `.ic>svg{width:1em;height:1em}`, mà đó là bộ chọn con TRỰC
  // TIẾP. Ai chèn SVG trần (không bọc `.ic`/`.ic-inline`) là mất luôn sợi dây
  // đó, và SVG không cỡ thì trình duyệt cho nở HẾT bề ngang khối chứa. Hỏng im
  // lặng và hỏng CỠ KHỔNG LỒ — đã ra tới prod một lần: khối "Nguồn" dưới bản
  // luận hiện một quyển sách to bằng nửa màn hình điện thoại.
  // Gắn cỡ nội tại 1em cho MỌI đường trả về: CSS của `.ic` (và của khối chứa,
  // vd `.cv-popup-icon svg{...}`) vẫn thắng thuộc tính, nên chỗ đang đúng không
  // đổi gì; chỗ chèn trần thì từ nở-full thành 1em. Sửa ở đây thay vì đi bọc
  // từng chỗ gọi vì chỗ gọi còn sinh thêm, mà cái bẫy thì không tự mất đi.
  function sized(svg) {
    // ⚠️ KHÔNG dùng indexOf('width=') để dò: MỌI icon Lucide đều mang
    // `stroke-width="2"`, chuỗi đó CHỨA 'width=' nên guard sẽ khớp nhầm và bỏ
    // qua toàn bộ — bản vá đầu tiên dính đúng lỗi này, bài kiểm bắt được.
    // Phải soi thuộc tính width THẬT trên chính thẻ <svg>.
    return /<svg[^>]*\swidth\s*=/i.test(String(svg))
      ? svg
      : String(svg).replace(/^<svg\s/i, '<svg width="1em" height="1em" ');
  }

  function iconHtml(raw, fallback) {
    if (!raw) return sized(fallback || ICONS['sparkles'] || '');
    if (ICONS[raw]) return sized(ICONS[raw]);
    var key = EMOJI_TO_ICON[raw];
    if (key && ICONS[key]) return sized(ICONS[key]);
    if (String(raw).charAt(0) === '<') return sized(raw); // đã là SVG dựng sẵn
    // Glyph lạ (icon mới thêm dưới DB mà bảng trên chưa biết) → trả về ICON dự
    // phòng chứ KHÔNG trả glyph thô: `tool_pricing.icon` do admin gõ tay nên
    // luôn có thể xuất hiện ký tự mới, và mỗi lần như vậy trước đây là một con
    // emoji lọt thẳng ra giao diện.
    return sized(fallback || ICONS['sparkles'] || '');
  }
  window.EMOJI_TO_ICON = EMOJI_TO_ICON;
  window.iconHtml = iconHtml;




  var CHEV = ICONS['chevron-down'];

  function isActive(href) {
    if (href === '/') return path === '/' || path === '/index.html';
    return path === href || path.startsWith(href.replace('.html', ''));
  }
  function navLink(href, label) {
    return '<a class="nav-link' + (isActive(href) ? ' active' : '') + '" href="' + href + '">' + label + '</a>';
  }
  function ddItem(href, iconKey, label) {
    var icon = ICONS[iconKey] || '';
    return '<a class="nav-dd-item' + (path === href ? ' active' : '') + '" href="' + href + '"><span class="nav-ic">' + icon + '</span> ' + label + '</a>';
  }
  function ddSection(label) {
    return '<div class="nav-dd-section">' + label + '</div>';
  }

  // Active state detection
  var TUONG_PATHS  = ['/app/dien-tuong','/app/nhan-tuong','/app/thu-tuong','/app/thanh-tuong','/tools/thanh-tuong-pro.html','/tools/khi-sac-ai.html'];
  var LAM_DEP_PATHS = ['/tools/kieu-toc-ai.html','/tools/mau-sac-hop-menh.html'];
  var PHONG_PATHS  = ['/app/phong-thuy','/tools/ban-lam-viec.html','/tools/cua-hang-phong-thuy.html','/tools/bat-trach.html','/kim-lau'];
  var NGAY_PATHS   = ['/ngay-tot','/tools/hoang-dao.html','/tools/ngay-tot.html','/tools/luc-nham.html','/tools/han-nam.html','/tools/chon-ngay-tot.html'];
  var TENCHU_PATHS  = ['/tools/dat-ten-con.html','/tools/dat-ten-doanh-nghiep.html'];
  var BAIVIET_PATHS = ['/van-dap','/nghien-cuu','/tac-gia','/phuong-phap'];
  var KP_PATHS = ['/cong-cu','/menh-kho','/ngay-tot','/thu-vien','/nghiem-chung','/xac-dinh-gio-sinh'].concat(TUONG_PATHS, PHONG_PATHS, NGAY_PATHS, TENCHU_PATHS, LAM_DEP_PATHS);

  function anyActive(arr) { return arr.some(function(p){ return path === p || path.startsWith(p + '/') || path.startsWith(p); }); }

  var css = [
    // Khung icon dùng chung — bơm MỘT lần ở đây thay vì lặp
    // style="display:inline-flex;width:1em;height:1em;…" ở từng chỗ dùng (mẫu
    // di sản `ic-inline` đang lặp chuỗi đó hàng trăm lần). Kích thước theo 1em
    // nên icon tự khớp cỡ chữ xung quanh; màu theo currentColor nên tự đúng ở
    // cả light lẫn dark. Markup mới chỉ cần:
    //     <span class="ic" data-icon="wallet"></span>
    '.ic,.ic-inline{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;vertical-align:-.125em}',
    '.ic>svg,.ic-inline>svg{width:1em;height:1em;display:block}',
    '.topnav{position:sticky;top:0;z-index:200;background:rgba(251,250,246,.92);backdrop-filter:saturate(180%) blur(8px);border-bottom:1px solid #e8e3d8;display:flex;align-items:center;height:60px;padding:0 40px;gap:28px}',
    '.nav-logo{display:flex;align-items:center;gap:10px;text-decoration:none;flex-shrink:0}',
    '.nav-logo img{width:38px;height:38px;object-fit:contain;border-radius:5px;flex-shrink:0}',
    // `.nav-brand-text` cần `min-width:0` để ellipsis bên dưới có tác dụng —
    // flex item mặc định `min-width:auto`, không co được dưới độ rộng nội
    // dung tự nhiên (bẫy flexbox kinh điển).
    '.nav-brand-text{min-width:0;overflow:hidden}',
    '.nav-logo .name{font-size:16px;font-weight:700;color:#FF4000;font-family:\'Noto Serif\',Georgia,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.nav-logo .url{font-size:9px;color:#767676;letter-spacing:.06em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.nav-links{display:flex;align-items:center;gap:2px;flex:1;overflow:visible}',
    '.nav-link{color:#0F2A3D;opacity:.75;font-size:13px;text-decoration:none;padding:6px 10px;border-radius:6px;transition:all .15s;white-space:nowrap;cursor:pointer;display:inline-flex;align-items:center;gap:4px}',
    '.nav-link:hover{opacity:1;background:rgba(15,42,61,.06)}',
    '.nav-link.active{color:#9A7B3A;opacity:1}',
    '.nav-cta-ld{background:#C8A96A;color:#0F2A3D!important;font-weight:700;padding:7px 15px;margin-right:6px}',
    '.nav-cta-ld:hover{background:#D9C08F;color:#0F2A3D!important}',
    '.nav-link svg{width:11px;height:11px;opacity:.7;flex-shrink:0}',
    '.nav-hamburger{display:none;background:none;border:none;color:#0F2A3D;cursor:pointer;padding:8px;z-index:400;position:relative}',
    '.nav-hamburger svg{width:22px;height:22px;display:block}',
    '.nav-dd{position:relative;display:flex;align-items:center}',
    '.nav-dd-menu{display:none;position:absolute;top:100%;left:0;background:#fff;border:1px solid #ccc;border-top:3px solid #C8A96A;min-width:220px;box-shadow:0 8px 24px rgba(0,0,0,.12);z-index:500;max-height:80vh;overflow-y:auto}',
    '.nav-dd:hover .nav-dd-menu{display:block}',
    '.nav-dd-item{display:flex;align-items:center;gap:10px;padding:10px 16px;font-size:13px;color:#1a1a1a;text-decoration:none;border-bottom:1px solid #f0f0f0;transition:background .12s}',
    '.nav-dd-item:last-child{border-bottom:none}',
    '.nav-dd-item:hover{background:#F5F4F0;color:#0F2A3D}',
    '.nav-dd-item.active{color:#9A7B3A;font-weight:600}',
    '.nav-dd-item .nav-ic{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;flex-shrink:0;color:#9A7B3A}',
    '.nav-dd-item .nav-ic svg{width:16px;height:16px;display:block}',
    '.nav-dd-section{padding:8px 16px 4px;font-size:9px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#9A7B3A;background:#fdfaf5;border-bottom:1px solid #efe8d8;margin-top:2px}',
    '.nav-dd-section:first-child{margin-top:0}',
    '.nav-lang{display:flex;align-items:center;margin-left:4px}.nav-lang[hidden]{display:none}',
    '@media(max-width:900px){.topnav{padding:0 16px;gap:0}.nav-links{gap:0}}',
    '@media(max-width:700px){',
    '.nav-links{display:none;position:absolute;top:60px;left:0;right:0;background:#FBFAF6;flex-direction:column;padding:8px 0 16px;gap:0;border-bottom:1px solid #e8e3d8;z-index:199;overflow-y:auto;max-height:calc(100vh - 60px)}',
    '.nav-links.open{display:flex}',
    '.nav-link{padding:10px 24px;border-radius:0;width:100%;display:block}',
    // Hàng 100% rộng + lề riêng của desktop (`.nav-cta-ld` margin-right 6px, `.nav-lang` margin-left 4px) tràn khung
    // flex-column ⇒ menu mở ra có thanh cuộn ngang ở 500px (QC 16/12). Bỏ lề + chặn tràn ngang.
    '.nav-links{overflow-x:hidden}.nav-cta-ld{margin-right:0}.nav-lang{margin-left:0}',
    '.nav-hamburger{display:block}',
    '.nav-lang{padding:4px 16px}',
    // `#nav-auth-area` là `position:fixed` (xem comment ở JS bên dưới) nên
    // flexbox của `.topnav` KHÔNG biết dành chỗ cho nó — logo dài (brand +
    // slogan) tự do tràn ra tới sát/đè lên hamburger rồi đè lên nút "Đăng
    // nhập"/badge Lượng. Ép logo co lại + ellipsis, chừa đủ chỗ CỐ ĐỊNH cho
    // hamburger (38px) + auth area (rộng nhất khi đã đăng nhập: badge Lượng
    // + avatar, ước lượng RỘNG để không tái phạm khi nội dung auth đổi).
    '.nav-logo{flex-shrink:1;min-width:0;max-width:calc(100vw - 220px)}',
    '.nav-dd{width:100%;display:block}',
    '.nav-dd:hover .nav-dd-menu{display:none}',
    '.nav-dd-menu{position:static;border:none;box-shadow:none;background:rgba(15,42,61,.04);width:100%;max-height:60vh;overflow-y:auto}',
    '.nav-dd-menu.open{display:block !important}',
    '.nav-dd-item{color:#0F2A3D;padding:9px 36px;border-bottom:1px solid rgba(15,42,61,.05)}',
    '.nav-dd-item:hover{background:rgba(15,42,61,.05);color:#0F2A3D}',
    '.nav-dd-item.active{color:#9A7B3A}',
    '.nav-dd-item .nav-ic{color:#9A7B3A}',
    '.nav-dd-section{background:rgba(200,169,106,.15);color:#9A7B3A;padding:7px 24px 4px}',
    '}'
  ].join('');

  // ── Footer — CSS định nghĩa Ở ĐÂY (không phải cạnh injectFooter() bên dưới)
  // để cả nhánh `data-icons-only`/`data-footer-only` (return SỚM, trước khi
  // chạm tới code full-mode) LẪN full-mode đều dùng chung được. Đặt cạnh
  // `injectFooter()` (như bản đầu) là bug thật đã cắn: `data-footer-only` gọi
  // injectFooter() nhưng `#footer-css` chưa từng được inject vì code đó nằm
  // SAU return của chính nhánh này trong thứ tự file — trang chủ Sprint 4
  // (index-sample-v2.html) hiện icon email khổng lồ không màu, chữ
  // "undefined" lộ ra vì FT_SIGN_ICON cũng ăn theo lỗi thứ tự tương tự.
  var footerCss = [
    '.site-footer{background:#2B1B10;color:rgba(255,255,255,0.5);padding:44px 40px 22px;margin-top:auto}',
    '.ft-body{max-width:1100px;margin:0 auto}',
    '.ft-top{display:grid;grid-template-columns:1.5fr auto 1fr 1fr 1fr;gap:0}',
    '.ft-top .ft-brand{padding-right:32px}',
    '.ft-top .ft-col{padding-left:32px}',
    '.ft-divider{width:1px;align-self:stretch;background:rgba(255,255,255,.08)}',
    '.ft-brand-row{display:flex;align-items:center;gap:10px;margin-bottom:12px}',
    '.ft-brand-row img{width:36px;height:36px;object-fit:contain;border-radius:5px;opacity:0.9}',
    '.ft-brand-name{font-size:14px;font-weight:700;color:rgba(255,255,255,0.85);font-family:\'Noto Serif\',Georgia,serif;line-height:1.2}',
    '.ft-brand-zh{font-size:11px;color:#C8A96A}',
    '.ft-tagline{font-size:12px;color:rgba(255,255,255,0.5);line-height:1.7;max-width:240px}',
    '.ft-legal{margin-top:14px;padding-top:14px;border-top:1px solid rgba(255,255,255,.06);display:flex;flex-direction:column;gap:8px}',
    '.ft-legal-row{display:flex;align-items:flex-start;gap:9px;font-size:11px;color:rgba(255,255,255,.5);line-height:1.5}',
    '.ft-legal-row strong{color:rgba(255,255,255,.6);font-weight:600;font-size:11.5px}',
    '.ft-legal-row .dim{color:rgba(255,255,255,.5)}',
    '.ft-legal-ic{flex-shrink:0;width:14px;height:14px;margin-top:1px;color:#9A7B3A}',
    '.ft-legal-ic svg{width:100%;height:100%}',
    '.ft-social{display:flex;gap:8px;margin-top:16px}',
    '.ft-soc{width:28px;height:28px;border-radius:50%;border:1px solid rgba(200,169,106,.35);color:#C8A96A;display:flex;align-items:center;justify-content:center;text-decoration:none!important;transition:border-color .15s,background .15s}',
    '.ft-soc:hover{background:rgba(200,169,106,.1);border-color:#C8A96A}',
    '.ft-soc svg{width:13px;height:13px}',
    '.ft-col-title{font-size:10px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#C8A96A;margin-bottom:16px}',
    '.ft-col-title i{display:block;width:22px;height:2px;background:#9A7B3A;margin-top:8px;border-radius:2px;font-style:normal}',
    '.ft-item{display:flex;align-items:center;gap:11px;font-size:13px;color:rgba(255,255,255,.55)!important;text-decoration:none!important;margin-bottom:15px}',
    '.ft-item:last-child{margin-bottom:0}',
    '.ft-item:hover{color:rgba(255,255,255,.9)!important}',
    '.ft-item-ic{flex-shrink:0;width:15px;height:15px;color:#9A7B3A}',
    '.ft-item-ic svg{width:100%;height:100%}',
    '.ft-bottom{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-top:32px;padding-top:20px;border-top:1px solid rgba(255,255,255,.08);font-size:11px;color:rgba(255,255,255,.5)}',
    '.ft-bottom-left{display:flex;align-items:center;gap:9px;flex-wrap:wrap}',
    '.ft-bottom-left a{color:rgba(255,255,255,.5)!important;text-decoration:none!important;font-size:11px;display:inline-block;padding:7px 2px}',
    '.ft-bottom-left a:hover{color:rgba(255,255,255,.7)!important}',
    '.ft-sep{color:rgba(255,255,255,.5)}',
    '.ft-sign{display:flex;align-items:center;gap:10px;color:#C8A96A;opacity:.9}',
    '.ft-sign span{font-family:\'Noto Serif\',Georgia,serif;font-style:italic;font-size:12.5px;letter-spacing:.02em}',
    '.ft-disclaimer{font-size:9.5px;color:rgba(255,255,255,0.5);line-height:1.6;margin-top:12px;text-align:center}',
    '.ft-disclaimer a{color:inherit;text-decoration:underline}',
    '@media(max-width:900px){.ft-top{grid-template-columns:1fr 1fr}.ft-top .ft-brand{grid-column:1/-1;padding-right:0}.ft-divider{display:none}.ft-top .ft-col{padding-left:0}}',
    '@media(max-width:600px){.site-footer{padding:36px 20px 18px}.ft-top{grid-template-columns:1fr 1fr;gap:20px 16px}.ft-top .ft-brand{grid-column:1/-1}.ft-bottom{flex-direction:column;align-items:flex-start}}'
  ].join('');

  function ensureFooterCss() {
    if (!document.getElementById('footer-css')) {
      var fs=document.createElement('style'); fs.id='footer-css'; fs.textContent=footerCss; document.head.appendChild(fs);
    }
  }

  // ── TÁI CẤU TRÚC TỐC ĐỘ (2026-09-24), phần 1: hai win AN TOÀN TUYỆT ĐỐI ──
  // Đặt Ở ĐÂY (trước nhánh icons-only bên dưới) để chạy trên CẢ 91/96 trang
  // nạp nav.js, không phụ thuộc icons-only hay full mode. Cả hai đều là
  // progressive enhancement THUẦN — trình duyệt không hỗ trợ thì im lặng bỏ
  // qua, không đổi hành vi/DOM/luồng nào đang chạy, không chạm shell.js.
  //
  // 1) Cross-document View Transitions — mượt lượt CHUYỂN TRANG (vẫn là
  //    full reload thật, không phải SPA), trình duyệt tự crossfade thay vì
  //    chớp trắng. `@view-transition` là at-rule chưa biết với trình duyệt
  //    cũ → bị bỏ qua như mọi at-rule lạ, không phải lỗi.
  if (!document.getElementById('nav-view-transitions')) {
    var vtReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!vtReduced) {
      var vt = document.createElement('style');
      vt.id = 'nav-view-transitions';
      vt.textContent = '@view-transition{navigation:auto}';
      document.head.appendChild(vt);
    }
  }
  // 2) Prefetch theo Ý ĐỊNH — `touchstart`/`pointerdown` bắn TRƯỚC `click`
  //    (trước khi ngón tay nhấc lên), tranh thủ vài chục-vài trăm ms đó để
  //    trình duyệt tải sẵn HTML đích vào cache. Chỉ link nội bộ tuyệt đối
  //    (`/xyz`), bỏ qua `_blank`/`download`/link ngoài — không đổi gì nếu
  //    người dùng cuối cùng không bấm (tab đóng, kéo tay đi chỗ khác thì
  //    request vẫn tự hoàn tất nhưng chỉ tốn băng thông, không tốn gì khác).
  (function () {
    var seen = {};
    function prefetch(href) {
      if (seen[href]) return;
      seen[href] = true;
      try {
        var l = document.createElement('link');
        l.rel = 'prefetch';
        l.href = href;
        l.as = 'document';
        document.head.appendChild(l);
      } catch (e) { /* ignore */ }
    }
    function onIntent(e) {
      var a = e.target && e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      var href = a.getAttribute('href');
      if (!href || href.charAt(0) !== '/' || href.charAt(1) === '/') return;
      if (a.target === '_blank' || a.hasAttribute('download')) return;
      prefetch(href);
    }
    document.addEventListener('touchstart', onIntent, { passive: true, capture: true });
    document.addEventListener('pointerdown', onIntent, { capture: true });
  })();

  // ── CHẾ ĐỘ CHỈ-ICON ────────────────────────────────────────────
  // 27 trang shell và 2 trang admin CỐ Ý không nạp nav.js: nav.js tự chèn thanh
  // nav lên đầu <body>, mà mấy trang đó có chrome riêng. Hệ quả là chúng không
  // có bộ icon nào cả — mọi span [data-icon] rơi về nội dung dự phòng và IN
  // EMOJI THÔ ra màn hình.
  //
  // Thay vì đẻ bảng icon thứ hai trong shell.js (28 icon, tên khác hẳn, thiếu
  // 11/15 icon cần dùng — đúng cái "hai bảng trôi khỏi nhau" đã cảnh báo),
  // mấy trang đó nạp CHÍNH file này kèm `data-icons-only`:
  //     <script src="/nav.js?v=54" data-icons-only></script>
  // Lúc đó nav.js CHỈ cấp ICONS/iconHtml/mountIcons/EMOJI_TO_ICON + CSS icon,
  // rồi dừng — KHÔNG dựng thanh nav, KHÔNG chèn GA4, KHÔNG chèn conversion.js,
  // KHÔNG chèn auth.js. Một nguồn icon duy nhất cho cả site.
  //
  // Đọc qua `document.currentScript` chứ không qua biến toàn cục: thẻ script là
  // thứ duy nhất chắc chắn đã tồn tại đúng lúc file này chạy, không phụ thuộc
  // trang có nhớ khai cờ trước hay không.
  var _self = document.currentScript;
  if (_self && _self.hasAttribute('data-icons-only')) {
    if (!document.getElementById('nav-css')) {
      var s0 = document.createElement('style');
      s0.id = 'nav-css';
      s0.textContent = css;
      document.head.appendChild(s0);
    }
    // Cùng lý do như lượt quét kép ở cuối file: script chạy trước khi thân trang
    // được parse, nên phải quét lại khi DOM đóng.
    mountIcons();
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', function () { mountIcons(); });
    return;
  }
  // `data-footer-only` — trang chủ webtoon (Sprint 4): dùng shell.css/shell.js
  // y hệt /app (icons-only đáng lẽ đủ) nhưng CÒN cần footer thật cho SEO/pháp
  // lý, mà icons-only ở trên `return` trước khi tới `injectFooter()`. KHÔNG
  // dùng full mode ở đây: full mode tự chèn `<nav class="topnav">` lên đầu
  // <body>, chồng lên sidebar/ws-top mà shell.js đã dựng — hai thanh điều
  // hướng đè nhau. Và KHÔNG lặp GA4/Clarity/PWA của full mode: shell.js đã tự
  // bù các mục đó cho mọi trang icons-only (xem ghi chú ở shell.js).
  // Mount vào `#site-footer-host` nếu trang có khai (đặt CUỐI `.ws-body`, sau
  // các section marketing) — thiếu thì lùi về `document.body.appendChild` như
  // hành vi cũ, không phá 40+ trang đang dùng full mode.
  if (_self && _self.hasAttribute('data-footer-only')) {
    if (!document.getElementById('nav-css')) {
      var s1 = document.createElement('style');
      s1.id = 'nav-css';
      s1.textContent = css;
      document.head.appendChild(s1);
    }
    var runHomeFooter = function () {
      var host = document.getElementById('site-footer-host');
      var old = document.querySelector('footer.site-footer');
      if (old) old.remove();
      injectFooter(host || undefined);
    };
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', function () { setTimeout(runHomeFooter, 0); });
    else setTimeout(runHomeFooter, 0);
    mountIcons();
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', function () { mountIcons(); });
    return;
  }

  // GA4/Clarity/FB Pixel — hoãn tới lúc main thread RẢNH (requestIdleCallback,
  // trần 2000ms) thay vì chạy ngay trong lượt parse ban đầu. Lighthouse mobile
  // đo được 3 script này tự chiếm ~770ms main-thread NGAY trong cửa sổ LCP/TTI
  // (docs/nhat-ky/2026-09.md) — nhiều hơn cả trần TBT 600ms. Bản thân việc
  // NẠP đã async sẵn, cái nặng là lúc CHẠY code khởi tạo của chúng, nên phải dời
  // thời điểm tạo thẻ <script>, không chỉ thời điểm tải. Trễ tối đa ~2s không
  // đáng kể cho việc ghi nhận PageView/conversion (khách rời trang dưới 2s là
  // hiếm), đổi lại bỏ hẳn phần TBT nặng nhất ra khỏi cửa sổ người dùng đang chờ
  // trang tương tác được.
  var _loadTrackers = function () {
    // GA4 — bỏ qua trình duyệt tự động (navigator.webdriver). Bộ E2E Playwright
    // chạy THẲNG vào prod mỗi lần push/PR nên mỗi lượt CI đổ hàng chục phiên vào
    // GA4: kênh dồn hết vào Direct (không referrer) và top landing page biến thành
    // đúng danh sách URL trong tests/. D6 đã chặn chuyện này cho track.js nhưng bỏ
    // sót GA4 — hệ quả là hai nguồn đếm hai tập khách khác nhau, khiến "% đo được"
    // trên panel GA4 vs Nội Bộ thấp giả.
    if (!document.getElementById('gtag-js') && !navigator.webdriver) {
      var ga = document.createElement('script'); ga.id='gtag-js'; ga.async=true;
      ga.src='https://www.googletagmanager.com/gtag/js?id=G-F4XNRS2XT0'; document.head.appendChild(ga);
      window.dataLayer=window.dataLayer||[]; function gtag(){dataLayer.push(arguments);} window.gtag=gtag;
      gtag('js',new Date()); gtag('config','G-F4XNRS2XT0');
      // Google Ads tag riêng (khác G-F4XNRS2XT0 của GA4) — Google Ads yêu cầu cài
      // trực tiếp trên mọi trang để đọc được conversion, không chỉ qua GA4 import.
      gtag('config','AW-18419617290');
    }
    // Microsoft Clarity — heatmap + session recording, bổ sung cho GA4 chứ không
    // thay số liệu. Cùng lý do bỏ qua navigator.webdriver như GA4/Pixel ở trên.
    if (!document.getElementById('clarity-js') && !navigator.webdriver) {
      (function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.id='clarity-js';t.async=1;t.src='https://www.clarity.ms/tag/'+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
      })(window, document, 'clarity', 'script', 'yg15ejzyc6');
    }
    // Meta (Facebook) Pixel — cùng lý do bỏ qua navigator.webdriver như GA4 ở trên,
    // tránh bộ E2E Playwright đổ traffic giả vào pixel quảng cáo.
    if (!document.getElementById('fb-pixel-js') && !navigator.webdriver) {
      (function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
      n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
      n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.id='fb-pixel-js';t.async=!0;
      t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)})(window,
      document,'script','https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', '1747342186469684');
      window.fbq('track', 'PageView');
    }
  };
  if ('requestIdleCallback' in window) requestIdleCallback(_loadTrackers, { timeout: 2000 });
  else setTimeout(_loadTrackers, 1500);
  // Conversion script — skip on chat page (social proof popup conflicts with chat UX)
  var _noConv = ['/tuvi-chat.html'];
  if (!document.getElementById('cv-script') && _noConv.indexOf(location.pathname) === -1) {
    var cv=document.createElement('script'); cv.id='cv-script'; cv.src='/conversion.js?v=3'; document.body.appendChild(cv);
  }
  if (!document.getElementById('nav-css')) {
    var s=document.createElement('style'); s.id='nav-css'; s.textContent=css; document.head.appendChild(s);
  }
  if (!document.getElementById('auth-js-tag') && typeof window.Auth==='undefined') {
    var authScript=document.createElement('script'); authScript.id='auth-js-tag'; authScript.src='/auth.js'; document.head.appendChild(authScript);
  }

  // ── Build dropdowns ───────────────────────────────────────────

  // Khám phá — công cụ lẻ + tra cứu (gộp catalog + SEO hub)
  var dd_kp = '<div class="nav-dd" id="nav-dd-kp">'
    + '<span class="nav-link' + (anyActive(KP_PATHS)?' active':'') + '" id="nav-dd-kp-toggle" role="button" tabindex="0">' + T('js.nav.kham-pha', 'Khám phá') + ' ' + CHEV + '</span>'
    + '<div class="nav-dd-menu" id="nav-dd-kp-menu">'
    + ddSection( T('js.nav.cong-cu', 'Công cụ'))
    // ⚠️ KHÔNG chép số lượng công cụ hay chữ "miễn phí" vào đây: nav.js nạp trên
    // ~89 trang nên một con số cũ sẽ nói dối ở khắp nơi (bản trước ghi "47" trong
    // khi `tool_pricing` đang có 55 tool bật). Giá và trạng thái free chỉ nêu ở
    // trang tool / tool trong shell, nơi đọc thẳng `tool_pricing`.
    + ddItem('/cong-cu',                'layout-grid', T('js.nav.tat-ca-cong-cu', 'Tất cả công cụ'))
    + ddItem('/app/dien-tuong','smile', T('js.nav.xem-tuong-qua-anh', 'Xem tướng qua ảnh'))
    + ddItem('/app/phong-thuy',  'compass', T('js.nav.phong-thuy-qua-anh', 'Phong thủy qua ảnh'))
    + ddSection( T('js.nav.tra-cuu', 'Tra cứu'))
    + ddItem('/menh-kho.html', 'gem', T('js.nav.menh-kho-438k-la-so', 'Mệnh Khố — 575K lá số'))
    + ddItem('/ngay-tot',      'calendar-days', T('js.nav.ngay-tot-lich-van-nien', 'Ngày Tốt — Lịch vạn niên'))
    // C3 — đường vào thư viện. Trước đó `/thu-vien` chỉ tới được từ CHÂN TRANG
    // `/ket-qua`, tức chỉ ai đã mở một link chia sẻ mới thấy — gần như không ai
    // tìm ra. Đặt ở nav là bề mặt duy nhất phủ được toàn site.
    + ddItem('/thu-vien',      'image', T('js.nav.thu-vien-ban-luan-da-chia', 'Thư Viện — bản luận đã chia sẻ'))
    + ddSection( T('js.nav.nguoi-noi-tieng', 'Người nổi tiếng'))
    + ddItem('/nghiem-chung',  'shield-check', T('js.nav.nghiem-chung-la-so-doi-chieu', 'Nghiệm Chứng — lá số đối chiếu đời thật'))
    + ddItem('/xac-dinh-gio-sinh', 'clock', T('js.nav.xac-dinh-gio-sinh-12-la', 'Xác Định Giờ Sinh — 12 lá số, giờ nào khớp'))
    + '</div></div>';

  // Cẩm nang — nghiên cứu, tác giả, khảo luận
  var dd_cn = '<div class="nav-dd" id="nav-dd-cn">'
    + '<span class="nav-link' + (anyActive(BAIVIET_PATHS)?' active':'') + '" id="nav-dd-cn-toggle" role="button" tabindex="0">' + T('js.nav.cam-nang', 'Cẩm nang') + ' ' + CHEV + '</span>'
    + '<div class="nav-dd-menu" id="nav-dd-cn-menu">'
    + ddItem('/phuong-phap','shield-check', T('js.nav.phuong-phap-do-tin-cay', 'Phương Pháp & Độ Tin Cậy'))
    + ddItem('/nghien-cuu', 'file-text', T('js.nav.nghien-cuu-tu-vi', 'Nghiên Cứu Tử Vi'))
    + ddItem('/tac-gia',    'user', T('js.nav.tac-gia', 'Tác Giả'))
    + ddItem('/van-dap',    'message-circle', T('js.nav.van-dap', 'Vấn Đáp'))
    + '</div></div>';

  // Hamburger đứng TRƯỚC logo trong DOM (thay vì sau `.nav-links`/auth-area như
  // bản cũ) để khớp vị trí "hamburger bên trái" của app-shell (`.ws-top` trong
  // mỗi `app-*.html`: nút menu luôn là con ĐẦU TIÊN, trước tiêu đề) — W3 audit
  // "một khuôn mặt". Chỉ đổi thứ tự DOM/flex, không đổi hành vi/target; ở
  // desktop (>700px) nút này vẫn `display:none` nên không ai thấy khác.
  var html = '<nav class="topnav">'
    + '<button class="nav-hamburger" id="nav-hamburger" aria-label="Menu">' + ICONS.menu + '</button>'
    + '<a class="nav-logo" href="/"><img src="/seal.webp" alt="">'
    + '<div class="nav-brand-text"><div class="name">' + T('js.nav.brand', 'Tử Vi Minh Bảo') + '</div><div class="url">' + T('js.nav.slogan', 'Tri mệnh lý – Thuận thế hành') + '</div></div></a>'
    + '<div class="nav-links" id="nav-links">'
    + '<a class="nav-link nav-cta-ld' + (isActive('/app')?' active':'') + '" href="/app" title="' + T('js.nav.cta-title', 'Lập lá số và hỏi Thầy — vào đây để dùng công cụ') + '">✦ ' + T('js.nav.hoi-thay', 'Hỏi Thầy') + '</a>'
    + dd_kp
    + dd_cn
    // Bộ chọn ngôn ngữ (public/i18n.js tự dựng nội dung; ẩn khi trang chưa có bản dịch).
    + '<div class="nav-lang" data-lang-switcher hidden></div>'
    + '</div>'
    + '<div id="nav-auth-area"></div>'
    + '</nav>';

  var old = document.querySelector('nav.topnav');
  if (old) old.remove();
  var tmp = document.createElement('div'); tmp.innerHTML = html;
  var ph = document.getElementById('nav-ph');
  if (ph) ph.replaceWith(tmp.firstChild);
  else document.body.insertBefore(tmp.firstChild, document.body.firstChild);

  // Auto-swap any [data-icon] elements present on the page (incl. those outside nav)
  mountIcons();

  // …nhưng script này chạy ở ĐẦU <body>, lúc phần thân trang CHƯA được parse —
  // nên lượt quét trên chỉ với tới nav. Mọi span [data-icon] / [data-icon-emoji]
  // nằm trong markup bên dưới đều trượt, rồi rơi về nhánh dự phòng in thẳng
  // emoji ra màn hình. Đó chính là lý do emoji vẫn còn đầy trên site dù đã có
  // một đợt chuyển sang Lucide. Quét lại một lượt khi DOM đóng — mountIcons bỏ
  // qua phần tử đã có <svg> nên chạy hai lần không tốn gì.
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', function () { mountIcons(); });
  else mountIcons();

  // ── Mobile dropdown events ─────────────────────────────────────
  var menus = ['nav-dd-kp-menu','nav-dd-cn-menu'];
  function closeAll() { menus.forEach(function(id){ var m=document.getElementById(id); if(m)m.classList.remove('open'); }); }

  document.getElementById('nav-hamburger').addEventListener('click', function(e) {
    e.stopPropagation();
    document.getElementById('nav-links').classList.toggle('open');
  });

  ['nav-dd-kp-toggle','nav-dd-cn-toggle'].forEach(function(tid, idx) {
    var busy = false;
    var el = document.getElementById(tid);
    if (!el) return;
    el.addEventListener('click', function(e) {
      if (window.innerWidth > 700) return;
      e.preventDefault(); e.stopPropagation();
      if (busy) return; busy=true; setTimeout(function(){busy=false;},300);
      var menuId = menus[idx];
      var menu = document.getElementById(menuId);
      var was = menu && menu.classList.contains('open');
      closeAll();
      if (!was && menu) menu.classList.add('open');
    });
  });

  document.addEventListener('click', closeAll);

  // ── Footer ────────────────────────────────────────────────────
  // Cấu trúc khớp 2 dropdown đang chạy thật trên nav (Khám phá / Cẩm nang):
  // cột "Công Cụ"/"Tra Cứu" trỏ hub (đọc dữ liệu), không liệt kê tool lẻ nữa.
  function ftItem(href, iconKey, label) {
    return '<a class="ft-item" href="' + href + '"><span class="ft-item-ic">' + (ICONS[iconKey] || '') + '</span>' + label + '</a>';
  }
  function ftLegalRow(iconKey, html) {
    return '<div class="ft-legal-row"><span class="ft-legal-ic">' + (ICONS[iconKey] || '') + '</span><div>' + html + '</div></div>';
  }

  function injectFooter(mountHost) {
    ensureFooterCss();
    var f = '<footer class="site-footer"><div class="ft-body"><div class="ft-top">'
      + '<div class="ft-brand"><div class="ft-brand-row"><img src="/seal.webp" alt=""><div><div class="ft-brand-name">' + T('js.nav.brand', 'Tử Vi Minh Bảo') + '</div><div class="ft-brand-zh">' + T('js.nav.slogan', 'Tri mệnh lý – Thuận thế hành') + '</div></div></div><div class="ft-tagline">' + T('js.nav.footer-tagline', 'Tử vi đẩu số theo cổ pháp, luận giải chuyên sâu.') + '</div>'
      // Mã số doanh nghiệp CHƯA có trong hồ sơ được cung cấp — KHÔNG bịa số.
      // Bổ sung dòng "MST: ..." ngay khi có, theo Nghị định 52/2013.
      + '<div class="ft-legal">'
      + ftLegalRow('building-2', T('js.nav.cong-ty-tnhh-kira-tech-kira', '<strong>Công ty TNHH Kira Tech</strong><br><span class="dim">(Kira Tech Company Limited)</span>'))
      + ftLegalRow('pin', T('js.nav.toa-nha-master-building-41-43', 'Toà nhà Master Building, 41-43 Trần Cao Vân,<br>Phường Xuân Hòa (Quận 3), TP.HCM'))
      + ftLegalRow('mail', T('js.nav.contact-tuviminhbao-com-0343-848-795', 'contact@tuviminhbao.com &nbsp;·&nbsp; 0343.848.795'))
      + '</div>'
      + '<div class="ft-social">'
      + '<a href="https://www.facebook.com/profile.php?id=61591272875636" target="_blank" rel="noopener" class="ft-soc" title="Facebook"><span style="font-family:Georgia,serif;font-weight:700;font-style:italic;font-size:13px;line-height:1">f</span></a>'
      + '<a href="https://www.youtube.com/@tuviminhbao" target="_blank" rel="noopener" class="ft-soc" title="YouTube">' + ICONS['film'] + '</a>'
      + '<a href="mailto:contact@tuviminhbao.com" class="ft-soc" title="Email">' + ICONS['mail'] + '</a>'
      + '</div>'
      + '</div>'
      + '<div class="ft-divider"></div>'
      + '<div class="ft-col"><div class="ft-col-title">' + T('js.nav.cong-cu-col', 'Công Cụ') + '<i></i></div>'
      + ftItem('/app', 'message-circle', T('js.nav.hoi-thay', 'Hỏi Thầy'))
      + ftItem('/app/luan-giai-tuvi', 'scroll-text', T('js.nav.lap-la-so', 'Lập Lá Số'))
      + ftItem('/cong-cu', 'layout-grid', T('js.nav.tat-ca-cong-cu-t5z9', 'Tất Cả Công Cụ'))
      + '</div>'
      + '<div class="ft-col"><div class="ft-col-title">' + T('js.nav.tra-cuu-col', 'Tra Cứu') + '<i></i></div>'
      + ftItem('/menh-kho.html', 'gem', T('js.nav.menh-kho', 'Mệnh Khố'))
      + ftItem('/ngay-tot', 'calendar-days', T('js.nav.ngay-tot', 'Ngày Tốt'))
      + ftItem('/thu-vien', 'image', T('js.nav.thu-vien', 'Thư Viện'))
      + ftItem('/nghiem-chung', 'shield-check', T('js.nav.nghiem-chung', 'Nghiệm Chứng'))
      + ftItem('/xac-dinh-gio-sinh', 'clock', T('js.nav.xac-dinh-gio-sinh', 'Xác Định Giờ Sinh'))
      + '</div>'
      + '<div class="ft-col"><div class="ft-col-title">' + T('js.nav.ve-chung-toi', 'Về Chúng Tôi') + '<i></i></div>'
      + ftItem('/about.html', 'info', T('js.nav.gioi-thieu', 'Giới Thiệu'))
      + ftItem('/tac-gia', 'user', T('js.nav.tac-gia', 'Tác Giả'))
      + ftItem('/faqs.html', 'lightbulb', T('js.nav.cau-hoi-thuong-gap', 'Câu Hỏi Thường Gặp'))
      + ftItem('/contact.html', 'mail', T('js.nav.lien-he', 'Liên Hệ'))
      + '</div>'
      + '</div>'
      + '<div class="ft-bottom">'
      + '<div class="ft-bottom-left"><span>© 2026 ' + T('js.nav.brand', 'Tử Vi Minh Bảo') + '</span>'
      + '<span class="ft-sep">·</span><a href="/dieu-khoan-dich-vu.html">' + T('js.nav.foot-terms', 'Điều Khoản') + '</a>'
      + '<span class="ft-sep">·</span><a href="/chinh-sach-bao-mat.html">' + T('js.nav.foot-privacy', 'Chính Sách') + '</a>'
      + '<span class="ft-sep">·</span><a href="/san-pham-dich-vu.html">' + T('js.nav.foot-products', 'Sản Phẩm &amp; Dịch Vụ') + '</a>'
      + '<span class="ft-sep">·</span><a href="/huong-dan-thanh-toan.html">' + T('js.nav.foot-payment', 'Thanh Toán') + '</a>'
      + '<span class="ft-sep">·</span><a href="/mien-tru-trach-nhiem.html">' + T('js.nav.foot-disclaimer', 'Miễn Trừ Trách Nhiệm') + '</a>'
      // Luật Nhật (特定商取引法): bán online cho khách Nhật PHẢI có trang công bố người bán, nên chỉ
      // hiện ở bản /ja. Chữ viết thẳng tiếng Nhật, không qua từ điển — trang đích cũng chỉ có tiếng Nhật.
      + (/^\/ja(\/|$)/.test(location.pathname) ? '<span class="ft-sep">·</span><a href="/ja/tokushoho.html">特定商取引法に基づく表記</a>' : '')
      + '</div>'
      + '<div class="ft-sign"><span>' + T('js.nav.sign', 'Tri mệnh nhi hành — vô ưu vô hoặc') + '</span></div>'
      + '</div>'
      + '<div class="ft-disclaimer">' + T('js.nav.disclaimer', 'Nội dung luận giải mang tính tham khảo, không thay thế tư vấn chuyên môn.') + ' <a href="/mien-tru-trach-nhiem.html" style="color:inherit;text-decoration:underline">' + T('js.nav.see-detail', 'Xem chi tiết') + '</a>.</div>'
      + '</div></footer>';
    var ft=document.createElement('div'); ft.innerHTML=f;
    (mountHost || document.body).appendChild(ft.firstChild);
  }

  function runFooter() { var o=document.querySelector('footer.site-footer'); if(o)o.remove(); injectFooter(); }
  if (document.readyState==='loading') { document.addEventListener('DOMContentLoaded',function(){setTimeout(runFooter,0);}); }
  else { setTimeout(runFooter,0); }

  // PWA: inject manifest link if not already present
  if (!document.querySelector('link[rel="manifest"]')) {
    var ml = document.createElement('link');
    ml.rel = 'manifest'; ml.href = '/manifest.json';
    document.head.appendChild(ml);
  }

  // PWA: register service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function(){});
  }

  // PWA: smart install prompt (deferred load)
  window.addEventListener('load', function () {
    var s = document.createElement('script');
    s.src = '/pwa-install.js?v=4';
    document.head.appendChild(s);
  });

})();
