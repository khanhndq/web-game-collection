# Đặc tả luật game Cờ Caro (Gomoku / Five-in-a-row)

**Phiên bản:** 1.0 — MVP online  
**Đối tượng:** Developer, AI Coding Agent  
**Phạm vi:** Game engine, UI, multiplayer, bot và kiểm thử.

## 1. Mục tiêu và bộ luật mặc định

Hai người chơi lần lượt đặt X và O vào các ô trống. Người đầu tiên tạo được một chuỗi thắng hợp lệ theo hàng ngang, dọc hoặc chéo sẽ thắng. Không di chuyển hoặc ăn quân đã đặt.

Cờ caro tại Việt Nam có nhiều cách chơi, đặc biệt về chuỗi dài hơn 5 và cách tính mép bàn. Vì vậy đây là bộ luật sản phẩm được lựa chọn cho MVP, không phải luật thi đấu thống nhất toàn quốc.


| Thuộc tính     | Giá trị mặc định                                               |
| -------------- | -------------------------------------------------------------- |
| Bàn cờ         | 15 × 15 ô (225 ô)                                              |
| Số người       | 2                                                              |
| Quân           | X (đỏ), O (xanh)                                               |
| Đi trước       | X                                                              |
| Chuỗi thắng    | Đúng 5 quân liên tiếp                                          |
| Chặn hai đầu   | Không thắng nếu cả hai đầu bị chặn                             |
| Mép bàn        | Tính là một đầu bị chặn                                        |
| Chuỗi 6+       | Không thắng, nhưng nước đi vẫn hợp lệ                          |
| Luật cấm Renju | Không áp dụng                                                  |
| Thời gian      | Không giới hạn nếu chơi casual                                 |
| Hòa            | Bàn đầy và không có chuỗi thắng, hoặc thỏa thuận hòa (nếu bật) |


## 2. Bàn cờ và tọa độ

- Bàn cờ gồm 15 hàng và 15 cột, đánh vào tâm ô vuông, không phải giao điểm của đường kẻ.
- Khởi đầu tất cả ô trống. Không có quân được đặt sẵn.
- Tọa độ nội bộ zero-based: `row = 0..14`, `col = 0..14`.
- Gốc tọa độ ở góc trên trái; row tăng xuống dưới, col tăng sang phải.
- UI có thể hiển thị cột A–O và hàng 1–15, hàng 1 ở trên; không ảnh hưởng logic.
- Tâm bàn là `(7, 7)` (H8). Nước đầu không bắt buộc ở tâm.
- Có thể hỗ trợ 13×13, 19×19 hoặc kích thước khác từ 5×5 trở lên; kích thước phải cố định trong ván.

```
     A B C D E ... O
  1  . . . . . ... .
  2  . . . . . ... .
  3  . . . . . ... .
 ...
 15  . . . . . ... .
```

## 3. Quy trình lượt chơi

1. X bắt đầu.
2. Người đến lượt chọn đúng một ô trống trong bàn.
3. Engine xác minh trận chưa kết thúc, đúng người, tọa độ nguyên hợp lệ và ô chưa bị chiếm.
4. Đặt ký hiệu của người chơi vào ô.
5. Kiểm tra thắng theo bốn trục đi qua quân vừa đặt.
6. Nếu thắng, kết thúc ngay. Nếu không thắng và bàn đầy, xử hòa.
7. Nếu vẫn đang chơi, đổi lượt X ↔ O.

Nước đi sai không làm thay đổi bàn cờ, lịch sử, số lượt hoặc người đang đến lượt. Không được bỏ lượt, ăn quân, đổi vị trí quân hay đặt chồng lên ô đã chiếm.

## 4. Điều kiện thắng

### 4.1. Bốn trục kiểm tra


| Trục            | `dr` | `dc` |
| --------------- | ----: | ----: |
| Ngang           | 0    | 1    |
| Dọc             | 1    | 0    |
| Chéo xuống phải | 1    | 1    |
| Chéo xuống trái | 1    | -1   |


Đếm quân cùng phe liên tiếp từ nước vừa đánh về hai hướng đối nhau. Không bỏ qua ô trống hay quân đối phương. Tổng độ dài là `1 + countNegative + countPositive`.

