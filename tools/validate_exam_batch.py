#!/usr/bin/env python3
"""驗證分類後的會考題 JSON。

用法：
    python tools/validate_exam_batch.py cap_exams/classified/115-chinese.json
檢查：每題都在、chapterId 存在、解析非空、usable 與 note 一致。
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHAPTERS = json.loads((ROOT / "cap_exams" / "chapters.json").read_text(encoding="utf-8"))
ALL_IDS = {ch["id"] for subj in CHAPTERS.values() for ch in subj["chapters"]}


def validate(path: pathlib.Path) -> list:
    errors = []
    doc = json.loads(path.read_text(encoding="utf-8"))
    raw = json.loads((ROOT / "cap_exams" / "raw" / path.name).read_text(encoding="utf-8"))
    expected = {q["no"] for q in raw["questions"]}
    got = {q["no"]: q for q in doc.get("questions", [])}
    for no in sorted(expected - set(got)):
        errors.append(f"missing question {no}")
    for no, q in got.items():
        if no not in expected:
            errors.append(f"unexpected question {no}")
        cid = q.get("chapterId")
        if q.get("usable", True):
            if cid not in ALL_IDS:
                errors.append(f"Q{no}: bad chapterId {cid!r}")
            if not (q.get("explain") or "").strip():
                errors.append(f"Q{no}: empty explain")
        else:
            if not (q.get("note") or "").strip():
                errors.append(f"Q{no}: unusable but no note")
        if (q.get("explain") or "").strip() and len(q["explain"]) < 10:
            errors.append(f"Q{no}: explain too short")
    return errors


def main():
    failed = False
    for arg in sys.argv[1:]:
        p = pathlib.Path(arg)
        errs = validate(p)
        if errs:
            failed = True
            print(f"FAIL {p.name}: {len(errs)} error(s)")
            for e in errs[:20]:
                print("  -", e)
        else:
            print(f"OK {p.name}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
