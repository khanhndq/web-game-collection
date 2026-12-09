# Đặc tả luật game Ô ăn quan (Mandarin Square Capturing)

- Phiên bản: 1.0 — MVP game 2D, hai người hoặc đấu bot.
- Mục tiêu: cung cấp luật xác định được bằng thuật toán cho Developer / AI Coding Agent.
- Mọi lựa chọn biến thể phải được cố định trước trận. Không có một bộ luật dân gian duy nhất áp dụng cho mọi địa phương.

## 1. Bàn chơi và quân

- 10 ô dân, chia hai hàng, mỗi hàng 5 ô; hai ô quan ở hai đầu, tổng cộng 12 ô.
- Mỗi ô dân ban đầu có 5 dân. Mỗi ô quan có đúng 1 quan và 0 dân.
- Dân = 1 điểm; quan = 10 điểm mặc định (cấu hình 5 điểm được hỗ trợ).
- Có 50 quân dân và 2 quân quan vật lý; tổng giá trị mặc định 70 điểm.
- Quan không bao giờ được bốc để rải; ô quan vẫn nhận dân khi rải ngang qua.
- Hai người điều khiển các ô dân bên mình; không sở hữu riêng ô quan khi tính quyền ăn.

## 2. Hệ tọa độ

Dùng mảng vòng 12 phần tử, chiều kim đồng hồ tăng index. P1 ở dưới, P2 ở trên.

```
               P2
        1   2   3   4   5
   0 QL                    QR 6
       11  10   9   8   7
               P1
```

- P1: `[7,8,9,10,11]`; P2: `[1,2,3,4,5]`.
- Ô quan: `[0,6]`.
- `next(i, dir) = (i + dir + 12) % 12`, với `dir = +1` (CW) hoặc `-1` (CCW).
- Đảo góc nhìn UI không thay đổi index logic. Không dùng vị trí pixel làm định danh ô.
- Mặc định P1 đi trước; có thể chọn ngẫu nhiên hoặc oẳn tù tì ở lobby, rồi lưu người đi trước trong trạng thái.

## 3. Luật một lượt

### 3.1 Chọn ô và chiều

1. Chỉ được chọn một ô dân thuộc người đang đi, có ít nhất 1 dân.
2. Chọn CW hoặc CCW; chiều cố định suốt lượt, kể cả rải tiếp và ăn liên hoàn.
3. Bốc toàn bộ dân trong ô chọn, làm ô đó rỗng.
4. Rải từng dân vào ô kế tiếp, mỗi ô đúng 1 dân, kể cả ô quan. Nếu đi hết vòng thì tiếp tục vòng mới; có thể rải vào ô vừa bốc khi quay lại.
5. Không tự động ăn ô chứa viên dân cuối cùng. Xét ô ngay sau viên cuối theo chiều đã chọn.

### 3.2 Xử lý sau rải

Gọi L là ô vừa nhận dân cuối cùng; A = next(L, dir), B = next(A, dir).


| Trạng thái A                                    | Trạng thái B          | Hành động                                |
| ----------------------------------------------- | --------------------- | ---------------------------------------- |
| Ô dân có dân                                    | Bất kỳ                | Bốc toàn bộ dân A và rải tiếp cùng chiều |
| Ô quan có quân (dân hoặc quan)                  | Bất kỳ                | Kết thúc lượt; không bốc ô quan          |
| Ô rỗng hợp lệ                                   | Có quân, được phép ăn | Ăn toàn bộ dân và quan ở B               |
| Ô rỗng hợp lệ                                   | Rỗng                  | Kết thúc lượt                            |
| Ô rỗng hợp lệ                                   | Có quan bị bảo vệ     | Kết thúc lượt                            |
| Ô quan rỗng nhưng cấu hình không cho làm ô cách | Bất kỳ                | Kết thúc lượt                            |


Ô rỗng nghĩa là dân = 0 và quan = 0. Mặc định ô quan rỗng được dùng làm ô cách; biến thể khác có thể tắt.

### 3.3 Ăn liên hoàn

- Sau khi ăn B, đặt con trỏ L = B; xét hai ô kế tiếp theo cùng chiều.
- Nếu tiếp tục gặp cặp ô cách rỗng + ô có quân được phép ăn thì ăn tiếp, không cần bốc/rải lại.
- Nếu không còn cặp như vậy, kết thúc lượt. Không quay lại chế độ rải sau khi đã bắt đầu ăn.
- Có thể ăn cả quân ở phía mình và phía đối thủ. Ô quan có thể chứa cả dân lẫn quan; khi ăn hợp lệ, thu cả hai.
- Engine tự xử lý toàn bộ chuỗi, không cho người chơi tùy ý dừng giữa chuỗi trong MVP.

