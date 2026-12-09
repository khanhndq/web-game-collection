# Luật game cờ thú (Jungle Chess / Dou Shou Qi)

- Phiên bản: `jungle-vn-mvp-v1`
- Phạm vi: luật chơi, đặc tả engine và kiểm thử cho game 2D web/mobile.
- Hai phe: Đỏ (`red`) và Xanh (`blue`). Đỏ đi trước (quy ước sản phẩm).
- Bộ quân sử dụng Chó bậc 4, Sói bậc 3, đồng bộ với asset đã thiết kế và thứ hạng trong bài hướng dẫn Thế Giới Di Động.

> Cờ thú có nhiều biến thể. Tài liệu chốt một ruleset cụ thể để lập trình nhất quán; không tuyên bố là luật thi đấu quốc tế duy nhất. Bài Thế Giới Di Động chỉ truy cập được qua đoạn trích tìm kiếm trong lần đối chiếu này; các quy tắc còn lại được đối chiếu nguồn bổ sung ở cuối tài liệu.

## 1. Mục tiêu

Hai người thay phiên di chuyển một quân. Mỗi bên có 8 quân khác nhau, tất cả đều được nhìn thấy. Thắng khi đưa bất kỳ quân nào vào hang đối phương, ăn hết quân đối phương hoặc khiến đối phương không còn nước đi hợp lệ (quy ước ruleset này). Không có chiếu tướng, phong cấp, nhập thành hay yếu tố ngẫu nhiên.

## 2. Bàn cờ

Bàn cờ có 7 cột, 9 hàng, tổng cộng 63 ô. Quân đứng ở tâm ô, không đứng trên giao điểm.


| Địa hình | Số ô | Chức năng                     |
| -------- | ----: | ----------------------------- |
| Đất      | 43   | Di chuyển thông thường        |
| Nước     | 12   | Hai hồ, mỗi hồ 2 cột × 3 hàng |
| Bẫy      | 6    | Ba bẫy bảo vệ mỗi hang        |
| Hang     | 2    | Mục tiêu chiếm đóng           |


### 2.1. Hệ tọa độ

- Cột `x = 0..6` tương ứng `a..g`, từ trái sang phải.
- Hàng `y = 0..8` từ trên xuống dưới; ký hiệu hàng trên bàn là `9-y`.
- Xanh ở phía trên, Đỏ ở phía dưới.
- Hai hồ: `x ∈ {1,2,4,5}` và `y ∈ {3,4,5}`.
- Hang Xanh: `d9` (3,0); hang Đỏ: `d1` (3,8).
- Bẫy Xanh: `c9,e9,d8`; bẫy Đỏ: `c1,e1,d2`.

```
      a b c d e f g
  9   . . t H t . .
  8   . . . t . . .
  7   . . . . . . .
  6   . ~ ~ . ~ ~ .
  5   . ~ ~ . ~ ~ .
  4   . ~ ~ . ~ ~ .
  3   . . . . . . .
  2   . . . t . . .
  1   . . t H t . .
```

`.` đất; `~` nước; `t` bẫy; `H` hang. Chủ sở hữu hang và bẫy được xác định bằng tọa độ, không dựa vào quân đang chiếm ô.

## 3. Quân cờ và vị trí ban đầu


| Rank | Quân  | ID         | Xanh | Đỏ  |
| ----: | ----- | ---------- | ---- | --- |
| 8    | Voi   | `elephant` | g7   | a3  |
| 7    | Sư tử | `lion`     | a9   | g1  |
| 6    | Hổ    | `tiger`    | g9   | a1  |
| 5    | Báo   | `leopard`  | c7   | e3  |
| 4    | Chó   | `dog`      | b8   | f2  |
| 3    | Sói   | `wolf`     | e7   | c3  |
| 2    | Mèo   | `cat`      | f8   | b2  |
| 1    | Chuột | `rat`      | a7   | g3  |


