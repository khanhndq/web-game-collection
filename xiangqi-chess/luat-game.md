# Luật game cờ tướng (Xiangqi)

> Đặc tả luật chơi và yêu cầu Game Engine cho game 2D web/mobile. Phiên bản 1.0. Tham chiếu luật Việt Nam ban hành năm 2004; các quyết định riêng cho game online được ghi rõ. Không tuyên bố tương thích đầy đủ với luật thi đấu WXF hoặc mọi điều lệ giải hiện hành.

## 1. Mục tiêu và lượt chơi

- Hai người chơi: Đỏ (`red`) và Đen (`black`). Đỏ tương ứng bên đi tiên (Trắng trong văn bản luật Việt Nam).
- Đỏ đi trước; luân phiên, mỗi lượt di chuyển đúng một quân, không bỏ lượt.
- Mục tiêu là chiếu bí Tướng đối phương hoặc khiến đối phương không còn nước hợp lệ. Không thực sự bắt Tướng trong engine.
- Không có nhập thành, phong cấp, bắt tốt qua đường như cờ vua.

## 2. Bàn cờ

Bàn cờ có 9 đường dọc, 10 đường ngang, tạo 90 **giao điểm**; quân đặt trên giao điểm, không đặt giữa ô. Sông nằm giữa hai hàng trung tâm. Hai cung Tướng có kích thước 3 × 3 giao điểm, với đường chéo trang trí.

Quy ước tọa độ nội bộ: `x = 0..8`, `y = 0..9`, gốc ở góc trên trái, Đen ở trên, Đỏ ở dưới. Đỏ tiến theo `y - 1`, Đen theo `y + 1`.


| Khu vực         | Tọa độ          |
| --------------- | --------------- |
| Cung Đen        | x=3..5, y=0..2  |
| Cung Đỏ         | x=3..5, y=7..9  |
| Nửa bàn Đen     | y=0..4          |
| Nửa bàn Đỏ      | y=5..9          |
| Sông            | giữa y=4 và y=5 |
| Đỏ đã qua sông  | y &lt;= 4       |
| Đen đã qua sông | y &gt;= 5       |


Khi render, vẽ 9 đường dọc và 10 đường ngang, các đường dọc bên trong ngắt tại sông; cung có hai đường chéo. Tọa độ pixel: `px = originX + x * spacing`, `py = originY + y * spacing`. Xoay góc nhìn chỉ đổi tọa độ hiển thị, không đổi state.

## 3. Quân cờ và vị trí xuất phát


| Quân         | Đỏ  | Đen | Mã nội bộ | Số mỗi bên |
| ------------ | --- | --- | --------- | ----------: |
| Tướng / Soái | 帥   | 將   | K         | 1          |
| Sĩ           | 仕   | 士   | A         | 2          |
| Tượng        | 相   | 象   | E         | 2          |
| Xe           | 俥   | 車   | R         | 2          |
| Mã           | 傌   | 馬   | H         | 2          |
| Pháo         | 炮   | 砲   | C         | 2          |
| Tốt / Binh   | 兵   | 卒   | P         | 5          |


Các bộ quân có thể dùng chữ 車/馬 cho cả hai phe; nhận diện phe dựa vào state, không dựa vào ký tự ảnh. Tổng 32 quân, mỗi bên 16.

```
x    0 1 2 3 4 5 6 7 8
0    r h e a k a e h r
1    . . . . . . . . .
2    . c . . . . . c .
3    p . p . p . p . p
4    . . . . . . . . .
     ~~~~~ SÔNG ~~~~~
5    . . . . . . . . .
6    P . P . P . P . P
7    . C . . . . . C .
8    . . . . . . . . .
9    R H E A K A E H R
```

Chữ hoa = Đỏ, chữ thường = Đen. FEN kiểu Xiangqi (quy ước H/E; một số thư viện dùng N/B):

```
rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR w - - 0 1
```

`w` biểu diễn bên đi tiên. Nếu dùng thư viện ngoài, kiểm tra dialect FEN được hỗ trợ. Không dùng chess.js của cờ vua để xử lý luật cờ tướng.

