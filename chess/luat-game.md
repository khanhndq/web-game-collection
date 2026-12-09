# Luật chơi cờ vua (Chess)

## 1. Tổng quan

- Số người chơi: 2 (Trắng và Đen).
- Bàn cờ: 8 cột × 8 hàng, gồm 64 ô sáng và tối xen kẽ.
- Mỗi bên có 16 quân cờ.
- Trắng luôn đi trước. Hai bên luân phiên thực hiện một nước đi hợp lệ.
- Mục tiêu: chiếu hết (checkmate) Vua đối phương. Không thực sự ăn quân Vua.

## 2. Bàn cờ và vị trí xuất phát

Các cột được ký hiệu từ `a` đến `h`, các hàng từ `1` đến `8`. Khi nhìn từ phía Trắng, ô `h1` có màu sáng và ô `a1` có màu tối.

```
8  r n b q k b n r
7  p p p p p p p p
6  . . . . . . . .
5  . . . . . . . .
4  . . . . . . . .
3  . . . . . . . .
2  P P P P P P P P
1  R N B Q K B N R
   a b c d e f g h
```

Chữ hoa biểu thị quân Trắng, chữ thường biểu thị quân Đen.

FEN khởi tạo:

```
rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1
```


| Quân  | Tiếng Anh | Ký hiệu | Số lượng mỗi bên | Giá trị tham khảo |
| ----- | --------- | ------- | ----------------: | -----------------: |
| Vua   | King      | K       | 1                | Vô giá            |
| Hậu   | Queen     | Q       | 1                | 9                 |
| Xe    | Rook      | R       | 2                | 5                 |
| Tượng | Bishop    | B       | 2                | 3                 |
| Mã    | Knight    | N       | 2                | 3                 |
| Tốt   | Pawn      | P       | 8                | 1                 |


Giá trị quân chỉ dùng để đánh giá chiến thuật, không quyết định kết quả trận đấu.

## 3. Quy tắc di chuyển và ăn quân


| Quân  | Di chuyển                                                                | Ăn quân                                                |
| ----- | ------------------------------------------------------------------------ | ------------------------------------------------------ |
| Vua   | Một ô theo bất kỳ hướng nào                                              | Như cách di chuyển, nhưng không được vào ô bị tấn công |
| Hậu   | Không giới hạn số ô theo hàng ngang, dọc hoặc chéo                       | Như cách di chuyển                                     |
| Xe    | Không giới hạn số ô theo hàng ngang hoặc dọc                             | Như cách di chuyển                                     |
| Tượng | Không giới hạn số ô theo đường chéo                                      | Như cách di chuyển                                     |
| Mã    | Hình chữ L: hai ô theo một trục và một ô theo trục còn lại               | Tại ô đích                                             |
| Tốt   | Tiến một ô; từ vị trí xuất phát có thể tiến hai ô nếu cả hai ô đều trống | Tiến chéo một ô; có thêm luật bắt tốt qua đường        |


Quy tắc chung:

- Không được di chuyển ra ngoài bàn cờ hoặc đến ô đang có quân cùng phe.
- Ngoại trừ Mã, các quân không được nhảy qua quân chắn đường.
- Khi ăn quân, quân bị ăn được loại khỏi bàn cờ; quân tấn công chiếm ô đích, ngoại trừ bắt tốt qua đường.
- Tốt Trắng tiến về hàng 8; Tốt Đen tiến về hàng 1. Tốt không đi lùi hoặc ăn quân ngay phía trước.
- Không được thực hiện nước đi khiến Vua của mình bị chiếu hoặc tiếp tục bị chiếu.
- Hai Vua không được đứng cạnh nhau.
- Không được ăn Vua đối phương.

## 4. Các nước đi đặc biệt

### 4.1. Nhập thành (Castling)

Vua di chuyển hai ô về phía Xe; Xe chuyển sang ô ngay bên kia Vua. Đây là một nước đi duy nhất.


| Phe   | Loại     | Vua     | Xe      | Ký hiệu |
| ----- | -------- | ------- | ------- | ------- |
| Trắng | Cánh Vua | e1 → g1 | h1 → f1 | O-O     |
| Trắng | Cánh Hậu | e1 → c1 | a1 → d1 | O-O-O   |
| Đen   | Cánh Vua | e8 → g8 | h8 → f8 | O-O     |
| Đen   | Cánh Hậu | e8 → c8 | a8 → d8 | O-O-O   |


Điều kiện:

- Vua và Xe tương ứng chưa từng di chuyển.
- Không có quân nào nằm giữa Vua và Xe.
- Vua hiện không bị chiếu.
- Ô Vua đi qua và ô Vua đến đều không bị quân đối phương tấn công.