```
      a   b   c   d   e   f   g
  9   B7  .   t   H   t   .   B6
  8   .   B4  .   t   .   B2  .
  7   B1  .   B5  .   B3  .   B8
  6   .   ~   ~   .   ~   ~   .
  5   .   ~   ~   .   ~   ~   .
  4   .   ~   ~   .   ~   ~   .
  3   R8  .   R3  .   R5  .   R1
  2   .   R2  .   t   .   R4  .
  1   R6  .   t   H   t   .   R7
```

`B` = Xanh, `R` = Đỏ, số = rank. Hai đội đối xứng qua phép quay 180°.

## 4. Di chuyển thông thường

- Mỗi lượt chọn đúng một quân thuộc phe đang đi.
- Bước một ô theo một trong bốn hướng trực giao: lên, xuống, trái, phải.
- Không đi chéo, không đứng yên, không vượt biên, không chồng quân cùng phe.
- Có thể bước lên bẫy của cả hai bên; không bao giờ được vào hang của mình.
- Nếu đích có quân địch, chỉ đi được khi thỏa điều kiện ăn quân.
- Chuột được xuống nước; các quân còn lại không được dừng ở ô nước.
- Sư tử và Hổ có thêm nước nhảy sông (mục 6).

## 5. Ăn quân

Quân tấn công thay thế quân bị ăn tại ô đích. Quân bị ăn bị loại khỏi bàn, không hồi sinh. Rank là thứ hạng, không phải điểm tích lũy hay máu.

### 5.1. Bảng ăn quân trên cạn

Bảng áp dụng khi đích không phải quân địch bị suy yếu bởi bẫy của mình.


| Quân tấn công | Rank quân địch có thể ăn |
| ------------- | ------------------------ |
| Voi (8)       | 2–8                      |
| Sư tử (7)     | 1–7                      |
| Hổ (6)        | 1–6                      |
| Báo (5)       | 1–5                      |
| Chó (4)       | 1–4                      |
| Sói (3)       | 1–3                      |
| Mèo (2)       | 1–2                      |
| Chuột (1)     | 1, 8                     |


Hai quân cùng hạng có thể ăn nhau. Không bắt buộc ăn khi có cơ hội.

### 5.2. Chuột và Voi

Chuột trên cạn có thể ăn Voi trên cạn ở ô kề hợp lệ. Voi không ăn được Chuột bình thường. Trong ruleset này, Voi được ăn Chuột địch đang đứng trên bẫy của phe Voi; ngoại lệ bẫy ưu tiên hơn ngoại lệ Voi–Chuột.

### 5.3. Ranh giới nước–đất

- Chuột có thể bước giữa nước và đất nếu ô đích trống.
- Không được ăn quân qua bờ sông theo bất kỳ chiều nào, kể cả Chuột ăn Chuột hoặc Chuột ăn Voi.
- Hai Chuột ở các ô nước kề nhau có thể ăn nhau.
- Quy tắc ranh giới được áp dụng cho ô xuất phát và ô đích; nhảy sông là nước đi từ đất đến đất.

## 6. Nhảy sông

Sư tử và Hổ được nhảy ngang hoặc dọc từ bờ này đến ô đất đầu tiên ở bờ đối diện. Không nhảy chéo, không được tự chọn khoảng cách, không nhảy qua dải đất giữa hai hồ.

Ví dụ: `a5 → d5` vượt hai ô nước `b5,c5`; `b7 → b3` vượt ba ô nước `b6,b5,b4`.

Nếu bất kỳ ô nước nào trên đường nhảy có quân (thực tế chỉ có Chuột), nước nhảy bị chặn, bất kể quân cùng phe hay khác phe. Chuột ở hồ bên kia hoặc ngoài đường nhảy không chặn. Ô hạ cánh có thể trống hoặc có quân địch ăn được, nhưng không được có quân mình.

