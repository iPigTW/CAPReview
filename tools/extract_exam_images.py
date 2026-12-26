#!/usr/bin/env python3
"""從官方會考試題 PDF（104～115 年）與 103 年去浮水印頁面圖，裁切原卷圖片並輸出 manifest。

輸出：
  cap_exams/source/exams/*.webp    104～115 年題目圖（figure / full question）與題組選文圖（抽取來源，不直接打包）
  cap_exams/source/exams/103-*.png 103 年整頁原卷圖
  cap_exams/images.json            每題的 images / passageImages / optionsFromImage 與圖片尺寸

抽取完成後需執行 tools/pack_exam_atlases.py（產生 mobile/assets/exams-atlas/ 圖集、
把 103 年 PNG 複製到 mobile/assets/exams/）與 tools/compile_exam_data.py。
"""
import argparse
import json
import os
import pathlib
import re
import shutil
import sys
from collections import Counter, defaultdict

import pymupdf
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "cap_exams" / "raw"
CLASSIFIED = ROOT / "cap_exams" / "classified"
VISION = ROOT / "cap_exams" / "vision"
DEFAULT_PDF_DIR = pathlib.Path(
    os.environ.get("CAP_PDF_DIR", r"C:\Users\diego\AppData\Local\Temp\opencode\cap_curriculum\cap_exams")
)
DEFAULT_OUT = ROOT / "cap_exams" / "source" / "exams"
DEFAULT_MANIFEST = ROOT / "cap_exams" / "images.json"

SUBJECTS = ["chinese", "english", "math", "social", "natural"]
YEARS = list(range(104, 116))

# 版面常數（PDF 點為單位；A4 595 x 842）
LEFT = 34.0
TOP = 44.0
BOTTOM = 746.0
ANSWER_KEYS = "ABCD"

FOOTER_RE = re.compile(r"請翻頁|繼續作答|試題結束|再接再厲")


def page_bottom(lines, default=790.0):
    """每頁內容區下緣：避開頁尾（頁碼、請翻頁繼續作答、試題結束）。"""
    fy = None
    for l in lines:
        if l["y0"] < 738:
            continue
        t = l["txt"].strip()
        is_footer = bool(FOOTER_RE.search(t)) or (
            re.fullmatch(r"\d{1,2}", t) is not None and 260 <= l["x0"] <= 330 and l["y0"] > 750
        )
        if is_footer:
            fy = l["y0"] if fy is None else min(fy, l["y0"])
    if fy is None:
        return default
    return max(700.0, min(default, fy - 8))

MARKER_PATTERNS = [
    r"^\(\s*{a}\s*[-–~～]\s*{b}\s*\)$",
    r"回答\s*第?\s*{a}\s*(?:[～~\-－–]|至)\s*{b}\s*題",
    r"第?\s*{a}\s*[-–~～]\s*{b}\s*題",
    r"Questions?\s*:?\s*{a}\s*[-–~～]\s*{b}",
]


# ---------------------------------------------------------------------------
# 共用工具
# ---------------------------------------------------------------------------

def page_lines(page):
    out = []
    for b in page.get_text("dict")["blocks"]:
        if b.get("type") != 0:
            continue
        for l in b["lines"]:
            txt = "".join(s["text"] for s in l["spans"]).strip()
            if txt:
                out.append({
                    "txt": txt,
                    "x0": l["bbox"][0],
                    "y0": l["bbox"][1],
                    "x1": l["bbox"][2],
                    "y1": l["bbox"][3],
                })
    return out


def anchors_for(doc, raw_nos):
    """依題號錨點（`12.` 開頭的文字行）定位每題。"""
    maxno = max(raw_nos)
    cands = defaultdict(list)
    for pi, page in enumerate(doc):
        if pi == 0:
            continue
        for ln in page_lines(page):
            m = re.match(r"^(\d{1,3})\s*[.．]", ln["txt"])
            if not m:
                continue
            n = int(m.group(1))
            if n > maxno or ln["y0"] < 40 or ln["y0"] > 766:
                continue
            x0 = ln["x0"]
            if x0 < 60 or x0 > page.rect.width * 0.78:
                continue
            if x0 <= 70:
                score = 0
            elif 250 <= x0 <= 305:
                score = 20
            else:
                score = 50 + abs(x0 - 65)
            cands[n].append((score, pi, ln["y0"], x0))
    anchors = {}
    for n, cs in cands.items():
        cs.sort(key=lambda c: (c[0], c[1], c[2]))
        anchors[n] = (cs[0][1], cs[0][2], cs[0][3])
    return anchors


def _xobj_map(doc, xref):
    typ, val = doc.xref_get_key(xref, "Resources/XObject")
    if typ == "null":
        return {}
    return {m.group(1): int(m.group(2)) for m in re.finditer(r"/([A-Za-z0-9_.\-]+)\s+(\d+)\s+0\s+R", val)}


