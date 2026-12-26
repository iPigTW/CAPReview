# 會考題分類任務指示

你負責為「會考歷屆試題」功能，把一份試卷的每一題分類到課綱章節，並撰寫解析。

## 輸入

| 參數 | 路徑 |
| --- | --- |
| 題目檔 | `D:\Programming\OpenCode\CAPReview\cap_exams\raw\{YEAR}-{SUBJECT}.json` |
| 章節目錄 | `D:\Programming\OpenCode\CAPReview\cap_exams\chapters\<CHAPTER_FILES>`（可能多個） |

題目檔格式：

```
{year, subject, label, questions: [
  {no, stem, options: {A,B,C,D}, answer: "正確答案字母",
   group: [起始題號, 結束題號] 或 null, groupText: 共用選文或 null,
   missingOptions: [缺少的選項代號], figRef: bool}
]}
```

章節目錄格式：`{subject, name, chapters: [{id, vol, title}]}`

## 工作：對每一題產生

- `chapterId`：從章節目錄中選出「最符合該題主要考查概念」的唯一章節 id（不可自創 id）。
- `explain`：以繁體中文（臺灣用語）寫 2～4 句解析：
  - 必須說明正確答案為什麼正確（數學可寫關鍵算式，以純文字表示，如 x^2、√2、≤）。
  - 必要時點出最誘人的錯誤選項為何不對。
  - 不要提到「圖中」「如上表」等原卷才有的內容；有 groupText 選文時可引用。
  - 作答時可見的只有 stem、options、groupText 與 answer。
- `usable`：若題目缺少必要圖片或選文（missingOptions 非空、或選文其實是圖片而 groupText 為空），且無法在不看圖的情況下合理作答，設為 false；否則 true。
- `note`：usable 為 false 時用一句話說明缺什麼；否則可省略或 null。

## 輸出

寫入 `D:\Programming\OpenCode\CAPReview\cap_exams\classified\{YEAR}-{SUBJECT}.json`：

```
{year, subject, questions: [{no, chapterId, explain, usable, note}]}
```

- 題號必須與輸入完全相同、一題不少、順序相同。
- chapterId 必須存在於章節目錄。
- 檔案中不要有其他內容。

## 驗證

寫完後執行：

```
python D:\Programming\OpenCode\CAPReview\tools\validate_exam_batch.py D:\Programming\OpenCode\CAPReview\cap_exams\classified\{YEAR}-{SUBJECT}.json
```

看到 `OK` 才算完成；若有錯誤請修正後重跑。

## 限制

- 不要修改 `cap_exams/raw` 下的任何檔案。
- 不要捏造題目內容；不確定的解釋寧可保守但必須與 answer 一致。
- 完成後只回覆一行摘要，例如「115-chinese: 42 題完成，3 題不可用」。
