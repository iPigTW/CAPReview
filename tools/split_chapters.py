#!/usr/bin/env python3
"""把章節目錄拆成各科檔案，供分類任務使用。"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "cap_exams" / "chapters"
OUT.mkdir(parents=True, exist_ok=True)

catalog = json.loads((ROOT / "cap_exams" / "chapters.json").read_text(encoding="utf-8"))
for sid, subj in catalog.items():
    compact = {"subject": sid, "name": subj["name"], "chapters": subj["chapters"]}
    (OUT / f"{sid}.json").write_text(json.dumps(compact, ensure_ascii=False, indent=0), encoding="utf-8")
    print(sid, len(subj["chapters"]))