## 4. Luật di chuyển

Đặt `dx = to.x - from.x`, `dy = to.y - from.y`, `ax = abs(dx)`, `ay = abs(dy)`. Kiểm tra biên bàn, đúng lượt, đích khác nguồn và không có quân đồng đội trước khi kiểm tra hình học. Nước đi hợp lệ còn phải bảo đảm Tướng mình an toàn sau khi thực hiện.

### 4.1. Tướng (General)

- Đi một giao điểm ngang hoặc dọc: `ax + ay == 1`.
- Đích nằm trong cung của mình.
- Không được tới điểm bị chiếu. Hai Tướng không được trực diện trên cùng cột khi không còn quân chắn (lộ mặt Tướng).
- Tấn công trực diện theo cột trống là quy tắc phát hiện chiếu; không sinh nước bắt Tướng qua toàn bàn trong engine kết thúc bằng chiếu bí.

### 4.2. Sĩ (Advisor)

- Đi một giao điểm chéo: `ax == 1 && ay == 1`.
- Đích luôn nằm trong cung của mình. Không đi theo đường thẳng.

### 4.3. Tượng (Elephant)

- Đi chéo đúng hai giao điểm: `ax == 2 && ay == 2`.
- Điểm giữa `(from.x + dx/2, from.y + dy/2)` phải trống (mắt Tượng).
- Đích phải nằm trên nửa bàn của mình; không qua sông.

### 4.4. Xe (Chariot)

- Đi thẳng ngang hoặc dọc, số bước tùy ý, không nhảy qua quân.
- Số quân giữa nguồn và đích phải bằng 0.
- Có thể ăn quân đối phương tại đích.

### 4.5. Mã (Horse)

- Đi hình chữ L: `(ax == 2 && ay == 1) || (ax == 1 && ay == 2)`.
- Khác Mã cờ vua, Mã cờ tướng có thể bị cản ở chân Mã.
- Nếu `ax == 2`, chân Mã là `(from.x + sign(dx), from.y)`; nếu `ay == 2`, chân Mã là `(from.x, from.y + sign(dy))`.
- Chân Mã phải trống, bất kể quân cản thuộc phe nào.

### 4.6. Pháo (Cannon)

- Đi ngang/dọc giống Xe khi không ăn quân: đường đi không có quân cản.
- Khi ăn quân đối phương: giữa Pháo và đích phải có **đúng một** quân làm ngòi, thuộc bất kỳ phe nào.
- Không có ngòi hoặc có từ hai ngòi trở lên: không được ăn.
- Quân ngòi vẫn giữ nguyên vị trí, chỉ quân ở đích bị loại.
- Đích trống không được nhảy qua ngòi.

### 4.7. Tốt / Binh (Soldier)

- `forward = red ? -1 : +1`.
- Trước khi qua sông: chỉ được đi `(0, forward)`.
- Sau khi qua sông: thêm `(1, 0)` và `(-1, 0)`.
- Không đi lùi, chéo, hoặc hai bước; ăn quân theo đúng hướng đi bình thường.
- Đến hàng cuối vẫn là Tốt và chỉ còn khả năng đi ngang nếu hợp lệ.

## 5. Ăn quân, chiếu và lộ mặt Tướng

Ăn quân bằng cách thay quân đối phương tại đích bằng quân đang đi; không ăn quân đồng đội. Không bắt buộc ăn quân nếu có nước khác hợp lệ.

`isInCheck(state, side)` xác định Tướng của side đang nằm trong đường tấn công của quân địch, gồm Xe, Pháo có đúng một ngòi, Mã không bị cản, Tốt theo hướng hợp lệ, các quân khác theo vùng đi của chúng, và quy tắc hai Tướng trực diện. Không dùng hàm sinh legal moves gọi đệ quy lẫn nhau để tính chiếu; tách riêng bộ kiểm tra tấn công hình học theo luật.

