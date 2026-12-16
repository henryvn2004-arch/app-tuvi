// app/not-found.tsx — trang 404 cho MỌI đường dẫn không khớp route.
// Trước đây rơi vào trang mặc định tiếng Anh của Next ("404 This page could not
// be found"), không có đường quay về (QC 16/12/2026). Giữ tĩnh, không nạp
// shell.js: trang lỗi không được nặng hơn trang nó thay thế.
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Không tìm thấy trang — Tử Vi Minh Bảo',
  robots: { index: false, follow: true },
};

const LINKS: { href: string; label: string }[] = [
  { href: '/', label: 'Về trang chủ' },
  { href: '/menh-kho.html', label: 'Tra lá số theo ngày sinh' },
  { href: '/app/cong-cu', label: 'Xem các công cụ' },
  { href: '/app', label: 'Hỏi Thầy' },
];

export default function NotFound() {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 20px',
        background: '#FBF8F1',
        color: '#0F2A3D',
        fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        textAlign: 'center',
      }}
    >
      <p style={{ fontSize: 14, letterSpacing: 2, color: '#8A6D2B', margin: 0 }}>LỖI 404</p>
      <h1 style={{ fontSize: 26, margin: '10px 0 8px' }}>Không tìm thấy trang này</h1>
      <p style={{ fontSize: 15, color: '#4A5A66', maxWidth: 420, lineHeight: 1.6, margin: '0 0 24px' }}>
        Đường dẫn có thể đã đổi hoặc gõ nhầm. Bạn có thể đi tiếp từ một trong các lối dưới đây.
      </p>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', maxWidth: 320 }}>
        {LINKS.map((l, i) => (
          <a
            key={l.href}
            href={l.href}
            style={{
              display: 'block',
              padding: '12px 16px',
              borderRadius: 10,
              textDecoration: 'none',
              fontWeight: 600,
              fontSize: 15,
              background: i === 0 ? '#0F2A3D' : '#fff',
              color: i === 0 ? '#fff' : '#0F2A3D',
              border: '1px solid #0F2A3D',
            }}
          >
            {l.label}
          </a>
        ))}
      </nav>
    </main>
  );
}