Thuật toán: với từng hướng, nếu ô kề là nước và quân là Sư tử/Hổ, tiến con trỏ qua các ô nước liên tiếp; nếu gặp quân trên nước, loại nước đi; lấy ô không phải nước đầu tiên làm đích, kiểm tra biên, hang, quân và luật ăn.

## 7. Bẫy và hang

### 7.1. Bẫy

Bẫy của mình không làm suy yếu quân mình. Quân địch đứng trên bẫy của mình trở thành mục tiêu rank hiệu dụng 0 khi bị tấn công; mọi quân mình đều có thể ăn nếu nước đi hợp lệ. Bẫy không tự động loại quân, không giữ chân quân, không tạo lượt miễn phí.

Quy ước MVP: khi quân đang trên bẫy địch đi ra khỏi bẫy, nó có thể ăn quân theo rank gốc ngay trong nước rời bẫy. Rank suy yếu chỉ dùng để xác định khả năng bị ăn tại ô đích; không ghi đè rank gốc trong state. Một số phiên bản khác cấm quân bị bẫy ăn cho đến khi đã rời bẫy.

### 7.2. Hang

- Không được bước vào hang của chính mình.
- Bất kỳ quân nào vào hang địch đều thắng ngay, không phụ thuộc rank.
- Không cần ăn hết quân đối phương trước khi chiếm hang.
- Hang không phải một quân cờ; không có HP hay cơ chế chiếm đóng nhiều lượt.

## 8. Kết thúc trận


| Tình huống                                      | Kết quả                        |
| ----------------------------------------------- | ------------------------------ |
| Quân vào hang địch                              | Phe thực hiện nước đi thắng    |
| Đối phương không còn quân                       | Phe còn quân thắng             |
| Đối phương không có nước hợp lệ                 | Phe đối diện thắng             |
| Đầu hàng                                        | Phe còn lại thắng              |
| Hết giờ (chế độ có đồng hồ)                     | Phe còn lại thắng              |
| Hai bên đồng ý hòa                              | Hòa                            |
| Cùng thế cờ và cùng lượt đi xuất hiện lần thứ 3 | Hòa, nếu bật luật chống lặp    |
| 100 lượt đơn liên tiếp không ăn quân            | Hòa, nếu bật giới hạn không ăn |


Hai luật hòa tự động là lựa chọn sản phẩm cho online MVP, không phải quy tắc phổ quát của cờ thú. Mặc định bật cả hai; 100 lượt đơn = 50 lượt của mỗi bên. Khởi tạo lịch sử với thế cờ đầu tiên. Reset đếm không ăn về 0 khi có bắt quân. Ưu tiên thắng do chiếm hang, hết quân hoặc hết nước trước khi xét hòa tự động. Không cho phép đi tiếp sau khi trận kết thúc.

## 9. Data model (TypeScript)

```
type Side = 'red' | 'blue';
type Animal = 'elephant' | 'lion' | 'tiger' | 'leopard' |
  'dog' | 'wolf' | 'cat' | 'rat';
type Pos = { x: number; y: number };
type Terrain = { kind: 'land' | 'water' } |
  { kind: 'trap' | 'den'; owner: Side };
type Piece = { id: string; side: Side; animal: Animal };
type Move = { from: Pos; to: Pos };
type LegalMove = Move & { kind: 'step' | 'jump'; captureId?: string; path: Pos[] };
type Result = { winner: Side | null; reason: 'den' | 'elimination' |
  'no_legal_moves' | 'resignation' | 'timeout' | 'agreement' |
  'repetition' | 'no_capture_limit' };
type Ruleset = {
  id: 'jungle-vn-mvp-v1';
  repetitionLimit: 3 | null;
  noCapturePlyLimit: number | null;
};
type GameState = {
  board: (Piece | null)[][]; // board[y][x], 9 rows × 7 columns
  turn: Side;
  ply: number;
  noCapturePly: number;
  positionCounts: Record<string, number>;
  rules: Ruleset;
  result: Result | null;
};
const RANK: Record<Animal, number> = {
  elephant: 8, lion: 7, tiger: 6, leopard: 5,
  dog: 4, wolf: 3, cat: 2, rat: 1
};
const DIRECTIONS = [[0,-1],[0,1],[-1,0],[1,0]] as const;
```

