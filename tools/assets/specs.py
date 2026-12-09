"""Khai báo sprite cho từng game.

Mỗi sprite: (tên, sheet, (x, y, w, h)[, grow]).
- Hộp (x, y, w, h) tính theo pixel của ảnh nguồn và chỉ cần *chứa tâm* của sprite;
  slice.py tự dò biên thật theo kênh alpha, nên ảnh nguồn lệch vài pixel vẫn cắt đúng.
- `grow` = số pixel nới ra quanh sprite để giữ quầng sáng (mặc định 10).
- "canvas": đưa mọi sprite trong một thư mục con về chung một khung, để app vẽ không cần canh từng cái.
  "center" = canh giữa, "bottom" = canh đáy (quân cờ vua), "fit" = thu về cùng chiều cao rồi canh giữa
  (dùng khi các nút trong ảnh nguồn to nhỏ khác nhau).
- Tọa độ trong "board" tính theo ảnh nguồn; slice.py tự quy đổi về ảnh bàn đã cắt.
"""


def row(prefix, sheet, names, xs, y, w, h, grow=10):
    """Một hàng sprite cùng kích thước, cách nhau theo danh sách xs."""
    return [(f"{prefix}{n}", sheet, (x, y, w, h), grow) for n, x in zip(names, xs)]


BUTTONS7 = ["home", "undo", "restart", "settings", "info", "sound", "music"]
# Sheet nút 280px/ô (cờ thú, ô ăn quan bổ sung): nút 236x241 tại (22, 19) trong mỗi ô.
def grid280(prefix, sheet, names):
    return [(f"{prefix}{n}", sheet, (22 + 280 * i, 19, 236, 241), 4) for i, n in enumerate(names)]


# ---------------------------------------------------------------- CỜ THÚ
ANIMALS_ROW_A = ["elephant", "lion", "tiger", "leopard"]
ANIMALS_ROW_B = ["dog", "wolf", "cat", "rat"]
ANIMAL_XS = [758, 953, 1143, 1334]

ANIMAL_BOARD_XS = [84, 215, 350, 483, 621, 755, 890, 1022]             # 8 biên cột
ANIMAL_BOARD_YS = [96, 233, 373, 512, 646, 780, 913, 1047, 1182, 1319]  # 10 biên hàng
# Ảnh nguồn vẽ bẫy lệch một hàng (c8,e8,d7 / d3,c2,e2). Hoán đổi ô (cột, hàng) để về đúng luật
# (c9,e9,d8 / c1,e1,d2).
ANIMAL_TRAP_SWAPS = [((2, 0), (2, 1)), ((4, 0), (4, 1)), ((3, 1), (3, 2)),
                     ((3, 7), (3, 6)), ((2, 8), (2, 7)), ((4, 8), (4, 7))]

ANIMAL = {
    "dir": "animal-chess",
    "sheets": {
        "main": "Cờ Thú Jungle Chess Asset Sheet.png",
        "board": {"file": "board-7x9.png",
                  "swap_cells": (ANIMAL_BOARD_XS, ANIMAL_BOARD_YS, ANIMAL_TRAP_SWAPS)},
        "buttons": "buttons.png",
    },
    "canvas": {"pieces": "center", "buttons": "center"},
    "sprites": (
        row("pieces/red_", "main", ANIMALS_ROW_A, ANIMAL_XS, 22, 200, 207)
        + row("pieces/red_", "main", ANIMALS_ROW_B, ANIMAL_XS, 223, 200, 204)
        + row("pieces/blue_", "main", ANIMALS_ROW_A, ANIMAL_XS, 422, 200, 203)
        + row("pieces/blue_", "main", ANIMALS_ROW_B, ANIMAL_XS, 620, 200, 203)
        + [
            ("ui/flag_red", "main", (616, 856, 106, 144)),
            ("ui/flag_blue", "main", (744, 856, 112, 145)),
            ("highlight/select", "main", (870, 858, 135, 138)),
            ("highlight/move", "main", (1009, 869, 113, 118)),
            ("highlight/capture", "main", (1137, 868, 113, 119)),
            ("board", "board", (0, 0, 1106, 1422), 6),
        ]
        + grid280("buttons/", "buttons", BUTTONS7)
    ),
    "board": {
        "sprite": "board", "kind": "cells", "cols": 7, "rows": 9,
        "colEdges": ANIMAL_BOARD_XS, "rowEdges": ANIMAL_BOARD_YS,
        "note": "board[y][x]; y=0 là hàng 9 (phe Xanh, phía trên). Địa hình đã vẽ sẵn trong ảnh.",
    },
}

