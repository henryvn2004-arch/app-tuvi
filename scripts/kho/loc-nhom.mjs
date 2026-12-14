// scripts/kho/loc-nhom.mjs — bảng NHÓM NGHỀ + gộp tên NƯỚC cho bộ lọc của hai hub (lib/kho/hub.ts). Chỉ dùng lúc DỰNG dữ liệu
// (scripts/kho/dung-loc.mjs) và trong bộ dò; chạy thật dùng `data/kho/loc.json` + hai cột cuối của `hub.tsv.gz`.
//
// Nguồn chữ: tên NHÓM do bảng này đặt (tiếng Việt thường dùng, không chép của hororacle); nhãn nghề từng người GIỮ NGUYÊN như trong hub
// (đã hiển thị từ trước, kể cả nhãn Wikidata chưa có bản Việt như "basketball player") — bộ lọc chỉ GOM chúng, không dịch lại từng nhãn.
// Tên NƯỚC lấy nguyên cột `celeb_births.country` (đã là nhãn tiếng Việt của Wikidata), chỉ gộp các biến thể cùng một quốc gia (NUOC_GOP).
// Luật khớp: nhãn nghề (NFC, chữ thường) khớp mẫu ĐẦU TIÊN theo thứ tự bảng ⇒ mẫu hẹp (môn thể thao) đứng TRƯỚC mẫu rộng (chính khách…).
// Không khớp mẫu nào ⇒ nhóm "Khác" (mã `khac`).
export const NGHE = [
  // [mã, tên nhóm, mẫu]
  ['bong-ro', 'Bóng rổ', /basketball|bóng rổ/],
  ['bong-chay', 'Bóng chày', /baseball|bóng chày/],
  [
    'bong-bau-duc',
    'Bóng bầu dục',
    /american football|canadian football|rugby|australian rules|gaelic|bóng bầu dục/,
  ],
  ['bong-da', 'Bóng đá', /football|soccer|bóng đá|futsal/],
  ['khuc-con-cau', 'Khúc côn cầu', /hockey|khúc côn cầu/],
  [
    'bong-chuyen-nem',
    'Bóng chuyền, bóng ném',
    /volleyball|handball|bóng chuyền|bóng ném|water polo/,
  ],
  [
    'vot',
    'Quần vợt, cầu lông, bóng bàn',
    /tennis|badminton|table tennis|squash|quần vợt|cầu lông|bóng bàn/,
  ],
  ['xe-dap', 'Đua xe đạp', /cyclist|cycling|xe đạp/],
  ['dua-xe', 'Đua xe thể thao', /racing|racer|tay đua|formula|motorcycle|rally|nascar|đua xe/],
  [
    'dien-kinh',
    'Điền kinh',
    /sprinter|runner|athletics|athlete|jumper|thrower|hurdler|javelin|decathlon|heptathlon|điền kinh|chạy|vận động viên ném|nhảy (cao|xa|sào)|race walker|marathon|vaulter|putter|shot put|racewalk/,
  ],
  ['boi-loi', 'Bơi lội, nhảy cầu', /swimmer|diver|swimming|bơi|nhảy cầu/],
  [
    'vo-thuat',
    'Võ thuật, quyền anh, đấu vật',
    /boxer|boxing|wrestl|judo|karate|taekwondo|martial|rikishi|fighter|kickbox|võ|quyền anh|đô vật|đấu vật|sumo|fencer|fencing|đấu kiếm/,
  ],
  [
    'the-thao-mua-dong',
    'Thể thao mùa đông',
    /ski|skater|skating|biathlon|snowboard|luge|bobsled|bobsleigh|skeleton|curl|curling|trượt|nordic/,
  ],
  ['co-vua', 'Cờ vua, cờ tướng', /chess|cờ vua|cờ tướng|go player|shogi|xiangqi/],
  [
    'the-thao-khac',
    'Thể thao khác',
    /golfer|golf|cricket|jockey|event rider|orienteer|bodybuilder|pro gamer|esports|curler|rider|biker|coxswain|rower|rowing|canoe|kayak|sailor|sailing|gymnast|weightlift|shooter|archer|archery|olympic|vận động viên|các tay chèo|triathlete|climber|surfer|equestrian|mountaineer|thể dục|player|coach|huấn luyện viên|sport|referee|trọng tài/,
  ],
  [
    'dien-vien',
    'Diễn viên',
    /actor|actress|diễn viên|dub actor|lồng tiếng|stunt|voice|seiy|tarento/,
  ],
  ['nguoi-mau', 'Người mẫu, hoa hậu', /model|người mẫu|beauty|sắc đẹp|hoa hậu|pageant/],
  [
    'dao-dien',
    'Đạo diễn, biên kịch, sản xuất phim',
    /director|đạo diễn|screenwriter|biên kịch|producer|nhà sản xuất|biên tập phim|film editor|cinematograph|quay phim|filmmaker|nhà làm phim|nhà dựng phim/,
  ],
  [
    'am-nhac',
    'Ca sĩ, nhạc sĩ',
    /singer|ca sĩ|musician|nhạc|guitar|rapper|record|composer|pianist|dương cầm|violin|drummer|bassist|opera|\bdj\b|conductor|nhạc trưởng|cellist|saxophon|trumpet|songwriter|vocalist|organist|accordion|tay trống|bộ gõ|keyboardist|liedermacher|percussion|thu âm|vĩ cầm|cello|piano|mandolin|banjo|chansonnier|violin/,
  ],
  [
    'nha-van',
    'Nhà văn, nhà thơ',
    /nhà văn|writer|novelist|tiểu thuyết|nhà thơ|poet|tác giả|author|biên soạn|nhà viết|essayist|playwright|kịch gia|dịch giả|translator|tự truyện|truyện/,
  ],
  [
    'bao-chi',
    'Báo chí, dẫn chương trình',
    /journalist|nhà báo|phóng viên|presenter|người dẫn|broadcaster|phát thanh|radio|youtube|tv personality|commentator|bình luận|nhân vật truyền hình|nhà bình luận|blogger|podcast|influencer|phê bình|critic|biên tập viên|editor|người xuất bản|publisher|truyền hình|television|narrator|diễn giả|speaker/,
  ],
  [
    'chinh-khach',
    'Chính khách, nhà hoạt động',
    /politic|chính khách|bộ trưởng|nghị sĩ|thị trưởng|tổng thống|thủ tướng|diplomat|ngoại giao|trade unionist|công đoàn|công chức|civil servant|nhà hoạt động|người hoạt động|activist|nhà lập pháp|legislator|statesman|governor|thống đốc|lãnh đạo|monarch|nữ hoàng|chính trị|quý tộc|nobility|noble|viên chức|chính phủ|đại biểu|cảnh sát|police|communist|terrorist|chính ủy|fonction publique|ủy viên|cách mạng|revolution|kháng chiến|du kích|từ thiện|philanthrop|lobby|advocacy|cố vấn chính trị|xã hội học viên|social worker/,
  ],
  [
    'luat',
    'Luật, tư pháp',
    /lawyer|luật sư|nhà luật học|jurist|judge|quan tòa|thẩm phán|prosecutor|công tố|attorney|barrister|solicitor|nhà làm luật/,
  ],
  [
    'quan-su',
    'Quân sự, hàng không',
    /officer|sĩ quan|quân nhân|người lính|soldier|military|tướng|general|admiral|pilot|phi công|phi hành|astronaut|aviator|thủy thủ|guard|navy|hải quân|spy|điệp viên/,
  ],
  [
    'ton-giao',
    'Tôn giáo',
    /bishop|giám mục|priest|linh mục|theolog|thần học|clergy|giáo sĩ|rabbi|imam|pastor|missionary|truyền giáo|monk|tu sĩ|nhà sư|cardinal|giáo hoàng|deacon|religious/,
  ],
  [
    'hoc-gia',
    'Học giả, nhà khoa học',
    /professor|giảng viên|giáo sư|giáo viên|teacher|scientist|nhà khoa học|nhà toán|mathematic|physicist|vật lý|chemist|hóa học|biologist|sinh học|historian|sử học|philosopher|triết|economist|kinh tế|linguist|ngôn ngữ|sociolog|xã hội học|psycholog|tâm lý|researcher|nghiên cứu|scholar|học giả|nhà thiên văn|astronom|archaeolog|khảo cổ|anthropolog|nhân học|engineer|kỹ sư|inventor|nhà phát minh|physician|bác sĩ|nhà tâm|geolog|địa chất|nhà học|nhà nghiên|librarian|thủ thư|nhà [^,]*học|geneticist|topologist|statistic|thống kê|nhà thám hiểm|explorer|logist|philolog|sử gia|professeur|academic|nhà hóa sinh|nhà ngữ văn|science/,
  ],
  [
    'doanh-nhan',
    'Doanh nhân',
    /businessperson|businessman|businesswoman|doanh nhân|doanh nghiệp|entrepreneur|nhà đầu tư|investor|banker|chủ ngân hàng|executive|giám đốc|chủ tịch|chuyên gia tư vấn|consultant|lập trình|developer|programmer|manager|nhà tài chính|financier|nhà công nghiệp|industrialist|merchant|thương nhân/,
  ],
  [
    'tao-hinh',
    'Họa sĩ, nhiếp ảnh, thiết kế',
    /painter|họa sĩ|sculptor|điêu khắc|photograph|nhiếp ảnh|nhà phác họa|người phác họa|illustrator|minh họa|designer|thiết kế|architect|kiến trúc|cartoon|hoạt họa|visual artist|nghệ sĩ thị giác|graphic|printmaker|thợ in|nhà thiết|nghệ sĩ (tạo hình|video|đồ họa|sắp đặt|khái niệm|in |gốm|trình diễn)|nghệ thuật|ghép ảnh|penciller|nhà tạo mẫu/,
  ],
  [
    'bieu-dien',
    'Vũ công, hài kịch, biểu diễn',
    /dancer|vũ công|choreograph|biên đạo|comedian|diễn viên hài|hài|magician|ảo thuật|performer|biểu diễn|circus|xiếc|ballet/,
  ],
];
export const NGHE_KHAC = ['khac', 'Khác'];

const fold = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .toLowerCase();
/** Nhãn nghề → mã nhóm (`khac` khi không khớp). */
export function maNghe(nhan) {
  const t = fold(nhan);
  if (!t) return NGHE_KHAC[0];
  for (const [ma, , re] of NGHE) if (re.test(t)) return ma;
  return NGHE_KHAC[0];
}

/** Các biến thể cùng một quốc gia → nhãn gốc. Chỉ gộp chuỗi nhà nước LIÊN TỤC; Liên Xô/Tiệp Khắc/CHDC Đức… giữ riêng (nước khác trên bản đồ). */
export const NUOC_GOP = {
  'Vương quốc Liên hiệp Anh và Ireland': 'Vương quốc Liên hiệp Anh và Bắc Ireland',
};
export const tenNuoc = (s) => {
  const t = String(s ?? '')
    .normalize('NFC')
    .trim();
  return NUOC_GOP[t] ?? t;
};
