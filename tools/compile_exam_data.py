#!/usr/bin/env python3
"""合併原始試題、分類結果與原卷圖片清單，輸出 App 使用的 exam 資料。

輸入：
  cap_exams/raw/{year}-{subject}.json        由 tools/build_cap_exams.py 產生
  cap_exams/classified/{year}-{subject}.json 由分類流程產生
  cap_exams/images.json                      由 tools/extract_exam_images.py 產生
  cap_exams/atlases.json                     由 tools/pack_exam_atlases.py 產生（圖片圖集與裁切位置）
輸出：
  mobile/src/data/exams.json
  mobile/src/lib/examImageMap.ts             require() 原卷圖片／圖集的靜態對照表
"""
import json
import pathlib
import re
import sys
import unicodedata
from collections import Counter

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "cap_exams" / "raw"
CLASSIFIED = ROOT / "cap_exams" / "classified"
IMAGES = ROOT / "cap_exams" / "images.json"
ATLASES = ROOT / "cap_exams" / "atlases.json"
OUT = ROOT / "mobile" / "src" / "data" / "exams.json"
OUT_IMAGE_MAP = ROOT / "mobile" / "src" / "lib" / "examImageMap.ts"
CLOUD_IMG_DIR = ROOT / "cloud" / "bank" / "img"

SUBJECT_ORDER = ["chinese", "english", "math", "social", "natural"]
EXAM_LABEL = {"chinese": "國文", "english": "英語", "math": "數學", "social": "社會", "natural": "自然"}
ANSWER_KEYS = "ABCD"

# 原始文字以 <sup>…</sup>／<sub>…</sub> 標記上、下標（例如 x<sup>2</sup>、a<sub>n</sub>）。
# App 端直接以純文字顯示，編譯時轉成可讀的 Unicode 上／下標（無法轉換者用 ^／_）：
#   x<sup>2</sup> → x²、Fe<sup>3+</sup> → Fe³⁺、10<sup>-2</sup> → 10⁻²、
#   H<sub>2</sub>O → H₂O、a<sub>n</sub> → a_n、L<sub>甲</sub> → L_甲、4<sup>th</sup> → 4th。
SUP_MAP = {
    "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
    "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
    "+": "⁺", "-": "⁻", "−": "⁻", "－": "⁻", "—": "⁻", "=": "⁼", "(": "⁽", ")": "⁾",
}
SUB_MAP = {
    "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
    "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
    "+": "₊", "-": "₋", "−": "₋", "－": "₋", "=": "₌", "(": "₍", ")": "₎",
}
# 字母次方（少數：2^a、4^k、I^A 等）也用 Unicode 上標字母；不在表內者維持 ^ 寫法。
SUP_LETTERS = {
    "a": "ᵃ", "b": "ᵇ", "k": "ᵏ", "n": "ⁿ", "x": "ˣ", "p": "ᵖ", "s": "ˢ",
    "A": "ᴬ", "B": "ᴮ",
}
SCRIPT_TAG_RE = re.compile(r"<(sup|sub)>(.*?)</\1>")


