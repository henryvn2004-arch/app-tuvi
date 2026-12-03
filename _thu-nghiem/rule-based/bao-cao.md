# Báo cáo thử nghiệm: luận giải rule-based (thư viện khối văn + bộ chọn deterministic)

Lá số test: Nam, 09/05/1984 dương lịch, 1h45 (giờ Sửu), Việt Nam. Bản luận do script ghép, **không sửa tay**: `luan-giai-1984-05-09-suu-nam.md`. Chạy lại: `node _thu-nghiem/rule-based/ghep.mjs --out <file.md> --log <file.json>` (từ gốc repo, Node 22, không cần `node_modules`).

## 1. Dữ liệu engine trả (không tự tính gì)

- Âm lịch **9/4 năm Giáp Tý**, giờ Sửu (`hourMinToGioIdx(1,45)` = 1). Bản mệnh **Kim**, **Mộc Tam Cục**. Năm xem `currentNamXem()` = **2026 (Bính Ngọ)**, tuổi xem 43.
- **Mệnh tại Thìn**, **Thân cư Phúc Đức tại Ngọ**. Vòng Thái Tuế: Mệnh thuộc nhóm 1 (Quan Phù), Thân thuộc nhóm 3 (Tuế Phá).
- Tứ hoá gốc (can Giáp): Liêm Trinh hoá Lộc (Quan Lộc) · Phá Quân hoá Quyền (Thiên Di) · Vũ Khúc hoá Khoa (Tài Bạch) · Thái Dương hoá Kỵ (Tử Tức). Tuần ở Tuất–Hợi, Triệt ở Thân–Dậu.
- Tiểu hạn 2026 ở Mệnh (Thìn); đại vận đang đi: Quan Lộc (Thân), 43–52 tuổi, điểm 8,7.

| Cung | Chi | Chính tinh (độ sáng, hoá) | Nhãn "Luận sao" (formatter) | Lục sát · Tuần/Triệt |
|---|---|---|---|---|
| Mệnh | Thìn | Tử Vi vượng, Thiên Tướng vượng | Tốt rõ (+14) | — |
| Phụ Mẫu | Tỵ | Thiên Lương hãm | Trung bình (0) | — |
| Phúc Đức (Thân) | Ngọ | Thất Sát miếu | Trung bình (+0,8) | — |
| Điền Trạch | Mùi | vô chính diệu (mượn Nhật–Nguyệt @Sửu) | Khá (+2) | — |
| Quan Lộc | Thân | Liêm Trinh vượng, hoá Lộc | Khá (+2,4) | Triệt |
| Nô Bộc | Dậu | vô chính diệu (mượn Cơ–Cự @Mão) | Trung bình (+0,4) | Linh Tinh · Triệt |
| Thiên Di | Tuất | Phá Quân đắc, hoá Quyền | Yếu (−0,2) | Địa Không · Tuần |
| Tật Ách | Hợi | Thiên Đồng đắc | Trung bình (+1,8) | Tuần |
| Tài Bạch | Tý | Vũ Khúc vượng hoá Khoa, Thiên Phủ miếu | Khá (+2) | Địa Kiếp |
| Tử Tức | Sửu | Thái Dương đắc hoá Kỵ, Thái Âm đắc | Trung bình (0) | Đà La |
| Phu Thê | Dần | Tham Lang đắc | Trung bình (+0,4) | — |
| Huynh Đệ | Mão | Thiên Cơ miếu, Cự Môn miếu | Yếu (−0,2) | Kình Dương, Hỏa Tinh |

## 2. Cách cục: bắn ở đâu, bao nhiêu điểm

Điểm = doManh × hệ số phạm vi (đồng cung 1,0 · xung chiếu 0,8 · tam hợp/hội hợp 0,6 · giáp 0,5) × độ đặc thù. Ngưỡng R4 = 2,0. Nguồn ứng viên: (i) cách cục engine đặt tên (`ls.cachCuc`); (ii) mẫu `CACH_CUC_DATA` engine đã khớp (`cachCucTungCung`), nối sang `cach_cuc_all.json`; (iii) mẫu `hoi_hop`/`giap_cung` của `cach_cuc_all.json` mà engine bỏ, khớp trên vị trí sao engine đã an.

| Cung | Chọn làm thân (điểm) | Câu lật R4 | Số ứng viên |
|---|---|---|---|
| Mệnh | Tử Vi miếu, vượng hay đắc địa (5,0) + Phúc Tinh Thủ Mệnh (4,0) | Tử Vi gặp nhiều sao mờ ám (3,0) | 25 (Khoa Quyền Lộc Củng 3,6 · Phủ Tướng Triều Viên 3,3 · Tài Ấm Giáp Ấn bị loại…) |
| Phúc Đức | Khốc, Hư, Tý, Ngọ (3,3) + Thân Cư Phúc Đức (3,0) | Thiên Khốc, Thiên Hư (3,3) | 3 |
| Điền Trạch | Nhật Nguyệt Chiếu Bích (3,52) | — | 1 |
| Quan Lộc | Hoá Lộc Tại Quan Lộc (4,0) + Triệt Đáo Kim Cung (3,0) | — | 2 |
| Nô Bộc | Triệt Đáo Kim Cung (3,0) + Tuần Triệt Nô Bộc (3,3) | Đào Hoa Nhập Nô Bộc (3,0) | 9 |
| Tật Ách | Tuần Triệt Giải Tật Ách (4,4) | — | 1 |
| Tài Bạch | Vũ Khúc Minh Tài Bạch (4,0) | — | 1 |
| Tử Tức | Hoá Kỵ Tử Tức (4,0, xấu) | — | 1 |
| Phu Thê | Thiên Mã Phu Thê (3,0) + Lộc Tồn (2,0) | — | 3 |
| Huynh Đệ | Đế Vượng (3,0) | — | 1 |
| **Phụ Mẫu** | **không có** | — | 0 |
| **Thiên Di** | **không có** | — | 0 |

