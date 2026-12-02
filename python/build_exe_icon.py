"""
Generate multi-resolution Schatetsu icon (.ico) from web/assets/icon.svg
and compile a Windows x64 COFF resource object (server/rsrc_windows_amd64.syso)
so `go build` embeds the Schatetsu logo directly inside schatetsu.exe.
"""

from __future__ import annotations

import io
import struct
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

BASE_DIR = Path(__file__).resolve().parent.parent
SVG_PATH = BASE_DIR / "web" / "assets" / "icon.svg"
ICO_PATH = BASE_DIR / "web" / "assets" / "schatetsu.ico"
SYSO_PATH = BASE_DIR / "server" / "rsrc_windows_amd64.syso"

ICON_SIZES = [16, 32, 48, 64, 128, 256]


def render_fallback_pillow(size: int) -> Image.Image:
    """Supersampled vector-style Schatetsu Chibi Mecha icon matching web/assets/icon.svg."""
    scale = 4
    w = size * scale
    img = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    def px(v: float) -> int:
        return round(v * w / 128.0)

    ink = (42, 36, 56, 255)
    # Outer cream badge
    draw.rounded_rectangle(
        [px(3), px(3), px(125), px(125)],
        radius=px(30),
        fill=(255, 249, 242, 255),
        outline=ink,
        width=max(2, px(6)),
    )
    # Top antenna nub
    draw.rounded_rectangle(
        [px(56), px(10), px(72), px(28)],
        radius=px(8),
        fill=(255, 209, 102, 255),
        outline=ink,
        width=max(2, px(5)),
    )
    # Coral mecha helmet/body
    draw.rounded_rectangle(
        [px(26), px(24), px(102), px(112)],
        radius=px(28),
        fill=(255, 92, 119, 255),
        outline=ink,
        width=max(2, px(6)),
    )
    # Dark visor
    draw.rounded_rectangle(
        [px(34), px(42), px(94), px(76)],
        radius=px(14),
        fill=ink,
    )
    # Happy mint visor eyes (^ ^)
    eye_w = max(2, px(5))
    draw.line([(px(44), px(59)), (px(51), px(53)), (px(58), px(59))], fill=(56, 217, 169, 255), width=eye_w, joint="curve")
    draw.line([(px(70), px(59)), (px(77), px(53)), (px(84), px(59))], fill=(56, 217, 169, 255), width=eye_w, joint="curve")
    # Rosy cheeks
    draw.ellipse([px(40), px(63), px(48), px(71)], fill=(255, 141, 161, 255))
    draw.ellipse([px(80), px(63), px(88), px(71)], fill=(255, 141, 161, 255))
    # Crisp 'S' crest
    font = None
    for font_name in ("segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"):
        try:
            font = ImageFont.truetype(font_name, px(24))
            break
        except OSError:
            continue
    if font is None:
        font = ImageFont.load_default()
    draw.text((px(64), px(95)), "S", fill=(255, 255, 255, 255), font=font, anchor="mm")

    return img.resize((size, size), Image.Resampling.LANCZOS)


def build_ico_bytes() -> bytes:
    frames: list[Image.Image] = [render_fallback_pillow(sz) for sz in ICON_SIZES]

    # Build multi-resolution PNG-compressed ICO payload cleanly
    entries: list[tuple[int, bytes]] = []
    for sz, im in zip(ICON_SIZES, frames):
        buf = io.BytesIO()
        im.save(buf, format="PNG")
        entries.append((sz, buf.getvalue()))

    header = struct.pack("<HHH", 0, 1, len(entries))
    offset = 6 + 16 * len(entries)
    dir_bytes = bytearray()
    payload = bytearray()
    for sz, png in entries:
        dim = 0 if sz >= 256 else sz
        dir_bytes += struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(png), offset)
        payload += png
        offset += len(png)

    ico = bytes(header + dir_bytes + payload)
    ICO_PATH.write_bytes(ico)
    return ico


def _dir_block(named_count: int, id_count: int) -> bytes:
    return struct.pack("<IIHHHH", 0, 0, 0, 0, named_count, id_count)


def _dir_entry(entry_id: int, offset_to_data: int) -> bytes:
    return struct.pack("<II", entry_id, offset_to_data)