Nếu đang bị chiếu, mọi nước hợp lệ phải hóa giải chiếu. Có thể chuyển Tướng, ăn quân chiếu, chắn đường Xe, bỏ/thêm ngòi Pháo hoặc cản chân Mã tùy trường hợp. Nếu nước đi làm hai Tướng đối mặt hoặc để Tướng mình bị chiếu, từ chối. Một nước có thể gây lưỡng chiếu.

## 6. Kết quả ván đấu


| Sự kiện                                                | Kết quả                         |
| ------------------------------------------------------ | ------------------------------- |
| Bên đến lượt bị chiếu và không có nước hợp lệ          | Thua (chiếu bí)                 |
| Bên đến lượt không bị chiếu nhưng không có nước hợp lệ | Thua (bí nước)                  |
| Đầu hàng                                               | Thua                            |
| Hết thời gian theo điều lệ game                        | Thua theo cấu hình đồng hồ      |
| Hai bên đồng ý hòa                                     | Hòa                             |
| Không bên nào có thể chiếu bí                          | Hòa nếu được xác định chắc chắn |
| Lặp thế cờ / chiếu dai / đuổi dai                      | Phân xử theo ruleset            |
| Giới hạn không ăn quân                                 | Theo ruleset                    |


**Khác cờ vua:** bí nước không phải hòa. Không suy luận cờ hòa chỉ vì một bên còn ít quân; kiểm tra cả hai bên và khả năng chiếu bí. Không cho đi sau khi đã có kết quả.

## 7. Chiếu dai, đuổi dai và giới hạn nước

Luật lặp cờ tướng không thể được thay thế hoàn toàn bằng quy tắc lặp ba lần của cờ vua. Phải phân biệt lặp trung tính, ép chiếu, ép bắt và các trường hợp ngoại lệ.

### 7.1. Phân xử theo luật Việt Nam 2004 (tham chiếu Điều 22–24)

- Một bên ép chiếu liên tục phải đổi nước, nếu không sẽ thua; hai bên cùng chiếu lặp có thể hòa. Chiếu liên tục đối lại chiếu ngắt quãng không mặc nhiên hòa.
- Đuổi liên tục cùng một quân có thể phạm luật, kể cả thay quân tấn công; cần xét quân bị đuổi có căn bảo vệ thật hay giả, quân bị ghim, chân Mã, và quan hệ loại quân.
- Ví dụ ngoại lệ cần phân xử riêng: Tướng/Tốt đi đuổi, Tốt chưa qua sông bị đuổi, Pháo/Mã đuổi Xe có căn, đổi quân, thí quân, dọa bí xen kẽ, nhiều mục tiêu và đuổi qua lại. Không gắn nhãn đuổi chỉ vì có một ô ăn quân hợp lệ.
- Vòng lặp không phạm luật hoặc hai bên cùng phạm cùng loại cấm có thể được xử hòa. Khi một bên phạm và bên kia không phạm, bên vi phạm phải đổi nước.
- Điều 12 quy định quyền đề nghị hòa sau 50 nước mỗi bên không ăn quân, đồng thời có điều khoản giới hạn cách tính các nước chiếu hợp lệ. Cần xử lý đầy đủ điều khoản và ví dụ nếu triển khai chế độ thi đấu Việt Nam; không đồng nhất với bộ đếm đơn giản của MVP.

Các luật WXF, AXF và luật Việt Nam có khác biệt ở phân loại và xử lý vòng lặp. Không tuyên bố engine đạt chuẩn thi đấu nếu chưa thực hiện bộ phân xử và kiểm thử các thế cờ chính thức tương ứng.

### 7.2. Ruleset đề xuất cho MVP online (quyết định sản phẩm, không phải luật thi đấu chính thức)

```
{
  "id": "casual-v1",
  "firstSide": "red",
  "repetitionThreshold": 3,
  "perpetualCheckPolicy": "single_checker_loses",
  "perpetualChasePolicy": "not_adjudicated",
  "noCapturePlyLimit": 100,
  "noCapturePolicy": "automatic_draw",
  "stalematePolicy": "loss"
}
```

