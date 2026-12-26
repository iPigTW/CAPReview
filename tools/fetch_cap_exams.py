#!/usr/bin/env python3
"""下載國中教育會考歷屆試題（115~103 年）與參考答案，並擷取文字。

- 來源：https://cap.rcpet.edu.tw/exam/<year>/<year>exam.html
- PDF 實際位置為 Google Drive，以 uc?export=download 下載
- 只下載選擇題科目：國文、英語（閱讀）、數學、社會、自然，以及參考答案
- 輸出：<out>/{year}-{subject}.pdf 與 .txt、manifest.json
"""
import argparse
import json
import pathlib
import re
import sys
import urllib.request

BASE = "https://cap.rcpet.edu.tw"
YEARS = list(range(103, 116))

# 標籤關鍵字 -> 檔名代號
SUBJECT_KEYS = [
    ("國文", "chinese"),
    ("英語（閱讀）", "english"),
    ("英語閱讀", "english"),
    ("英語", "english"),
    ("數學", "math"),
    ("社會", "social"),
    ("自然", "natural"),
    ("參考答案", "answers"),
    ("答案", "answers"),
]


def http_get(url: str, timeout: int = 60) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 CAPReview-fetch"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def find_links(html: str):
    """回傳 [(label, drive_id)]。"""
    out = []
    for m in re.finditer(r'href="(https://drive\.google\.com/file/d/([\w-]+)/[^"]*)"[^>]*>(.*?)</a>', html, re.S):
        label = re.sub(r"<[^>]+>", "", m.group(3))
        label = re.sub(r"\s+", " ", label).strip()
        out.append((label, m.group(2)))
    return out


def pick_subject(label: str):
    # 先比對較長的關鍵字，避免「英語」吃掉「英語（閱讀）」
    for key, name in sorted(SUBJECT_KEYS, key=lambda kv: -len(kv[0])):
        if key in label:
            return name
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True, help="輸出資料夾")
    ap.add_argument("--years", default=", ".join(map(str, YEARS)))
    args = ap.parse_args()

    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    manifest_path = out / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}

    wanted = {int(y) for y in re.findall(r"\d+", args.years)}
    for year in YEARS:
        if year not in wanted:
            continue
        page_url = f"{BASE}/exam/{year}/{year}exam.html"
        try:
            html = http_get(page_url).decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            print(f"[{year}] page failed: {e}", flush=True)
            continue
        links = find_links(html)
        got = {}
        for label, drive_id in links:
            subj = pick_subject(label)
            if not subj or subj in got:
                continue
            got[subj] = (label, drive_id)
        manifest[str(year)] = {k: {"label": v[0], "drive_id": v[1]} for k, v in got.items()}
        for subj, (label, drive_id) in got.items():
            dest = out / f"{year}-{subj}.pdf"
            if dest.exists() and dest.stat().st_size > 10_000:
                continue
            url = f"https://drive.google.com/uc?export=download&id={drive_id}"
            try:
                data = http_get(url, timeout=300)
            except Exception as e:  # noqa: BLE001
                print(f"[{year}] {subj} download failed: {e}", flush=True)
                continue
            if not data.startswith(b"%PDF"):
                print(f"[{year}] {subj} not a PDF ({len(data)} bytes)", flush=True)
                continue
            dest.write_bytes(data)
            print(f"[{year}] {subj}: {len(data)} bytes <- {label}", flush=True)
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[{year}] done", flush=True)


if __name__ == "__main__":
    sys.exit(main())
