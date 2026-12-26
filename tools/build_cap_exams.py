#!/usr/bin/env python3
"""把會考試題文字解析成結構化 JSON。

輸入：<exams-dir>/{year}-{subject}.txt 與 {year}-answers.pdf（tools/fetch_cap_exams.py 下載）
輸出：
  cap_exams/raw/{year}-{subject}.json  每題 {no, stem, options, answer, groupText, ...}
  cap_exams/chapters.json             章節目錄（id、科目、冊、標題），供分類使用
"""
import argparse
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import cap_exams_lib as lib  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
YEARS = list(range(104, 116))  # 103 為掃描檔，需 OCR
VOL_KEYS = ["7-1", "7-2", "8-1", "8-2", "9-1", "9-2"]


def build_chapter_catalog() -> dict:
    data = json.loads((ROOT / "mobile" / "src" / "data" / "curriculum.json").read_text(encoding="utf-8"))
    out = {}
    for subj in data:
        chapters = []
        for vk in VOL_KEYS:
            for i, ch in enumerate(subj.get("volumes", {}).get(vk, [])):
                chapters.append({"id": f"{subj['id']}-{vk}-{i + 1}", "vol": vk, "title": ch["title"]})
        out[subj["id"]] = {"name": subj["name"], "chapters": chapters}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True, help="試題文字與答案 PDF 所在資料夾")
    ap.add_argument("--out", default=str(ROOT / "cap_exams"))
    args = ap.parse_args()
    src = pathlib.Path(args.dir)
    out = pathlib.Path(args.out)
    (out / "raw").mkdir(parents=True, exist_ok=True)

    (out / "chapters.json").write_text(
        json.dumps(build_chapter_catalog(), ensure_ascii=False, indent=1), encoding="utf-8"
    )

    summary = []
    for year in YEARS:
        ans_pdf = src / f"{year}-answers.pdf"
        answers = lib.parse_answers(ans_pdf) if ans_pdf.exists() else {}
        for subj in lib.SUBJECTS:
            f = src / f"{year}-{subj}.txt"
            if not f.exists():
                continue
            paper = lib.parse_paper(f.read_text(encoding="utf-8"), subj)
            ans = answers.get(subj, [])
            qs = []
            for q in paper["questions"]:
                letter = ans[q["no"] - 1] if q["no"] <= len(ans) else None
                opts = q["options"]
                missing = [k for k in "ABCD" if k not in opts or not opts[k]]
                qs.append({
                    "no": q["no"],
                    "stem": q["stem"],
                    "options": {k: opts.get(k, "") for k in "ABCD"},
                    "answer": letter,
                    "group": q.get("groupRange"),
                    "groupText": q.get("groupText"),
                    "missingOptions": missing,
                    "figRef": bool(__import__("re").search(r"(圖|表)\s*[（(][一二三四五六七八九十百\d]", q["stem"] + (q.get("groupText") or ""))),
                })
            doc = {"year": year, "subject": subj, "label": lib.SUBJECT_LABEL[subj], "questions": qs}
            (out / "raw" / f"{year}-{subj}.json").write_text(
                json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8"
            )
            missing_opts = sum(1 for q in qs if q["missingOptions"])
            no_ans = sum(1 for q in qs if not q["answer"])
            summary.append(f"{year}-{subj}: {len(qs)} questions, missing opts {missing_opts}, no answer {no_ans}")
        print("\n".join(summary[-5:]), flush=True)
    print("done", flush=True)


if __name__ == "__main__":
    main()