Quyền nhập thành không được khôi phục khi Vua hoặc Xe quay về vị trí ban đầu. Xe có thể đang bị tấn công mà vẫn được nhập thành nếu các điều kiện còn lại thỏa mãn.

### 4.2. Phong cấp (Promotion)

Khi Tốt đến hàng cuối cùng (hàng 8 với Trắng, hàng 1 với Đen), người chơi bắt buộc đổi Tốt thành Hậu, Xe, Tượng hoặc Mã cùng màu.

- Không được phong cấp thành Vua hoặc Tốt.
- Không phụ thuộc số quân đã bị ăn; có thể có nhiều Hậu cùng phe.
- Quân mới có hiệu lực ngay trong nước đi phong cấp.
- Ví dụ ký hiệu: `e8=Q`, `a1=N`.

### 4.3. Bắt tốt qua đường (En Passant)

Khi Tốt đối phương tiến hai ô từ vị trí xuất phát và dừng ngay cạnh Tốt của mình trên cùng một hàng, Tốt của mình có thể ăn nó như thể nó chỉ tiến một ô.

Ví dụ:

1. Tốt Trắng đang ở e5.
2. Tốt Đen đi d7 → d5.
3. Trắng có thể đi e5 → d6 và loại Tốt Đen ở d5 khỏi bàn cờ.

Quyền bắt tốt qua đường chỉ có hiệu lực ở lượt ngay sau nước tiến hai ô. Nước bắt vẫn phải bảo đảm Vua của mình không bị chiếu.

## 5. Chiếu Vua và chiếu hết


| Trạng thái | Mô tả                                                         |
| ---------- | ------------------------------------------------------------- |
| Check      | Vua đang bị quân đối phương tấn công                          |
| Checkmate  | Vua đang bị chiếu và bên đến lượt không có nước đi hợp lệ     |
| Stalemate  | Vua không bị chiếu nhưng bên đến lượt không có nước đi hợp lệ |


Khi bị chiếu, người chơi phải hóa giải bằng một nước đi hợp lệ: di chuyển Vua, ăn quân chiếu hoặc chắn đường chiếu nếu có thể.

Chiếu hết kết thúc trận đấu ngay lập tức. Stalemate là hòa, không phải thua.

Khi xác định ô bị tấn công, cần phân biệt nước tấn công với nước đi hợp lệ: một quân vẫn có thể được xem là tấn công một ô dù không thể đi đến ô đó vì sẽ khiến Vua của chính nó bị chiếu.

## 6. Điều kiện kết thúc trận đấu


| Điều kiện                                                                        | Kết quả                                                                                         |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Chiếu hết đối phương                                                             | Thắng                                                                                           |
| Đối phương đầu hàng                                                              | Thắng, trừ khi không thể chiếu hết đối phương bằng bất kỳ chuỗi nước đi hợp lệ nào (khi đó hòa) |
| Đối phương hết thời gian                                                         | Thắng nếu còn khả năng chiếu hết bằng một chuỗi nước đi hợp lệ; nếu không thì hòa               |
| Stalemate                                                                        | Hòa                                                                                             |
| Thế cờ chết: không bên nào có thể chiếu hết bằng bất kỳ chuỗi nước đi hợp lệ nào | Hòa tự động                                                                                     |
| Hai bên đồng ý hòa                                                               | Hòa                                                                                             |
| Cùng thế cờ xuất hiện ba lần                                                     | Có quyền yêu cầu hòa                                                                            |
| 50 nước của mỗi bên liên tiếp không ăn quân và không di chuyển Tốt               | Có quyền yêu cầu hòa                                                                            |
| Cùng thế cờ xuất hiện năm lần                                                    | Hòa tự động                                                                                     |
| 75 nước của mỗi bên liên tiếp không ăn quân và không di chuyển Tốt               | Hòa tự động, trừ khi nước cuối cùng chiếu hết                                                   |


### 6.1. Lặp lại thế cờ

Hai thế cờ được coi là giống nhau khi cùng bên đến lượt, các quân cùng loại và cùng màu nằm ở cùng vị trí, và các nước đi có thể thực hiện giống nhau (bao gồm quyền nhập thành và khả năng bắt tốt qua đường).

Các lần xuất hiện không cần liên tiếp. Luật ba lần cho phép yêu cầu hòa khi thế cờ đã xuất hiện ba lần hoặc nước đi dự định hợp lệ sẽ tạo ra lần thứ ba. Luật năm lần tự động kết thúc ván đấu.

### 6.2. Luật 50/75 nước