# ---------------------------------------------------------------- CARO
CARO_SKINS_1 = ["classic", "white", "black", "ice"]
CARO_SKINS_2 = ["neon", "gold", "amethyst", "sakura"]
CARO = {
    "dir": "caro",
    "sheets": {"main": "Glossy Gomoku Game Asset Collection.png", "v2": "sheet-v2.png"},
    "canvas": {"pieces": "center", "buttons": "fit", "buttons-blue": "center"},
    "sprites": (
        row("pieces/x_", "main", CARO_SKINS_1, [641, 1019, 1382, 1752], 25, 160, 164)
        + row("pieces/o_", "main", CARO_SKINS_1, [816, 1183, 1548, 1923], 21, 167, 172)
        + row("pieces/x_", "main", CARO_SKINS_2, [637, 1008, 1381, 1763], 205, 163, 165, 14)
        + row("pieces/o_", "main", CARO_SKINS_2, [805, 1174, 1550, 1937], 203, 172, 171, 14)
        + [
            ("pieces/x_candy", "v2", (986, 100, 200, 201)),
            ("pieces/o_candy", "v2", (1207, 94, 209, 213)),
            ("board", "v2", (15, 75, 935, 953), 6),
            ("highlight/cell_blue", "main", (764, 411, 127, 123), 14),
            ("highlight/cell_yellow", "main", (908, 411, 129, 123), 14),
            ("highlight/last_move", "main", (1469, 405, 139, 136), 14),
            ("highlight/win_line_candy", "v2", (999, 530, 403, 111), 16),
            ("highlight/win_line_blue", "main", (1659, 399, 441, 17), 8),
            ("highlight/win_line_red", "main", (1660, 441, 439, 20), 8),
            ("highlight/win_line_gold", "main", (1659, 468, 443, 48), 8),
            ("highlight/win_line_sakura", "main", (1647, 512, 477, 67), 8),
            ("ui/crown_gold", "main", (1330, 586, 158, 120)),
            ("ui/crown_silver", "main", (1514, 586, 158, 120)),
            ("ui/crown_bronze", "main", (1695, 589, 155, 109)),
            ("ui/wreath", "main", (1866, 582, 168, 130)),
        ]
        + row("buttons/", "v2", ["home", "undo", "redo", "settings"], [969, 1092, 1207, 1323], 694, 118, 122)
        + row("buttons/", "v2", ["info", "sound", "music"], [987, 1133, 1280], 870, 136, 138)
        + row("buttons-blue/", "main", BUTTONS7, [45, 227, 406, 585, 768, 950, 1133], 586, 154, 125)
    ),
    "board": {
        "sprite": "board", "kind": "cells", "cols": 15, "rows": 15,
        "colEdges": [92, 143, 196, 248, 300, 353, 405, 457, 510, 562, 614, 666, 719, 772, 824, 875],
        "rowEdges": [161, 213, 265, 319, 373, 425, 477, 530, 584, 636, 688, 739, 792, 844, 896, 945],
        "note": "Đánh vào tâm ô. Đường kẻ ngang trong ảnh không đều tuyệt đối (lệch tới 5px), dùng rowEdges đo thực tế.",
    },
}

