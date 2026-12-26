#!/usr/bin/env python3
"""以 PyMuPDF 擷取會考 PDF 文字，保留上標／下標並去除頁碼、頁尾。

用法：
    python tools/extract_cap_text.py --dir <資料夾>
會把 <dir>/*.pdf 轉成同名的 .txt（UTF-8）。

除了文字層之外，官方 PDF 有兩類答案必要的符號不是文字，而是向量圖形：
  * 英語閱讀填空題的底線：文字層是空白（空格、U+2006、U+2002、U+3000），
    下方另畫一條橫線 → 以底線位置判斷，還原成 `______`（只在英語試題本）。
  * 數學題的根號：一個填色的 8 段折線根號字形＋一條細橫線（被開方數上方的
    橫線）→ 依橫線覆蓋的字元還原成 `√`，必要時把被開方數加上括號，例如
    `√504`、`a√b`、`√((−5)<sup>6</sup>)`、`√(b<sup>2</sup> − 4 a c)`。
"""
import argparse
import collections
import pathlib
import re
import sys
import unicodedata

import pymupdf

# 官方 PDF 有些圖表／插圖文字使用「-ET」等字型，其 ToUnicode 對照是錯的
# （例如「神聖羅馬帝國瓦解」被抽成「䠜伔乃桪」）。這些字型的文字層不可用，
# 而且圖表本身已由原卷圖片呈現，抽取文字時直接略過；否則同一視覺列的文字
# 會被 page_lines 併入題幹／選項而出現亂碼。
BROKEN_FONTS = frozenset({
    "MicrosoftJhengHeiRegular",
    "MicrosoftJhengHeiBold-ET",
    "DFKaiShu-SB-Estd-BF-ETen",
    "DFKaiShu-SB-Estd-BF-Bold",
    "DFKaiShu-W7-WIN-BF",
    "DFHuaZong-W5-WIN-BF-ETen",
    "DFKangKai-W5-WIN-BF-ETen",
    "DFHei-W7-WIN-BF-ETen-B5-",
    "DFLiKaiShu-W5-WIN-BF",
    "DFLiKaiShu-W5-WIN-BF-ETe",
    "DFXingKai-W5-WIN-BF",
    "DFLiKingHei-W8-WINP-BF-E",
    "DFYuan-W5-WIN-BF-ETen-B5",
    "DFYuan-Bd-HK-BF-ETen-B5-",
    "DFPOP1-W5-WIN-BF-ETen-B5",
    "DFHuiZong-W5-WIN-BF-ETen",
    "DFNHei-W9-WINP-BF-ETen-B",
    "DFBangShu-W8-WIN-BF-ETen",
    "DFMing-W12-WINP-BF-ETen-",
    "DFLiSong-Md-WIN-BF-ETen-",
    "DFWZMing-W4-WINP-BF-ETen",
    "DFWaWa-W7-WIN-BF-ETen-B5",
    "PMingLiU-ETen-B5-H",
    "MingLiU-ETen-B5-H",
})


def _usable_char(ch: str) -> bool:
    """保留正常文字與符號；去掉控制字元、私用區（Wingdings 圖示）、表情符號等。"""
    if ch in "\t\n":
        return True
    cp = ord(ch)
    if cp < 0x20 or 0x7F <= cp <= 0x9F or cp >= 0x1F000:
        return False
    cat = unicodedata.category(ch)
    return cat not in ("Cc", "Cf", "Co", "Cs", "Cn")


def _skip_font(font: str) -> bool:
    if font in BROKEN_FONTS or font.startswith(("Wingdings", "Webdings")):
        return True
    # 所有 DF 系列的 ET/ETen 字型都是圖表用、ToUnicode 不可靠的嵌入子集
    # （唯一的例外是只有數字／合法符號的內容；略過也不影響題幹文字）。
    if font.startswith("DF") and "ET" in font:
        return True
    return False