Một trục thắng nếu tổng bằng 5 và có ít nhất một đầu không bị chặn (theo bộ luật mặc định). Chỉ cần một trong bốn trục thắng là đủ; có thể có nhiều trục thắng trong cùng nước.

### 4.2. Chặn hai đầu

Một đầu của chuỗi được xác định bằng ô ngay sau quân ngoài cùng, không phải ô cách xa hơn. Đầu bị chặn nếu là quân đối phương, hoặc nằm ngoài bàn và `edgeBlocks=true`. Ô trống không bị chặn.

Ký hiệu: `.` trống, `#` ngoài bàn, `X` quân đang xét, `O` đối thủ.


| Mẫu                         | Kết quả mặc định                 |
| --------------------------- | -------------------------------- |
| `.XXXXX.`                   | Thắng                            |
| `OXXXXX.`                   | Thắng                            |
| `.XXXXXO`                   | Thắng                            |
| `OXXXXXO`                   | Không thắng                      |
| `#XXXXX.`                   | Thắng                            |
| `#XXXXXO`                   | Không thắng                      |
| `#XXXXX#`                   | Không thắng (ví dụ bàn rộng 5 ô) |
| `.[XX.XXX](http://XX.XXX).` | Không thắng vì đứt đoạn          |
| `.XXXXXX.`                  | Không thắng vì dài hơn 5         |


Đối với O, áp dụng quy tắc giống hệt. Không có ngoại lệ cho người đi trước.

### 4.3. Overline (chuỗi dài hơn 5)

Ví dụ `XXX.XX` được lấp khoảng trống thành `XXXXXX`. Với luật đúng 5, đây là nước hợp lệ nhưng không thắng theo trục đó. Không được cắt một chuỗi 6+ thành nhóm 5 để tính thắng. Nếu đồng thời tạo một chuỗi đúng 5 hợp lệ trên trục khác, người chơi vẫn thắng.

## 5. Các biến thể luật (tùy chọn phòng chơi)


| Rule ID                  | Điều kiện độ dài    | Chặn hai đầu                                       |
| ------------------------ | ------------------- | -------------------------------------------------- |
| `CARO_EXACT5` (mặc định) | Đúng 5              | Có; mép bàn chặn                                   |
| `CARO_AT_LEAST5`         | Từ 5 trở lên        | Có; áp dụng cho toàn chuỗi, kể cả 6+               |
| `CARO_OVERLINE_WINS`     | Đúng 5 hoặc dài hơn | Chặn hai đầu chỉ áp dụng cho đúng 5; 6+ luôn thắng |
| `GOMOKU_FREESTYLE`       | Từ 5 trở lên        | Không                                              |
| `GOMOKU_EXACT5`          | Đúng 5              | Không                                              |


`edgeBlocks=false` là tùy chọn cho các chế độ có chặn hai đầu. Khi tắt, mép bàn không được tính là đầu bị chặn dù không có ô để đặt thêm quân.

Renju có luật riêng về nước cấm và khai cuộc; không triển khai bằng cách chỉ đổi điều kiện độ dài. Ngoài phạm vi MVP. Tic-tac-toe 3×3 cũng là game khác.

Phòng chơi phải công bố và khóa cấu hình trước ván; matchmaking chỉ ghép những người dùng cùng ruleset và kích thước bàn. Không thay đổi luật giữa trận.

## 6. Kết thúc ván

- Thắng: tạo chuỗi hợp lệ, đối phương đầu hàng, hoặc đối phương hết giờ nếu chế độ có đồng hồ.
- Hòa: bàn đầy và nước cuối không thắng; hoặc hai bên đồng ý hòa nếu chức năng được bật.
- Ưu tiên kiểm tra thắng trước bàn đầy.
- Không có luật lặp thế cờ hay 50 nước vì quân chỉ được thêm vào bàn.
- Ngắt kết nối không mặc định là thua ngay: cho phép kết nối lại trong thời gian grace period, sau đó xử theo chính sách phòng (ví dụ thua do bỏ trận).
- Sau khi kết thúc, không nhận nước đi mới.