### 3.4 Quan non (tùy chọn)

- Mặc định tắt. Khi bật, ô quan còn quân quan chỉ được ăn nếu có ít nhất `minDanForQuan` dân đi kèm (mặc định 5, tùy chọn 3).
- Không đủ điều kiện: kết thúc lượt, không ăn bất kỳ phần nào của ô đó.
- Ô quan chỉ còn dân, không còn quan, không chịu bảo vệ trong ruleset này.
- Quan non không ảnh hưởng việc rải dân vào ô quan.

## 4. Hết dân, xuất quân và vay dân

Kiểm tra ở đầu lượt, sau kiểm tra kết thúc trận. Nếu cả 5 ô dân của người đang đi rỗng:

1. Dùng tối đa 5 dân đã ăn của mình.
2. Nếu còn thiếu, vay đúng phần thiếu từ kho dân vật lý của đối thủ; không dùng quan để đổi thành dân trong MVP.
3. Trừ dân thực tế khỏi các kho tương ứng, cộng khoản vay vào sổ nợ của người vay.
4. Đặt vào mỗi ô dân của người đang đi đúng 1 dân.
5. Người đó tiếp tục chọn ô và chiều rải như bình thường; xuất quân không làm mất lượt.
6. Cuối trận, trả nợ bằng điểm: trừ số nợ của người vay và cộng tương ứng cho người cho vay. Không vừa trừ quân vật lý lần nữa vừa trừ điểm.

Ví dụ: P1 có 3 dân đã ăn, P2 có 8. P1 dùng 3 dân của mình, vay 2 dân P2, rải 5 ô. Kho dân P1 = 0, P2 = 6; `debt[P1] += 2`. Điểm cuối trận P1 trừ 2, P2 cộng 2.

Nếu tổng dân vật lý trong hai kho không đủ 5: không tạo thêm quân. MVP kết thúc bằng thu quân hai bên và tính điểm (`REFILL_IMPOSSIBLE`). Đây là quyết định triển khai bổ sung, không phải luật dân gian thống nhất.

## 5. Kết thúc và tính điểm

### 5.1 Kết thúc tự nhiên

Cả hai ô quan phải hoàn toàn rỗng (không dân, không quan). Kiểm tra ngay sau mỗi lần ăn và trước khi chuẩn bị lượt mới. Chỉ mất hai viên quan lớn chưa đủ nếu ô quan còn dân.

Khi kết thúc: thu toàn bộ dân trên 5 ô của mỗi bên vào kho của bên đó, xóa quân trên bàn. Không rải lại dân sau khi trận đã kết thúc.

### 5.2 Điểm

```
raw[P] = capturedDan[P] + capturedQuan[P] * quanValue
net[P] = raw[P] - debt[P] + debt[other(P)]
```

- `net[P1] > net[P2]`: P1 thắng; ngược lại P2 thắng; bằng nhau: hòa.
- Ví dụ P1 có 24 dân, 1 quan, nợ P2 2 dân; P2 có 26 dân, 1 quan, không nợ: P1 = 32; P2 = 38.
- Luật điểm không có điểm thưởng bắt quan ngoài giá trị đã cấu hình.
- Đầu hàng, hết giờ (nếu bật đồng hồ), mất kết nối quá thời hạn: xử theo nguyên nhân kết thúc; không giả lập thu quân để đổi người thắng.

### 5.3 Bảo vệ trận online (quy ước sản phẩm)

- Hòa khi lặp lại cùng trạng thái đầu lượt 3 lần (`THREEFOLD_REPEAT`, cấu hình được).
- Trạng thái lặp gồm tất cả ô, kho dân/quan, nợ và người tới lượt sau xuất quân; không gồm số lượt, timestamp, animation.
- Nếu cùng trạng thái bàn + con trỏ + chiều + pha lặp trong cùng lượt rải/ăn, kết thúc hòa `TURN_CYCLE` tại điểm đã rải hết quân trên tay; tránh vòng lặp vô hạn.
- Tùy chọn giới hạn 500 lượt hoàn chỉnh: hòa `TURN_LIMIT`. Không áp dụng nếu lượt cuối đã kết thúc tự nhiên.
- Hòa kỹ thuật không thu quân hay dùng điểm để đổi kết quả; hiển thị điểm hiện tại dưới dạng tham khảo.