FOOTER_PATTERNS = [
    re.compile(r"^請翻頁繼續作答$"),
    re.compile(r"^請不要翻到次頁！?$"),
    re.compile(r"^\d{1,2}$"),  # 頁碼
    re.compile(r"^國文科試題本$"),
    re.compile(r"^數學科試題本$"),
    re.compile(r"^社會科試題本$"),
    re.compile(r"^自然科試題本$"),
    re.compile(r"^英語科閱讀試題本$"),
    re.compile(r"^\s*$"),
]

BLANK_CHARS = " \t\u2006\u2002\u3000"
BLANK_SENTINEL = "\x00BLK\x00"
BLANK_TOKEN = " " + BLANK_SENTINEL + " "
RADICAL_PLAIN_RE = re.compile(r"\d+(?:\.\d+)?|[A-Za-zα-ωΑ-Ω]")
BLANK_NORMALIZE_RE = re.compile(
    r"[ \t\u2006\u2002\u3000]*" + re.escape(BLANK_SENTINEL)
    + r"(?:[ \t\u2006\u2002\u3000]*" + re.escape(BLANK_SENTINEL) + r")*[ \t\u2006\u2002\u3000]*"
)
PUNCT_AFTER_BLANK_RE = re.compile(re.escape(BLANK_SENTINEL) + r" ([.,?!;:，。、；：！？])")


def find_radicals(page):
    """回傳頁面上所有根號的 (字形 Rect, 上方橫線 Rect)。

    根號在官方 PDF 中是向量圖形：填色路徑（8 段直線）＋一條水平細線。
    """
    drawings = page.get_drawings()
    out = []
    for d in drawings:
        r = d["rect"]
        items = d.get("items", [])
        if not (d.get("type") == "f" and len(items) == 8 and all(it[0] == "l" for it in items)):
            continue
        if not (4 <= r.width <= 14 and 6 <= r.height <= 22):
            continue
        for d2 in drawings:
            r2 = d2["rect"]
            it2 = d2.get("items", [])
            if (
                d2.get("type") == "s"
                and len(it2) == 1
                and it2[0][0] == "l"
                and r2.height < 1.5
                and r2.width >= 5
                and abs(r2.x0 - r.x1) < 5
                and abs(r2.y0 - r.y0) < 3
            ):
                out.append((r, r2))
                break
    return out


def find_underline_strokes(page):
    """回傳可能作為填空底線的水平細線 Rect。"""
    out = []
    for d in page.get_drawings():
        r = d["rect"]
        items = d.get("items", [])
        if d.get("type") == "s" and len(items) == 1 and items[0][0] == "l" and r.height < 1.2 and 8 <= r.width <= 120:
            out.append(r)
    return out


def raw_lines(page):
    """像 page.get_text('dict') 的 lines，但每個字元都有 bbox（供根號／底線定位）。"""
    out = []
    d = page.get_text("rawdict")
    for block in d["blocks"]:
        if block["type"] != 0:
            continue
        for line in block["lines"]:
            spans = []
            for s in line["spans"]:
                if _skip_font(s.get("font", "")):
                    continue
                chars = [
                    (ch["c"], ch["bbox"])
                    for ch in s.get("chars", [])
                    if ch["c"] and _usable_char(ch["c"])
                ]
                if not chars:
                    continue
                text = "".join(c for c, _ in chars)
                spans.append({"chars": chars, "size": s["size"], "origin": s["origin"], "text": text})
            if spans:
                out.append({"bbox": line["bbox"], "spans": spans})
    return out


def _chars_balanced(s):
    depth = 0
    for ch in s:
        if ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
            if depth < 0:
                return False
    return depth == 0