## 7. Game State (TypeScript)

```
type Player = 'X' | 'O';
type Cell = Player | null;
type Position = { row: number; col: number };
type RuleId = 'CARO_EXACT5' | 'CARO_AT_LEAST5' |
  'CARO_OVERLINE_WINS' | 'GOMOKU_FREESTYLE' | 'GOMOKU_EXACT5';
interface Rules {
  id: RuleId;
  size: number;
  edgeBlocks: boolean;
}
interface Move extends Position {
  player: Player;
  ply: number; // bắt đầu từ 1
}
type Result =
  | { kind: 'playing' }
  | { kind: 'win'; winner: Player; reason: 'line' | 'resign' | 'timeout' | 'disconnect' }
  | { kind: 'draw'; reason: 'board-full' | 'agreement' };
interface GameState {
  rules: Rules;
  board: Cell[][];
  currentPlayer: Player;
  moves: Move[];
  result: Result;
  winningLines: Position[][];
  version: number;
}
```

Bất biến: bàn có `size` hàng và cột; mỗi tọa độ lịch sử là duy nhất; số ô đã chiếm bằng `moves.length`; khi đang chơi lượt là X nếu số nước chẵn, O nếu lẻ. Sau nước kết thúc, giữ `currentPlayer` tại người vừa đánh; `result` là nguồn sự thật về trạng thái kết thúc.

Khởi tạo bằng `Array.from({length: size}, () => Array<Cell>(size).fill(null))`, tránh chia sẻ cùng mảng giữa các hàng.

## 8. Engine API đề xuất


| Function                             | Trách nhiệm                             |
| ------------------------------------ | --------------------------------------- |
| `createGame(rules)`                  | Kiểm tra cấu hình, khởi tạo bàn trống   |
| `isInBounds(board, pos)`             | Kiểm tra tọa độ nguyên, trong bàn       |
| `validateMove(state, player, pos)`   | Xác minh lượt, trạng thái, ô trống      |
| `getLegalMoves(state)`               | Danh sách ô trống khi đang chơi         |
| `scanLine(board, pos, dr, dc)`       | Đếm toàn bộ chuỗi liên tiếp và hai đầu  |
| `isWinningLine(line, rules)`         | Áp dụng ruleset                         |
| `getWinningLines(board, pos, rules)` | Trả về tất cả trục thắng                |
| `makeMove(state, player, pos)`       | Áp dụng nước đi và kết quả              |
| `resign(state, player)`              | Xử thua do đầu hàng                     |
| `undoMove(state)`                    | Hoàn tác ở local/training nếu được phép |
| `replayGame(rules, moves)`           | Tái dựng và xác thực lịch sử            |
| `getGameResult(state)`               | Trả kết quả hiện tại                    |


Error codes: `GAME_FINISHED`, `NOT_YOUR_TURN`, `INVALID_POSITION`, `CELL_OCCUPIED`, `INVALID_RULES`, `STALE_VERSION`, `NOT_A_PLAYER`.

## 9. Thuật toán kiểm tra thắng

Pseudocode gần TypeScript; các kiểu và hàm phụ theo định nghĩa trên.

```
const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;

function scanLine(board, pos, dr, dc, edgeBlocks) {
  const player = board[pos.row][pos.col];
  if (player === null) throw new Error('Expected placed piece');

  function scan(sign) {
    const cells = [];
    let row = pos.row + dr * sign;
    let col = pos.col + dc * sign;
    while (isInBounds(board, {row, col}) && board[row][col] === player) {
      cells.push({row, col});
      row += dr * sign;
      col += dc * sign;
    }
    const blocked = !isInBounds(board, {row, col})
      ? edgeBlocks
      : board[row][col] !== null; // khác player do vòng lặp đã dừng
    return {cells, blocked};
  }

  const a = scan(-1), b = scan(1);
  const cells = [...a.cells.reverse(), pos, ...b.cells];
  return {cells, length: cells.length, bothBlocked: a.blocked && b.blocked};
}

function isWinningLine(line, rules) {
  const n = line.length;
  switch (rules.id) {
    case 'CARO_EXACT5': return n === 5 && !line.bothBlocked;
    case 'CARO_AT_LEAST5': return n >= 5 && !line.bothBlocked;
    case 'CARO_OVERLINE_WINS': return n > 5 || (n === 5 && !line.bothBlocked);
    case 'GOMOKU_FREESTYLE': return n >= 5;
    case 'GOMOKU_EXACT5': return n === 5;
    default: throw new Error('INVALID_RULES');
  }
}

function getWinningLines(board, pos, rules) {
  return DIRECTIONS.map(([dr, dc]) => scanLine(board, pos, dr, dc, rules.edgeBlocks))
    .filter(line => isWinningLine(line, rules))
    .map(line => line.cells);
}
```