- Hash trạng thái gồm bố trí loại quân, phe và bên đến lượt; không gồm đồng hồ, số lượt hay ID riêng của hai quân cùng loại.
- Tính cả trạng thái ban đầu. Khi cùng một thế xuất hiện lần thứ ba, lấy lịch sử từ lần xuất hiện thứ nhất trong ba lần gần nhất đến hiện tại. Nếu đúng một bên chiếu trong mọi lượt của họ trong đoạn này, bên đó thua theo chính sách casual. Nếu cả hai hoặc không bên nào thỏa điều kiện này, hòa. Không xử phạt chỉ vì ba lần chiếu không tạo vòng lặp.
- MVP chưa phân xử đuổi dai đầy đủ. Công bố hạn chế trong UI và không gọi chế độ này là xếp hạng chuẩn thi đấu.
- Bộ đếm 100 ply (50 lượt mỗi bên) không ăn quân sẽ tự hòa trong MVP; mọi nước ăn quân reset về 0. Tốt di chuyển không reset. Đây là giản lược, không phải cách tính Điều 12 đầy đủ.
- Ưu tiên kiểm tra kết thúc do hết nước trước, sau đó phân xử vòng lặp, rồi giới hạn không ăn quân. Các sự kiện đồng hồ phải xử lý nguyên tử trước khi chấp nhận nước quá hạn.
- Giai đoạn nâng cao: bổ sung `vn-2004` hoặc `wxf-2018` độc lập, lưu version ruleset trong mỗi match, áp dụng bộ phân xử được kiểm chứng; không âm thầm dùng fallback casual cho trận xếp hạng.

## 8. Game State (TypeScript tham khảo)

```
type Side = 'red' | 'black';
type PieceType = 'K' | 'A' | 'E' | 'R' | 'H' | 'C' | 'P';
type Point = { x: number; y: number };
type Piece = { id: string; side: Side; type: PieceType };
type Move = { from: Point; to: Point };
type MoveRecord = {
  move: Move;
  pieceId: string;
  captured: Piece | null;
  mover: Side;
  givesCheck: boolean;
  // Cho adjudicator nâng cao: mục tiêu đuổi, căn bảo vệ, loại nước.
  chaseTargetIds?: string[];
  positionKeyAfter: string;
  noCapturePlyBefore: number;
  clockBefore?: { red: number; black: number };
};
type Result = {
  winner: Side | null; // null = hòa
  reason: 'checkmate' | 'stalemate' | 'resignation' | 'timeout' |
    'agreement' | 'dead_position' | 'repetition' | 'perpetual_check' |
    'perpetual_chase' | 'no_capture_limit';
};
type GameState = {
  board: (Piece | null)[][]; // board[y][x], 10 x 9
  turn: Side;
  history: MoveRecord[];
  positionHistory: string[]; // gồm vị trí ban đầu
  noCapturePly: number;
  rulesetId: string;
  status: 'playing' | 'finished';
  result: Result | null;
  clockMs?: { red: number; black: number };
  version: number;
};
```

Giữ ID quân ổn định để phân tích đuổi quân. Game state chuẩn hóa không được chứa hai quân cùng tọa độ; vị trí đang chơi phải có đúng một Tướng mỗi phe. Thời gian server là nguồn chuẩn khi chơi online.

## 9. API Game Engine


