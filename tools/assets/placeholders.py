#!/usr/bin/env python3
"""Ảnh mặc định dùng tạm cho phần nhận diện chung -> apps/web/public/assets/common/ (thay bằng ảnh thật sau).

Chạy sau slice.py và preview.py vì ảnh bìa game lấy từ assets-preview/<game>-board.png.
Khi có ảnh thật: chép đè đúng tên file trong apps/web/public/assets/common/ và bỏ cờ "placeholder" trong manifest.

    tools/assets/.venv/bin/python tools/assets/placeholders.py
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "apps" / "web" / "public" / "assets"
OUT = ASSETS / "common"
COVER_SIZE = (640, 400)
COVERS = {  # game -> màu nền bìa
    "caro": (26, 58, 110), "chess": (38, 30, 52), "xiangqi-chess": (74, 32, 22),
    "animal-chess": (24, 66, 36), "o-an-quan": (92, 56, 24),
}

LOGO = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 96" role="img" aria-label="VNPlay">
  <rect width="96" height="96" rx="22" fill="#d92d20"/>
  <path d="M48 16l9.4 19 21 3-15.200 14.800 3.600 20.900L48 63.800 29.200 73.700l3.600-20.900L17.600 38l21-3z" fill="#ffd23f"/>
  <text x="116" y="66" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="54" font-weight="800" fill="#1f2937">VN<tspan fill="#d92d20">Play</tspan></text>
</svg>
"""
AVATAR = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="Avatar mặc định">
  <circle cx="64" cy="64" r="64" fill="#cbd5e1"/>
  <circle cx="64" cy="50" r="22" fill="#64748b"/>
  <path d="M20 112c6-24 24-34 44-34s38 10 44 34a64 64 0 0 1-88 0z" fill="#64748b"/>
</svg>
"""
LOBBY_BG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e293b"/><stop offset="1" stop-color="#7c2d12"/></linearGradient>
    <pattern id="p" width="80" height="80" patternUnits="userSpaceOnUse"><path d="M0 80L80 0M-20 20L20-20M60 100l40-40" stroke="#fff" stroke-opacity=".05" stroke-width="2"/></pattern>
  </defs>
  <rect width="1600" height="900" fill="url(#g)"/><rect width="1600" height="900" fill="url(#p)"/>
</svg>
"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    files = {"logo": "logo.svg", "avatar_default": "avatar-default.svg", "lobby_background": "lobby-bg.svg"}
    (OUT / "logo.svg").write_text(LOGO)
    (OUT / "avatar-default.svg").write_text(AVATAR)
    (OUT / "lobby-bg.svg").write_text(LOBBY_BG)
    for game, color in COVERS.items():
        board = Image.open(ROOT / "assets-preview" / f"{game}-board.png").convert("RGB")
        cover = Image.new("RGB", COVER_SIZE, color)
        scale = min((COVER_SIZE[0] - 48) / board.width, (COVER_SIZE[1] - 48) / board.height)
        thumb = board.resize((round(board.width * scale), round(board.height * scale)), Image.LANCZOS)
        cover.paste(thumb, ((COVER_SIZE[0] - thumb.width) // 2, (COVER_SIZE[1] - thumb.height) // 2))
        cover.save(OUT / f"cover-{game}.webp", "WEBP", quality=88, method=6)
        files[f"cover_{game}"] = f"cover-{game}.webp"
    manifest = {"placeholder": True,
                "note": "Ảnh mặc định dùng tạm. Thay file cùng tên khi có ảnh thật.",
                "files": files}
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(f"{len(files)} file -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