def line_items(line, span_base, unders=()):
    """把一行拆成字元 tokens（含 sup/sub 標記與 span id）。"""
    spans = line["spans"]
    base = max(spans, key=lambda s: len(s["text"].strip()))["origin"][1]
    main = max(s["size"] for s in spans)
    items = []
    sid = span_base
    for s in spans:
        small = s["size"] < main * 0.78
        blank_span = not s["text"].strip()
        cls = None
        if small and not blank_span:
            if s["origin"][1] < base - 1.5:
                cls = "sup"
            elif s["origin"][1] > base + 1.5:
                cls = "sub"
        for ch, b in s["chars"]:
            items.append({"c": ch, "b": (b[0], b[1], b[2], b[3]), "cls": cls, "virt": False, "sid": sid})
        sid += 1
    lb = line["bbox"]

    def ws_only_underline(u):
        # 底線位於本行下方，且這段水平範圍內只有空白字元（不是單字下方的畫線）
        if not (lb[3] - 4.5 <= u.y0 <= lb[3] + 8):
            return False
        for it in items:
            cx = (it["b"][0] + it["b"][2]) / 2
            if u.x0 - 2 <= cx <= u.x1 + 2 and not it["c"].isspace():
                return False
        return True

    def in_underline(it):
        cx = (it["b"][0] + it["b"][2]) / 2
        for u in unders:
            if ws_only_underline(u) and u.x0 - 2 <= cx <= u.x1 + 2:
                return True
        return False

    # 原本 line_text() 會對每一行 .rstrip()；只有行尾空白是填空底線的一部分時才保留，
    # 讓行尾的填空（例如第 9 題 ... for her: ______）也能還原。
    while items and items[-1]["cls"] is None and items[-1]["c"].isspace() and not in_underline(items[-1]):
        items.pop()
    return items, sid


def render_tokens(tokens):
    out = ""
    i = 0
    while i < len(tokens):
        c, cls, sid = tokens[i]
        if cls is None:
            out += c
            i += 1
        else:
            j = i
            buf = ""
            while j < len(tokens) and tokens[j][1] == cls and tokens[j][2] == sid:
                buf += tokens[j][0]
                j += 1
            out += f"<{cls}>{buf}</{cls}>"
            i = j
    return out