## 6. Ruleset và kiểu dữ liệu TypeScript

```
type Player = 0 | 1; // 0=P1, 1=P2
type Direction = 1 | -1;
type Pit = { dan: number; quan: 0 | 1 };
type Pair<T> = [T, T];
type ResultReason = 'BOTH_QUAN_EMPTY' | 'REFILL_IMPOSSIBLE'
  | 'THREEFOLD_REPEAT' | 'TURN_CYCLE' | 'TURN_LIMIT'
  | 'RESIGN' | 'TIMEOUT' | 'DISCONNECT';
interface Rules {
  quanValue: 5 | 10;
  protectYoungQuan: boolean;
  minDanForQuan: 3 | 5;
  allowEmptyQuanAsGap: boolean;
  repetitionLimit: number | null;
  turnLimit: number | null;
}
const DEFAULT_RULES: Rules = {
  quanValue: 10, protectYoungQuan: false, minDanForQuan: 5,
  allowEmptyQuanAsGap: true, repetitionLimit: 3, turnLimit: 500,
};
interface Move { pit: number; dir: Direction }
interface GameState {
  pits: Pit[]; // exactly 12
  capturedDan: Pair<number>;
  capturedQuan: Pair<number>;
  debt: Pair<number>; // debt[p] = owed by p to other
  currentPlayer: Player;
  firstPlayer: Player;
  turnNumber: number; // completed turns
  rules: Rules;
  phase: 'AWAIT_MOVE' | 'FINISHED';
  repetitions: Record<string, number>;
  result: null | { winner: Player | 'DRAW'; reason: ResultReason;
    scores: Pair<number>; settled: boolean };
  version: number; // server revision
}
```

Khởi tạo: tất cả ô dân `{dan:5, quan:0}`, hai ô quan `{dan:0, quan:1}`, kho và nợ bằng 0, lượt hoàn chỉnh bằng 0. Gọi `prepareTurn` một lần trước khi công bố trạng thái đầu tiên. Lịch sử event hoặc snapshot lưu riêng phục vụ replay/undo; không để UI sửa trực tiếp state engine.

## 7. API và function


| Function                            | Trách nhiệm                               |
| ----------------------------------- | ----------------------------------------- |
| `createGame(rules, firstPlayer)`    | Khởi tạo và chuẩn bị lượt đầu             |
| `nextPit(index, dir)`               | Tính index vòng                           |
| `isQuanPit(index)`                  | Nhận dạng ô 0 và 6                        |
| `isEmpty(pit)`                      | Kiểm tra cả dân và quan                   |
| `isOwnDanPit(player, index)`        | Kiểm tra quyền chọn                       |
| `isGapAllowed(index, state)`        | Kiểm tra ô cách rỗng, xét biến thể        |
| `canCapture(index, state)`          | Kiểm tra ô có quân và quan non            |
| `prepareTurn(state)`                | Kiểm tra kết thúc, xuất quân, lặp thế     |
| `getLegalMoves(state)`              | Liệt kê tối đa 10 lựa chọn ô/chiều        |
| `validateMove(state, player, move)` | Chặn nước sai quyền hoặc sai dữ liệu      |
| `applyMove(state, move)`            | Tính toàn bộ lượt; trả state mới và event |
| `capturePit(state, index, player)`  | Chuyển dân/quan từ ô sang kho             |
| `finalizeByScore(state, reason)`    | Thu dân còn lại và tính kết quả           |
| `calculateScores(state)`            | Tính điểm kho sau nợ                      |
| `getPositionKey(state)`             | Khóa canonical của trạng thái đầu lượt    |
| `assertInvariants(state)`           | Kiểm tra bảo toàn quân và điểm            |
| `undoMove()`                        | Hoàn tác snapshot đầy đủ (local)          |
| `chooseBotMove(state, difficulty)`  | Chọn một nước hợp lệ                      |


## 8. Pseudocode xử lý lượt