Terrain là lớp tĩnh, độc lập với occupancy. Không xóa bẫy hoặc nước khi quân đi qua. `positionKey` mã hóa thứ tự 63 ô bằng phe + loại thú (hoặc ô trống), kèm phe đến lượt; không gồm đồng hồ, bộ đếm, UI selection hoặc ID phiên bản quân. Nếu lưu nhiều ruleset, namespace khóa theo ruleset.

## 10. Game engine API


| Function                                     | Trách nhiệm                                 |
| -------------------------------------------- | ------------------------------------------- |
| `initializeGame(rules)`                      | Khởi tạo terrain, 16 quân, lượt Đỏ, history |
| `getTerrain(pos)`                            | Trả về địa hình và owner nếu có             |
| `getLegalMoves(state, from)`                 | Sinh các bước và cú nhảy hợp lệ của quân    |
| `getAllLegalMoves(state)`                    | Sinh toàn bộ nước đi của phe đến lượt       |
| `getJumpDestination(state, from, direction)` | Quét các ô nước, kiểm tra đường nhảy        |
| `getDefensiveRank(piece, pos)`               | Rank 0 nếu quân đứng trên bẫy địch          |
| `canCapture(state, from, to)`                | Kiểm tra phe, ranh giới nước, bẫy, rank     |
| `validateMove(state, move)`                  | Đối chiếu nước đi với tập legal moves       |
| `applyMove(state, move)`                     | Trả state mới, không sửa state cũ           |
| `getPositionKey(state)`                      | Mã hóa thế cờ để phát hiện lặp              |
| `getGameResult(state, lastMove)`             | Kiểm tra điều kiện kết thúc                 |
| `undoMove()`                                 | Khôi phục snapshot đầy đủ (offline/debug)   |


### 10.1. Pseudocode: xác thực ăn quân

```
canCapture(state, from, to):
  attacker = pieceAt(from)
  defender = pieceAt(to)
  if attacker == null or defender == null: return false
  if attacker.side == defender.side: return false
  if isWater(from) != isWater(to): return false
  if isTrap(to) and owner(to) == attacker.side: return true
  if attacker.animal == elephant and defender.animal == rat: return false
  if attacker.animal == rat and defender.animal == elephant: return not isWater(from)
  return rank(attacker) >= rank(defender)
```

`canCapture` chỉ xử lý luật ăn, không tự xác thực hình học đường đi; bắt buộc gọi trong quá trình sinh nước đi hợp lệ. Với đích trống, bỏ qua hàm này.

### 10.2. Pipeline xử lý nước đi

```
1. Từ chối nếu game đã kết thúc, tọa độ sai, nguồn trống hoặc sai phe.
2. Sinh tất cả đích hợp lệ từ nguồn (bước đơn / nhảy sông).
3. Lọc đích ngoài bàn, hang mình, quân cùng phe, ăn không hợp lệ.
4. Nếu move.to không thuộc tập đích: reject, giữ nguyên state.
5. Sao chép state, di chuyển quân, loại quân địch tại đích nếu có.
6. Tăng ply; reset hoặc tăng noCapturePly.
7. Đổi lượt; ghi positionKey mới và tăng số lần xuất hiện.
8. Xét thắng: hang địch -> hết quân -> phe đến lượt hết nước.
9. Nếu chưa thắng, xét hòa lặp / giới hạn không ăn.
10. Trả state mới cùng event di chuyển, ăn quân, kết thúc nếu có.
```

Tách helper sinh nước đi nội bộ khỏi việc kiểm tra `result` để tránh gọi đệ quy khi xét hết nước. Undo phải khôi phục cả board, turn, counters, result, repetition map và clock nếu có. Không cho undo trong ranked online trừ cơ chế riêng được hai bên chấp thuận.

