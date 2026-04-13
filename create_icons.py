"""
女書：失重之歌 — PWA 圖示生成器
使用 Python 內建模組（無需安裝任何套件）生成 PNG 圖示。
執行：python create_icons.py
"""
import struct, zlib, math

def make_png(filename, size):
    width = height = size
    raw = bytearray()

    for y in range(height):
        raw.append(0)  # PNG filter: None
        cy = (y / (height - 1)) * 2 - 1 if height > 1 else 0
        for x in range(width):
            cx = (x / (width - 1)) * 2 - 1 if width > 1 else 0
            diamond = abs(cx) + abs(cy)
            dist    = math.sqrt(cx*cx + cy*cy)

            # ── Base: ink black ──────────────────────────────────────
            r, g, b, a = 8, 4, 8, 255

            # ── Innermost: jade ──────────────────────────────────────
            if diamond < 0.22:
                t = 1 - diamond / 0.22
                t = t * t
                r = int(8  + t * (110 - 8))
                g = int(4  + t * (195 - 4))
                b = int(8  + t * (155 - 8))

            # ── Mid ring: rose → gold ─────────────────────────────────
            elif diamond < 0.55:
                t = (diamond - 0.22) / 0.33
                if t < 0.5:
                    tt = t * 2
                    r = int(110 + tt * (230 - 110))
                    g = int(195 - tt * (195 - 125))
                    b = int(155 - tt * (155 - 150))
                else:
                    tt = (t - 0.5) * 2
                    r = int(230 - tt * (230 - 200))
                    g = int(125 + tt * (158 - 125))
                    b = int(150 - tt * (150 - 92))

            # ── Outer ring: gold → dark ────────────────────────────────
            elif diamond < 0.78:
                t = (diamond - 0.55) / 0.23
                r = int(200 - t * (200 - 8))
                g = int(158 - t * (158 - 4))
                b = int(92  - t * (92  - 8))

            # ── Beyond diamond: solid dark ─────────────────────────────
            # (already set to 8,4,8)

            # ── Circular mask / soft edge ──────────────────────────────
            if dist > 0.88:
                fade = max(0.0, 1.0 - (dist - 0.88) / 0.14)
                r = int(r * fade + 8 * (1 - fade))
                g = int(g * fade + 4 * (1 - fade))
                b = int(b * fade + 8 * (1 - fade))
                if dist > 0.96:
                    a = int(255 * max(0, 1 - (dist - 0.96) / 0.06))

            raw.extend([r, g, b, a])

    def chunk(tag, data):
        body = tag + data
        return struct.pack('>I', len(data)) + body + struct.pack('>I', zlib.crc32(body) & 0xFFFFFFFF)

    png  = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(bytes(raw), 9))
    png += chunk(b'IEND', b'')

    with open(filename, 'wb') as f:
        f.write(png)
    print(f'  ✓ {filename}  ({size}×{size}px, {len(png):,} bytes)')

if __name__ == '__main__':
    print('女書：失重之歌 — 生成 PWA 圖示...\n')
    make_png('icon-192.png', 192)
    make_png('icon-512.png', 512)
    print('\n完成！現在可以在手機瀏覽器「加入主畫面」安裝遊戲。')