def page_rows(page, use_blanks=True):
    """回傳頁面上每一列（字串）；保留原有以 line bbox y0（差距 <= 3）合併列的做法。"""
    unders = find_underline_strokes(page) if use_blanks else []
    entries = []
    sid = 1
    for line in raw_lines(page):
        items, sid = line_items(line, sid, unders)
        entries.append({"y0": line["bbox"][1], "x0": line["bbox"][0], "bbox": line["bbox"], "items": items})
    entries.sort(key=lambda e: (e["y0"], e["x0"]))
    rows = []
    for e in entries:
        if rows and e["y0"] - rows[-1]["y0"] <= 3:
            rows[-1]["entries"].append(e)
            b = rows[-1]["bbox"]
            rows[-1]["bbox"] = (
                min(b[0], e["bbox"][0]),
                min(b[1], e["bbox"][1]),
                max(b[2], e["bbox"][2]),
                max(b[3], e["bbox"][3]),
            )
        else:
            rows.append({"y0": e["y0"], "entries": [e], "bbox": tuple(e["bbox"])})

    for row in rows:
        row["entries"].sort(key=lambda e: e["x0"])
        items = []
        for k, e in enumerate(row["entries"]):
            if k:
                items.append({"c": " ", "b": None, "cls": None, "virt": True, "sid": 0})
            items.extend(e["items"])
        row["items"] = items

    # 每個根號只分配給一列：被開方數最左邊的字元所屬的那一列（避免同一根號在
    # 兩列都插入 √；PDF 會把同一視覺列拆成多個不同 y0 的 line）。
    rad_rows = collections.defaultdict(list)
    unmatched = []
    for r, bar in find_radicals(page):
        best = None
        for ri, row in enumerate(rows):
            lb = row["bbox"]
            cy = (r.y0 + r.y1) / 2
            if not (lb[1] - 1.5 <= cy <= lb[3] + 1.5 and r.x0 <= lb[2] + 2 and bar.x1 >= lb[0] - 2):
                continue
            idxs = [
                i
                for i, it in enumerate(row["items"])
                if not it["virt"] and bar.x0 - 1.2 <= (it["b"][0] + it["b"][2]) / 2 <= bar.x1 + 1.2
            ]
            if not idxs:
                continue
            first_x = min((row["items"][i]["b"][0] + row["items"][i]["b"][2]) / 2 for i in idxs)
            if best is None or first_x < best[0]:
                best = (first_x, ri, min(idxs), max(idxs) + 1)
        if best is None:
            unmatched.append(r)
            continue
        _, ri, i0, i1 = best
        rad_rows[ri].append((i0, i1, r, bar))
    for r in unmatched:
        print("WARN radical without radicand", [round(v, 1) for v in r], file=sys.stderr)

    out = []
    for ri, row in enumerate(rows):
        items = row["items"]
        lb = row["bbox"]
        n = len(items)
        # 填空底線 → 空白範圍（只在英語試題本啟用）
        blanks = []
        for u in unders:
            if not (lb[3] - 4.5 <= u.y0 <= lb[3] + 8 and u.x0 >= lb[0] - 2 and u.x1 <= lb[2] + 2):
                continue
            chosen = None
            for margin in (2.0, 0.8):
                idxs = [
                    i
                    for i, it in enumerate(items)
                    if not it["virt"] and u.x0 - margin <= (it["b"][0] + it["b"][2]) / 2 <= u.x1 + margin
                ]
                if idxs and all(items[i]["c"] in BLANK_CHARS for i in idxs):
                    chosen = (min(idxs), max(idxs) + 1)
                    break
            if chosen:
                blanks.append(chosen)

        rad_spans = []
        for i0, i1, r, bar in sorted(rad_rows.get(ri, []), key=lambda t: t[0]):
            plain = "".join(it["c"] for it in items[i0:i1] if not it["virt"]).strip()
            simple = bool(RADICAL_PLAIN_RE.fullmatch(plain))
            balanced_parens = plain.startswith("(") and _chars_balanced(plain[1:-1]) and plain.endswith(")")
            paren = not simple and not balanced_parens
            if any(i0 < b1 and b0 < i1 for b0, b1 in blanks):
                print("WARN radical overlaps blank", round(bar.x0, 1), plain, file=sys.stderr)
                continue
            rad_spans.append((i0, i1, paren))

        opens = collections.defaultdict(list)
        closes = collections.defaultdict(list)
        for i0, i1, paren in rad_spans:
            opens[i0].append(paren)
            closes[i1].append(paren)
        blank_start = {b0: b1 for b0, b1 in blanks}
        tokens = []
        i = 0
        while i <= n:
            for paren in closes.get(i, []):
                if paren:
                    tokens.append((")", None, 0))
            if i in blank_start:
                tokens.append((BLANK_TOKEN, None, 0))
                i = blank_start[i]
                continue
            for paren in opens.get(i, []):
                tokens.append(("√", None, 0))
                if paren:
                    tokens.append(("(", None, 0))
            if i < n:
                it = items[i]
                tokens.append((it["c"], it["cls"], it["sid"]))
            i += 1
        txt = render_tokens(tokens)
        if blanks:
            txt = BLANK_NORMALIZE_RE.sub(
                lambda m: " " + " ".join([BLANK_SENTINEL] * m.group(0).count(BLANK_SENTINEL)) + " ", txt
            )
            txt = PUNCT_AFTER_BLANK_RE.sub(lambda m: BLANK_SENTINEL + m.group(1), txt)
            txt = txt.rstrip(" \t\u2006\u2002\u3000").replace(BLANK_SENTINEL, "______")
        out.append(txt)
    return out


def extract(pdf: pathlib.Path, use_blank=None) -> str:
    """把一份試題 PDF 轉成純文字（行與行之間以 \\n 分隔）。"""
    if use_blank is None:
        use_blank = pdf.stem.endswith("-english")
    doc = pymupdf.open(pdf)
    out = []
    for page in doc:
        lines = page_rows(page, use_blanks=use_blank)
        kept = [ln for ln in lines if not any(p.match(ln.strip()) for p in FOOTER_PATTERNS)]
        out.extend(kept)
    return "\n".join(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True)
    ap.add_argument("--glob", default="*.pdf")
    args = ap.parse_args()
    root = pathlib.Path(args.dir)
    files = sorted(root.glob(args.glob))
    for pdf in files:
        txt = extract(pdf)
        (pdf.with_suffix(".txt")).write_text(txt, encoding="utf-8")
        print(f"{pdf.name}: {len(txt)} chars", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