## 11. Test cases bắt buộc

Các trường hợp bên dưới dùng board fixture tùy chỉnh nếu không phải trạng thái khởi tạo. Mặc định các ô không đề cập đều trống; khi kiểm tra nhiều lượt, bố trí thêm quân dự phòng để tránh kết thúc sớm ngoài mục đích test.


| ID  | Trường hợp                                     | Kết quả mong đợi                                |
| --- | ---------------------------------------------- | ----------------------------------------------- |
| T01 | Khởi tạo board                                 | 63 ô, 16 quân, Đỏ đi trước                      |
| T02 | Kiểm tra terrain                               | 43 đất, 12 nước, 6 bẫy, 2 hang                  |
| T03 | Xoay tọa độ mỗi quân 180°                      | Khớp quân cùng loài phe kia                     |
| T04 | Mèo `a3→a4` ô trống                            | Hợp lệ                                          |
| T05 | Mèo `a3→b4`                                    | Không hợp lệ (chéo)                             |
| T06 | Voi `a3→a5`                                    | Không hợp lệ (hai bước)                         |
| T07 | Đi ra ngoài bàn hoặc from=to                   | Không hợp lệ                                    |
| T08 | Chọn quân khác phe                             | Không hợp lệ                                    |
| T09 | Ô đích có quân mình                            | Không hợp lệ                                    |
| T10 | Chó ăn Sói trên cạn                            | Hợp lệ                                          |
| T11 | Sói ăn Chó trên cạn                            | Không hợp lệ                                    |
| T12 | Hai Hổ ăn nhau trên cạn                        | Hợp lệ                                          |
| T13 | Chuột ăn Voi trên cạn                          | Hợp lệ                                          |
| T14 | Voi ăn Chuột bình thường                       | Không hợp lệ                                    |
| T15 | Chuột `a5→b5` nước trống                       | Hợp lệ                                          |
| T16 | Chuột `b5→a5` đất trống                        | Hợp lệ                                          |
| T17 | Chó `a5→b5`                                    | Không hợp lệ                                    |
| T18 | Chuột nước ăn Voi đất                          | Không hợp lệ                                    |
| T19 | Chuột đất ăn Chuột nước                        | Không hợp lệ                                    |
| T20 | Chuột nước ăn Chuột nước kề                    | Hợp lệ                                          |
| T21 | Sư tử `a5→d5`, hồ trống                        | Hợp lệ                                          |
| T22 | Hổ `b7→b3`, hồ trống                           | Hợp lệ                                          |
| T23 | Hổ `d5→a5`, hồ trống                           | Hợp lệ                                          |
| T24 | Chuột mình tại b5 chặn `a5→d5`                 | Không hợp lệ                                    |
| T25 | Chuột địch tại c5 chặn `a5→d5`                 | Không hợp lệ                                    |
| T26 | Chuột tại b4 không nằm trên đường `a5→d5`      | Hợp lệ                                          |
| T27 | Sư tử nhảy ăn Báo ở đích                       | Hợp lệ, loại Báo                                |
| T28 | Hổ nhảy vào ô có Voi địch ngoài bẫy            | Không hợp lệ                                    |
| T29 | Hổ nhảy qua hai hồ `a5→g5`                     | Không hợp lệ                                    |
| T30 | Mèo Đỏ ăn Voi Xanh đang ở c1 từ b1             | Hợp lệ (bẫy Đỏ)                                 |
| T31 | Mèo Xanh tại b1 ăn Voi Đỏ ở c1                 | Không hợp lệ (Voi ở bẫy mình)                   |
| T32 | Voi Đỏ ăn Chuột Xanh tại c1 từ b1              | Hợp lệ (ưu tiên bẫy)                            |
| T33 | Voi Xanh ở c1 rời bẫy và ăn Mèo Đỏ tại b1      | Hợp lệ theo quy ước MVP                         |
| T34 | Quân Đỏ `d2→d1`                                | Không hợp lệ (hang mình)                        |
| T35 | Quân Đỏ `d8→d9`                                | Thắng ngay                                      |
| T36 | Ăn quân cuối cùng của địch                     | Thắng ngay                                      |
| T37 | Đối phương còn quân nhưng không có nước hợp lệ | Thắng                                           |
| T38 | Thế cờ + lượt đi xuất hiện lần thứ ba          | Hòa nếu bật                                     |
| T39 | Cùng bàn nhưng khác lượt đi                    | Không tính cùng thế cờ                          |
| T40 | 100 lượt đơn không ăn, không có thắng          | Hòa nếu bật                                     |
| T41 | Ăn quân khi noCapturePly=99                    | Bộ đếm về 0                                     |
| T42 | Chiếm hang khi noCapturePly=99                 | Thắng, không hòa                                |
| T43 | Nước sai hoặc game đã kết thúc                 | State không thay đổi                            |
| T44 | Undo sau ăn quân                               | Khôi phục quân, turn, counters, history, result |
| T45 | Tắt hai luật hòa tự động                       | Không tự kết thúc chỉ do lặp/giới hạn           |