def caret_superscripts(s: str) -> str:
    """把文字中的 ^ 次方寫法（例如 2^3、10^−5、x^(6−3)、x^2R）轉成上標符號。

    只轉數字、正負號、等號、括號（10^23→10²³、10^−5→10⁻⁵、7^(10+2−4)→7⁽¹⁰⁺²⁻⁴⁾、
    SO4^2-→SO4²⁻、x^2R→x²R）；字母次方（如 2^a、I^A、4^k）維持 ^ 寫法，n → ⁿ。
    """
    out = []
    i = 0
    n = len(s)
    while i < n:
        ch = s[i]
        if ch != "^":
            out.append(ch)
            i += 1
            continue
        j = i + 1
        # ^( ... )：括號內全是可上標化的字元時整段轉換
        if j < n and s[j] == "(":
            close = s.find(")", j + 1)
            inner = s[j + 1:close] if close != -1 else ""
            if inner and all(c in SUP_MAP for c in inner):
                out.append("⁽" + "".join(SUP_MAP[c] for c in inner) + "⁾")
                i = close + 1
                continue
        # 數字（可帶前置正負號，如 10^−5）
        start = j
        if j < n and s[j] in "+-−":
            j += 1
        digits0 = j
        while j < n and s[j].isdigit():
            j += 1
        if j > digits0:
            exp = s[start:j]
            # 化學式電荷寫法 SO4^2-（後面接標點、括號或行尾）時，把尾端正負號一起上標
            if j < n and s[j] in "+-−" and (j + 1 >= n or not (s[j + 1].isalnum() or s[j + 1] in "({[")):
                exp += s[j]
                j += 1
            out.append("".join(SUP_MAP[c] for c in exp))
            i = j
            continue
        # 單一字母次方（2^a、4^k、I^A）→ 上標字母
        if j < n and s[j] in SUP_LETTERS and (j + 1 >= n or not s[j + 1].isalnum()):
            out.append(SUP_LETTERS[s[j]])
            i = j + 1
            continue
        # 其餘維持原樣
        out.append("^")
        i += 1
    return "".join(out)


def rich_text(s: str) -> str:
    def convert(m):
        kind, raw = m.group(1), m.group(2)
        content = raw.strip()
        if kind == "sup":
            if content.lower() in ("st", "nd", "rd", "th"):
                return content  # 英文序數後綴，不是上標
            if content in ("°", "º"):
                return "°"
            if content and all(ch in SUP_MAP for ch in content):
                return "".join(SUP_MAP[ch] for ch in content)
            if content in SUP_LETTERS:
                return SUP_LETTERS[content]
            if re.fullmatch(r"[A-Za-z]", content):
                return "^" + content
            return raw  # 辭彙注釋、中文標籤等：直接去掉標記，保留原文
        if content and all(ch in SUB_MAP for ch in content):
            return "".join(SUB_MAP[ch] for ch in content)
        if content:
            return "_" + content
        return ""

    out = SCRIPT_TAG_RE.sub(convert, s)
    out = out.replace("<sup>", "").replace("</sup>", "").replace("<sub>", "").replace("</sub>", "")
    return caret_superscripts(out)


_CAPTION = r"(?:圖|表)\s*[（(]\s*[一二三四五六七八九十百零\d]+\s*[)）]"
CAPTION_TAIL_RE = re.compile(r"(?:\s*" + _CAPTION + r")+\s*$")
# 試卷頁尾（可能帶頁碼，例如「14 試題結束」）被併入欄位尾端
EXAM_END_RE = re.compile(r"\s*(?:\d{1,3}\s+)?試題結束\s*$")
# 選項文字後方誤接的圖表說明（需有空白間隔，避免切到「如圖(一)所示」這類合法選項）
OPTION_CAPTION_TAIL_RE = re.compile(r"[\s\u2006\u00a0]+" + _CAPTION)
# 沒有空白間隔、緊貼在選項後的圖表說明，例如「…洋流動能大圖(十四)海洋能：…」
# 或「300圖( 二)算式…」；只認得後面接著「詞語：說明」或「算式」的情況，
# 避免誤切合法選項（如「…如圖(一)所示」「圖(五)、圖(六) 皆是」）。
OPTION_CAPTION_NOTE_RE = re.compile(r"(?<=[^\s])" + _CAPTION + r"\s*[^。：:\n]{1,14}[：:]")
OPTION_CAPTION_WORK_RE = re.compile(r"(?<=[^\s])" + _CAPTION + r"\s*算式")
# 選項文字後方誤接的下一大題／題組閱讀提示（例如「…柔珠請閱讀下列敘述後，回答…」）、
# 英文第二部分題組標題，或「以下…改寫自…請閱讀並回答…」的題組前言。
OPTION_SECTION_TAIL_RE = re.compile(
    r"(?:請?閱讀(?:下列|以下|並)(?:選文|敘述|短文|文章|詩作|資料|小說|海報)?"
    r"|以下[^。：:\n]{0,16}?(?:改寫自|選自|節錄自|摘自)"
    r"|第[一二三四五六七八九十]+部分\s*[:：]\s*題組"
    r"|[一二三四五六七八九十]、題組)"
)