def build_coff_syso_from_ico(ico_data: bytes) -> bytes:
    """
    Constructs a valid Windows x64 COFF (.rsrc) object containing RT_ICON (3)
    and RT_GROUP_ICON (14) resources for `go build`.
    """
    reserved, res_type, count = struct.unpack_from("<HHH", ico_data, 0)
    if reserved != 0 or res_type != 1 or count == 0:
        raise ValueError("Invalid .ico header")

    icon_blobs: list[bytes] = []
    grp_entries = bytearray()
    for i in range(count):
        w, h, color_cnt, rsv, planes, bpp, bytes_in_res, img_off = struct.unpack_from(
            "<BBBBHHII", ico_data, 6 + i * 16
        )
        blob = ico_data[img_off : img_off + bytes_in_res]
        icon_blobs.append(blob)
        icon_id = i + 1
        grp_entries += struct.pack(
            "<BBBBHHIH",
            w,
            h,
            color_cnt,
            rsv,
            planes or 1,
            bpp or 32,
            bytes_in_res,
            icon_id,
        )

    grp_blob = struct.pack("<HHH", 0, 1, count) + bytes(grp_entries)
    all_blobs = icon_blobs + [grp_blob]  # index 0..count-1 => RT_ICON 1..count; index count => RT_GROUP_ICON 1

    # Layout tree offsets cleanly:
    # Root dir (16 + 2*8 = 32):
    #   entry type 3 (RT_ICON) -> off 32
    #   entry type 14 (RT_GROUP_ICON) -> off 32 + (16 + count*8)
    root_size = 16 + 2 * 8
    type_icon_dir_off = root_size
    type_icon_dir_size = 16 + count * 8
    type_grp_dir_off = type_icon_dir_off + type_icon_dir_size
    type_grp_dir_size = 16 + 1 * 8

    # Level-3 Language dirs (one per leaf resource, each 16 + 8 = 24 bytes)
    lang_dirs_off = type_grp_dir_off + type_grp_dir_size
    lang_dir_size = 24
    total_leaves = count + 1
    data_entries_off = lang_dirs_off + total_leaves * lang_dir_size
    data_entry_size = 16
    blobs_off = data_entries_off + total_leaves * data_entry_size

    rsrc = bytearray()
    # Level 1: Root Directory (2 IDs: 3 and 14)
    rsrc += _dir_block(0, 2)
    rsrc += _dir_entry(3, 0x80000000 | type_icon_dir_off)
    rsrc += _dir_entry(14, 0x80000000 | type_grp_dir_off)

    # Level 2a: RT_ICON Directory (IDs 1..count)
    rsrc += _dir_block(0, count)
    for i in range(count):
        lang_off = lang_dirs_off + i * lang_dir_size
        rsrc += _dir_entry(i + 1, 0x80000000 | lang_off)

    # Level 2b: RT_GROUP_ICON Directory (ID 1)
    rsrc += _dir_block(0, 1)
    rsrc += _dir_entry(1, 0x80000000 | (lang_dirs_off + count * lang_dir_size))

    # Level 3: Language 0x0409 (EN-US) directories
    for leaf_idx in range(total_leaves):
        de_off = data_entries_off + leaf_idx * data_entry_size
        rsrc += _dir_block(0, 1)
        rsrc += _dir_entry(0x0409, de_off)

    assert len(rsrc) == data_entries_off

    # Data entries + relocations + aligned payloads
    relocs = bytearray()
    payloads = bytearray()
    cur_blob_off = blobs_off
    for leaf_idx, blob in enumerate(all_blobs):
        de_off = data_entries_off + leaf_idx * data_entry_size
        rsrc += struct.pack("<IIII", cur_blob_off, len(blob), 0, 0)
        # IMAGE_REL_AMD64_ADDR32NB (0x0003) on DataEntry.OffsetToData referencing symbol 0 (.rsrc)
        relocs += struct.pack("<IIH", de_off, 0, 0x0003)
        pad = (4 - (len(blob) % 4)) % 4
        payloads += blob + (b"\x00" * pad)
        cur_blob_off += len(blob) + pad

    assert len(rsrc) == blobs_off
    rsrc += payloads
    while len(rsrc) % 4 != 0:
        rsrc.append(0)

    # Assemble COFF object
    raw_ptr = 20 + 40
    reloc_ptr = raw_ptr + len(rsrc)
    sym_ptr = reloc_ptr + len(relocs)

    # COFF FileHeader (x64 = 0x8664)
    coff_hdr = struct.pack("<HHIIIHH", 0x8664, 1, 0, sym_ptr, 1, 0, 0)
    # SectionHeader (.rsrc)
    sec_hdr = struct.pack(
        "<8sIIIIIIHHI",
        b".rsrc\x00\x00\x00",
        0,
        0,
        len(rsrc),
        raw_ptr,
        reloc_ptr,
        0,
        total_leaves,
        0,
        0x40000040,
    )
    # 1 Static Symbol ".rsrc" (18 bytes) + 4-byte empty string table (0x00000004)
    sym_entry = struct.pack("<8sIhHBB", b".rsrc\x00\x00\x00", 0, 1, 0, 3, 0)
    str_table = struct.pack("<I", 4)

    return coff_hdr + sec_hdr + bytes(rsrc) + bytes(relocs) + sym_entry + str_table


def main() -> int:
    ico = build_ico_bytes()
    syso = build_coff_syso_from_ico(ico)
    SYSO_PATH.write_bytes(syso)
    print(f"Generated ICO : {ICO_PATH} ({len(ico)} bytes)")
    print(f"Generated SYSO: {SYSO_PATH} ({len(syso)} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