def _bbox_of(doc, xref):
    typ, val = doc.xref_get_key(xref, "BBox")
    if typ == "null":
        return None
    nums = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", val)]
    if len(nums) != 4:
        return None
    r = pymupdf.Rect(nums[0], nums[1], nums[2], nums[3])
    r.normalize()
    return r


def strip_watermarks(doc):
    """移除 104～106 年官方 PDF 中以 Form XObject 疊在頁面上的粉紅浮水印（只改記憶體中的文件）。"""
    removed = 0
    for page in doc:
        ph, pw = page.rect.height, page.rect.width

        def has_tall(xref, depth=0):
            b = _bbox_of(doc, xref)
            if depth > 0 and b is not None and b.height > ph * 0.5 and b.width < pw * 0.6:
                return True
            if depth > 3:
                return False
            return any(has_tall(ch, depth + 1) for ch in _xobj_map(doc, xref).values())

        names = [nm for nm, xr in _xobj_map(doc, page.xref).items() if has_tall(xr)]
        if not names:
            continue
        for xref in page.get_contents():
            s = doc.xref_stream(xref).decode("latin-1")
            ns = s
            for nm in names:
                ns, n = re.subn(rf"/{re.escape(nm)}\s+Do", "", ns)
                removed += n
            if ns != s:
                doc.update_stream(xref, ns.encode("latin-1"))
    return removed


def raw_graphic_boxes(page):
    """回傳整頁所有「圖形元素」（點陣圖與向量圖）的外框（尚未排除選文框）。"""
    boxes = []
    pw, ph = page.rect.width, page.rect.height
    for info in page.get_image_info():
        r = pymupdf.Rect(info["bbox"])
        if r.get_area() > 250 and r.height < ph * 0.55 and r.width < pw * 0.9:
            boxes.append(r)
    for d in page.get_drawings():
        r = d["rect"]
        items = d.get("items", [])
        # 寬版單一外框（例如框住引文的方框）不是圖形，略過
        if (
            d.get("type") == "s"
            and len(items) == 1
            and items[0][0] == "re"
            and r.width > 300
            and r.height > 20
        ):
            continue
        if max(r.width, r.height) <= 4:
            continue
        # 整頁分隔線／大外框略過
        if r.height >= ph * 0.5 or r.width >= pw * 0.88:
            continue
        # Rect 的寬或高為 0 會被 PyMuPDF 視為空集合，無法聯集；補上極小厚度
        r = pymupdf.Rect(r.x0, r.y0, r.x1, r.y1)
        if r.width < 0.5:
            r.x1 = r.x0 + 0.5
        if r.height < 0.5:
            r.y1 = r.y0 + 0.5
        boxes.append(r)
    return boxes


def graph_union(boxes):
    if not boxes:
        return None
    u = pymupdf.Rect(boxes[0])
    for b in boxes[1:]:
        u |= b
    return u


def boxes_close(a, b, margin=6.0):
    """兩外框在 margin 距離內有重疊（可處理寬或高為 0 的線段 Rect）。"""
    return (
        a.x0 - margin <= b.x1
        and b.x0 - margin <= a.x1
        and a.y0 - margin <= b.y1
        and b.y0 - margin <= a.y1
    )


def cluster_boxes(boxes, margin=2.0):
    """把重疊或相距 margin 內的圖形元素合併成一個圖形群組（例如一張圖被拆成多個小區塊）。"""
    clusters = []
    for b in boxes:
        cur = pymupdf.Rect(b)
        merged = True
        while merged:
            merged = False
            rest = []
            for c in clusters:
                if boxes_close(cur, c, margin):
                    cur |= c
                    merged = True
                else:
                    rest.append(c)
            clusters = rest
        clusters.append(cur)
    return clusters


def is_sig_cluster(c):
    """真正的圖形（排除 ✓ ✗ ○ 這類行內小符號）。"""
    return c is not None and c.width > 30 and c.height > 20 and c.get_area() > 600


CAPTION_RE = re.compile(r"^(圖|表|照片|示意圖)\s*[（(]?\s*[一二三四五六七八九十百\dA-Za-z]+\s*[)）]?")


FIG_LABEL_MARGIN = 24.0
BOTTOM_SLACK = 8.0
OPTION_LINE_RE = re.compile(r"^[\(（]\s*[A-D]\s*[\)）]")
QNUM_LINE_RE = re.compile(r"^\d{1,3}\s*[.．](?!\d)")
SENTENCE_PUNCT = "。？！?!"