| Function                                 | Trách nhiệm                                     |
| ---------------------------------------- | ----------------------------------------------- |
| `initializeBoard()`                      | Tạo bàn cờ đúng 32 quân                         |
| `isInsideBoard(point)`                   | Kiểm tra tọa độ                                 |
| `isInsidePalace(point, side)`            | Kiểm tra cung                                   |
| `hasCrossedRiver(point, side)`           | Kiểm tra qua sông                               |
| `countPiecesBetween(from, to)`           | Đếm vật cản trên đường thẳng                    |
| `isHorseLegBlocked(from, to)`            | Kiểm tra chân Mã                                |
| `isElephantEyeBlocked(from, to)`         | Kiểm tra mắt Tượng                              |
| `generatePseudoLegalMoves(state, from)`  | Sinh nước theo hình học, không bắt Tướng        |
| `isSquareAttacked(state, point, bySide)` | Kiểm tra tấn công, không gọi đệ quy legal moves |
| `areGeneralsFacing(state)`               | Phát hiện lộ mặt Tướng                          |
| `isInCheck(state, side)`                 | Kiểm tra chiếu                                  |
| `getLegalMoves(state, from?)`            | Lọc nước để bảo vệ Tướng                        |
| `validateMove(state, move)`              | Kiểm tra trước khi cập nhật                     |
| `makeMove(state, move)`                  | Tạo state mới, ghi lịch sử                      |
| `isCheckmate(state)`                     | Đang chiếu và hết nước                          |
| `isStalemate(state)`                     | Không chiếu và hết nước                         |
| `getPositionKey(state)`                  | Khóa thế cờ                                     |
| `adjudicateRepetition(state)`            | Phân xử vòng lặp theo ruleset                   |
| `getGameResult(state)`                   | Kết quả chung                                   |
| `undoMove(state)`                        | Khôi phục state đầy đủ nếu chế độ cho phép      |
| `serializeFen(state)` / `parseFen(fen)`  | Lưu/đọc thế cờ, kiểm tra dialect                |


## 10. Pipeline xử lý nước đi

```
Request move
  -> kiểm tra game đang chơi, lượt, version và đồng hồ
  -> kiểm tra nguồn/đích, phe, hình học, vật cản
  -> mô phỏng nước đi trên bản sao
  -> kiểm tra Tướng mình bị chiếu hoặc lộ mặt
  -> nếu sai: trả lỗi, không đổi state
  -> nếu đúng: commit, ghi capture/check/history, cập nhật đồng hồ
  -> đổi lượt, ghi positionKey
  -> kiểm tra bên đến lượt có nước hợp lệ không
  -> phân xử repetition và giới hạn nước theo ruleset
  -> phát state mới và kết quả nếu có
```

Không cập nhật board thật khi chỉ hiển thị gợi ý. `undoMove` phải khôi phục lượt, quân bị ăn, lịch sử, hash, bộ đếm, trạng thái kết quả và đồng hồ nếu có. Chế độ online xếp hạng có thể cấm undo.

## 11. Test cases tối thiểu

Tọa độ `(x,y)`. Các test thế cờ tùy chỉnh phải có cả hai Tướng, quân chắn nếu cần và không tạo chiếu ngoài ý muốn.