Chỉ cần kiểm tra các trục qua nước mới vì ở ván hợp lệ, nếu đã có chuỗi thắng từ trước thì trận phải kết thúc. Độ phức tạp kiểm tra thắng O(N) cho bàn N×N; nếu sao chép cả bàn bất biến thì chi phí cập nhật có thể là O(N²). Không cần quét toàn bàn sau mỗi nước.

### Pipeline áp dụng nước đi

```
makeMove(state, player, pos):
  validateMove(...) hoặc trả lỗi, không mutate state
  next = copyState(state)
  next.board[pos.row][pos.col] = player
  append move với ply = state.moves.length + 1
  next.version = state.version + 1
  next.winningLines = getWinningLines(next.board, pos, next.rules)
  if next.winningLines không rỗng:
      next.result = win(player, line)
  else if next.moves.length == size * size:
      next.result = draw(board-full)
  else:
      next.currentPlayer = opposite(player)
  return next
```

`copyState` phải sao chép những dữ liệu sẽ bị thay đổi, không sửa state cũ. Với replay, gọi cùng `makeMove` cho từng nước, từ chối lịch sử chứa nước sau trạng thái kết thúc.

## 10. Multiplayer và đồng hồ

- Server có quyền quyết định luật và kết quả; client chỉ gửi yêu cầu đặt quân.
- Ví dụ event `move.request`: `{matchId, moveId, expectedVersion, row, col}`. Server lấy người chơi từ phiên xác thực, không tin trường player do client gửi.
- Xử lý theo transaction/lock trên mỗi match: xác minh phiên, version, lượt, ô, deadline; áp dụng đúng một lần; lưu state và phát `move.applied` hoặc `match.finished`.
- `moveId` là khóa idempotency theo người chơi và match. Request lặp lại trả kết quả đã lưu, không đặt thêm quân. Request dùng lại ID với payload khác phải báo lỗi.
- Nếu version không khớp, trả `STALE_VERSION` và snapshot mới. Client nhận event theo version, xin snapshot nếu thiếu event.
- Đồng hồ (tùy chọn): server giữ deadline và thời gian còn lại của mỗi bên; hết giờ tại hoặc trước lúc server chấp nhận nước đi thì xử thua. Dùng cùng cơ chế lock cho timer và nước đi. Không phụ thuộc giờ client.
- Khi reconnect, đồng bộ state, rules, version, deadline và kết quả. Với ván xếp hạng, không hoàn tác; local/training có thể undo và tính lại lịch sử.

## 11. UI và asset

- `board.png` hoặc lưới vẽ bằng Canvas/CSS/SVG; tách khỏi lớp quân.
- `piece-x.png`, `piece-o.png`: PNG nền trong suốt; quân X đỏ, O xanh theo bộ asset đã thiết kế.
- Có thể đổi skin nhưng không thay đổi định danh X/O hoặc kích thước logic.
- `last-move.png`, `hover.png`, `win-line.png`: marker nước cuối, preview ô trống và hiệu ứng chuỗi thắng.
- Bàn hiển thị 15×15 ô đều nhau; tránh nhầm 15 giao điểm với 15 ô. Nếu asset có viền, xác định riêng vùng chơi chính xác.
- Ánh xạ click/touch: `col=floor((x-playAreaLeft)/cellWidth)`, `row=floor((y-playAreaTop)/cellHeight)`; kiểm tra tọa độ ngoài vùng và xử lý scale/zoom theo bounding box thực tế.
- Hiển thị lượt, đồng hồ nếu có, người thắng và lý do; highlight tất cả `winningLines`.
- Không hiện thắng giả khi chỉ có 5 quân bị chặn hai đầu. Có thể hiển thị giải thích tùy chọn.
- Hỗ trợ keyboard, focus và nhãn tọa độ; phân biệt X/O bằng hình dạng, không chỉ màu.