def _in_text_line(c, lines):
    """圖形小群組的中心是否落在文字行內（例如題幹中的底線、行內符號）。"""
    cx, cy = (c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2
    for ln in lines:
        if ln["x0"] - 2 <= cx <= ln["x1"] + 2 and ln["y0"] - 2 <= cy <= ln["y1"] + 3:
            return True
    return False


CAPTION_REF_RE = re.compile(r"[圖表]\s*[（(]\s*[一二三四五六七八九十百零\dA-Za-z]+\s*[)）]")


def _norm_caption(s):
    return re.sub(r"\s+", "", s).replace("（", "(").replace("）", ")")


def _norm_body(s):
    """題幹／選項文字正規化（去掉上/下標標籤與所有空白），供辨識混入圖框的文字行。"""
    return re.sub(r"\s+", "", re.sub(r"<[^>]+>", "", s or ""))


def _is_body_line(l, body_corpus):
    """是否為題幹／選項文字行（不是圖內標籤）。"""
    txt = l["txt"].strip()
    if OPTION_LINE_RE.match(txt) or QNUM_LINE_RE.match(txt):
        return True
    if len(txt) >= 2 and any(p in txt for p in SENTENCE_PUNCT):
        return True
    nt = _norm_body(txt)
    return len(nt) >= 10 and nt in body_corpus


def _inside_small_box(lb, boxes, page, tol=2.0):
    """文字行是否完整落在某個「非整頁寬」的圖形外框內（表格／詞語解釋框）。"""
    max_w = (page.rect.width - 2 * LEFT) * 0.85
    return any(
        b.width < max_w
        and lb.x0 >= b.x0 - tol and lb.x1 <= b.x1 + tol
        and lb.y0 >= b.y0 - tol and lb.y1 <= b.y1 + tol
        for b in boxes
    )


def expand_figure_boxes(boxes, clusters, lines, margin=FIG_LABEL_MARGIN):
    """把主圖形附近的小型向量圖群組（例如圖例文字、頂點／座標標籤、圖說）

    逐步併入圖形範圍。官方 PDF 有些圖內文字（ Natural 圖例「蛋白質」「X 物質」、
    數學頂點 A/B/C、座標軸刻度…）不是文字層，而是各自獨立的填色路徑；原本只取
    面積 > 600 的大群組，會漏掉這些小群組而把它們裁掉。條件：
      * 距離目前圖形群組（含已併入者）的 bbox 間距 <= margin（可串連同一列標籤）
      * 中心不在任何文字行內（避免把題幹／選項的向量符號或底線拉進圖來）
    """
    boxes = list(boxes)
    changed = True
    while changed:
        changed = False
        u = graph_union(boxes)
        for c in clusters:
            if any(
                abs(c.x0 - q.x0) < 0.05
                and abs(c.y0 - q.y0) < 0.05
                and abs(c.x1 - q.x1) < 0.05
                and abs(c.y1 - q.y1) < 0.05
                for q in boxes
            ):
                continue
            if _in_text_line(c, lines):
                continue
            dx = max(u.x0 - c.x1, c.x0 - u.x1, 0.0)
            dy = max(u.y0 - c.y1, c.y0 - u.y1, 0.0)
            if max(dx, dy) <= margin:
                boxes.append(c)
                changed = True
    return boxes


def figure_rect(page, boxes, lines, bottom=BOTTOM, erase_out=None, refs=None, body_corpus="", next_y=None):
    """依圖形外框向外納入圖說、標籤等短文字，回傳 (裁切框, 保留區域清單)。

    erase_out 若提供（list），會填入落在裁切框內、但不屬於圖形的文字行 bbox
    （題幹／選項等），由 apply_mask 塗白，避免 L 形圖形外框把旁邊的題目文字
    裁成半截。refs 為本題題幹／選項引用的圖說編號（正規化），用來避免把相鄰
    其他題目的圖說拉進圖內；body_corpus 為全卷題幹／選項文字，用來辨識混入
    圖框的題目文字行。
    """
    base = graph_union(boxes)
    if base is None:
        return None, []
    u = pymupdf.Rect(base)
    added = []
    for _ in range(5):
        grew = False
        pad = pymupdf.Rect(u.x0 - 8, u.y0 - 8, u.x1 + 8, u.y1 + 8)
        near = pymupdf.Rect(u.x0 - 30, u.y0 - 30, u.x1 + 30, u.y1 + 30)
        pad10 = pymupdf.Rect(u.x0 - 10, u.y0 - 10, u.x1 + 10, u.y1 + 10)
        for l in lines:
            lb = pymupdf.Rect(l["x0"], l["y0"], l["x1"], l["y1"])
            if lb.y0 < 38 or lb.y1 > bottom + BOTTOM_SLACK:
                continue
            txt = l["txt"].strip()
            width = lb.x1 - lb.x0
            # 真正的短圖說（例如「圖(十二)」「表(一)」）；避免把鄰近題目以
            # 「圖(六)為…」開頭的題幹整行拉進圖內。
            cap = bool(CAPTION_RE.match(txt)) and len(txt) <= 15 and width <= 130
            # 文字行必須位在圖形的水平範圍附近：排除緊鄰圖形的題幹／選項段落
            # （例如表格旁的短行題幹，左端在頁面左緣 x≈92、右端剛好貼到表格）。
            if lb.x0 < base.x0 - 45 or lb.x0 > base.x1 + 90:
                continue
            if cap:
                known = bool(refs) and _norm_caption(CAPTION_REF_RE.match(txt).group(0)) in refs
                if known:
                    # 題幹有引用的圖說：可隨 u 的擴張（透過臨近短標籤串連）往圖下方延伸
                    if not lb.intersects(near):
                        continue
                else:
                    # 未被引用的圖說：只接受緊貼 base 圖形框者，避免把相鄰題目的圖說
                    # 一步步拉進來（例如 110-social-2 上方的 圖(一)）。
                    base10 = pymupdf.Rect(base.x0 - 10, base.y0 - 10, base.x1 + 10, base.y1 + 10)
                    if not lb.intersects(base10):
                        continue
            else:
                if OPTION_LINE_RE.match(txt):
                    continue
                # 題幹／選項文字行（含被拆到狹窄欄位的段落）不可拉進圖內；只有完整
                # 落在表格／解釋框等小型圖形外框內時才保留。
                if _is_body_line(l, body_corpus) and not _inside_small_box(lb, boxes, page):
                    continue
            inside = u.contains(lb) or (lb & u).get_area() > 0.5 * lb.get_area()
            short = width < 150 and len(txt) <= 20
            if not (cap or inside or (short and lb.intersects(pad))):
                continue
            # 只要符合納入條件就記到 keep；即使文字行已落在目前 u 的矩形內、
            # 不會再改變 u（例如夾在最高／最低刻度之間的其他 y 軸刻度），
            # 也要保留，否則只會留下落在 base 矩形內的那一小截而被裁掉。
            if not any(
                abs(lb.x0 - a.x0) < 0.05 and abs(lb.y0 - a.y0) < 0.05
                and abs(lb.x1 - a.x1) < 0.05 and abs(lb.y1 - a.y1) < 0.05
                for a in added
            ):
                added.append(lb)
            nu = pymupdf.Rect(u) | lb
            if nu != u:
                u = nu
                grew = True
        if not grew:
            break
    # 不讓圖說擴張到離圖形太遠（避免吃到其他題的文字）；原本 45pt 會把
    # 座標軸刻度、圖例與圖說（例如圖例在圖形右側 65pt、或圖下方 50pt 的軸標題）
    # 裁掉，放寬到 120pt 並由上方 cap/short/inside 的嚴格條件控制。
    u = pymupdf.Rect(
        max(base.x0 - 120, u.x0),
        max(base.y0 - 120, u.y0),
        min(base.x1 + 120, u.x1),
        min(base.y1 + 120, u.y1),
    )
    bottom_edge = min(page.rect.height, bottom + BOTTOM_SLACK)
    rect = pymupdf.Rect(
        max(LEFT, u.x0 - 4),
        max(TOP, u.y0 - 4),
        min(page.rect.width - LEFT, u.x1 + 4),
        min(bottom_edge, u.y1 + 4),
    )
    keep = [pymupdf.Rect(
        max(LEFT, base.x0 - 4),
        max(TOP, base.y0 - 4),
        min(page.rect.width - LEFT, base.x1 + 4),
        min(bottom_edge, base.y1 + 4),
    )]
    for lb in added:
        keep.append(pymupdf.Rect(
            max(LEFT, lb.x0 - 2),
            max(TOP, lb.y0 - 2),
            min(page.rect.width - LEFT, lb.x1 + 2),
            min(bottom_edge, lb.y1 + 2),
        ))
    if erase_out is not None:
        # 只有納入 added 的文字行才保留；其餘落在裁切框內（通常是透過 base 矩形
        # 才看得到的題幹／選項文字）一律塗白。
        for l in lines:
            lb = pymupdf.Rect(l["x0"], l["y0"], l["x1"], l["y1"])
            if not lb.intersects(rect):
                continue
            if any(
                abs(lb.x0 - a.x0) < 0.05 and abs(lb.y0 - a.y0) < 0.05
                and abs(lb.x1 - a.x1) < 0.05 and abs(lb.y1 - a.y1) < 0.05
                for a in added
            ):
                continue
            erase_out.append(pymupdf.Rect(lb.x0 - 0.5, lb.y0 - 0.5, lb.x1 + 0.5, lb.y1 + 0.5))
    return rect, keep


def passage_inner_graphics(page, rect):
    """回傳 (點陣圖數量, 內側向量圖元素數量)；忽略選文外框與分隔線。"""
    imgs = 0
    ph = page.rect.height
    for info in page.get_image_info():
        r = pymupdf.Rect(info["bbox"])
        if r.intersects(rect) and r.get_area() > 400 and r.height < ph * 0.55:
            imgs += 1
    inner = 0
    for d in page.get_drawings():
        r = d["rect"]
        if not r.intersects(rect) or r.width < 2 or r.height < 2:
            continue
        if r.width > rect.width - 25 and (r.height > rect.height * 0.45 or r.height < 5):
            continue
        if r.width > rect.width - 15 and r.height < 8:
            continue
        if r.get_area() > 48:
            inner += 1
    return imgs, inner


def apply_mask(im, clip, scale, mask):
    """把上/下帶狀區域中不屬於本題圖形的像素塗白（避免吃到上一題/下一題的文字）。"""
    from PIL import ImageDraw

    orig = im.copy()
    if mask.get("keep") is not None:
        # 只保留指定區域（圖形本體＋圖說/標籤），其餘塗白
        out = Image.new("L", im.size, 255)
        for b in mask["keep"]:
            x0 = max(0, int(round((b.x0 - clip.x0) * scale)))
            y0 = max(0, int(round((b.y0 - clip.y0) * scale)))
            x1 = min(im.width, int(round((b.x1 - clip.x0) * scale)))
            y1 = min(im.height, int(round((b.y1 - clip.y0) * scale)))
            if x1 > x0 and y1 > y0:
                out.paste(orig.crop((x0, y0, x1, y1)), (x0, y0))
        # 落在 L 形圖形聯集外框內、但不屬於圖形的題幹／選項文字行塗白
        for b in mask.get("erase") or []:
            x0 = max(0, int((b.x0 - clip.x0) * scale))
            y0 = max(0, int((b.y0 - clip.y0) * scale))
            x1 = min(im.width, int((b.x1 - clip.x0) * scale) + 1)
            y1 = min(im.height, int((b.y1 - clip.y0) * scale) + 1)
            if x1 > x0 and y1 > y0:
                out.paste(255, (x0, y0, x1, y1))
        return out
    draw = ImageDraw.Draw(im)
    boxes = mask.get("boxes") or []
    for band, y_page in (("top", mask.get("top")), ("bottom", mask.get("bottom"))):
        if y_page is None:
            continue
        py = int(round((y_page - clip.y0) * scale))
        if band == "top":
            if py <= 0:
                continue
            band_box = (0, 0, im.width, min(im.height, py))
        else:
            if py >= im.height:
                continue
            band_box = (0, max(0, py), im.width, im.height)
        if band_box[3] <= band_box[1]:
            continue
        draw.rectangle(band_box, fill=255)
        for b in boxes:
            bx0 = int(round((b.x0 - 4 - clip.x0) * scale))
            by0 = int(round((b.y0 - 4 - clip.y0) * scale))
            bx1 = int(round((b.x1 + 4 - clip.x0) * scale))
            by1 = int(round((b.y1 + 4 - clip.y0) * scale))
            x0 = max(band_box[0], bx0)
            y0 = max(band_box[1], by0)
            x1 = min(band_box[2], bx1)
            y1 = min(band_box[3], by1)
            if x1 > x0 and y1 > y0:
                im.paste(orig.crop((x0, y0, x1, y1)), (x0, y0))
    return im


def autocrop(im, pad=12, threshold=246):
    mask = im.point(lambda p: 255 if p < threshold else 0)
    bbox = mask.getbbox()
    if not bbox:
        return im
    x0, y0, x1, y1 = bbox
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(im.width, x1 + pad)
    y1 = min(im.height, y1 + pad)
    if (x1 - x0) < 24 or (y1 - y0) < 16:
        return im
    return im.crop((x0, y0, x1, y1))


def options_from_image(q, usable, note):
    opts = q.get("options") or {}
    vals = [str(opts.get(k, "") or "").strip() for k in ANSWER_KEYS]
    empty = any(not v for v in vals)
    dup = len(set(vals)) < 4
    long_opt = any(len(v) > 140 for v in vals)
    note_opts = (not usable) and bool(note) and ("選項" in note)
    return bool(empty or dup or long_opt or note_opts)


# ---------------------------------------------------------------------------
# 主流程
# ---------------------------------------------------------------------------

class Extractor:
    def __init__(self, args):
        self.args = args
        self.out_dir: pathlib.Path = args.out_dir
        self.files = {}
        self.questions = {}
        self.stats = Counter()
        self.warnings = []
        self.bytes_by_kind = Counter()

    def save_webp(self, page, rect, key, kind, mask=None):
        scale = self.args.scale
        pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), clip=rect, colorspace=pymupdf.csGRAY)
        im = Image.frombytes("L", (pix.width, pix.height), pix.samples)
        if mask:
            im = apply_mask(im, rect, scale, mask)
        im = autocrop(im)
        fn = f"{key}.webp"
        fp = self.out_dir / fn
        im.save(fp, "WEBP", quality=self.args.quality, method=6)
        size = fp.stat().st_size
        self.files[key] = {"w": im.width, "h": im.height, "file": f"exams/{fn}"}
        self.bytes_by_kind[kind] += size
        self.stats[f"{kind}_count"] += 1
        return size

    def process_pdf_paper(self, year, subject):
        name = f"{year}-{subject}"
        raw = json.loads((RAW / f"{name}.json").read_text(encoding="utf-8"))
        cls = json.loads((CLASSIFIED / f"{name}.json").read_text(encoding="utf-8"))
        cc_by_no = {q["no"]: q for q in cls.get("questions", [])}
        pdf_path = self.args.pdf_dir / f"{name}.pdf"
        if not pdf_path.exists():
            raise FileNotFoundError(pdf_path)
        doc = pymupdf.open(pdf_path)
        wm = strip_watermarks(doc)
        if wm:
            self.stats["watermark_refs_removed"] += wm
        lines_cache = {pi: page_lines(doc[pi]) for pi in range(len(doc))}
        bottoms = {pi: page_bottom(lines_cache[pi]) for pi in range(len(doc))}

        raw_nos = [q["no"] for q in raw["questions"]]
        raw_set = set(raw_nos)
        # 全卷題幹／選項文字（正規化）供 figure_rect 辨識混入圖框的題目文字行
        body_corpus = "".join(
            _norm_body(str(part))
            for q in raw["questions"]
            for part in [q.get("stem") or "", q.get("groupText") or ""]
            + [str(v) for v in (q.get("options") or {}).values()]
        )
        anchors = anchors_for(doc, raw_nos)
        missing = [n for n in raw_nos if n not in anchors]
        if missing:
            raise RuntimeError(f"{name}: 找不到題號錨點 {missing}")

        by_page = defaultdict(list)
        for n, (pi, y, x) in anchors.items():
            if n in raw_set:
                by_page[pi].append((y, n))
        for pi in by_page:
            by_page[pi].sort()

        # ---- 題組選文：先算出所有選文區塊（供後續排除選文內的圖形） ----
        group_rects = {}       # (a,b) -> [(page_index, Rect), ...]
        group_keys = {}        # (a,b) -> [image key, ...]
        groups = sorted({tuple(q["group"]) for q in raw["questions"] if q.get("group")})
        for (a, b) in groups:
            found = self._find_marker(lines_cache, a, b, anchors[a])
            if not found:
                self.warnings.append(f"{name}: 找不到題組標記 ({a}-{b})")
                continue
            mpi, my = found
            api, ay, ax = anchors[a]
            if mpi == api and (ax > 150 or my >= ay - 15):
                # 左右分欄：選文在左欄、題目在右欄（例如 108 英語 16-17 題）
                rects = [(api, max(TOP, my - 6), LEFT, max(260.0, ax - 6), bottoms[api])]
            elif mpi == api:
                rects = [(api, max(TOP, my - 4), LEFT, 561.0, max(TOP, ay - 6))]
            else:
                rects = [(mpi, max(TOP, my - 4), LEFT, 561.0, bottoms[mpi])]
                rects += [(p, TOP, LEFT, 561.0, bottoms[p]) for p in range(mpi + 1, api)]
                if ay - 6 > TOP + 12:
                    rects.append((api, TOP, LEFT, 561.0, ay - 6))
            rects = [r for r in rects if r[4] - r[1] >= 12]
            if not rects:
                continue
            group_rects[(a, b)] = [(p, pymupdf.Rect(x0, y0, x1, y1)) for p, y0, x0, x1, y1 in rects]

        # 選文需要附圖：含實際圖表，或題組內有文字不可靠（unusable）的題目
        for (a, b), rects in group_rects.items():
            self.stats["groups_total"] += 1
            need = any(not cc_by_no.get(qno, {}).get("usable", True) for qno in range(a, b + 1))
            if not need:
                for p, pr in rects:
                    imgs, inner = passage_inner_graphics(doc[p], pr)
                    if imgs > 0 or inner >= 3:
                        need = True
                        break
            if not need:
                continue
            self.stats["passage_image_groups"] += 1
            keys = []
            for p, pr in rects:
                key = f"{name}-g{a}-{b}-p{p + 1}"
                self.save_webp(doc[p], pr, key, "passage")
                keys.append(key)
            group_keys[(a, b)] = keys

        # ---- 將頁面上的圖形元素分配給各題（依圖形中心最近的題號錨點） ----
        passage_by_page = defaultdict(list)
        for rects in group_rects.values():
            for p, pr in rects:
                passage_by_page[p].append(pr)

        assigned = defaultdict(list)
        for pi in range(1, len(doc)):
            page = doc[pi]
            page_anchors = by_page.get(pi, [])
            if not page_anchors:
                continue
            kept = []
            for b in raw_graphic_boxes(page):
                cx, cy = (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2
                if cy < 38 or cy > bottoms[pi] + 4:
                    continue
                if any(
                    pr.contains(pymupdf.Point(cx, cy)) or (b & pr).get_area() > 0.6 * b.get_area()
                    for pr in passage_by_page.get(pi, [])
                ):
                    continue
                kept.append(b)
            # 先合併成圖形群組，再依「與各題文字區塊的垂直重疊」分配給題目
            blocks = []
            for idx, (ay, n) in enumerate(page_anchors):
                ny = page_anchors[idx + 1][0] if idx + 1 < len(page_anchors) else bottoms[pi]
                blocks.append((ay, ny, n))
            for cluster in cluster_boxes(kept):
                best_n, best_key = None, None
                for ay, ny, n in blocks:
                    overlap = max(0.0, min(cluster.y1, ny) - max(cluster.y0, ay))
                    cy = (cluster.y0 + cluster.y1) / 2
                    key = (overlap, -abs(cy - (ay + ny) / 2))
                    if best_key is None or key > best_key:
                        best_key, best_n = key, n
                assigned[best_n].append(cluster)

        # ---- 題目 ----
        for q in raw["questions"]:
            n = q["no"]
            pi, y, x = anchors[n]
            page = doc[pi]
            nxt = [py for py, _ in by_page[pi] if py > y + 2]
            next_y = nxt[0] if nxt else None

            c = cc_by_no.get(n, {})
            usable = bool(c.get("usable", True))
            note = c.get("note") or ""
            opts = q.get("options") or {}
            vals = [str(opts.get(k, "") or "").strip() for k in ANSWER_KEYS]
            empty = any(not v for v in vals)
            dup = len(set(vals)) < 4
            no_answer = not q.get("answer")
            ofi = options_from_image(q, usable, note)

            qboxes = [c for c in assigned.get(n, []) if is_sig_cluster(c)]
            u = graph_union(qboxes)
            has_g = u is not None
            fig_ref = bool(q.get("figRef"))
            # 題幹出現空白引號（「  」）代表行內符號未被擷取，附整題原卷圖
            blank_symbol = bool(re.search(r"「\s+」", q.get("stem") or ""))
            full = bool(empty or dup or no_answer or (not usable) or (fig_ref and not has_g) or ofi or blank_symbol)

            qid = f"{year}-{subject}-{n}"
            keys = []
            bottom_limit = bottoms[pi]
            if full:
                # 題目完整區塊：文字範圍 + 本題圖形；避開下一題的圖形
                top = max(TOP, y - 6)
                bottom = min(bottom_limit, next_y - 6 if next_y else bottom_limit)
                x0 = LEFT
                x1 = page.rect.width - LEFT
                if x > 150:
                    x0 = max(LEFT, x - 1)
                if qboxes:
                    top = min(top, u.y0 - 4)
                    bottom = max(bottom, min(bottom_limit, u.y1 + 4))
                    x0 = min(x0, u.x0 - 4)
                    x1 = max(x1, u.x1 + 4)
                for other_n, obs in assigned.items():
                    if other_n == n:
                        continue
                    opi, oy, _ = anchors[other_n]
                    if opi != pi or oy <= y + 2:
                        continue
                    ou = graph_union(obs)
                    if ou is None:
                        continue
                    if ou.x1 > x0 and ou.x0 < x1 and ou.y0 > y + 10:
                        bottom = min(bottom, ou.y0 - 4)
                top = max(TOP, top)
                bottom = min(bottom_limit, bottom)
                x0 = max(LEFT, x0)
                x1 = min(page.rect.width - LEFT, x1)
                if bottom - top < 10:
                    bottom = min(bottom_limit, top + 10)
                qrect = pymupdf.Rect(x0, top, x1, bottom)
                key = f"{qid}-full"
                mask = {
                    "top": max(TOP, y - 6) if top < y - 6 else None,
                    "bottom": min(bottom_limit, next_y - 6) if (next_y and bottom > next_y - 6) else None,
                    "boxes": qboxes,
                }
                self.save_webp(page, qrect, key, "question_full", mask=mask)
                keys.append(key)
                self.stats["full_reasons"] += 1
            elif has_g:
                # 併入主圖形旁被拆成獨立小群組的圖例／標籤（見 expand_figure_boxes）
                fig_boxes = expand_figure_boxes(qboxes, assigned.get(n, []), lines_cache[pi])
                erase: list[pymupdf.Rect] = []
                # 只採題幹／題組選文引用的圖說；選項常被解析器附帶相鄰圖說
                # （例如「…圖(二)表(一)」），不可當成引用依據。
                cap_refs = {_norm_caption(m.group(0)) for m in CAPTION_REF_RE.finditer(
                    " ".join([q.get("stem") or "", q.get("groupText") or ""])
                )}
                fr, keep = figure_rect(
                    page, fig_boxes, lines_cache[pi], bottom=bottom_limit,
                    erase_out=erase, refs=cap_refs, body_corpus=body_corpus, next_y=next_y,
                )
                if fr is None or fr.width < 20 or fr.height < 12:
                    fr = pymupdf.Rect(LEFT, max(TOP, y - 6), page.rect.width - LEFT, min(bottom_limit, next_y - 6 if next_y else bottom_limit))
                    keep = None
                key = f"{qid}-fig"
                self.save_webp(page, fr, key, "question_fig", mask={"keep": keep, "erase": erase} if keep else None)
                keys.append(key)
            else:
                self.stats["no_image"] += 1

            g = tuple(q.get("group") or [])
            pkeys = group_keys.get(g, []) if g else []
            self.questions[qid] = {
                "images": keys,
                "passageImages": pkeys,
                "optionsFromImage": ofi,
            }
        doc.close()

    def _find_marker(self, lines_cache, a, b, anchor_a):
        api, ay, _ = anchor_a
        pats = [re.compile(p.format(a=a, b=b)) for p in MARKER_PATTERNS]
        best = None
        for pi in range(1, api + 1):
            for ln in lines_cache[pi]:
                if ln["y0"] < 40 or ln["y0"] > 765:
                    continue
                if not any(p.search(ln["txt"]) for p in pats):
                    continue
                if pi == api and ln["y0"] > ay + 30:
                    continue
                cand = (pi, ln["y0"])
                if best is None or cand > best:
                    best = cand
        return best

    def process_103(self):
        total = 0
        for subject in SUBJECTS:
            map_path = VISION / f"103-{subject}-pages.json"
            if not map_path.exists():
                self.warnings.append(f"103-{subject}: 缺少頁碼對照 {map_path.name}")
                continue
            vmap = json.loads(map_path.read_text(encoding="utf-8"))
            pages = vmap.get("pages", {})
            passages = {tuple(p["group"]): p["pages"] for p in vmap.get("passages", [])}
            raw = json.loads((RAW / f"103-{subject}.json").read_text(encoding="utf-8"))
            cls = json.loads((CLASSIFIED / f"103-{subject}.json").read_text(encoding="utf-8"))
            cc_by_no = {q["no"]: q for q in cls.get("questions", [])}

            referenced = set()
            # 先複製所有被題目或選文引用的頁面
            src_by_page = {}

            def add_page(p):
                if p in src_by_page:
                    return src_by_page[p]["key"]
                src = self.args.clean103_dir / f"103-{subject}-p{p:02d}.png"
                if not src.exists():
                    raise FileNotFoundError(src)
                key = f"103-{subject}-p{p:02d}"
                dst = self.out_dir / src.name
                shutil.copyfile(src, dst)
                with Image.open(src) as im:
                    w, h = im.size
                self.files[key] = {"w": w, "h": h, "file": f"exams/{src.name}"}
                self.bytes_by_kind["103_page"] += dst.stat().st_size
                self.stats["103_pages"] += 1
                src_by_page[p] = {"key": key}
                return key

            for q in raw["questions"]:
                n = q["no"]
                if str(n) not in pages:
                    self.warnings.append(f"103-{subject}: 第 {n} 題缺少頁碼")
                    continue
                p = int(pages[str(n)])
                referenced.add(p)
                qkey = add_page(p)
                g = tuple(q.get("group") or [])
                pkeys = []
                if g:
                    for pp in passages.get(g, []):
                        referenced.add(int(pp))
                        pkeys.append(add_page(int(pp)))
                c = cc_by_no.get(n, {})
                usable = bool(c.get("usable", True))
                note = c.get("note") or ""
                self.questions[f"103-{subject}-{n}"] = {
                    "images": [qkey],
                    "passageImages": [k for k in pkeys if k != qkey],
                    "optionsFromImage": options_from_image(q, usable, note),
                }
                total += 1
        self.stats["103_questions"] = total

    def run(self):
        if self.out_dir.exists():
            shutil.rmtree(self.out_dir)
        self.out_dir.mkdir(parents=True, exist_ok=True)
        for year in YEARS:
            for subject in SUBJECTS:
                self.process_pdf_paper(year, subject)
        self.process_103()
        manifest = {
            "scale": self.args.scale,
            "quality": self.args.quality,
            "files": dict(sorted(self.files.items())),
            "questions": dict(sorted(self.questions.items())),
        }
        self.args.manifest.parent.mkdir(parents=True, exist_ok=True)
        self.args.manifest.write_text(json.dumps(manifest, ensure_ascii=False, indent=0), encoding="utf-8")
        total_bytes = sum(
            (self.out_dir / pathlib.Path(v["file"]).name).stat().st_size for v in self.files.values()
        )
        print(f"images: {len(self.files)} files, {total_bytes / 1048576:.1f} MB -> {self.out_dir}")
        print("by kind (MB):", {k[:-6]: round(v / 1048576, 1) for k, v in self.bytes_by_kind.items()})
        print("stats:", dict(self.stats))
        print(f"questions: {len(self.questions)} -> {self.args.manifest}")
        for w in self.warnings:
            print("WARN:", w)
        return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--pdf-dir", type=pathlib.Path, default=DEFAULT_PDF_DIR)
    ap.add_argument("--clean103-dir", type=pathlib.Path, default=DEFAULT_PDF_DIR / "103-pages" / "clean")
    ap.add_argument("--out-dir", type=pathlib.Path, default=DEFAULT_OUT)
    ap.add_argument("--manifest", type=pathlib.Path, default=DEFAULT_MANIFEST)
    ap.add_argument("--scale", type=float, default=1.5)
    ap.add_argument("--quality", type=int, default=68)
    args = ap.parse_args()
    return Extractor(args).run()


if __name__ == "__main__":
    sys.exit(main())
