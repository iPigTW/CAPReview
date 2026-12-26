#!/usr/bin/env python3
"""會考歷屆試題解析：答案表、題目切分、題組選文。

資料來源為 tools/fetch_cap_exams.py 下載的 PDF，文字由 tools/extract_cap_text.py 擷取。
"""
import json
import pathlib
import re
from collections import defaultdict

import pymupdf

SUBJECTS = ["chinese", "english", "math", "social", "natural"]
SUBJECT_LABEL = {
    "chinese": "國文",
    "english": "英語閱讀",
    "math": "數學",
    "social": "社會",
    "natural": "自然",
}
# 答案表欄位順序（左到右）
ANSWER_COLUMNS = ["chinese", "english", "english_listening", "math", "social", "natural"]

OPT_RE = re.compile(r"\(\s*([A-D])\s*\)")
# 題號後不可直接接數字（排除圖表刻度／數據行如「6.2」「5.1×10^4」被誤認為第 6、5 題）
QNUM_RE = re.compile(r"^\s*(\d{1,3})\s*[.．](?!\d)\s*(.*)$")
GROUP_MARK_ZH = re.compile(r"回答\s*第?\s*(\d{1,3})\s*(?:[～~\-－]|至)\s*(\d{1,3})\s*題")
GROUP_MARK_EN = re.compile(r"^\((\d{1,3})\s*[-–~]\s*(\d{1,3})\)\s*$")


def clean_line(s: str) -> str:
    s = s.replace("\u3000", " ")
    s = re.sub(r"[ \t]+", " ", s)
    return s.strip()


# ---------------------------------------------------------------- answers

def parse_answers(pdf: pathlib.Path) -> dict:
    """回傳 {subject: [答案字母...]}（依題號排序）。"""
    doc = pymupdf.open(pdf)
    letters = []  # (page, x, y, letter)
    header = []  # (page, x, y, label)
    for pno, page in enumerate(doc):
        for b in page.get_text("dict")["blocks"]:
            if b["type"] != 0:
                continue
            for line in b["lines"]:
                for s in line["spans"]:
                    t = s["text"].strip()
                    if not t:
                        continue
                    x, y = s["bbox"][0], s["bbox"][1]
                    if re.fullmatch(r"[A-D]", t):
                        letters.append((pno, x, y, t))
                    elif t in ("國文", "英語", "閱讀", "聽力", "數學", "社會", "自然"):
                        header.append((pno, x, y, t))
    if not letters:
        return {}

    # 以 x 座標分欄（同一頁同一欄位）
    cols = defaultdict(list)
    xs = sorted({round(l[1]) for l in letters})
    # 分群：差距 <= 12 視為同一欄
    groups = []
    for x in xs:
        if groups and x - groups[-1][-1] <= 12:
            groups[-1].append(x)
        else:
            groups.append([x])
    centers = [sum(g) / len(g) for g in groups]

    def col_of(x):
        return min(range(len(centers)), key=lambda i: abs(centers[i] - x))

    per_col = defaultdict(list)
    for pno, x, y, t in letters:
        per_col[col_of(x)].append((pno, y, t))

    # 欄位 -> 科目：用表頭 x 位置對應（表頭在字母欄左側約 15px）
    hdr_x = {}
    for pno, x, y, lab in header:
        if lab == "國文":
            hdr_x["chinese"] = x
        elif lab == "英語":
            hdr_x["english"] = x
        elif lab == "閱讀":
            hdr_x["english"] = x
        elif lab == "聽力":
            hdr_x["english_listening"] = x
        elif lab == "數學":
            hdr_x["math"] = x
        elif lab == "社會":
            hdr_x["social"] = x
        elif lab == "自然":
            hdr_x["natural"] = x

    col_subject = {}
    used = set()
    for subj in ANSWER_COLUMNS:
        if subj not in hdr_x:
            continue
        # 表頭文字起點在字母左側，取最近的未使用欄
        cand = sorted(range(len(centers)), key=lambda i: abs(centers[i] - hdr_x[subj]))
        for c in cand:
            if c not in used:
                col_subject[c] = subj
                used.add(c)
                break

    out = {}
    for c, items in per_col.items():
        subj = col_subject.get(c)
        if not subj:
            continue
        items.sort(key=lambda it: (it[0], it[1]))
        out[subj] = [t for _, _, t in items]
    return out


# ---------------------------------------------------------------- questions

SECTION_STOP = re.compile(
    r"^(第二部分：非選擇題|參考公式)"
)