```
prepareTurn(s):
  if bothQuanPitsEmpty(s): return finalizeByScore(s, BOTH_QUAN_EMPTY)
  if turnLimitReached(s): return technicalDraw(s, TURN_LIMIT)
  if allOwnDanPitsEmpty(s):
    own = min(5, capturedDan[player]); borrowed = 5 - own
    if capturedDan[other] < borrowed:
      return finalizeByScore(s, REFILL_IMPOSSIBLE)
    capturedDan[player] -= own
    capturedDan[other] -= borrowed
    debt[player] += borrowed
    for i in ownDanPits(player): pits[i].dan = 1
    emit REFILL and LOAN (if borrowed > 0)
  count = incrementRepetitionKey(s)
  if repetitionEnabled and count >= repetitionLimit:
    return technicalDraw(s, THREEFOLD_REPEAT)
  return s in AWAIT_MOVE

applyMove(s, move):
  require validateMove(s, currentPlayer, move)
  clone state; player = currentPlayer; dir = move.dir
  cursor = move.pit; phase = SOW; visited = empty set
  hand = pits[cursor].dan; pits[cursor].dan = 0
  emit PICKUP(cursor, hand)
  loop:
    if phase == SOW:
      while hand > 0:
        cursor = next(cursor, dir)
        pits[cursor].dan += 1; hand -= 1
        emit DROP(cursor)
    # only check cycles with hand empty
    key = serialize(pits, capturedDan, capturedQuan, cursor, dir, phase)
    if key in visited: return technicalDraw(s, TURN_CYCLE)
    visited.add(key)
    a = next(cursor, dir); b = next(a, dir)
    if phase == SOW and isDanPit(a) and pits[a].dan > 0:
      cursor = a; hand = pits[a].dan; pits[a].dan = 0
      emit PICKUP(cursor, hand); continue
    if isGapAllowed(a, s) and canCapture(b, s):
      capturePit(s, b, player); emit CAPTURE(b, amounts)
      cursor = b; phase = CAPTURE
      if bothQuanPitsEmpty(s):
        turnNumber += 1
        return finalizeByScore(s, BOTH_QUAN_EMPTY)
      continue
    break
  turnNumber += 1
  currentPlayer = other(player)
  emit TURN_END and prepareTurn(s)
  return state and events
```

`canCapture` trả false nếu ô rỗng hoặc quan non được bảo vệ. `isGapAllowed` yêu cầu ô rỗng và tuân thủ cấu hình ô quan rỗng. `applyMove` không chờ animation hay nhập liệu trong khi rải.

## 9. Bất biến và xác thực

- `sum(pits.dan) + sum(capturedDan) = 50` tại snapshot ổn định; trong animation tính thêm dân đang trên tay.
- `sum(pits.quan) + sum(capturedQuan) = 2`.
- Dân và nợ là số nguyên không âm; quan chỉ ở ô quan hoặc kho.
- `net[0] + net[1] + sum(pits.dan + pits.quan * quanValue) = 50 + 2 * quanValue`.
- Nếu kết thúc bằng thu quân, bàn rỗng và tổng điểm cuối bằng 70 (hoặc 60 nếu quan = 5).
- Không yêu cầu điểm ròng từng người luôn không âm vì có thể tồn tại nợ.
- `validateMove` từ chối game đã kết thúc, sai lượt, index ngoài 0..11 hoặc không nguyên, hướng khác ±1, chọn ô quan, ô đối phương, ô trống.
- Cấu hình bất biến sau khi bắt đầu; server xác thực input. Lỗi không thay đổi state hoặc lịch sử.

## 10. UI, asset và animation

- Board: đúng 2 hàng × 5 ô dân, 2 ô quan bán nguyệt; nền ngoài trong suốt. Ô quan không được vẽ sẵn quân quan cố định trong ảnh nền nếu sẽ hiển thị quân động.
- Sprite: `board.png`, `dan.png`, `quan.png`, `pit-selected.png`, `pit-valid.png`, `arrow-cw.png`, `arrow-ccw.png`, `capture-effect.png`.
- Quân dân/quan nên là sprite riêng. Hiển thị số lượng dân bằng badge nếu quá nhiều sỏi; số đếm là dữ liệu engine, không suy từ sprite.
- Chọn ô rồi chọn hướng, có thể preview chuỗi rải bằng mô phỏng trên bản sao. Hiển thị bên tới lượt, kho dân, kho quan, nợ và điểm.
- Event: `PICKUP`, `DROP`, `CAPTURE`, `REFILL`, `LOAN`, `TURN_END`, `SETTLE`, `GAME_END`.
- Engine trả event có index, số quân và thứ tự. UI phát tuần tự, khóa thao tác tới khi hoàn tất; có nút tua nhanh. Animation không quyết định luật.
- Với multiplayer, đồng bộ snapshot chính thức và version; reconnect có thể bỏ qua animation cũ.

