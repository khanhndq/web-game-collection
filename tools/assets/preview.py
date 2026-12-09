#!/usr/bin/env python3
"""Dựng thử bàn cờ với quân ở thế xuất phát -> assets-preview/<game>-board.png.

Chỉ đọc apps/web/public/assets/<game>/manifest.json và các file .webp, đúng như app sẽ làm, nên đây là phép thử
cho manifest: quân lệch ô nghĩa là tọa độ trong specs.py sai.

    tools/assets/.venv/bin/python tools/assets/preview.py
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "apps" / "web" / "public" / "assets"


class Game:
    def __init__(self, game_id):
        self.dir = ASSETS / game_id
        self.manifest = json.loads((self.dir / "manifest.json").read_text())
        self.board = self.manifest["board"]
        self.canvas = self.sprite(self.board["sprite"]).copy()

    def sprite(self, name):
        return Image.open(self.dir / self.manifest["sprites"][name]["file"]).convert("RGBA")

    def put(self, name, cx, cy, height, anchor="center"):
        """Vẽ sprite cao `height` px; anchor 'center' đặt tâm, 'bottom' đặt đáy-giữa tại (cx, cy)."""
        im = self.sprite(name)
        scale = height / im.height
        im = im.resize((round(im.width * scale), round(height)), Image.LANCZOS)
        top = cy - im.height if anchor == "bottom" else cy - im.height / 2
        self.canvas.alpha_composite(im, (round(cx - im.width / 2), round(top)))

    def cell(self, x, y):
        c, r = self.board["colEdges"], self.board["rowEdges"]
        return c[x], r[y], c[x + 1], r[y + 1]

    def save(self, game_id):
        bg = Image.new("RGBA", self.canvas.size, (28, 30, 40, 255))
        bg.alpha_composite(self.canvas)
        out = ROOT / "assets-preview" / f"{game_id}-board.png"
        bg.convert("RGB").save(out)
        print(out.relative_to(ROOT))


def chess():
    g = Game("chess")
    back = "rnbqkbnr"
    for x in range(8):
        for y, name in ((0, f"black_{back[x]}"), (1, "black_p"), (6, "white_p"), (7, f"white_{back[x]}")):
            x0, y0, x1, y1 = g.cell(x, y)
            g.put(f"pieces/{name}", (x0 + x1) / 2, y1 - 3, (y1 - y0) * 1.0, "bottom")
    g.save("chess")


def xiangqi():
    g = Game("xiangqi-chess")
    xs, ys = g.board["xs"], g.board["ys"]
    size = (xs[1] - xs[0]) * 0.92
    back = "rheakaehr"
    setup = [(x, 0, f"black_{t}") for x, t in enumerate(back)] + [(x, 9, f"red_{t}") for x, t in enumerate(back)]
    setup += [(1, 2, "black_c"), (7, 2, "black_c"), (1, 7, "red_c"), (7, 7, "red_c")]
    setup += [(x, 3, "black_p") for x in range(0, 9, 2)] + [(x, 6, "red_p") for x in range(0, 9, 2)]
    for x, y, name in setup:
        g.put(f"pieces/{name}", xs[x], ys[y], size)
    g.save("xiangqi-chess")


def animal():
    g = Game("animal-chess")
    start = {"elephant": "g7", "lion": "a9", "tiger": "g9", "leopard": "c7",
             "dog": "b8", "wolf": "e7", "cat": "f8", "rat": "a7"}
    for animal_name, sq in start.items():
        bx, by = "abcdefg".index(sq[0]), 9 - int(sq[1])
        for side, x, y in (("blue", bx, by), ("red", 6 - bx, 8 - by)):   # hai phe đối xứng quay 180 độ
            x0, y0, x1, y1 = g.cell(x, y)
            g.put(f"pieces/{side}_{animal_name}", (x0 + x1) / 2, (y0 + y1) / 2, (y1 - y0) * 0.9)
    g.save("animal-chess")


def caro():
    g = Game("caro")
    moves = [(7, 7), (8, 7), (7, 8), (8, 8), (6, 6), (9, 9), (0, 0), (14, 14), (14, 0), (0, 14)]
    for i, (x, y) in enumerate(moves):
        x0, y0, x1, y1 = g.cell(x, y)
        g.put("pieces/x_candy" if i % 2 == 0 else "pieces/o_candy", (x0 + x1) / 2, (y0 + y1) / 2, (y1 - y0) * 0.82)
    g.save("caro")


def oanquan():
    g = Game("o-an-quan")
    spots = [(-0.26, -0.24), (0.24, -0.26), (0.0, 0.0), (-0.24, 0.26), (0.26, 0.24)]
    for pit in g.board["pits"]:
        if pit["kind"] == "quan":
            g.put("quan/lotus" if pit["index"] == 0 else "quan/cloud", pit["cx"], pit["cy"], pit["w"] * 0.62)
            continue
        for k, (dx, dy) in enumerate(spots):
            stone = f"stones/dan_{(pit['index'] * 3 + k) % 10 + 1:02d}"
            g.put(stone, pit["cx"] + dx * pit["w"], pit["cy"] + dy * pit["h"], pit["h"] * 0.27)
    g.save("o-an-quan")


if __name__ == "__main__":
    for fn in (chess, xiangqi, animal, caro, oanquan):
        fn()