def find_question_start(lines) -> int:
    """找出真正的第 1 題所在行：取「從 1 開始、連續編號最長」的區段中最晚的一個。"""
    nums = []  # (line_index, number)
    for i, line in enumerate(lines):
        m = QNUM_RE.match(line)
        if m:
            nums.append((i, int(m.group(1))))
    best = None  # (length, start_line_index)
    for idx, (i, n) in enumerate(nums):
        if n != 1:
            continue
        length = 1
        expect = 2
        for j, n2 in nums[idx + 1:]:
            if n2 == expect:
                length += 1
                expect += 1
            elif n2 > expect:
                break
        if best is None or length >= best[0]:
            best = (length, i)
    return best[1] if best else 0


def parse_paper(txt: str, subject: str) -> dict:
    lines = [clean_line(l) for l in txt.splitlines()]
    start = find_question_start(lines)
    lines = lines[start:]
    questions = []
    cur = None
    expected = 1
    starts = {}  # 題號 -> 起始行
    last_opt = {}  # 題號 -> 最後一個選項標記所在行

    def finish():
        nonlocal cur
        if cur is not None:
            questions.append(cur)
        cur = None

    def add_option(q, letter, rest):
        opts = q.setdefault("options", {})
        parts = OPT_RE.split(rest)
        opts.setdefault(letter, []).append(parts[0].strip())
        for i in range(1, len(parts) - 1, 2):
            opts.setdefault(parts[i], []).append(parts[i + 1].strip())

    for i, line in enumerate(lines):
        if not line:
            continue
        if SECTION_STOP.match(line):
            finish()
            break
        m = QNUM_RE.match(line)
        if m and int(m.group(1)) == expected:
            finish()
            cur = {"no": expected, "stem": [], "options": {}}
            starts[expected] = i
            expected += 1
            rest = m.group(2).strip()
            if rest:
                om = OPT_RE.match(rest)
                if om:
                    add_option(cur, om.group(1), rest[om.end():].strip())
                    last_opt[cur["no"]] = i
                else:
                    cur["stem"].append(rest)
            continue
        if cur is None:
            continue
        om = OPT_RE.match(line)
        if om:
            add_option(cur, om.group(1), line[om.end():].strip())
            last_opt[cur["no"]] = i
            continue
        opts = cur["options"]
        if opts:
            last = list(opts)[-1]
            opts[last].append(line)
        else:
            cur["stem"].append(line)
    finish()

    # 整理題幹與選項
    for q in questions:
        q["stem"] = join_text(q["stem"])
        q["options"] = {k: join_text(v) for k, v in q["options"].items()}

    # 題組選文：標記行之間、不屬於題目的文字
    markers = []
    for i, line in enumerate(lines):
        if re.match(r"^[一二三四五]、", line) or "部分" in line[:6]:
            continue
        mm = GROUP_MARK_EN.match(line)
        if mm:
            markers.append((i, int(mm.group(1)), int(mm.group(2))))
            continue
        if ("回答" in line or "閱讀" in line) and GROUP_MARK_ZH.search(line):
            mm = GROUP_MARK_ZH.search(line)
            markers.append((i, int(mm.group(1)), int(mm.group(2))))
    for k, (mi, a, b) in enumerate(markers):
        seg_end = markers[k + 1][0] if k + 1 < len(markers) else len(lines)
        covered = set()
        for n in range(a, b + 1):
            if n in starts:
                s = starts[n]
                e = last_opt.get(n, s)
                covered.update(range(s, e + 1))
        passage = [lines[j] for j in range(mi + 1, seg_end) if j not in covered and lines[j]]
        # 題組選文可能是純圖片（字型對照損壞／無文字層），此時 passage 為空仍要
        # 保留題組範圍，讓 images.json 產生 passageImages 呈現原卷選文。
        for q in questions:
            if a <= q["no"] <= b:
                q["groupText"] = "\n".join(passage)
                q["groupRange"] = [a, b]
    return {"subject": subject, "questions": questions}


def join_text(parts) -> str:
    out = ""
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if out and (out[-1].isascii() and p[0].isascii()):
            out += " " + p
        else:
            out += p
    return out


def main():
    ap = __import__("argparse").ArgumentParser()
    ap.add_argument("--dir", required=True)
    ap.add_argument("--year", type=int, required=True)
    args = ap.parse_args()
    d = pathlib.Path(args.dir)
    ans_pdf = d / f"{args.year}-answers.pdf"
    if ans_pdf.exists():
        ans = parse_answers(ans_pdf)
        print(json.dumps({k: len(v) for k, v in ans.items()}, ensure_ascii=False))
    for subj in SUBJECTS:
        f = d / f"{args.year}-{subj}.txt"
        if not f.exists():
            continue
        paper = parse_paper(f.read_text(encoding="utf-8"), subj)
        qs = paper["questions"]
        incomplete = [q["no"] for q in qs if len(q["options"]) != 4]
        print(f"{subj}: {len(qs)} questions, incomplete options: {incomplete[:20]}")


if __name__ == "__main__":
    main()