## 11. Multiplayer và Bot AI

- Local 2P, đấu bot và online dùng chung engine thuần dữ liệu.
- Client gửi `{matchId, moveId, expectedVersion, pit, dir}`; server xác thực người chơi, version, xử lý idempotent, cập nhật snapshot rồi broadcast.
- Undo chỉ hỗ trợ local hoặc theo thỏa thuận hai người trên server; khôi phục kho, nợ, lượt, repetition map và kết quả.
- Bot Easy: random có seed trong legal moves. Medium: ưu tiên điểm ròng thu được, tránh để đối thủ ăn quan ngay lượt tới. Hard: minimax alpha-beta với depth/budget, dùng cùng `applyMove`; một node là một lượt đầy đủ.
- Hàm heuristic tham khảo: hiệu điểm ròng, cơ hội ăn quan, điểm có thể bị ăn, khả năng xuất quân và nợ. Không cộng hai lần giá trị quan vào điểm nếu đã tính điểm bắt được.
- Engine không phụ thuộc đồng hồ hệ thống, random hay UI. Random lựa chọn bot nằm ngoài engine; replay lưu move thực tế.

## 12. Test cases nghiệm thu

Các fixture cục bộ dưới đây cần được bổ sung phần quân còn lại vào kho hoặc ô xa thích hợp để giữ bất biến. Test helper luật đơn lẻ có thể dùng fixture rút gọn; integration test phải bảo toàn đủ 50 dân + 2 quan. Không phải kết quả test đã chạy.


| ID  | Tình huống                                     | Kỳ vọng                                         |
| --- | ---------------------------------------------- | ----------------------------------------------- |
| T01 | Khởi tạo                                       | 12 ô, 50 dân, 2 quan, 70 điểm                   |
| T02 | P1 đầu lượt                                    | 10 lựa chọn hợp lệ                              |
| T03 | Chọn ô 0 hoặc 6                                | Từ chối                                         |
| T04 | P1 chọn ô 1                                    | Từ chối                                         |
| T05 | Chọn ô rỗng                                    | Từ chối                                         |
| T06 | Hướng 0 hoặc index 12                          | Từ chối                                         |
| T07 | CW từ 11                                       | Ô kế là 0                                       |
| T08 | CCW từ 0                                       | Ô kế là 11                                      |
| T09 | Bốc 5 dân ô 7 CW                               | Rải ô 8,9,10,11,0 mỗi ô 1                       |
| T10 | Bốc 5 dân ô 7 CCW                              | Rải ô 6,5,4,3,2 mỗi ô 1                         |
| T11 | Bốc 13 dân                                     | Đi hết vòng rồi tiếp tục; ô nguồn nhận dân      |
| T12 | Rải qua ô quan có quan                         | Tăng dân, không đổi quan                        |
| T13 | Ô A là dân có quân                             | Bốc A, giữ nguyên chiều                         |
| T14 | Ô A là quan chứa dân                           | Hết lượt, không bốc                             |
| T15 | Ô A là quan chỉ chứa quan                      | Hết lượt, không bốc                             |
| T16 | A rỗng, B có 4 dân                             | Ăn 4 dân B                                      |
| T17 | A rỗng, B có 1 quan và 3 dân                   | Ăn cả hai nếu tắt quan non                      |
| T18 | A và B đều rỗng                                | Hết lượt                                        |
| T19 | A là quan rỗng, B có dân                       | Ăn B nếu bật allowEmptyQuanAsGap                |
| T20 | Như T19, tắt cấu hình                          | Hết lượt                                        |
| T21 | Hai cặp rỗng–có quân liên tiếp                 | Ăn cả hai ô có quân                             |
| T22 | Sau ăn, A tiếp theo có dân                     | Dừng, không bốc lại                             |
| T23 | Ăn ô dân bên mình                              | Hợp lệ                                          |
| T24 | Ăn ô dân bên đối phương                        | Hợp lệ                                          |
| T25 | B có quan + 4 dân, ngưỡng 5                    | Không ăn khi bật quan non                       |
| T26 | B có quan + 5 dân, ngưỡng 5                    | Ăn toàn bộ                                      |
| T27 | Ô quan không còn quan, có 1 dân                | Được ăn dù bật bảo vệ quan non                  |
| T28 | A có quan, không dân                           | Không coi là ô rỗng                             |
| T29 | 5 ô mình rỗng, kho có 7 dân                    | Rải 5, kho còn 2, không đổi lượt                |
| T30 | Kho mình 3, kho đối thủ 8                      | Vay 2, nợ tăng 2, kho đối thủ còn 6             |
| T31 | Kho mình 0, đối thủ đủ 5                       | Vay 5, không tạo dân                            |
| T32 | Hai kho cộng lại chỉ 4                         | Kết thúc REFILL\_IMPOSSIBLE, không rải một phần |
| T33 | Còn 1 ô quan có quân                           | Chưa kết thúc                                   |
| T34 | Hai quan lớn đã bị ăn, ô quan còn dân          | Chưa kết thúc                                   |
| T35 | Hai ô quan hoàn toàn rỗng                      | Thu dân đúng bên, không xuất quân nữa           |
| T36 | 24 dân + 1 quan, 26 dân + 1 quan, nợ 2 bên đầu | Điểm 32–38                                      |
| T37 | Mỗi bên 25 dân + 1 quan, không nợ              | Hòa 35–35                                       |
| T38 | Quan quy đổi 5                                 | Tổng điểm cuối 60                               |
| T39 | Lặp trạng thái lần thứ 3                       | Hòa kỹ thuật nếu bật                            |
| T40 | Bàn giống nhưng người đi khác                  | Không cùng position key                         |
| T41 | Bàn giống nhưng nợ khác                        | Không cùng position key                         |
| T42 | Vòng lặp nội lượt tại hand=0                   | Hòa TURN\_CYCLE                                 |
| T43 | Hết giới hạn lượt và vừa ăn hết quan           | Kết thúc tự nhiên được ưu tiên                  |
| T44 | Gửi move sau kết thúc                          | Từ chối, không đổi state                        |
| T45 | Gửi lại moveId                                 | Không thực hiện hai lần                         |
| T46 | expectedVersion cũ                             | Từ chối và đồng bộ lại                          |
| T47 | Undo lượt có vay dân                           | Khôi phục cả kho và nợ                          |
| T48 | Replay cùng initial state và moves             | Kết quả và event giống nhau                     |
| T49 | Bot không có nước khi game kết thúc            | Không chọn move                                 |
| T50 | Chạy nhiều trận ngẫu nhiên                     | Bảo toàn quân, điểm; không treo engine          |