def display_text(s: str, strip_caption: bool = True) -> str:
    """App 顯示用文字清理：去掉字型對照損壞產生的控制字元／私用區圖示／表情符號，

    並移除被同一視覺列併入選項或題幹結尾的圖表說明（例如選項 D 被接上「圖(十六)」、
    題幹結尾被接上「表( 一)」）。若某欄位整段都只有圖表說明（少數圖片選項的 caption
    被抽到），則保留原樣以免變成空白。
    """
    out = []
    for ch in s:
        if ch in "\n\t":
            out.append(ch)
            continue
        cp = ord(ch)
        if cp < 0x20 or 0x7F <= cp <= 0x9F or cp >= 0x1F000:
            continue
        if unicodedata.category(ch) in ("Cc", "Cf", "Co", "Cs", "Cn"):
            continue
        out.append(ch)
    txt = "".join(out)
    txt = EXAM_END_RE.sub("", txt)
    if strip_caption:
        m = CAPTION_TAIL_RE.search(txt)
        if m and txt[: m.start()].strip():
            txt = txt[: m.start()].rstrip()
    return txt


# 少數原卷 PDF 欄位抽取時把圖形標號（A/B/C/D、P/E/Q…）、表格數字或下一題算式黏在
# 選項後；無法以通用規則安全切割者，在這裡列入人工核對（原卷答案與解析）後的乾淨選項。
OPTION_OVERRIDES = {
    "110-math-4": {2: "14", 3: "16"},
    "110-math-25": {2: "甲正確，乙錯誤"},
    "105-math-22": {0: "兩人皆正確", 1: "兩人皆錯誤", 2: "甲正確，乙錯誤"},
    "105-math-25": {1: "直線 EN", 3: "直線 DN"},
    "105-math-1": {3: "2x − 3y = −6"},
    "109-natural-15": {3: "X 杯無沉澱，Y 杯有沉澱"},
    "110-social-40": {0: "甲：美國，乙：德國", 1: "甲：德國，乙：俄國"},
    "106-social-49": {2: "北美自由貿易區"},
    "104-social-12": {0: "股票", 1: "債券", 2: "基金", 3: "存款"},
    "110-social-48": {
        0: "依法公布法律、命令",
        2: "質詢地方政府的行政官員",
        3: "提出總統、副總統彈劾案",
    },
    "114-social-15": {
        0: "覺察媒體的報導內容與事實不符",
        2: "留意媒體業者是否持有特定的立場",
    },
    "107-social-53": {
        0: "黑人奴隸獲得解放，投入工業生產",
        1: "政府施行福利政策，保障勞工生活",
        2: "國家投入大戰，青年至海外作戰",
    },
}


def display_option_text(s: str) -> str:
    """選項專用清理：除了 display_text 的尾端圖表說明外，再切掉被版面抽取併入的
    圖表註解（例如「《臺灣總督府公文類纂》 圖(八)志：…」）與下一大題的閱讀提示
    （例如「…柔珠請閱讀下列敘述後，回答 48～49 題…」）。只有在被切掉的片段前面
    還有非空白選項內容時才截斷，整段都是圖表說明／閱讀提示時保留原樣。
    """
    raw = EXAM_END_RE.sub("", rich_text(str(s or "").strip()))
    cuts = []
    for pat in (
        OPTION_CAPTION_TAIL_RE,
        OPTION_CAPTION_NOTE_RE,
        OPTION_CAPTION_WORK_RE,
        OPTION_SECTION_TAIL_RE,
    ):
        m = pat.search(raw)
        if m and raw[: m.start()].strip():
            cuts.append(m.start())
    txt = raw[: min(cuts)].rstrip() if cuts else raw
    txt = display_text(txt)
    # 截斷後若尾端還黏著「圖(十五)」等圖表說明，再移除。
    while True:
        nxt = display_text(txt)
        if nxt == txt:
            break
        txt = nxt
    return txt