# ---------------------------------------------------------------- CỜ VUA
CHESS_TYPES = ["k", "q", "r", "b", "n", "p"]
CHESS_XS = [48, 308, 548, 770, 1006, 1245]
CHESS = {
    "dir": "chess",
    "sheets": {"main": "Fantasy Chess UI Sprite Sheet.png", "v2": "sheet-v2.png"},
    "canvas": {"pieces": "bottom", "buttons": "center"},
    "sprites": (
        # Quân lấy từ sheet đầu (cao 243-351px); quân trong sheet-v2 chỉ bằng nửa độ phân giải nên bỏ.
        [(f"pieces/white_{t}", "main", (x, y, w, h)) for t, x, y, w, h in zip(
            CHESS_TYPES, CHESS_XS, [12, 36, 87, 54, 55, 117], [197, 197, 176, 171, 198, 163], [348, 324, 272, 306, 305, 243])]
        + [(f"pieces/black_{t}", "main", (x, y, w, h)) for t, x, y, w, h in zip(
            CHESS_TYPES, CHESS_XS, [376, 403, 454, 421, 422, 482], [197, 197, 176, 171, 198, 164], [351, 324, 273, 306, 306, 245])]
        + [
            ("tiles/light", "main", (49, 804, 229, 229), 4),
            ("tiles/dark", "main", (350, 804, 228, 229), 4),
            ("board", "v2", (31, 27, 661, 692), 6),
            ("highlight/move", "v2", (269, 732, 141, 140), 12),
            ("highlight/capture", "v2", (651, 731, 150, 143), 12),
            ("highlight/last_move", "v2", (1037, 731, 147, 143), 12),
            ("highlight/selected", "v2", (1212, 716, 183, 173), 12),
            ("highlight/move_dot", "main", (991, 878, 86, 89), 14),
            ("highlight/capture_ring", "main", (1189, 828, 188, 190), 14),
        ]
        + row("buttons/", "v2", ["home", "undo", "redo", "settings", "info", "sound", "music"],
              [71, 265, 456, 645, 835, 1027, 1219], 904, 169, 166)
    ),
    "board": {
        "sprite": "board", "kind": "cells", "cols": 8, "rows": 8,
        "colEdges": [76, 149, 222, 294, 366, 437, 509, 581, 652],
        "rowEdges": [76, 151, 225, 300, 374, 449, 523, 598, 673],
        "note": "Hàng 0 là hàng 8 (Đen ở trên), a1 là ô tối. Ô không vuông hẳn (72x74.6px). "
                "Bàn chỉ 661x692px; cần nét hơn thì ghép 8x8 từ tiles/light + tiles/dark (229px).",
    },
}

# ---------------------------------------------------------------- Ô ĂN QUAN
# Chỉ số ô theo luat-game.md: 0 = quan trái, 1..5 = hàng trên (P2) trái->phải,
# 6 = quan phải, 7..11 = hàng dưới (P1) phải->trái.
_OAQ_XS = [359, 544, 727, 909, 1092]
OAQ_PITS = (
    [{"index": 0, "kind": "quan", "cx": 157, "cy": 294, "w": 190, "h": 360}]
    + [{"index": 1 + i, "kind": "dan", "cx": x, "cy": 193, "w": 160, "h": 166} for i, x in enumerate(_OAQ_XS)]
    + [{"index": 6, "kind": "quan", "cx": 1293, "cy": 294, "w": 190, "h": 360}]
    + [{"index": 7 + i, "kind": "dan", "cx": x, "cy": 392, "w": 160, "h": 166} for i, x in enumerate(reversed(_OAQ_XS))]
)
OAQ_STONES = [(47, 598, 90, 75), (158, 600, 95, 71), (273, 597, 89, 71), (384, 598, 87, 71), (488, 596, 88, 70),
              (43, 703, 92, 77), (158, 702, 90, 76), (272, 713, 90, 64), (385, 703, 88, 77), (493, 712, 86, 67)]