## 13. Tiêu chí hoàn thành MVP

- Luật rải, rải tiếp, ăn liên hoàn, xuất quân, vay dân, tính điểm đúng theo ruleset đã khóa.
- Tất cả test nghiệm thu được chuyển thành unit/integration test tự động và chạy thành công.
- Ảnh bàn và hitbox có đúng 12 ô; hai hướng rải chính xác ở cả hai góc nhìn.
- Không thể ăn quan bằng cách rải trực tiếp; không rải quân quan; không tạo hoặc làm mất quân.
- Local, bot và server sử dụng chung một engine, không phụ thuộc tốc độ animation.
- UI giải thích luật quan non, vay dân và điều kiện hòa kỹ thuật trước trận.

## 14. Nguồn tham khảo và quyết định biến thể

- [Trường Mầm non Bắc Cầu – Trò chơi dân gian Ô ăn quan](https://mnbaccau.hanoi.edu.vn/tro-choi-cho-be/tro-choi-dan-gian-o-an-quan/ctmb/13293/394514): bố trí bàn, rải, ăn liên hoàn, xuất quân, kết thúc, biến thể quan non.
- [Trường Mầm non Bắc Biên – Trò chơi Ô ăn quan](https://mnbacbien.hanoi.edu.vn/tro-choi-cho-be/tro-choi-o-an-quan/ctmb/10904/221058): cách sắp xếp, quy đổi 5/10, biến thể không dùng ô quan rỗng làm ô cách.
- [VTC News – Hướng dẫn trò chơi Ô ăn quan](https://vtcnews.vn/huong-dan-tro-choi-o-an-quan-ar51462.html): ví dụ luật thi đấu quan = 5 dân, quan non dưới 3 dân.

MVP chọn quan = 10, cho phép ô quan rỗng làm ô cách, bắt buộc ăn liên hoàn khi hợp lệ, tắt quan non mặc định. Cách xử lý thiếu dân để vay, sổ nợ cụ thể, giới hạn lặp/lượt, server protocol và bot là đặc tả bổ sung của sản phẩm, không tuyên bố là luật cổ truyền duy nhất. Cần xác nhận ruleset trước phát hành. Tài liệu này là đặc tả, chưa phải engine đã lập trình hay test suite đã thực thi.