**Phụ Mẫu và Thiên Di không khớp cách cục nào**, chỉ có tầng nền (Thiên Di có thêm 3 câu biến điệu). Phụ Mẫu là cung ngắn nhất (346 chữ, dưới mức 400).

Đại vận dùng `matchVanHanData` của engine rồi chấm cùng công thức. 3 mẫu bị bộ lọc độ sáng loại đúng (Thiên Tướng mờ ám, Thiên Lương sáng sủa, Phá Quân mờ ám).

## 3. Luật nối đã bắn

- **Câu lật (8 lần):** R2 Mệnh hơn Thân ≥2 bậc (Tổng quan) · R4 ở Mệnh, Phúc Đức, Nô Bộc · R1 sát tinh trong tam phương ở Điền Trạch (Kình, Đà, Hỏa) · R1 sát tinh đồng cung ở Tài Bạch (Địa Kiếp) · R3 chính tinh vượng gặp Triệt ở Quan Lộc · R5 lưu Hoá Kỵ 2026 rơi vào cung có Hoá Lộc gốc (Quan Lộc). Mỗi cung tối đa 1 câu lật, thứ tự ưu tiên R4 > R1 > R3.
- **Hook (12 lần, 11 khoá khác nhau):** mỗi cung trỏ sang cung tam hợp hoặc xung chiếu có tín hiệu mạnh nhất (|w| + ½ điểm cách top), ưu tiên cung chưa đọc. Điền Trạch và Huynh Đệ cùng ra khoá `tam_hop|Tật Ách|Trung bình`, nên **cùng một câu hook in hai lần**.

## 4. Quy mô

- **Thư viện: 112 khối, khoảng 8.190 chữ.** Gồm nền 12 (mỗi khối 2 câu mở + 5–6 ô = 85 đoạn) · cách cục 18 · biến điệu 15 · phán quyết 12 · lật 10 · nối 1 · hook 11 · tổng quan 4 · đại vận 24 · năm xem 5. Khối nào cũng có `khoa` và `can_cu`.
- **Bản luận: khoảng 7.540 chữ** (đếm theo tiếng). Phần 12 cung dài 346–623 chữ mỗi cung. 9 đại vận tổng 1.044 chữ, năm 2026 có 224 chữ. Script dùng 105/112 khối, không thiếu khối nào.
- Chạy thử 3 lá số ngẫu nhiên khác: mỗi lá chỉ dùng lại được 30–37 khối (đại vận theo cung, cờ điểm, một phần phán quyết/hook) và thiếu 60–83 khối. Thiếu cả 12 khối nền là chắc chắn.

## 5. Chỗ phương pháp yếu và lộ giọng máy (thấy ngay trong bản ra)