OAQ = {
    "dir": "o-an-quan",
    "sheets": {"main": "Ô Ăn Quan Village Game Assets.png", "v2": "sheet-v2.png", "extra": "buttons-extra.png"},
    "canvas": {"stones": "center", "buttons": "center", "buttons-cloud": "center"},
    "sprites": (
        [("board", "v2", (8, 41, 1432, 506), 6)]
        + [(f"stones/dan_{i + 1:02d}", "v2", b, 6) for i, b in enumerate(OAQ_STONES)]
        + [
            ("ui/stone_pile", "v2", (610, 599, 260, 190), 6),
            ("quan/lotus", "v2", (896, 591, 251, 199), 6),
            ("quan/cloud", "v2", (1164, 592, 256, 198), 6),
            ("highlight/pit", "v2", (36, 832, 271, 219), 14),
            ("ui/logo", "main", (1352, 12, 410, 414)),
            ("ui/background", "main", (1328, 445, 431, 413), 4),
            ("ui/turn_you", "main", (85, 657, 371, 89)),
            ("ui/turn_opponent", "main", (501, 658, 371, 88)),
            ("ui/thinking", "main", (919, 658, 371, 88)),
            ("ui/play_now", "main", (902, 765, 397, 104)),
        ]
        + row("buttons-cloud/", "v2", ["home", "restart", "play", "sound", "settings"],
              [352, 570, 785, 1003, 1218], 838, 201, 202)
    ),
    # Bộ nút chính: 2 nút đỏ thật (undo, info) + 5 nút đổi màu từ bộ nút cờ thú cùng khuôn.
    "generated": "oanquan_red_buttons",
    "board": {"sprite": "board", "kind": "pits", "pits": OAQ_PITS,
              "note": "cx, cy là tâm ô; w, h là vùng đặt sỏi/nhận click. Số lượng sỏi lấy từ engine, không suy từ ảnh."},
}

# ---------------------------------------------------------------- CỜ TƯỚNG
XQ_TYPES = ["k", "a", "e", "h", "r", "c", "p"]   # Tướng, Sĩ, Tượng, Mã, Xe, Pháo, Tốt
XQ = {
    "dir": "xiangqi-chess",
    "sheets": {"main": "Xiangqi Chess Pieces and UI Assets.png", "board": "board.png"},
    "canvas": {"pieces": "center", "buttons": "center"},
    "sprites": (
        row("pieces/red_", "main", XQ_TYPES, [103, 354, 597, 835, 1073, 1310, 1553], 12, 214, 208)
        + row("pieces/black_", "main", XQ_TYPES, [104, 353, 593, 833, 1072, 1310, 1551], 231, 214, 206)
        + [
            ("board", "board", (25, 33, 1138, 1259), 6),
            ("highlight/selected", "main", (475, 511, 154, 151), 14),
            ("highlight/move", "main", (640, 495, 175, 180), 10),
            ("highlight/capture", "main", (818, 495, 180, 180), 10),
            ("ui/side_red", "main", (1340, 496, 199, 191)),
            ("ui/side_black", "main", (1551, 496, 199, 191)),
            ("ui/crown_gold", "main", (1404, 731, 127, 105)),
            ("ui/crown_silver", "main", (1565, 731, 128, 105)),
        ]
        + row("buttons/", "main", BUTTONS7, [467, 597, 725, 850, 976, 1104, 1232], 725, 119, 113)
    ),
    "board": {
        "sprite": "board", "kind": "points", "cols": 9, "rows": 10,
        "xs": [113, 236, 355, 474, 594, 714, 833, 952, 1074],
        "ys": [121, 242, 364, 485, 604, 714, 830, 950, 1069, 1192],
        "note": "Quân đặt trên giao điểm (xs[x], ys[y]); y=0 là phía Đen. Khoảng sông hẹp hơn các hàng khác, "
                "phải dùng bảng ys, không chia đều.",
    },
}

GAMES = {g["dir"]: g for g in (ANIMAL, CARO, CHESS, OAQ, XQ)}
