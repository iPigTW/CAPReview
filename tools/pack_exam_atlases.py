#!/usr/bin/env python3
"""把原卷圖片打包成圖集（atlas），讓 EAS Update 的資產數低於 1000 個上限。

輸入：
  cap_exams/images.json                     由 tools/extract_exam_images.py 產生
  cap_exams/source/exams/*.webp             104～115 年的逐題圖片（103 年掃描頁 PNG 不打包）
輸出：
  cloud/bank/img/exams-atlas/atlas-NNN.webp  每張最多 2048×2048 的灰階 WebP 圖集（上傳雲端 CDN）
  cloud/bank/img/exams/103-*.png             103 年掃描頁（從來源複製，上傳雲端 CDN）
  cap_exams/atlases.json                    atlas 尺寸與每張圖在圖集內的位置

只有 mobile/assets/ 下的檔案會被 Metro 打包，所以抽取來源必須留在 cap_exams/source/，
否則 1681 張原圖會跟著圖集一起進 APK／EAS Update（先前就發生過 APK 內含 1816 張 WebP）。

圖集內的圖片以 2px 白邊相隔，避免有損壓縮在邊緣互相滲色；App 端以
`ExamImage.tsx` 的 `PaperImage` 依 crop 位置裁切顯示，點圖放大時再等比放大。
"""
import argparse
import json
import pathlib
import shutil
import sys

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "cap_exams" / "images.json"
OUT_DIR = ROOT / "cloud" / "bank" / "img" / "exams-atlas"
OUT_MANIFEST = ROOT / "cap_exams" / "atlases.json"
SOURCE_DIR = ROOT / "cap_exams" / "source"
CLOUD_IMG_DIR = ROOT / "cloud" / "bank" / "img"
PAGES_DIR = CLOUD_IMG_DIR / "exams"

VARIANT_ORDER = ("-full", "-fig")


def variant_rank(key: str) -> int:
    if key.endswith("-full"):
        return 0
    if key.endswith("-fig"):
        return 1
    return 2


def paper_of(key: str) -> str:
    parts = key.split("-")
    return "-".join(parts[:2])