## 12. Bot AI

- Easy: chọn ngẫu nhiên hoặc theo heuristic đơn giản trong tập nước hợp lệ.
- Medium: ưu tiên thắng ngay, chặn nước thắng ngay của đối phương, đánh giá chuỗi và đầu mở.
- Hard: minimax/negamax + alpha-beta pruning, giới hạn thời gian; có thể dùng iterative deepening và transposition table.
- Ưu tiên candidate gần quân đã đặt để giảm nhánh; vẫn phải bảo đảm phát hiện nước thắng và nước phòng thủ trực tiếp, chọn ô hợp lệ nếu không có candidate.
- Dùng cùng `isWinningLine` và `makeMove` của engine, tránh bot đánh giá overline là thắng trong ruleset đúng 5.
- Thế bốn quân mở hai đầu thường rất mạnh nhưng không phải quy tắc thắng tức thì; chỉ engine quyết định kết quả.

## 13. Test cases bắt buộc

Các test mẫu chuỗi dưới đây dùng X, `.` là trống, `#` là mép bàn; trừ khi ghi khác dùng `CARO_EXACT5` và `edgeBlocks=true`. Test đơn vị scan có thể dựng bàn fixture trực tiếp; test tích hợp phải dùng lịch sử hợp lệ chưa kết thúc.