def main():
    manifest = json.loads(IMAGES.read_text(encoding="utf-8"))
    files = manifest["files"]
    image_questions = manifest["questions"]
    if not ATLASES.exists():
        raise SystemExit(f"缺少圖集清單 {ATLASES}，請先執行 python tools/pack_exam_atlases.py")
    atlas_manifest = json.loads(ATLASES.read_text(encoding="utf-8"))
    atlas_files = atlas_manifest["atlases"]
    atlas_images = atlas_manifest["images"]

    questions = []
    missing = []
    missing_images = []
    for raw_path in sorted(RAW.glob("*.json")):
        raw = json.loads(raw_path.read_text(encoding="utf-8"))
        cls_path = CLASSIFIED / raw_path.name
        if not cls_path.exists():
            missing.append(raw_path.name)
            continue
        cls = json.loads(cls_path.read_text(encoding="utf-8"))
        by_no = {q["no"]: q for q in cls.get("questions", [])}
        for q in raw["questions"]:
            c = by_no.get(q["no"])
            if not c or not c.get("chapterId"):
                continue
            qid = f"{raw['year']}-{raw['subject']}-{q['no']}"
            img = image_questions.get(qid) or {}
            images = list(img.get("images") or [])
            passage_images = list(img.get("passageImages") or [])
            for key in images + passage_images:
                if key not in files:
                    missing_images.append((qid, key))
            opts = q.get("options") or {}
            answer = q.get("answer")
            options = [display_option_text(str(opts.get(k, "") or "").strip()) for k in ANSWER_KEYS]
            for idx, fixed in OPTION_OVERRIDES.get(qid, {}).items():
                options[idx] = fixed
            questions.append({
                "id": qid,
                "year": raw["year"],
                "subject": raw["subject"],
                "subjectLabel": EXAM_LABEL[raw["subject"]],
                "no": q["no"],
                "chapterId": c["chapterId"],
                "stem": display_text(rich_text(q.get("stem") or "")),
                "groupText": display_text(rich_text(q.get("groupText") or "")),
                "options": options,
                "answer": ANSWER_KEYS.index(answer) if answer in ANSWER_KEYS else -1,
                "explain": display_text(rich_text(c.get("explain") or ""), strip_caption=False),
                "note": display_text(rich_text(c.get("note") or ""), strip_caption=False),
                "usable": bool(c.get("usable", True)),
                "images": images,
                "passageImages": passage_images,
                "optionsFromImage": bool(img.get("optionsFromImage", False)),
            })

    if missing_images:
        for qid, key in missing_images[:20]:
            print(f"missing image key: {qid} -> {key}", file=sys.stderr)
        raise SystemExit(f"{len(missing_images)} 個圖片 key 不在 images.json 的 files 中")

    questions.sort(key=lambda q: (-q["year"], SUBJECT_ORDER.index(q["subject"]), q["no"]))
    ids = [q["id"] for q in questions]
    assert len(ids) == len(set(ids)), "duplicate ids"
    OUT.write_text(json.dumps({"subjects": EXAM_LABEL, "questions": questions}, ensure_ascii=False), encoding="utf-8")

    # ---- 產生 examImageMap.ts ----
    # 題庫與原卷圖片已改放雲端（cloud/bank/img）：這裡只記錄相對檔名、像素尺寸與圖集裁切，
    # App 端以 `${BANK_BASE_URL}/img/${file}` 載入，不再 require 任何圖片資產。
    lines = [
        "// AUTO-GENERATED by tools/compile_exam_data.py - do not edit by hand.",
        "// Maps an exam image key to its cloud file, pixel size and atlas crop.",
        "// `file` is relative to the cloud bank `img/` directory (served from /bank/img/...).",
        "// `crop` is set when the image is a region of a packed atlas (x/y in atlas pixels, aw/ah atlas size).",
        "export type ExamImageCrop = { x: number; y: number; aw: number; ah: number };",
        "export type ExamImageAsset = { w: number; h: number; file: string; crop?: ExamImageCrop };",
        "",
        "export const EXAM_IMAGE_MAP: Record<string, ExamImageAsset> = {",
    ]
    used_assets = set()
    cropped = 0
    for key in sorted(files):
        meta = files[key]
        if key in atlas_images:
            loc = atlas_images[key]
            atlas_name = loc["atlas"]
            am = atlas_files[atlas_name]
            rel = am["file"]
            x, y = int(loc["x"]), int(loc["y"])
            aw, ah = int(am["w"]), int(am["h"])
            w, h = int(meta["w"]), int(meta["h"])
            if x < 0 or y < 0 or x + w > aw or y + h > ah:
                raise SystemExit(f"圖集裁切範圍超出：{key} ({x},{y},{w},{h}) in {aw}×{ah}")
            if not (CLOUD_IMG_DIR / rel).exists():
                raise SystemExit(f"雲端圖集檔不存在：cloud/bank/img/{rel}（{key}）")
            used_assets.add(atlas_name)
            cropped += 1
            lines.append(
                f"  {json.dumps(key, ensure_ascii=False)}: {{ w: {w}, h: {h}, "
                f"file: {json.dumps(rel, ensure_ascii=False)}, "
                f"crop: {{ x: {x}, y: {y}, aw: {aw}, ah: {ah} }} }},"
            )
        elif key.startswith("103-"):
            rel = meta["file"]
            if not (CLOUD_IMG_DIR / rel).exists():
                raise SystemExit(f"雲端圖片檔不存在：cloud/bank/img/{rel}（{key}）")
            used_assets.add(key)
            lines.append(
                f"  {json.dumps(key, ensure_ascii=False)}: {{ w: {int(meta['w'])}, h: {int(meta['h'])}, "
                f"file: {json.dumps(rel, ensure_ascii=False)} }},"
            )
        else:
            raise SystemExit(f"圖片 key 未打包進圖集（請重新執行 tools/pack_exam_atlases.py）：{key}")
    lines.append("};")
    lines.append("")
    OUT_IMAGE_MAP.write_text("\n".join(lines), encoding="utf-8")

    # ---- 統計 ----
    by_year = Counter(q["year"] for q in questions)
    with_images = sum(1 for q in questions if q["images"] or q["passageImages"])
    only_passage = sum(1 for q in questions if not q["images"] and q["passageImages"])
    opt_image = sum(1 for q in questions if q["optionsFromImage"])
    no_answer = sum(1 for q in questions if q["answer"] < 0)
    print(f"wrote {len(questions)} questions -> {OUT}")
    print(
        f"wrote {len(files)} image keys -> {OUT_IMAGE_MAP} "
        f"({cropped} atlas crops in {len(atlas_files)} atlases + {len(files) - cropped} standalone files = {len(used_assets)} cloud image files)"
    )
    print("by year:", dict(sorted(by_year.items(), reverse=True)))
    print(
        f"images: {with_images} 題有圖（其中 {only_passage} 題只有選文圖）、"
        f"optionsFromImage {opt_image} 題、無答案 {no_answer} 題"
    )
    if missing:
        print("not classified yet:", len(missing), "papers")
        print("  " + ", ".join(missing[:10]) + (" ..." if len(missing) > 10 else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
