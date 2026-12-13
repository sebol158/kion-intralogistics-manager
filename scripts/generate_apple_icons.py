#!/usr/bin/env python3
"""Generate crisp, opaque RGB Apple & PWA icons matching the KION forklift launcher."""

import os
from PIL import Image, ImageDraw

ROOT = "/home/antigravity"
WEB_ICONS = os.path.join(ROOT, "icons")
IOS_APPICON = os.path.join(
    ROOT, "ios", "KIONWarehouse", "Assets.xcassets", "AppIcon.appiconset"
)


def render_master_icon(size: int = 2048) -> Image.Image:
    # 108x108 virtual coordinate system matching Android adaptive icon vector
    # with subtle centered framing so iOS squircle mask never clips the forklift.
    img = Image.new("RGB", (size, size), (12, 16, 21))  # #0C1015
    draw = ImageDraw.Draw(img)

    s = size / 108.0

    def pt(x, y):
        return (x * s, y * s)

    def rect(x, y, w, h, color):
        draw.rectangle([x * s, y * s, (x + w) * s, (y + h) * s], fill=color)

    def rrect(x, y, w, h, r, color):
        draw.rounded_rectangle(
            [x * s, y * s, (x + w) * s, (y + h) * s], radius=r * s, fill=color
        )

    def circle(cx, cy, r, color):
        draw.ellipse(
            [(cx - r) * s, (cy - r) * s, (cx + r) * s, (cy + r) * s], fill=color
        )

    # Subtle industrial control-tower steel frame & inner plate
    rrect(8, 8, 92, 92, 16, (20, 26, 34))  # #141A22
    draw.rounded_rectangle(
        [8 * s, 8 * s, 100 * s, 100 * s],
        radius=16 * s,
        outline=(42, 53, 67),  # #2A3543
        width=max(2, int(round(1.6 * s))),
    )

    # Subtle floor stripe under forklift wheels
    rect(16, 82, 76, 3, (35, 45, 60))

    # KION Crimson Top Accent Bar
    rrect(22, 22, 64, 8, 2, (217, 30, 73))  # #D91E49

    # Counterweight & Forklift Chassis (Linde Red)
    draw.polygon(
        [pt(24, 60), pt(52, 60), pt(55, 74), pt(24, 74)],
        fill=(225, 37, 27),  # #E1251B
    )
    # Rounded rear counterweight bump
    circle(25.5, 67, 7, (225, 37, 27))
    # Dark rear counterweight trim
    rrect(19.5, 62.5, 5, 9, 2, (17, 24, 39))

    # Overhead Guard Cabin
    draw.polygon(
        [pt(33, 45), pt(50, 45), pt(53, 60), pt(33, 60)],
        fill=(30, 41, 59),  # #1E293B
    )
    rect(32, 43, 19, 3, (148, 163, 184))  # Roof bar #94A3B8
    rect(32, 43, 3, 17, (148, 163, 184))  # Rear pillar
    rect(48, 43, 3, 17, (148, 163, 184))  # Front pillar

    # Safety beacon on roof (amber)
    rrect(39, 39.5, 5, 3.5, 1.2, (245, 158, 11))  # #F59E0B

    # Lift Mast
    rrect(55, 37, 4.5, 38, 1, (203, 213, 225))  # #CBD5E1
    rect(56.5, 38, 1.5, 36, (148, 163, 184))

    # Steel Forks
    rrect(59, 71, 26, 3.2, 1, (148, 163, 184))  # #94A3B8

    # Wooden Euro-Pallet
    rrect(62, 66.8, 21, 4.2, 0.8, (146, 103, 61))  # #92673D
    rect(64, 68.5, 4, 2.5, (113, 75, 39))
    rect(70.5, 68.5, 4, 2.5, (113, 75, 39))
    rect(77, 68.5, 4, 2.5, (113, 75, 39))

    # Cargo Crate (STILL Orange / Amber)
    rrect(63, 49, 19, 17.8, 1.8, (245, 158, 11))  # #F59E0B
    rect(63, 56, 19, 2.4, (253, 230, 138))  # Strapping #FDE68A
    rect(71.3, 49, 2.4, 17.8, (217, 119, 6))

    # Wheels (outer dark rubber + steel rim)
    circle(31, 76.5, 6.2, (15, 23, 42))
    circle(31, 76.5, 2.7, (203, 213, 225))
    circle(51, 75.5, 7.2, (15, 23, 42))
    circle(51, 75.5, 3.2, (203, 213, 225))

    return img


def save_resized(master: Image.Image, out_path: str, px: int):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    resized = master.resize((px, px), Image.Resampling.LANCZOS)
    # Strictly opaque RGB (required by Apple App Store & AppIcon)
    if resized.mode != "RGB":
        resized = resized.convert("RGB")
    resized.save(out_path, format="PNG", optimize=True)


def main():
    master = render_master_icon(2048)

    web_targets = [
        ("icon-1024.png", 1024),
        ("icon-512.png", 512),
        ("icon-192.png", 192),
        ("apple-touch-icon-180.png", 180),
        ("apple-touch-icon-167.png", 167),
        ("apple-touch-icon-152.png", 152),
        ("apple-touch-icon-120.png", 120),
        ("favicon-32.png", 32),
    ]
    for name, px in web_targets:
        save_resized(master, os.path.join(WEB_ICONS, name), px)

    ios_targets = [
        ("AppIcon-1024.png", 1024),
        ("AppIcon-mac-512@2x.png", 1024),
        ("AppIcon-mac-512.png", 512),
        ("AppIcon-mac-256@2x.png", 512),
        ("AppIcon-mac-256.png", 256),
        ("AppIcon-mac-128@2x.png", 256),
        ("AppIcon-mac-128.png", 128),
        ("AppIcon-mac-32@2x.png", 64),
        ("AppIcon-mac-32.png", 32),
        ("AppIcon-mac-16@2x.png", 32),
        ("AppIcon-mac-16.png", 16),
    ]
    for name, px in ios_targets:
        save_resized(master, os.path.join(IOS_APPICON, name), px)

    print(f"Generated {len(web_targets)} web/Apple PWA icons in {WEB_ICONS}")
    print(f"Generated {len(ios_targets)} Xcode AppIcon assets in {IOS_APPICON}")


if __name__ == "__main__":
    main()
