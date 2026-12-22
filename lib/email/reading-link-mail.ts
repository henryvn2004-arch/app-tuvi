// lib/email/reading-link-mail.ts — email gửi link mở lại bản luận đã mua (vi + en trong một thư). Không nhắc Lượng.
export function renderReadingLinkMail(links: string[]): { subject: string; html: string } {
  const list = links.map((u, i) => `<p><a href="${u}">Tải bản luận giải (PDF) / Download your reading (PDF)${links.length > 1 ? ' ' + (i + 1) : ''}</a></p>`).join('');
  return {
    subject: 'Bản luận giải của bạn – Your reading',
    html: `<p>Cảm ơn bạn. Dùng link dưới đây để mở lại và tải bản luận giải trên bất kỳ máy nào. Link có hiệu lực 24 giờ; hết hạn thì xin link mới tại <a href="https://www.tuviminhbao.com/api/reading-pay/link">trang gửi lại link</a>.</p>
<p>Thank you. Use the link below to open and download your reading on any device. It expires in 24 hours; request a new one on <a href="https://www.tuviminhbao.com/api/reading-pay/link">this page</a>.</p>
${list}
<p>Bản luận giải mang tính tham khảo, chiêm nghiệm và giải trí. For reference, reflection and entertainment only.</p>`,
  };
}