1. **Khối chồng lên nhau và cãi nhau.** Ở Quan Lộc, Triệt xuất hiện 3 lần với 3 giọng: cách cục "Triệt Đáo Kim Cung" bảo là đặc cách tốt, khối biến điệu Triệt bảo việc hay bị cắt ngang, câu lật R3 bảo sao chủ bị chặn. Ở Nô Bộc, Triệt lại xuất hiện 3 lần nữa. Ở Tài Bạch, Địa Kiếp được nói 2 lần (biến điệu rồi lật R1). Mỗi khối đúng với khoá của nó, nhưng đặt cạnh nhau thì không khối nào biết khối kia đã nói gì. Đây là lỗi gốc của luật 1, không phải lỗi viết.
2. **Bộ khung lặp quá rõ.** Cung nào cũng theo đúng một thứ tự: phán quyết, 5 đoạn "**Nhãn.**", cách cục *(tên)*, biến điệu (Tên sao), câu lật, rồi "→ hook". Đọc tới cung thứ ba là người đọc nhận ra khuôn. Đoạn đại vận lặp khuôn 9 lần. Hook trùng nguyên văn ở 2 cung.
3. **Ô câu hỏi về thời điểm không trả lời được.** Khối nền không biết đại vận, nên các ô "Lúc lên đỉnh", "Đỉnh và đáy", "Lúc dễ bệnh" đều phải mở bằng "Cung này không tự nói năm/tuổi". Câu này xuất hiện 3 lần.
4. **Nhãn bậc và văn nền lệch tông.** Thiên Di có nhãn "Yếu" (phán quyết mở bằng [CẢNH BÁO]), nhưng khối nền Phá Quân đắc lại viết "cái làm lại ấy thường thành". Huynh Đệ có nhãn "Yếu" mà ý chính cách cục lại là "vòng anh em rộng". Lý do: nhãn của formatter tính theo từ khoá tốt/xấu trong câu cách cục, còn văn nền viết theo độ sáng chính tinh. Hai nguồn này lệch nhau, mà khuôn phán quyết (cung × bậc) không tự hoà được.
5. **Văn vận hạn không biết tuổi.** Đại vận 3–12 tuổi nhận câu "có tiếng có tiền, lộc ngoài dự tính". Đại vận 13–22 tuổi nhận "có tang". Khối vận hạn (`vh|…`) khoá theo mẫu cổ thư, không theo độ tuổi.
6. **Khoá quá thô thì mất sắc thái cổ thư.** Theo khoá chuẩn (hoá × sao × cung), Thái Dương hoá Kỵ ở Tử Tức là xấu. Nhưng Tân Biên (#132, #111, #78) nói Kỵ ở Sửu/Mùi đi cùng Nhật Nguyệt thì thành "mây năm sắc", tức tốt. Tôi phải **thêm một tầng khoá có địa chi** (`…|Sửu`, script tra khoá cụ thể trước rồi mới lùi về khoá chung). Không thêm tầng này thì bản luận nói sai so với chính nguồn. Nếu làm thật cho toàn bộ, số khối biến điệu nhân lên gần 10 lần.
7. **Dữ liệu cách cục nhiễu, bộ chọn phải đoán.** Matcher của engine không kiểm điều kiện nằm trong câu (kiểu "gặp nhiều sao mờ ám"), nên tôi phải viết thêm 3 bộ lọc dựa trên câu chữ: trái độ sáng, "nhiều sao mờ ám" cần ít nhất 3 sao hãm, "gặp sát tinh" cần ít nhất 2 sát. Bộ lọc độ sáng **loại oan "Tài Ấm Giáp Ấn"** (nó đọc độ sáng của Thiên Lương ở cung giáp thay cho Thiên Tướng ở Mệnh). Cách cục do engine đặt tên không có doManh/phạm vi trong `cach_cuc_all.json`, nên tôi gán tay một bảng meta 15 dòng (`ENGINE_META` trong `ghep.mjs`). Ngoài ra nhiều mục trong `cach_cuc_all` có tóm tắt trùng nhau ("Bị trách oán." của 2 mẫu khác sao). Lỗi này đã làm tôi nối nhầm sang "Liêm Tham Phượng" một lần, đã sửa bằng cách so thêm bộ sao.
8. **Cổ văn thô phải viết mềm lại ngay trong thư viện**, ví dụ "Tả Hữu: đi lừa người khác", "Song Hao: đau ốm nặng, có tang". Mức nặng nhẹ khi viết mềm là quyết định của người viết thư viện, áp cho mọi lá số có khoá đó, không xét lá số cụ thể nặng hay nhẹ.
9. **Năm xem là 2026**, theo đúng `currentNamXem()`. Nhưng hôm nay đã 02/12/2026, nên phần "năm nay" gần như đã hết hạn dùng.

Ngoài các luật đã nêu, tôi thêm 3 luật ghép để giảm lặp (đây là sửa script, không sửa bản ra): cách cục đã in ở cung trước thì chỉ in câu nhắc ngắn (`noi|lap_lai_cach`); khối "bộ sao vận" chỉ in lần đầu mỗi loại; câu lật R5 thay hẳn khối lưu Kỵ thường thay vì in cả hai.

## 6. Chỗ ra tốt

- **Văn nền theo ô câu hỏi đọc tự nhiên.** Nó trả lời đúng bộ câu hỏi `CUNG_DESC` và giữ được giọng nói chuyện như `arcDoc`. Chỉ đọc riêng một cung thì khó nhận ra là ghép.
- **Một số câu lật cho ra nhận định thật**, không phải văn đệm: R2 Mệnh–Thân lệch bậc, đặt cạnh nhóm Thái Tuế 1 ở Mệnh và nhóm 3 ở Thân; R5 lưu Kỵ 2026 gặp Hoá Lộc gốc ngay cung của đại vận đang đi; Khốc–Hư "ngoài 30 mới khá" khớp đúng đại vận 23–32 tuổi điểm 4,9.
- **Không tốn lượt gọi mô hình nào cho mỗi lá số.** Kết quả lặp lại y hệt mỗi lần chạy, câu nào cũng truy được về khoá và căn cứ, và không thể bịa sao vì mọi tên sao đều do engine điền.

## 7. Ước lượng cho toàn bộ 518.400 lá số

Tôi đo bằng cách quét 3.000 lá số ngẫu nhiên qua engine (16 giây) và đếm số khoá khác nhau mà các lá số chạm tới:

| Tầng | Khoá đo được | Ghi chú |
|---|---|---|
| Nền (cung × chính tinh × chi) | **1.728** (= 12 × 144, bão hoà ở lá thứ 1.000) | khoảng 7 đoạn/khối, cỡ **530 nghìn chữ**. Đây là phần nặng nhất |
| Cách cục | 103 tên do engine đặt + khoảng 345 mẫu `cach_cuc_all` (chưa bão hoà; trần là 965) + hội hợp/giáp | khoảng 450–1.100 khối |
| Biến điệu hoá × sao × cung | 468 | thêm chi thì **khoảng 4.800+** và chưa bão hoà |
| Sát × cung / Tuần–Triệt × cung | 72 / 24 | thêm chi thì 864 |
| Phán quyết (cung × bậc) | 44 gặp thật / trần 60 | |
| Hook (quan hệ × cung × bậc) | 88 / trần 120 | cần 2–3 biến thể mỗi khoá để khỏi trùng |
| Đại vận: mẫu vận hạn / bộ sao | 63 / 14 | cần nhân theo khoảng 5 nhóm tuổi thì mới hết lỗi số 5 |
| Tổng quan, năm xem | khoảng 20 + khoảng 100 | |

Tổng cộng khoảng **3.000–3.500 khối, chừng 650–750 nghìn chữ**, gấp khoảng 80–90 lần thư viện thử nghiệm này. Nếu cần tầng khoá có địa chi cho biến điệu thì cộng thêm khoảng 5.000 khối ngắn. Viết số chữ đó một lần là làm được. Phần đắt là **soát lại**: mỗi khối phải đúng cho mọi tổ hợp nó sẽ đứng cạnh, mà cũng chính các tổ hợp ấy sinh ra lỗi số 1 và số 4 ở trên.

## 8. Kết luận cho câu hỏi "có đầu tư không"

Phương pháp **chứng minh được tầng nền**: văn theo ô câu hỏi, khoá cung × sao × chi, viết một lần, đọc đủ hay. Nó **chưa chứng minh được tầng ghép**. Khi 5–8 khối đứng cạnh nhau trong một cung, chúng lặp lại nhau và có lúc mâu thuẫn nhau. Khuôn lộ rõ sau vài cung. Các câu hỏi về thời điểm và độ tuổi không trả lời được nếu khối không biết đại vận. Muốn bản ra đạt mức của bản luận do mô hình viết thì phải có thêm một lớp **"biên tập" giữa các khối**: gộp những khối nói cùng một sao, chọn một giọng khi hai khối ngược chiều, và nối các ô thời điểm sang đại vận. Lớp này viết bằng luật thì phình rất nhanh. Hướng thực tế hơn là lai: dùng thư viện làm **nguồn đã duyệt** (nền + căn cứ), rồi cho mô hình chỉ làm bước ghép và biên tập một lượt ngắn trên chính các khối đó.

## v2

Chạy lại đúng lá số cũ, ra file `luan-giai-1984-05-09-suu-nam-v2.md`. Đây là nguyên văn script in ra; bản v1 giữ nguyên để so. Luật 1 vẫn giữ: mỗi khối chỉ biết khoá của nó. Mọi thay đổi nằm ở hai chỗ. (a) `ghep.mjs` có thêm luật ghép. (b) `thu-vien.json` có thêm trường meta và biến thể; không khối cũ nào bị viết lại cho riêng lá số này.

**Quy mô.** Bản v2 dài **7.773 chữ** (v1: 7.537). Mỗi cung dài 374–655 chữ, mục đại vận 1.138 chữ. Thư viện có **113 khối, khoảng 9.650 chữ** kể cả biến thể. Script dùng 102 khối, không thiếu khối nào.

Đã sửa gì và kiểm ra sao (số đếm lấy từ bản ra, v1 → v2):

1. **Thẻ chủ đề khử trùng.** Khối nào cũng có thêm trường `chu_de`; biến điệu có thêm `cuc` (tốt/xấu/trung) và `lat_ngan`. Trong một cung, các khối xếp theo ưu tiên: cách cục (300 + điểm) > câu lật (200+) > biến điệu (100). Mỗi chủ đề chỉ giữ khối ưu tiên cao nhất. Khối bị bỏ mà ngược cực với khối được giữ, và chủ đề đó chưa có câu lật nào, thì được gắn vào khối giữ thành một mệnh đề lật.
   - **Quan Lộc:** số đoạn nhắc Triệt 3 → **1**. Câu lật R3 gắn vào "Triệt Đáo Kim Cung"; khối biến điệu Triệt bị bỏ; biến điệu Hoá Lộc bị bỏ vì trùng cách cục "Hoá Lộc Tại Quan Lộc".
   - **Nô Bộc:** số đoạn nhắc Triệt 4 → **1** (chữ "Triệt" xuất hiện 5 → 1 lần). Giữ "Tuần Triệt Nô Bộc"; bỏ "Triệt Đáo Kim Cung" và biến điệu Triệt.
   - **Tài Bạch:** số đoạn nhắc Địa Kiếp 2 → **1**. Giữ câu lật R1, bỏ biến điệu.
   - **Tật Ách:** số đoạn nhắc Tuần 2 → 1.
   - **Tử Tức:** khối "Kỵ tại Sửu là mây năm sắc" (tốt) ngược cực với "Hoá Kỵ Tử Tức" (xấu), nên được gắn vào thành một mệnh đề lật.
   - **Mệnh, Phúc Đức:** câu lật R4 gắn vào đúng cách cục cùng chủ đề, không còn đứng riêng.
   - Mỗi cung vẫn chỉ có tối đa 1 câu lật đứng riêng. Trần này được xét ngay trong lúc khử trùng. Nếu xét sau thì ở Nô Bộc, Linh Tinh sẽ bị bỏ theo một câu lật R1 rốt cuộc không được in.
2. **Khoảng tuổi.** Đại vận được xếp vào giai đoạn theo tuổi giữa: thiếu niên < 13 · thanh niên < 30 · trung niên < 60 · lão niên. Mỗi khối đại vận, vận hạn và `y_dv` có thêm trường `giai_doan`, cho biết bản mặc định đúng với những giai đoạn nào, cùng biến thể theo giai đoạn. Tôi viết thêm 12 biến thể theo tuổi. Kết quả trên bản ra:
   - 3–12 tuổi: "được thầy cô để ý, hay được cử làm lớp trưởng", "nhà thường đủ điều kiện lo cho chuyện học", thay cho "có tiếng có tiền".
   - 13–22 tuổi: "học phí, chuyển trường", thay cho "có tang".
   - 63–72 tuổi: "vai cố vấn cho con cháu", thay cho "công danh hiển đạt".
   - 73–82 và 83–92 tuổi: dùng bản lão niên.
   - Không khối nào bị lọc bỏ vì thiếu bản cho đúng giai đoạn; nhật ký `loc_tuoi` rỗng.
3. **Ô hỏi thời điểm trỏ sang đại vận thật.** Câu "cung này không tự nói năm" giảm từ 3 → **0** lần. Ba ô đó giờ có chỗ trống cho tuổi, năm, cung, điểm, do bộ ghép chọn trong các đại vận đóng tại cung đó hoặc tam hợp với nó, giới hạn trong khoảng tuổi mà câu hỏi có nghĩa.
   - Quan Lộc "Lúc lên đỉnh": 43–52 tuổi (2026–2035), đại vận ở Quan Lộc, 8,7/10. Nếu không giới hạn tuổi 18–75 thì bộ ghép sẽ chọn đại vận 3–12 tuổi (8,9).
   - Tài Bạch "Đỉnh và đáy": đỉnh 43–52 tuổi (8,7); đáy 23–32 tuổi, đại vận ở Phúc Đức, 4,9. Phía đáy được mở rộng sang cung xung chiếu, vì trong tam hợp chỉ có đúng một đại vận nằm trong khoảng tuổi.
   - Tật Ách "Lúc dễ bệnh": lấy đại vận điểm **thấp** nhất chứ không phải cao nhất, ra 73–82 tuổi (2056–2065), 3,3/10.
4. **Nhãn thô** `[TỐT]/[CẢNH BÁO]/[TRUNG TÍNH]`: 20 → **0**. Phán quyết chỉ còn câu in đậm. Câu lật mở bằng câu dẫn tự nhiên ("Có điều…", "Nhưng đừng vội mừng…", "Chỉ có một chỗ ngược…").
5. **Câu lặp nguyên văn** (câu từ 4 chữ trở lên, bỏ tiêu đề và dòng dữ kiện): 3 → **0**. Hook, câu lật, câu mở, cờ điểm vận và câu nối đều có biến thể. Bộ ghép chọn theo hash của lá số, rồi bỏ qua bản nào đã in trong bài. Script tự đếm câu lặp và in ra mỗi lần chạy.
6. **Câu mở theo bậc: đã làm, chi phí thấp.** Trường `mo` giờ chia theo giọng `tot/trung/yeu`. Tôi viết thêm 9 câu mở cho đúng giọng các cung này cần. Thiên Di (nhãn "Yếu") giờ mở bằng "Thế giới bên ngoài với lá này là chỗ phải trả học phí…"; Huynh Đệ cũng có câu mở giọng "yeu". Thiếu giọng nào thì script bỏ câu mở và ghi nhật ký, không lấy giọng khác thế vào.

**Còn lỗi:**
- **Câu mở mới chỉ chữa nửa lỗi số 6.** Ô "Đi hay ở" ngay sau câu mở của Thiên Di vẫn viết "cái làm lại ấy thường thành". Câu mở đã đổi giọng, nhưng các ô nền chưa có biến thể theo giọng. Làm cho mọi ô thì số đoạn nền nhân 2–3 lần, nên không còn rẻ.
- **Gắn câu lật vẫn có thể ra mâu thuẫn.** Ở Quan Lộc, câu trước nói Triệt "đỡ cho cái tốt", câu lật ngay sau lại nói Triệt "ghìm luôn sao chủ". Hai ý nay nằm chung một đoạn và có câu dẫn, nên đọc ra như nhận định hai mặt chứ không còn như ba khối cãi nhau. Nhưng nội dung trái chiều vẫn còn nguyên.
- **Khử trùng chỉ chạy trong một cung.** Giữa các cung, và giữa một cung với mục đại vận, vẫn trùng ý. Ví dụ: Hoá Lộc ở Quan Lộc xuất hiện ở cung, ở đại vận 43–52 và ở năm 2026, ba lần với ba câu khác nhau.
- **Phán quyết theo khuôn (cung × bậc) vẫn có thể lệch tông với ý chính của cách cục.** Huynh Đệ: nhãn "Yếu" nhưng ý chính là "vòng anh em rộng".
- **Khung cung vẫn đều tăm tắp:** phán quyết → câu mở → 5 ô → cách cục → biến điệu → lật → hook. Hết lặp nguyên văn, nhưng nhịp đọc vẫn lộ là ghép.
- **Chi phí thư viện tăng.** Mỗi khoá nền nay cần 3 giọng câu mở. Khối đại vận và vận hạn cần tới 4 biến thể theo tuổi. Hook cần 2–3 biến thể. Ước lượng ở mục 7 tăng khoảng 20–30%, lên khoảng **3.600–4.500 khối**.

## v3 — lá khó

**Cách chọn lá số.** Tôi quét bằng engine theo thứ tự ngày dương từ 01/01/1960 tới 31/12/2005. Mỗi ngày thử 12 giờ, mỗi giờ lấy lúc giờ:30 (Tý = 0:30, Sửu = 1:30, …). Lá được chọn là lá đầu tiên đạt bậc điều kiện cao nhất, nên kết quả tất định.
- **Lá A — Nữ, 27/12/1962 dương lịch, 9:30 (giờ Tỵ)**, file `luan-giai-1962-12-27-ty-nu.md`. Âm lịch 1/12 Nhâm Dần. Điều kiện (bậc cao nhất, gặp ở lá thứ 13.098 của lượt quét): Mệnh có nhãn **Xấu rõ** (w = −2,6), Mệnh và tam phương có ít nhất 4 sát tinh (Hỏa, Linh, Địa Kiếp, Đà La), có Hoá Kỵ trong tam phương (Vũ Khúc hoá Kỵ ở Thiên Di). Mệnh tại Thân là Phá Quân hãm; engine bắt cách "Nhất Sinh Cô Bần".
- **Lá B — Nam, 04/01/1960 dương lịch, 9:30 (giờ Tỵ)**, file `luan-giai-1960-01-04-ty-nam.md`. Âm lịch 6/12 Kỷ Hợi. Điều kiện (bậc cao nhất, lá thứ 42): Mệnh **vô chính diệu** tại Thân, có **Triệt** ở Mệnh, và Thân cư Phu Thê **cũng vô chính diệu**. Trường hợp Thân đồng cung Mệnh không được tính là "Thân cũng vô chính diệu".

**Số đo tái dùng (bước 2: chạy bộ ghép v2 nguyên trạng, trước khi viết gì thêm).**

| | Lá A: cần / có sẵn / thiếu | Lá B: cần / có sẵn / thiếu |
|---|---|---|
| Nền | 12 / 0 / 12 (0%) | 12 / 0 / 12 (0%) |
| Cách cục | 9 / 1 / 8 (11%) | 14 / 2 / 12 (14%) |
| Biến điệu | 14 / 1 / 13 (7%) | 14 / 1 / 13 (7%) |
| Nối (phán quyết, hook, lật, tổng quan) | 31 / 14 / 17 (45%) | 28 / 16 / 12 (57%) |
| Vận hạn (đại vận, năm xem) | 30 / 16 / 14 (53%) | 34 / 12 / 22 (35%) |
| **Tổng** | **96 / 32 / 64 (33%)** | **102 / 31 / 71 (30%)** |

Bảng trên tính cả **13 cách cục do engine đặt tên mà bảng meta không có**: A thiếu 4, B thiếu 9. Bộ ghép v2 **bỏ qua những cách này mà không báo lỗi**. Nếu không tính chúng, lần chạy đầu chỉ ra 92/32/60 (A) và 96/31/65 (B).

Tầng nền và tầng biến điệu gần như không dùng lại được gì từ lá 1984. Các khối nối và vận hạn chung chung thì dùng lại được một nửa.

**Đã viết thêm:**
- **121 khối mới:** nền 24, cách cục 19, biến điệu 23, phán quyết 9, hook 9 (mỗi khối 2 biến thể), tổng quan 7, đại vận/vận hạn 23, năm xem 7.
- **13 dòng meta** cho cách cục engine. Bảng meta được dời từ `ghep.mjs` sang `thu-vien.json`, mục `meta_cach_engine`.
- **5 biến thể/trường** thêm vào khối cũ: `flag|🔴` bản thiếu niên, `cung|Quan Lộc` bản lão niên, `lat` của Triệt Đáo Kim Cung, `van_dau` của Lộc Tồn và của Phúc Tinh Thủ Mệnh.

Thư viện nay có **234 khối, khoảng 20.300 chữ**.

**Sửa bộ ghép** (cả 4 mục đều không làm đổi bản 1984):
- (a) Năm xem trước đây lấy cung "lưu đại hạn" mà gọi là "đại vận đang đứng". Ở lá 1984 hai cung này trùng nhau nên v1/v2 không lộ; ở lá B chúng khác nhau, câu sẽ sai. Đã sửa.
- (b) Engine đặt cách "Phủ Ấn Củng Thân" vào cung tên "Thân" (tức cung an Thân). Bộ ghép cũ không khớp được tên này với cung nào. Đã sửa.
- (c) Ô thời điểm có thêm biến thể theo điểm đại vận: `co_dv_thap` khi điểm < 5, `co_dv_cao` khi điểm ≥ 6, `co_dv_mot` khi chỉ có phía đỉnh. Phía "đáy" chỉ được dùng khi điểm thấp hơn phía đỉnh. Lá A có "đỉnh" sự nghiệp chỉ 3,1/10; không có biến thể thì câu sẽ là "đỉnh cao nhất… 3,1".
- (d) Độ sáng không còn bị lặp ("vượng/vượng" → "vượng").

**Xưng hô theo giới.** Biến `{xung}`/`{Xung}` đổi tên thành `{ban}`/`{Ban}`, **38 chỗ** trong thư viện. Khối mới viết thẳng bằng biến này. Thư viện vốn không có chữ "anh" viết cứng nào dùng để gọi người đọc: các khối đã dùng biến từ v1, nên đây chỉ là đổi tên, không phải sửa nghĩa. Lá A ra "chị" và "chồng", không câu nào gọi nhầm. **Bản 1984 chạy lại giống hệt v2, so từng byte**, kể cả sau khi chạy Prettier.

**Kết quả kiểm cả hai lá:** câu lặp nguyên văn = 0, nhãn thô = 0, thiếu khối = 0, "không tự nói năm" = 0. Không khối nào bị lọc bỏ vì thiếu bản đúng tuổi. Lá A dài **6.142 chữ**, lá B **5.972 chữ**. ESLint không có error.

**Nhận xét trung thực:**
1. **Lá xấu nói thẳng mà không doạ được, nhưng nhờ người viết khối chứ không nhờ luật ghép.** Cách "Nhất Sinh Cô Bần" được viết là "không phải số nghèo định sẵn, mà là kiểu đời không có đệm", kèm hai việc làm cụ thể. Lần ghép đầu, lời khuyên của khối cách cục trùng ý với ô nền ("một nghề có tay nghề thật", "khoản để dành không đụng tới"), tôi phải viết lại khối cách cục. Hai khối cùng cung vẫn có thể khuyên giống nhau; khử trùng theo chủ đề không bắt được trùng **lời khuyên**. Cụm "giữ giấy tờ" xuất hiện 7 lần ở lá A.
2. **Vô chính diệu ổn ở tầng nền, đuối ở tầng biến điệu.** Mọi khối nền vô chính diệu đều nói rõ là mượn sao cung đối diện (xung chiếu) để luận. Nhưng ở Mệnh lá B, khối biến điệu `tt|Triệt|Mệnh` viết Triệt là xấu ("tiềm năng bị kìm"), trong khi engine và cổ thư nói Triệt ở Mệnh vô chính diệu là **cứu giải**. Khoá biến điệu không biết cung có vô chính diệu hay không, nên cần thêm một chiều khoá nữa. Còn cách cục "Mệnh Vô Chính Diệu" (trung, 3 điểm) của engine thì không được bộ chọn lấy, vì luật chọn khối thứ hai ưu tiên khối cùng chiều với khối đầu.
3. **Dữ liệu engine lọt thẳng ra bản luận.** Engine xếp bộ sao Mệnh của lá A là "Tử – Phủ – Vũ – Tướng" dù Mệnh là Phá Quân, nên câu đại vận "cùng nhóm với bộ sao Mệnh (Tử – Phủ – Vũ – Tướng)" đọc như sai. Bộ ghép không có lớp nào để nghi ngờ số của engine; đúng luật, nhưng người đọc sẽ thấy vô lý.
4. **Khối chung vẫn mang giả định ngầm về khối đứng cạnh.** Khối "Lộc Tồn" (Phu Thê) mở bằng "Thêm sao giữ của…", vì ở lá 1984 nó đứng sau một cách cục khác. Ở lá B nó đứng đầu cung, nên chữ "Thêm" thành vô nghĩa. Tôi phải thêm biến thể `van_dau`. Loại lỗi này chỉ lộ ra khi đổi lá số, và chưa có bộ dò nào bắt được.
5. **Câu chữ khuôn vẫn lộ:** "Ở đây Thân gánh đỡ cho Mệnh: cung Mệnh chỉ xấu rõ, nhưng cung an Thân lên tới trung bình" đọc rất máy. Lá A có 21 lần chữ "sách", lá B có 28 lần, và "thế tam hợp" xuất hiện 7–8 lần mỗi bài.

**Ước lượng quy mô, chỉnh theo tỉ lệ tái dùng đo được.**
- Sau khi viết đủ cho 3 lá (234 khối), tôi chạy 5 lá ngẫu nhiên. Tỉ lệ dùng lại ở lần chạy đầu là **46–54%**. Theo tầng: nền **0%** (0/60), cách cục 23%, biến điệu 17%, nối 68%, vận hạn 81%.
- Như vậy tầng nối và vận hạn bão hoà nhanh: khoảng 250 khối nối và khoảng 300–450 khối vận hạn (tính cả bản theo tuổi) là đủ.
- Phần đắt nằm ở ba tầng không dùng lại được:
  - **nền: 1.728 khoá, bắt buộc viết hết**, khoảng 600 nghìn chữ nếu mỗi khoá có 3 giọng câu mở;
  - **cách cục: 450–1.100 khối**, chưa bão hoà;
  - **biến điệu: khoảng 470 khối** nếu khoá không có địa chi. Nếu thêm chiều "cung vô chính diệu" và các ngoại lệ theo địa chi thì vào khoảng 1.000–5.000.
- **Tổng ước lượng: khoảng 3.300–4.500 khối, 750–900 nghìn chữ.** Số khối giữ nguyên như ước lượng v2; số chữ tăng lên vì mỗi khoá nền cần nhiều giọng câu mở và mỗi khối vận hạn cần nhiều bản theo tuổi.
- Chi phí thực đo ở vòng này: mỗi lá số mới chạm vào khoảng 60–70 khối chưa có, tức khoảng 5.000 chữ phải viết và soát. Con số này chỉ giảm mạnh khi tầng nền đã viết gần đủ 1.728 khoá.

## v4

Tách module (`composer/`), báo cáo 24 chương, nơi sinh, ngân sách cụm, lint vị trí, chiều "cung trống chính tinh". `ghep.mjs` chỉ còn là CLI. Kiểm: `node _thu-nghiem/rule-based/kiem.mjs` (thêm `--ghi` để ghi các bản `…-v4.md/.json`); lint riêng: `node _thu-nghiem/rule-based/lint.mjs`. Bản v1–v3 giữ nguyên để so.

**Module.** `composer/engine.mjs` (`loadEngine(rootOrFiles)`, nạp bằng `new Function` như cũ, nhận thư mục repo hoặc object nguồn đã đọc) · `composer/compose.mjs` (`compose(birth, { library, namXem, engine? })`, hàm thuần, mọi bộ đếm nằm trong thân hàm, không đọc đồng hồ/file) · `composer/lint.mjs` · `composer/ngan-sach.mjs` · `composer/chuong.mjs`. `namXem` truyền vào, không còn dùng `lib/engine/namxem.ts` (CLI mới đọc đồng hồ). `kiem.mjs` kiểm hai lần chạy (bản sao thư viện, engine nạp lại) ra cùng từng byte.

**1. Chiều "cung trống chính tinh".** Khoá biến điệu thêm tầng `…|VCD` tra TRƯỚC khi cung không có chính tinh; Tuần/Triệt dùng khoá `tt|*|<cung>|VCD` và `tt|*|VCD` với chỗ trống `{tt}`. Viết 7 khối: Tuần/Triệt ở Mệnh, Phúc Đức, Quan Lộc, Tài Bạch và một khối chung cho cung khác; Địa Không và Địa Kiếp ở Mệnh trống (hai mặt, theo cổ thư). Căn cứ: `chunks_all#83`, `#104`; `cach_cuc_all` "Mệnh vô chính diệu đắc tam không…", "Phi yểu tắc bần", "Ngộ Không", "Vô Chính diệu có Tuần, Triệt…" (Phúc Đức), "Tuần, Triệt án ngữ" (Tài Bạch). Lá B (04/01/1960): Triệt ở Mệnh trống nay đọc là cứu giải, hết câu "tiềm năng bị kìm"; đối chứng bỏ khối VCD thì câu cũ quay lại (kiểm tự động). Quét 300 lá ngẫu nhiên: cả 7 khối đều có lá chạm tới (khối chung 95 lần).

**2. Ngân sách cụm.** Đếm n-gram 2–5 âm tiết trong một bản; cụm có tên riêng engine điền (sao, cung, chi), từ chủ đề (cha mẹ, vợ chồng…) và từ ghép chứa âm tiết đắt ("ngân sách", "sổ sách") được ngắt ra, không tính. Trần chung: 8 / 5 / 4 / 3 cho n = 2 / 3 / 4 / 5; cụm đắt có trần riêng trong `_ngan_sach.cum` (sách 11, giấy tờ 3, thế tam hợp 3, mức vừa 7, va chạm 6…). Bộ ghép chọn biến thể ít vượt nhất, bỏ câu phụ (hook, mệnh đề lật gắn, câu nối) nếu vẫn vượt, và có luật **đổi chữ đồng nghĩa** (`_ngan_sach.thay_the`: "sách nói" → "cổ thư/lời xưa/người xưa…", "thế tam hợp" → "thế ba cung hợp lại"…, "giấy tờ" → "hồ sơ/văn bản", "đại vận về cung" → "vận đi tới cung"…). Đây là phần tôi thêm ngoài đề: viết biến thể cho từng khối cố định thì quá nhiều, nên bộ ghép đổi chữ khi cụm hết trần. Chỉ đổi chữ, không đổi nghĩa, nhưng mới kiểm bằng mắt trên 4 bản chứ chưa kiểm ngữ pháp trên mọi tổ hợp. Số đo (bản v3 lá 1962 → v4 cùng lá): sách 24 → 11, thế tam hợp 8 → 3, giấy tờ 7 → 3; bộ dò chạy ngược trên bản v3 cũ bắt đúng cả ba. Script in thống kê sau mỗi lần ghép (stderr), `--log` ghi đủ.

**3. Lint vị trí.** `lint.mjs`: khối mở bằng từ nối giả định có khối trước (Thêm, Ngoài ra, Cũng, Còn, Mặt khác, Bên cạnh đó, Có điều, Nhưng…) phải có `<trường>_dau` (câu mở khi đứng ĐẦU cung/đại vận/năm), và `_dau` không được tự mở bằng từ nối. Lần chạy đầu bắt 16 chuỗi ở 10 khối (2 biến điệu "Thêm sao lửa", 7 câu lật R1/R3/R4, 1 khối vận hạn) cộng 1 báo oan ("Ngoài xã hội" — giới từ, đã bỏ "Ngoài" đứng một mình khỏi danh sách). Đã viết bản `_dau` cho cả 10; bộ ghép chọn theo vị trí thật. Kiểm: đột biến "Thêm…" bị bắt; mọi cung của 4 lá không có đoạn động đầu tiên nào mở bằng từ nối.

**4. 24 chương** (`composer/chuong.mjs`, khớp `lib/pdf/phan-labels.ts`; `kiem.mjs` đọc chính file TS để đối chiếu): 1 Tổng Quan · 2–13 mười hai cung theo đúng thứ tự trong PHAN_LABELS (Cung Mệnh, Phụ Mẫu, Phúc Đức, Điền Trạch, Quan Lộc, Nô Bộc, Thiên Di, Tật Ách, Tài Bạch, Tử Tức, Phu Thê, Huynh Đệ) · 14 Tổng Quan Đại Vận · 15–23 chín đại vận · 24 Lưu Niên (năm xem). Chương 14 là khối mới: bảng 9 vận từ engine, hình đường điểm (tăng, giảm, đỉnh giữa, đáy giữa, lồng chộn, phẳng), đỉnh và đáy (đã qua / đang đi / còn ở trước), vận đang đi theo mức điểm. Viết 15 khối `dv_tq`. JSON `{ meta, chapters: [{ n, key, title, markdown }] }`.

**5. Nơi sinh.** `giaiNoiSinh`: sinh ở VN (hoặc bỏ trống) đi đúng đường cũ `VnTimezone.toVnHour(…, 420, …)`, lịch `vn`; nơi khác đi `NoiSinh.quyDoi`, đưa ngày/giờ/lịch quy đổi vào engine. CLI: `ghep.mjs 23 11 1984 14 30 nam TW Asia/Taipei`. Lá Đài Bắc: nam, 23/11/1984 14:30 giờ Đài Bắc; âm lịch Đài Loan là 1/10 Giáp Tý, còn lịch VN cho 1/11, cùng ngày dương mà lệch một tháng. Chọn lá bằng cách quét mọi ngày 1960–2005 mà lịch cn ≠ vn, mỗi ngày 12 giờ × 2 giới (12.648 lá, chạy đủ bộ ghép), lấy lá ít khối thiếu nhất (7).

**Kết quả kiểm 4 lá (NAM_XEM = 2026):**

| Lá | thiếu | câu lặp nguyên văn | cụm vượt ngân sách | lint vị trí | chữ | khối dùng |
|---|---|---|---|---|---|---|
| Nam 09/05/1984 1:45 | 0 | 0 | 0 | 0 | 8.004 | 106 |
| Nữ 27/12/1962 9:30 | 0 | 0 | 0 | 0 | 6.354 | 100 |
| Nam 04/01/1960 9:30 | 0 | 0 | 0 | 0 | 6.286 | 105 |
| Nam 23/11/1984 14:30 Đài Bắc | 0 | 0 | 0 | 0 | 7.949 | 107 |

Đã viết thêm **29 khối** (thư viện 234 → 263 khối, +3.429 chữ): VCD 7 · tổng quan đại vận 15 · lá Đài Bắc 7 (3 cách cục, 4 sát tinh), cộng bản `_dau` cho 10 khối cũ.

**Bản 1984 đổi so với v2** (290/343 câu giữ nguyên; 53 câu đổi hoặc bỏ, 61 câu mới): (a) cấu trúc: chia 24 chương, chương 14 mới (7 câu), dòng "Cung đóng tại…" thay tiêu đề cung; (b) ngân sách cụm đổi chữ ở khoảng 45 câu ("sách nói" → "cổ thư/lời xưa/người xưa/cổ nhân/các thầy xưa…", "thế tam hợp" → "thế ba cung hợp lại / thế hợp ba cung", "giấy tờ" → "hồ sơ / văn bản", "va chạm" → "xích mích", "mức vừa" → "mức trung bình/tầm trung"), nghĩa không đổi; (c) chiều VCD không làm đổi lá này: Triệt ở Nô Bộc trống đã bị khử trùng nhường cho "Tuần Triệt Nô Bộc" như v2 (khối VCD vẫn được tra); (d) không còn câu phụ nào bị bỏ.

**Còn đuối.**
- Ngân sách là hiệu chỉnh trên các lá test: trần "sách" chạm đúng 11/11 ở cả 4 lá. Quét 400 lá ngẫu nhiên (hạt giống cố định): 4 lá (1%) còn vượt một cụm ("giữ nhịp là thắng", "mười năm", "mức trung bình", "cung vận"), 9 câu phụ bị bỏ; trung bình một lá ngẫu nhiên còn thiếu 43 khối, nên chưa lá nào ngoài 4 lá test chạy được mà không viết thêm.
- Đổi chữ đồng nghĩa là che triệu chứng: văn gốc vẫn dày "sách nói/cổ thư nói"; chữ khác đi nhưng nhịp "X nói/ghi/xếp…" vẫn như cũ. Muốn sâu hơn phải thêm biến thể câu cho từng khối.
- Chương 14 nói theo điểm engine; một worker khác đang sửa `getBoSao` làm đổi điểm và bộ sao của đại vận, nên bảng và đỉnh/đáy sẽ đổi theo (chữ vẫn đúng vì chỉ đọc `scoring`). Điểm hiển thị dạng "8.7" (dấu chấm), chưa theo ngôn ngữ.
- VCD mới phủ Tuần/Triệt (5 khối) và Không/Kiếp ở Mệnh. Kình, Đà, Hỏa, Linh và tứ hoá ở cung trống chưa có tầng riêng; chưa có chiều VCD cho phán quyết và nền. Cách cục "Mệnh vô Chính diệu" của engine vẫn không được chọn khi có cách khác điểm cao hơn.
- Vẫn chỉ tiếng Việt; danh sách từ nối của lint là tiếng Việt, bản dịch 8 ngôn ngữ cần lint riêng.

**v4b (engine `getBoSao` mới: bộ chính tinh tính trên cung + 2 tam hợp, nhóm đông sao nhất).** Nhóm Sát-Phá-Tham-Liêm giờ xuất hiện thật, nên viết đủ 16 cặp `dai_van :: bo|A>B` (thêm 11 khối, kèm biến thể theo tuổi cho hai cặp cùng nhóm SPT>SPT, CN>CN; căn cứ bảng `SCORE_BO` của engine và đặc tả RAG). `kiem.mjs` có thêm mục quét 300 lá × 9 vận khẳng định mọi khoá `bo|…` có khối (gặp đủ 16 khoá). Bản 1984 so với v4 trước khi sửa engine: 5 câu đổi hoặc bỏ, 7 câu mới (346/351 câu giữ nguyên), toàn ở các mục đại vận có câu nói về bộ sao.