| ID  | Tình huống                                                | Kỳ vọng                                         |
| --- | --------------------------------------------------------- | ----------------------------------------------- |
| T01 | Khởi tạo                                                  | 90 giao điểm, 32 quân, Đỏ đi trước              |
| T02 | Tướng Đỏ (4,9) đến (4,8) trên đường trống, an toàn        | Hợp lệ                                          |
| T03 | Tướng Đỏ rời cung hoặc đi chéo                            | Không hợp lệ                                    |
| T04 | Sĩ (3,9) đến (4,8)                                        | Hợp lệ nếu an toàn                              |
| T05 | Tượng Đỏ (2,9) đến (4,7), mắt trống                       | Hợp lệ nếu an toàn                              |
| T06 | Tượng trên, mắt (3,8) có quân                             | Không hợp lệ                                    |
| T07 | Tượng Đỏ (2,5) đến (4,3)                                  | Không hợp lệ, qua sông                          |
| T08 | Xe đi thẳng qua quân                                      | Không hợp lệ                                    |
| T09 | Mã (1,9) đến (2,7), chân (1,8) trống                      | Hợp lệ nếu an toàn                              |
| T10 | Mã trên, chân (1,8) có quân                               | Không hợp lệ                                    |
| T11 | Pháo (1,7) ăn quân (1,2), đúng một ngòi                   | Hợp lệ nếu an toàn                              |
| T12 | Pháo ăn khi 0 hoặc &gt;=2 ngòi                            | Không hợp lệ                                    |
| T13 | Pháo nhảy qua quân đến điểm trống                         | Không hợp lệ                                    |
| T14 | Tốt Đỏ y=5 đi ngang                                       | Không hợp lệ                                    |
| T15 | Tốt Đỏ y=4 đi ngang/tiến                                  | Hợp lệ nếu đích và Tướng an toàn                |
| T16 | Tốt lùi, đi chéo, tiến hai điểm                           | Không hợp lệ                                    |
| T17 | Tốt tới hàng cuối                                         | Vẫn là Tốt                                      |
| T18 | Di chuyển quân duy nhất chắn giữa hai Tướng sang cột khác | Không hợp lệ nếu hai Tướng lộ mặt               |
| T19 | Nước đi không hóa giải chiếu hiện tại                     | Không hợp lệ                                    |
| T20 | Hóa giải chiếu Pháo bằng bỏ ngòi duy nhất hoặc thêm ngòi  | Hợp lệ nếu không có đòn chiếu khác              |
| T21 | Đích chứa quân cùng phe                                   | Không hợp lệ                                    |
| T22 | Bị chiếu và hết nước                                      | Thua chiếu bí                                   |
| T23 | Không bị chiếu và hết nước                                | Thua bí nước                                    |
| T24 | Lặp trung tính ba lần trong casual-v1                     | Hòa                                             |
| T25 | Lặp ba lần do một bên chiếu liên tục trong casual-v1      | Bên chiếu thua                                  |
| T26 | Chiếu nhiều lần nhưng không có vòng lặp                   | Không tự xử thua                                |
| T27 | 100 ply không ăn quân trong casual-v1                     | Hòa nếu chưa kết thúc bởi luật ưu tiên cao hơn  |
| T28 | Ăn quân sau 99 ply không ăn                               | Bộ đếm về 0                                     |
| T29 | Undo nước ăn quân                                         | Khôi phục quân, lượt, hash, đồng hồ và lịch sử  |
| T30 | Hai request cùng version                                  | Chỉ một request được commit                     |
| T31 | Đổi góc nhìn bàn cờ                                       | Không thay đổi tọa độ logic                     |
| T32 | Sinh nước từ vị trí khai cuộc                             | 44 nước hợp lệ cho Đỏ (mốc kiểm thử thông dụng) |


Đối với bộ luật nâng cao, bổ sung fixtures từ các hình minh họa của Điều 24 hoặc bộ tình huống chính thức WXF, đặc biệt là căn thật/giả và các vòng lặp hỗn hợp. Đây là danh sách test thiết kế, chưa phải kết quả chạy kiểm thử.

## 12. Gợi ý UI và asset

- Bàn cờ là một layer riêng; quân là 14 sprite PNG nền trong suốt (7 loại × 2 phe). Có thể dùng chung sprite cho các quân cùng loại.
- `selected`, `legal_destination`, `capture_destination`, `last_move`, `check_warning` là overlay riêng.
- Hiển thị lượt hiện tại, đồng hồ, lịch sử, quân bị ăn, trạng thái chiếu, yêu cầu hòa và kết quả.
- Không để animation quyết định logic; server hoặc engine xác thực xong mới cập nhật sprite.
- Khi online, client không được tự gửi kết quả thắng/thua, bỏ qua lượt hoặc sửa đồng hồ.

## 13. Nguồn tham khảo

- [Luật Cờ Tướng Việt Nam, Quyết định 1409/2004, Điều 1–7, 12, 22–24](https://thuvienphapluat.vn/van-ban/the-thao-y-te/Quyet-dinh-1409-2004-QD-UBTTTT-TT1-ban-hanh-Luat-Co-Tuong-169257.aspx) — tài liệu tham chiếu lịch sử cho luật cơ bản và phân xử; không xác nhận đây là điều lệ mới nhất của mọi giải.
- [Tóm tắt luật Cờ Tướng Việt Nam – Học viện Cờ vua Việt Nam](https://vnchess.com.vn/luat-co-tuong-viet-nam/).
- [World Xiangqi Rules 2018 – World Xiangqi Federation](https://www.wxf-xiangqi.org/images/wxf-rules/2018_World_XiangQi_Rules_English2018.pdf) — tài liệu đọc thêm nếu chọn triển khai chế độ quốc tế; không phải đặc tả đầy đủ của chế độ casual trong file này.