def pack_items(items, max_size, pad):
    """Shelf packing; items = [(key, w, h)] sorted by paper/variant/height.

    Returns a list of atlases: {"items": [(key, x, y, w, h)], "h": used_height}.
    """
    atlases = []
    cur = None

    def new_atlas():
        return {"shelves": [], "y": 0, "items": []}

    def place(item):
        nonlocal cur
        key, w, h = item
        if w + pad > max_size or h + pad > max_size:
            raise SystemExit(f"圖片比圖集還大：{key} ({w}×{h}) > {max_size}")
        # Best-fit shelf: the shortest shelf that is tall enough and still has room.
        best = None
        for sh in cur["shelves"]:
            if sh["h"] >= h and sh["x"] + w + pad <= max_size:
                if best is None or sh["h"] < best["h"]:
                    best = sh
        if best is not None:
            x = best["x"]
            best["items"].append((key, x, best["y"], w, h))
            best["x"] = x + w + pad
            return True
        y = cur["y"]
        if y + h + pad > max_size:
            return False
        sh = {"y": y, "h": h, "x": pad + w + pad, "items": [(key, pad, y, w, h)]}
        cur["shelves"].append(sh)
        cur["y"] = y + h + pad
        return True

    for item in items:
        if cur is None or not place(item):
            if cur is not None:
                atlases.append(cur)
            cur = new_atlas()
            if not place(item):
                raise SystemExit(f"無法放入圖集：{item[0]}")
    if cur is not None:
        atlases.append(cur)

    out = []
    for a in atlases:
        flat = [it for sh in a["shelves"] for it in sh["items"]]
        used_h = max(y + h + pad for (_, _, y, _, h) in flat)
        out.append({"items": flat, "h": used_h})
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--manifest", type=pathlib.Path, default=MANIFEST)
    ap.add_argument("--out-dir", type=pathlib.Path, default=OUT_DIR)
    ap.add_argument("--out-manifest", type=pathlib.Path, default=OUT_MANIFEST)
    ap.add_argument("--atlas-size", type=int, default=2048)
    ap.add_argument("--quality", type=int, default=68)
    ap.add_argument("--method", type=int, default=4)
    ap.add_argument("--pad", type=int, default=2)
    args = ap.parse_args()

    images = json.loads(args.manifest.read_text(encoding="utf-8"))
    files = images["files"]

    # 103 年掃描頁（PNG、1076×1521）保留獨立檔案；其餘逐題圖片全部打包。
    packed_keys = [k for k in files if not k.startswith("103-")]
    standalone_keys = [k for k in files if k.startswith("103-")]
    packed_keys.sort(key=lambda k: (paper_of(k), variant_rank(k), -files[k]["h"], k))

    items = [(k, int(files[k]["w"]), int(files[k]["h"])) for k in packed_keys]
    atlases = pack_items(items, args.atlas_size, args.pad)
    for atlas in atlases:
        its = atlas["items"]
        for i in range(len(its)):
            k1, x1, y1, w1, h1 = its[i]
            for j in range(i + 1, len(its)):
                k2, x2, y2, w2, h2 = its[j]
                if x1 < x2 + w2 and x2 < x1 + w1 and y1 < y2 + h2 and y2 < y1 + h1:
                    raise SystemExit(f"圖集內圖片重疊：{k1} 與 {k2}")

    if args.out_dir.exists():
        shutil.rmtree(args.out_dir)
    args.out_dir.mkdir(parents=True, exist_ok=True)

    out_atlases = {}
    out_images = {}
    total_bytes = 0
    for idx, atlas in enumerate(atlases, 1):
        name = f"atlas-{idx:03d}"
        ah = int(atlas["h"])
        canvas = Image.new("RGB", (args.atlas_size, ah), (255, 255, 255))
        for (key, x, y, w, h) in atlas["items"]:
            src = SOURCE_DIR / files[key]["file"]
            if not src.exists():
                raise SystemExit(f"來源圖片不存在：{src}（請先執行 python tools/extract_exam_images.py）")
            with Image.open(src) as im:
                if im.size != (w, h):
                    raise SystemExit(f"尺寸不符：{key} manifest {w}×{h} != 檔案 {im.size}")
                canvas.paste(im.convert("RGB"), (x, y))
            out_images[key] = {"atlas": name, "x": int(x), "y": int(y)}
        file_name = f"{name}.webp"
        dst = args.out_dir / file_name
        canvas.save(dst, "WEBP", quality=args.quality, method=args.method)
        size = dst.stat().st_size
        total_bytes += size
        out_atlases[name] = {
            "w": args.atlas_size,
            "h": ah,
            "file": f"exams-atlas/{file_name}",
            "count": len(atlas["items"]),
        }

    missing = [k for k in packed_keys if k not in out_images]
    if missing:
        raise SystemExit(f"未打包的圖片：{missing[:5]}")
    if set(out_images) & set(standalone_keys):
        raise SystemExit("103 年頁面不應被打包進圖集")

    # 103 年掃描頁是唯一直接 require 的圖片：複製到 mobile/assets/exams/（先清掉其他檔案，
    # 避免舊的 1681 張原圖或其他殘留檔被 Metro 一起打包）。
    if PAGES_DIR.exists():
        shutil.rmtree(PAGES_DIR)
    PAGES_DIR.mkdir(parents=True, exist_ok=True)
    for key in standalone_keys:
        src = SOURCE_DIR / files[key]["file"]
        if not src.exists():
            raise SystemExit(f"103 來源頁面不存在：{src}（請先執行 python tools/extract_exam_images.py）")
        shutil.copyfile(src, PAGES_DIR / src.name)
    stray = [p.name for p in PAGES_DIR.iterdir() if not p.name.startswith("103-")]
    if stray:
        raise SystemExit(f"cloud/bank/img/exams/ 只能放 103 頁面：{stray[:5]}")
    if len(list(PAGES_DIR.iterdir())) != len(standalone_keys):
        raise SystemExit("103 頁面複製數量不符")

    manifest = {
        "atlasSize": args.atlas_size,
        "quality": args.quality,
        "pad": args.pad,
        "atlases": out_atlases,
        "images": dict(sorted(out_images.items())),
    }
    args.out_manifest.parent.mkdir(parents=True, exist_ok=True)
    args.out_manifest.write_text(json.dumps(manifest, ensure_ascii=False, indent=0), encoding="utf-8")

    counts = [a["count"] for a in out_atlases.values()]
    print(f"packed {len(packed_keys)} images into {len(out_atlases)} atlases ({total_bytes / 1048576:.1f} MB) -> {args.out_dir}")
    print(f"standalone 103 pages: {len(standalone_keys)} copied -> {PAGES_DIR}")
    print(f"images per atlas: min {min(counts)} / avg {sum(counts) / len(counts):.1f} / max {max(counts)}")
    print(f"total bundled exam assets: {len(out_atlases) + len(standalone_keys)} -> {args.out_manifest}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