Một nước của mỗi bên tương đương hai half-move (ply). Bộ đếm được đặt lại về 0 khi có nước đi Tốt hoặc ăn quân.

- 100 half-move: có quyền yêu cầu hòa; cũng có thể yêu cầu trước một nước đi dự định hợp lệ đạt ngưỡng.
- 150 half-move: tự động hòa, ngoại trừ nước cuối chiếu hết.

### 6.3. Thế cờ chết

Một số ví dụ: Vua đối Vua, Vua và một Tượng đối Vua, Vua và một Mã đối Vua, hoặc chỉ còn các Vua và các Tượng đều hoạt động trên ô cùng màu. Đây là các ví dụ, không phải danh sách đầy đủ của mọi thế cờ chết.

## 7. Logic triển khai game engine


| Function                | Chức năng                                  |
| ----------------------- | ------------------------------------------ |
| `initializeBoard()`     | Khởi tạo bàn cờ và game state              |
| `getPseudoLegalMoves()` | Sinh nước đi theo quy tắc di chuyển cơ bản |
| `getLegalMoves()`       | Lọc bỏ nước đi khiến Vua của mình bị chiếu |
| `validateMove()`        | Kiểm tra một nước đi có hợp lệ không       |
| `makeMove()`            | Thực hiện nước đi và cập nhật game state   |
| `isSquareAttacked()`    | Kiểm tra ô có bị một phe tấn công không    |
| `isCheck()`             | Kiểm tra chiếu Vua                         |
| `isCheckmate()`         | Kiểm tra chiếu hết                         |
| `isStalemate()`         | Kiểm tra hết nước đi khi không bị chiếu    |
| `canCastle()`           | Kiểm tra nhập thành                        |
| `canEnPassant()`        | Kiểm tra bắt tốt qua đường                 |
| `promotePawn()`         | Phong cấp Tốt                              |
| `isDeadPosition()`      | Kiểm tra thế cờ không thể chiếu hết        |
| `checkRepetition()`     | Kiểm tra số lần lặp lại thế cờ             |
| `checkMoveRule()`       | Kiểm tra luật 50/75 nước                   |
| `undoMove()`            | Hoàn tác, khôi phục đầy đủ game state      |
| `getGameResult()`       | Xác định kết quả trận đấu                  |


### 7.1. Game state

Cần lưu tối thiểu:

- Bàn cờ 8 × 8 và vị trí, loại, màu của từng quân.
- Phe đến lượt (`white` hoặc `black`).
- Bốn quyền nhập thành: `K`, `Q`, `k`, `q`.
- Ô đích bắt tốt qua đường, nếu có.
- Bộ đếm half-move và full-move.
- Lịch sử nước đi và lịch sử thế cờ phục vụ kiểm tra lặp lại.
- Thời gian còn lại của mỗi bên nếu chế độ chơi có đồng hồ.
- Trạng thái và kết quả ván đấu.

### 7.2. Quy trình xử lý nước đi

1. Kiểm tra ván đấu chưa kết thúc và đúng lượt người chơi.
2. Kiểm tra ô xuất phát, ô đích và quân được chọn.
3. Sinh các nước đi theo quy tắc của quân cờ, gồm cả nước đặc biệt.
4. Mô phỏng nước đi và loại bỏ nếu Vua của bên đi bị chiếu.
5. Nếu Tốt đến hàng cuối, yêu cầu lựa chọn quân phong cấp.
6. Áp dụng nước đi hợp lệ; cập nhật quân bị ăn, quyền nhập thành, ô bắt tốt qua đường và bộ đếm.
7. Đổi lượt, lưu lịch sử, cập nhật đồng hồ nếu có.
8. Kiểm tra chiếu hết, stalemate, thế cờ chết và các điều kiện hòa; ưu tiên chiếu hết trước luật hòa 75 nước.
9. Cập nhật giao diện và chặn nước đi mới nếu trận đấu đã kết thúc.

## 8. Tài liệu tham khảo

- [FIDE Laws of Chess](https://handbook.fide.com/chapter/E012023) — luật cờ vua chính thức.
- [chess.js](https://github.com/jhlywa/chess.js) — thư viện JavaScript/TypeScript tham khảo cho việc sinh, kiểm tra và thực hiện nước đi. Cần kiểm tra phạm vi hỗ trợ của phiên bản sử dụng đối với các điều kiện hòa và thế cờ chết trước khi tích hợp.

> Tài liệu tập trung vào luật chơi và logic game engine. Các quy định thi đấu trực tiếp như chạm quân, trọng tài, ghi biên bản và xử lý vi phạm không nằm trong phạm vi này.