| ID  | Trường hợp                                   | Kỳ vọng                              |
| --- | -------------------------------------------- | ------------------------------------ |
| T01 | Khởi tạo 15×15                               | 225 ô trống, X đi trước              |
| T02 | Đặt X vào tâm                                | Thành công, lượt O                   |
| T03 | O đi đầu                                     | NOT\_YOUR\_TURN                      |
| T04 | X đánh hai lượt liên tiếp                    | NOT\_YOUR\_TURN                      |
| T05 | Đặt vào ô có quân                            | CELL\_OCCUPIED                       |
| T06 | Tọa độ âm                                    | INVALID\_POSITION                    |
| T07 | Tọa độ bằng size                             | INVALID\_POSITION                    |
| T08 | Tọa độ thập phân, NaN                        | INVALID\_POSITION                    |
| T09 | Nước sai                                     | State/version/lịch sử không đổi      |
| T10 | 4 quân liên tiếp                             | Chưa thắng                           |
| T11 | `.XXXXX.` ngang                              | Thắng                                |
| T12 | `.XXXXX.` dọc                                | Thắng                                |
| T13 | 5 quân chéo xuống phải                       | Thắng                                |
| T14 | 5 quân chéo xuống trái                       | Thắng                                |
| T15 | `OXXXXX.`                                    | Thắng                                |
| T16 | `.XXXXXO`                                    | Thắng                                |
| T17 | `OXXXXXO`                                    | Không thắng                          |
| T18 | `#XXXXX.`                                    | Thắng                                |
| T19 | `#XXXXXO`                                    | Không thắng                          |
| T20 | `#XXXXX#` trên bàn rộng 5                    | Không thắng                          |
| T21 | `#XXXXXO`, edgeBlocks=false                  | Thắng                                |
| T22 | [`XX.XXX`](http://XX.XXX)                    | Không thắng                          |
| T23 | `XXOXXX`                                     | Không thắng                          |
| T24 | `XXXXXX`                                     | Không thắng                          |
| T25 | Lấp khoảng trống `XXX.XX`                    | Hợp lệ, không thắng theo trục này    |
| T26 | Một trục 6+, trục khác đúng 5 mở             | Thắng, highlight đúng trục           |
| T27 | Hai trục đúng 5 hợp lệ                       | Thắng, trả cả hai chuỗi              |
| T28 | Hai trục 5 bị chặn hai đầu                   | Không thắng                          |
| T29 | O tạo chuỗi thắng                            | O thắng                              |
| T30 | Ô cuối bàn tạo chuỗi thắng                   | Thắng thay vì hòa                    |
| T31 | Ô cuối bàn không tạo chuỗi thắng             | Hòa board-full                       |
| T32 | Đánh sau khi trận kết thúc                   | GAME\_FINISHED                       |
| T33 | Freestyle: `OXXXXXO`                         | Thắng                                |
| T34 | Freestyle: 6+                                | Thắng                                |
| T35 | Gomoku exact5: `OXXXXXO`                     | Thắng                                |
| T36 | Gomoku exact5: 6+                            | Không thắng                          |
| T37 | Caro at least5: 6+ mở một đầu                | Thắng                                |
| T38 | Caro at least5: 6+ bị chặn hai đầu           | Không thắng                          |
| T39 | Caro overline wins: 6+ bị chặn hai đầu       | Thắng                                |
| T40 | Đầu hàng                                     | Đối phương thắng                     |
| T41 | Hết giờ chế độ timed                         | Đối phương thắng                     |
| T42 | Undo local                                   | Khôi phục ô, lượt, lịch sử, kết quả  |
| T43 | Replay hợp lệ                                | State logic giống bản gốc            |
| T44 | Replay có nước sau thắng                     | Từ chối                              |
| T45 | Request trùng moveId                         | Chỉ áp dụng một lần                  |
| T46 | Hai request cùng version                     | Tối đa một nước thành công           |
| T47 | Reconnect                                    | Snapshot và version chính xác        |
| T48 | Bot nhận thế có nước thắng ngay              | Chọn nước thắng hợp lệ (medium/hard) |
| T49 | Bot nhận overline không thắng                | Không đánh giá là thắng              |
| T50 | Click ngoài play area                        | Không gửi nước đi                    |
| T51 | Khởi tạo các hàng mảng độc lập               | Đặt một ô không thay đổi hàng khác   |
| T52 | Cấu hình kích thước &lt; 5 hoặc không nguyên | INVALID\_RULES                       |


## 14. Tiêu chí nghiệm thu MVP

- Chơi đủ một ván local 2 người với luật mặc định.
- Tất cả bốn hướng thắng, luật hai đầu, mép bàn và overline có unit test.
- Engine độc lập với UI và dùng chung cho người chơi, bot, server.
- Không mất đồng bộ khi gửi lại request hoặc reconnect.
- UI hiển thị đúng tọa độ, lượt, kết quả, highlight và bộ luật đang áp dụng.
- Cho phép mở rộng skin, kích thước bàn và ruleset mà không viết lại thuật toán scan.

Các test case trên là đặc tả kiểm thử, chưa phải kết quả thực thi. Tài liệu không cung cấp một game engine hoàn chỉnh đã được chạy kiểm thử.

## 15. Nguồn tham khảo

- [CoCaro.vn](http://CoCaro.vn) [— Luật chơi cờ caro](https://cocaro.vn/luat-choi-co-caro): quy tắc cơ bản và các biến thể.
- [cocaro.net](http://cocaro.net) [— Luật chơi cờ caro](https://cocaro.net/luat-choi-co-caro): khác biệt cấu hình 5 quân, chặn hai đầu và kích thước bàn.
- [cocaro.net](http://cocaro.net) [— Luật chặn hai đầu](https://cocaro.net/luat-chan-2-dau): cách xử lý mép bàn như một đầu chặn.
- [ChessPlayX — Luật chơi cờ caro](https://chessplayx.com/vi/rules/gomoku): ví dụ triển khai đúng 5, chặn hai đầu và mép bàn.
- [Gomoku](https://en.wikipedia.org/wiki/Gomoku): phân biệt các biến thể, gồm trường hợp overline được miễn luật chặn hai đầu.

Nguồn tham khảo mô tả các phiên bản khác nhau; lựa chọn mặc định và cấu hình trong tài liệu là quyết định thiết kế MVP, không khẳng định là luật duy nhất.