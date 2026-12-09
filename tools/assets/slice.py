#!/usr/bin/env python3
"""Cắt sprite sheet thành asset dùng được: apps/web/public/assets/<game>/**/*.webp + manifest.json.

Cài một lần:
    python3 -m venv tools/assets/.venv
    tools/assets/.venv/bin/pip install -r tools/assets/requirements.txt
Chạy (cắt lại tất cả, hoặc chỉ vài game):
    tools/assets/.venv/bin/python tools/assets/slice.py
    tools/assets/.venv/bin/python tools/assets/slice.py caro chess

Ảnh nguồn nằm trong thư mục từng game; khai báo sprite nằm ở specs.py.
"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

from specs import GAMES

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "apps" / "web" / "public" / "assets"
# Ảnh nguồn do AI tạo: thân sprite có alpha ~251-253 (không phải 255) và nền còn quầng alpha 1-12.
# Kéo dải [LO, HI] về [0, 255] để thân đặc hẳn và nền sạch hẳn.
ALPHA_LO, ALPHA_HI = 14, 244
CORE_ALPHA = 128      # ngưỡng coi là "thân" sprite khi tách thành phần liên thông
MIN_PART_AREA = 150   # mảnh nhỏ hơn mức này là bụi, không tính là một phần của sprite


class Sheet:
    def __init__(self, path, swap_cells=None):
        img = Image.open(path).convert("RGBA")
        if swap_cells:
            img = _swap_cells(img, *swap_cells)
        self.rgba = np.asarray(img)
        raw = self.rgba[..., 3].astype(np.float32)
        self.alpha = np.clip((raw - ALPHA_LO) / (ALPHA_HI - ALPHA_LO), 0, 1)
        core = self.rgba[..., 3] > CORE_ALPHA
        self.labels, n = ndi.label(core, structure=np.ones((3, 3)))
        self.slices = ndi.find_objects(self.labels)
        self.areas = ndi.sum(core, self.labels, range(1, n + 1))

    def cut(self, box, grow=10):
        """Trả về (ảnh RGBA đã cắt sát, (x, y) gốc của nó trong sheet)."""
        x, y, w, h = box
        ids = []
        for i, (sl, area) in enumerate(zip(self.slices, self.areas), 1):
            cx, cy = (sl[1].start + sl[1].stop) / 2, (sl[0].start + sl[0].stop) / 2
            if area >= MIN_PART_AREA and x <= cx <= x + w and y <= cy <= y + h:
                ids.append(i)
        if not ids:
            raise ValueError(f"không thấy sprite nào trong hộp {box}")
        H, W = self.labels.shape
        pad = grow + 2
        y0 = max(min(self.slices[i - 1][0].start for i in ids) - pad, 0)
        y1 = min(max(self.slices[i - 1][0].stop for i in ids) + pad, H)
        x0 = max(min(self.slices[i - 1][1].start for i in ids) - pad, 0)
        x1 = min(max(self.slices[i - 1][1].stop for i in ids) + pad, W)
        sub = self.labels[y0:y1, x0:x1]
        own = np.isin(sub, ids)
        others = (sub > 0) & ~own
        # Giữ quầng sáng quanh sprite (grow px) nhưng không lấn sang sprite bên cạnh.
        allowed = ndi.binary_dilation(own, iterations=grow) & ~ndi.binary_dilation(others, iterations=2)
        out = self.rgba[y0:y1, x0:x1].copy()
        out[..., 3] = (self.alpha[y0:y1, x0:x1] * allowed * 255).round().astype(np.uint8)
        ys, xs = np.nonzero(out[..., 3])
        out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        return Image.fromarray(out, "RGBA"), (x0 + int(xs.min()), y0 + int(ys.min()))


def _swap_cells(img, col_edges, row_edges, swaps):
    """Hoán đổi nội dung các cặp ô trên bàn dạng lưới (dùng để sửa vị trí bẫy cờ thú)."""
    src = img.copy()

    def cell(c, r):
        return (col_edges[c], row_edges[r], col_edges[c + 1], row_edges[r + 1])

    for a, b in swaps:
        for s, d in ((a, b), (b, a)):
            bs, bd = cell(*s), cell(*d)
            tile = src.crop(bs).resize((bd[2] - bd[0], bd[3] - bd[1]), Image.LANCZOS)
            img.paste(tile, bd[:2])
    return img


# ------------------------------------------------------------ sprite sinh thêm
def oanquan_red_buttons(sheets_dir):
    """Bộ 7 nút đỏ cho ô ăn quan.

    Người dùng chỉ cung cấp 2 nút đỏ (undo, info) trong buttons-extra.png. Bộ nút cờ thú
    (animal-chess/buttons.png) dùng đúng cùng một khuôn, chỉ khác màu đĩa, nên 5 nút còn lại
    được đổi màu từ đó: học bảng tra màu theo độ sáng từ cặp nút cùng hình (undo xanh -> undo đỏ,
    info cam -> info đỏ) rồi áp cho các nút khác.
    """
    blue = np.asarray(Image.open(ROOT / "animal-chess" / "buttons.png").convert("RGBA")).astype(np.float32)
    red = np.asarray(Image.open(sheets_dir / "buttons-extra.png").convert("RGBA")).astype(np.float32)
    names = ["home", "undo", "restart", "settings", "info", "sound", "music"]
    cell = lambda arr, i: arr[:, 280 * i:280 * (i + 1)]
    yy, xx = np.mgrid[0:280, 0:280]
    radius = np.hypot(xx - 139.5, yy - 139.5)
    disc = radius < 101          # lòng đĩa màu, bên trong vành vàng

    def is_blue(p):
        return (p[..., 2] > p[..., 0] + 25) & (p[..., 2] >= p[..., 1])

    def is_orange(p):            # đĩa cam, loại biểu tượng màu kem (kênh B cao)
        return (p[..., 0] > p[..., 2] + 60) & (p[..., 2] < 150)

    def learn(src, dst, mask):
        lum = src[mask][:, :3].mean(1).astype(int)
        lut, cnt = np.zeros((256, 3)), np.zeros(256)
        np.add.at(lut, lum, dst[mask][:, :3])
        np.add.at(cnt, lum, 1)
        ok, idx = cnt > 0, np.arange(256)
        return np.stack([np.interp(idx, idx[ok], lut[ok, c] / cnt[ok]) for c in range(3)], 1)

    def apply(src, mask, lut):
        out = src.copy()
        out[mask, :3] = lut[src[..., :3].mean(2).astype(int)[mask]]
        return out

    undo_b, info_o = cell(blue, 1), cell(blue, 4)
    lut_blue = learn(undo_b, cell(red, 0), is_blue(undo_b) & (undo_b[..., 3] > 200))
    lut_orange = learn(info_o, cell(red, 1), is_orange(info_o) & disc & (info_o[..., 3] > 200))
    result = []
    for i, name in enumerate(names):
        if name == "undo":
            arr = cell(red, 0)
        elif name == "info":
            arr = cell(red, 1)
        else:
            src = cell(blue, i)
            arr = apply(src, is_blue(src) & (src[..., 3] > 0), lut_blue)
            arr = apply(arr, is_orange(src) & disc & ~is_blue(src) & (src[..., 3] > 0), lut_orange) \
                if name == "settings" else arr
        img = Image.fromarray(arr.round().astype(np.uint8), "RGBA")
        result.append((f"buttons/{name}", img.crop(img.getbbox())))
    return result


GENERATORS = {"oanquan_red_buttons": oanquan_red_buttons}


# ------------------------------------------------------------ xuất file
def _normalize_canvas(sprites, align):
    """Đưa các sprite cùng nhóm về chung một khung để app không phải canh lề từng cái."""
    if align == "fit":   # nút to nhỏ khác nhau trong ảnh nguồn: thu về cùng chiều cao nhỏ nhất
        h = min(im.height for _, im in sprites)
        sprites = [(n, im if im.height == h else im.resize((round(im.width * h / im.height), h), Image.LANCZOS))
                   for n, im in sprites]
    W = max(im.width for _, im in sprites)
    H = max(im.height for _, im in sprites)
    out = []
    for name, im in sprites:
        canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        top = H - im.height if align == "bottom" else (H - im.height) // 2
        canvas.paste(im, ((W - im.width) // 2, top))
        out.append((name, canvas))
    return out


def _preview(sprites, path):
    """Bảng xem nhanh: mỗi sprite hiện trên nền sáng và nền tối, kèm tên."""
    cell_h, label_h, gap, width = 130, 14, 10, 1500
    thumbs = []
    for name, im in sprites:
        scale = min(cell_h / im.height, 260 / im.width, 1)
        t = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
        thumbs.append((name, t))
    rows, x = [[]], gap
    for name, t in thumbs:
        w = max(t.width, 7 * len(name))
        if x + w + gap > width and rows[-1]:
            rows.append([])
            x = gap
        rows[-1].append((name, t, x, w))
        x += w + gap
    row_h = cell_h + label_h + gap
    half = len(rows) * row_h + gap
    sheet = Image.new("RGBA", (width, half * 2), (255, 255, 255, 255))
    sheet.paste((28, 30, 40, 255), (0, half, width, half * 2))
    draw = ImageDraw.Draw(sheet)
    for k, ink in ((0, (40, 40, 40, 255)), (1, (220, 220, 220, 255))):
        for r, items in enumerate(rows):
            for name, t, x, w in items:
                y = k * half + gap + r * row_h
                sheet.alpha_composite(t, (x + (w - t.width) // 2, y + (cell_h - t.height) // 2))
                draw.text((x, y + cell_h + 1), name, fill=ink)
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(path)


def build(game_id):
    spec = GAMES[game_id]
    src_dir = ROOT / spec["dir"]
    out_dir = OUT / game_id
    if out_dir.exists():
        shutil.rmtree(out_dir)   # thư mục này hoàn toàn do script sinh ra
    sheets = {}
    for key, val in spec["sheets"].items():
        opts = {"file": val} if isinstance(val, str) else dict(val)
        sheets[key] = Sheet(src_dir / opts.pop("file"), **opts)

    sprites, origins = [], {}
    for entry in spec["sprites"]:
        name, sheet_key, box = entry[:3]
        grow = entry[3] if len(entry) > 3 else 10
        try:
            img, origin = sheets[sheet_key].cut(box, grow)
        except ValueError as err:
            raise SystemExit(f"[{game_id}] {name}: {err}")
        sprites.append((name, img))
        origins[name] = origin
    if spec.get("generated"):
        sprites += GENERATORS[spec["generated"]](src_dir)

    # canh khung chung theo nhóm (thư mục con)
    grouped = {}
    for name, img in sprites:
        grouped.setdefault(name.rpartition("/")[0], []).append((name, img))
    final = []
    for group, items in grouped.items():
        align = spec.get("canvas", {}).get(group)
        final += _normalize_canvas(items, align) if align else items

    manifest = {"game": game_id, "sprites": {}}
    for name, img in final:
        path = out_dir / f"{name}.webp"
        path.parent.mkdir(parents=True, exist_ok=True)
        img.save(path, "WEBP", quality=92, method=6)
        manifest["sprites"][name] = {"file": f"{name}.webp", "w": img.width, "h": img.height}
    for group, align in spec.get("canvas", {}).items():
        manifest.setdefault("anchors", {})[group] = "bottom-center" if align == "bottom" else "center"

    board = dict(spec["board"])
    ox, oy = origins[board["sprite"]]
    for key in ("colEdges", "xs"):
        if key in board:
            board[key] = [v - ox for v in board[key]]
    for key in ("rowEdges", "ys"):
        if key in board:
            board[key] = [v - oy for v in board[key]]
    if "pits" in board:
        board["pits"] = [{**p, "cx": p["cx"] - ox, "cy": p["cy"] - oy} for p in board["pits"]]
    manifest["board"] = board
    (out_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")

    _preview(final, ROOT / "assets-preview" / f"{game_id}.png")
    size = sum(p.stat().st_size for p in out_dir.rglob("*.webp"))
    print(f"{game_id:14s} {len(final):3d} sprite  {size / 1024:6.0f} KB")


if __name__ == "__main__":
    targets = sys.argv[1:] or list(GAMES)
    unknown = [t for t in targets if t not in GAMES]
    if unknown:
        raise SystemExit(f"Không có game: {unknown}. Hợp lệ: {list(GAMES)}")
    for game in targets:
        build(game)