## 12. UI, assets và multiplayer

- Mỗi cell có bounding box bằng nhau; vẽ board 7×9 và token tại tâm từng cell.
- Tách board/terrain, quân, highlight và hiệu ứng thành layer. Token không mang logic di chuyển.
- Đặt tên asset ví dụ `red_elephant.png`, `blue_rat.png`, `board.png`, `tile_water.png`, `tile_trap_red.png`, `tile_den_blue.png`.
- Highlight chỉ những ô từ `getLegalMoves`; dùng hiệu ứng riêng cho nước ăn, nhảy sông và quân bị bẫy.
- Với board PNG đã thiết kế trước đó, kiểm tra kích thước thật và vị trí góc grid trước khi hard-code pixel; dùng tọa độ logic 7×9 để scale theo màn hình.
- Phía client gửi `from`, `to`, `gameId`, `expectedPly`. Server xác thực quyền người chơi, lượt, phiên bản state và nước đi; client không tự quyết định kết quả hay quân bị ăn.
- Server là nguồn dữ liệu chuẩn cho PvP; đồng bộ state và sự kiện; reject request trùng hoặc stale. Clock online dùng server time, không dùng timestamp client để quyết định hết giờ.
- Bot dùng chung engine legal moves, không có luật riêng. Có thể bổ sung minimax/alpha-beta sau khi unit test engine hoàn tất.

## 13. Quyết định ruleset và nguồn tham khảo

Các điểm cần cố định giữa client, server, bot và replay: thứ hạng Chó/Sói, phe đi trước, hướng nhảy Hổ, ngoại lệ Voi ăn Chuột bị bẫy, cách ăn khi rời bẫy, giới hạn hòa. Không đổi ruleset giữa trận; nếu muốn hỗ trợ biến thể, tạo version mới và ghi version vào replay.

- [Thế Giới Di Động – Hướng dẫn cách chơi Cờ Thú](https://www.thegioididong.com/game-app/huong-dan-cach-choi-co-thu-thu-thuat-luat-choi-co-ban-1317796): nguồn người dùng chọn; đoạn trích xác nhận Chó 4, Sói 3; chưa đọc được toàn văn.
- [XChess – Luật Jungle](https://xchess.net/vi/jungle/rules): đối chiếu thứ hạng và luật cơ bản.
- [Mistboard – Jungle Chess Rules](https://mistboard.com/rules/jungle): đối chiếu các tình huống bẫy, nhảy sông, nước–đất và kết thúc; nguồn này dùng thứ hạng Chó/Sói khác và giới hạn hòa khác.
- [Wikipedia – Jungle (board game)](https://en.wikipedia.org/wiki/Jungle_(board_game)): tổng quan và các biến thể.

Tài liệu là đặc tả thiết kế, chưa phải mã engine thực thi và các test case chưa được chạy trên một engine thực tế.