# cap_exams：會考歷屆試題資料

115～103 年國中教育會考選擇題，逐題對照 108 課綱章節並附解析，供 Expo App 的「歷屆試題」分區與章節頁使用。

目前收錄：13 個年度、65 份試卷、**2923 題**（含 103 年 232 題），涵蓋 217 / 222 章；**1898 題附原卷圖片**（166 題僅有選文圖）、**437 題選項含圖片**（`optionsFromImage`），原本文字擷取不完整的 811 題 `usable:false` 全部有原卷圖。

## 資料來源

- 官方試題：<https://cap.rcpet.edu.tw/examination.html>（各年度 `exam/<year>/<year>exam.html`，試題本與參考答案為 Google Drive PDF）
- 英語聽力需搭配音檔，未收錄；數學非選擇題未收錄。
- 103 年官方檔案為掃描檔，改以去浮水印的整頁影像呈現，搭配視覺轉錄的題幹、選項與解析。

## 流程

```
官方 PDF ──fetch_cap_exams.py──▶ <temp>/cap_exams/{year}-{subject}.pdf
         ──extract_cap_text.py──▶ {year}-{subject}.txt（還原英語填空底線 ______ 與數學根號 √、保留上標，去除頁碼頁尾）
         ──build_cap_exams.py───▶ cap_exams/raw/{year}-{subject}.json（題幹、選項、答案、題組選文）
         ──分類（章節＋解析）────▶ cap_exams/classified/{year}-{subject}.json
官方 PDF ──extract_exam_images.py──▶ cap_exams/source/exams/*.webp|*.png ＋ cap_exams/images.json
source ＋ images.json ──pack_exam_atlases.py──▶ mobile/assets/exams-atlas/atlas-*.webp（1688 張逐題圖）＋ mobile/assets/exams/103-*.png（60 張頁面）＋ cap_exams/atlases.json
raw + classified + images.json + atlases.json ──compile_exam_data.py──▶ mobile/src/data/exams.json ＋ mobile/src/lib/examImageMap.ts
```

文字還原（`tools/extract_cap_text.py` + `tools/compile_exam_data.py`，官方 PDF 的文字層不含這兩類符號）：

- 英語填空題的底線：104～108、110～115 年 PDF 以空白（U+2006／U+2002／U+3000／空格）加上向量橫線表示空格（109 年原文字層已有 `_____`），依底線位置與其下方空白還原為 `______`，共 **186 題**（104:12、105:14、106:15、107:15、108:15、110:14、111:19、112:23、113:21、114:19、115:19）。只在英語試題本啟用，避免中文／社會／自然科排版用底線被誤判。
- 數學題的根號：官方 PDF 以填色 8 段折線的根號字形＋上方細橫線表示根號，`extract_cap_text.py` 偵測圖形並依橫線覆蓋的字元還原 `√`（被開方數非單一數字或變數時加括號，例如 `√504`、`a√b`、`√((−5)<sup>6</sup>)`），104～115 年共 **100 個根號**（分布於 25 題的題幹／選項，每份數學卷至少 1 題；103 年為視覺轉錄原本已有 √）。
- 上／下標與次方：raw 文字中的 `<sup>…</sup>`／`<sub>…</sub>` 與解析原本的 `^` 次方寫法，在 `compile_exam_data.py` 一律轉成可讀的上／下標文字（例如 `x<sup>2</sup>`→`x²`、`Fe<sup>3+</sup>`→`Fe³⁺`、`10<sup>-2</sup>`→`10⁻²`、`H<sub>2</sub>O`→`H₂O`、`4<sup>th</sup>`→`4th`；解析的 `2^3 × 3^2`→`2³ × 3²`、`10^-5`→`10⁻⁵`、`(1.025)^7`→`(1.025)⁷`、`7^(10+2−4)`→`7⁽¹⁰⁺²⁻⁴⁾`、`SO4^2-`→`SO4²⁻`、`2^a × 3^b`→`2ᵃ × 3ᵇ`、`4^k`→`4ᵏ`、`I^A`→`Iᴬ`；下標字母／中文用 `_`，如 `a_n`、`L_甲`）；`exams.json` 不再有 `<sup>`／`<sub>` 標籤或 `^` 符號。

圖集打包（`tools/pack_exam_atlases.py`，需 Pillow）：EAS Update 單次上限 1000 個資產，因此把 104～115 年的 1688 張逐題圖片以 2px 白邊排進 **120 張圖集**（寬 2048、高度裁到實際使用範圍、灰階 WebP quality 68，共 29.2 MB）；103 年 60 張掃描頁維持獨立 PNG（由 `pack_exam_atlases.py` 從 `cap_exams/source/exams/` 複製到 `mobile/assets/exams/`；抽取來源不放在 `mobile/assets/` 下，避免 1688 張原圖也被 Metro 打包進 APK／EAS Update）。`examImageMap.ts` 的圖集圖片帶 `crop: { x, y, aw, ah }`，App 以 `PaperImage` 裁切顯示，Android 縮圖以 `resizeMethod="resize"` 降低解碼記憶體。打包後 `require()` 的圖片資產共 **180 個**（120 圖集 + 60 頁面），加上圖示等約 208 個，遠低於 EAS Update 上限。

圖片抽取（`tools/extract_exam_images.py`，需 PyMuPDF 與 Pillow）：

- 104～115 年：在記憶體移除 104～106 年 Form XObject 粉紅浮水印後，以題號錨點定位；把整頁點陣圖與向量圖合併成群組，排除題組選文框內元素後，依垂直重疊與中心距離分配給題目。
- 產出：題目完整區塊 `-full`（文字＋本題圖形；用於不可用題、圖片選項題與缺選項題）、圖表 `-fig`、題組選文 `passageImages`（`{year}-{subject}-g{a}-{b}-p{n}`）；灰階 WebP（scale 1.5、quality 68）。
- 103 年：去浮水印整頁掃描 PNG（`103-{subject}-p{NN}`，1076×1521）；每題 `images` 指向所屬頁面，題組另加 `passageImages`。
- 圖片選項判定 `optionsFromImage`：選項為空、重複、超長（>140 字，常為下一題選文混入），或 `usable:false` 且 note 提到選項；此類題目一律產生 `-full` 圖以完整呈現選項。

驗證：

```
python tools/validate_exam_batch.py cap_exams/classified/115-chinese.json
cd mobile && bun test          # 含 src/lib/exams.test.ts（圖片 key、檔名規則、103 頁面、note 規則、英語底線／數學根號／無殘留標籤）
python tools/validate_expo.py  # 含原卷圖片顯示、Modal 縮放、圖片選項提示、英語底線、數學根號與上／下標
```

## 目錄

| 路徑 | 說明 |
| --- | --- |
| `raw/` | 機械解析出的題目（含正確答案字母、題組選文；文字保留 `<sup>`／`<sub>` 標記、`______` 填空與 `√` 根號，編譯成 App 資料時再轉成可讀文字） |
| `classified/` | 每題的 `chapterId`、`explain`、`usable`、`note` |
| `images.json` | 原卷圖片清單：`files[key] = { w, h, file }`、`questions[id] = { images, passageImages, optionsFromImage }` |
| `atlases.json` | 圖集清單：`atlases[name] = { w, h, file, count }`、`images[key] = { atlas, x, y }` |
| `chapters.json`、`chapters/` | 章節目錄（`subject-vol-index` 形式的 id） |
| `vision/` | 掃描年度的視覺轉錄輔助資料（103 年答案表、頁碼對照） |
| `source/exams/` | 抽取出的圖片來源（1748 檔、約 32.3 MB：188 選文、1051 全題、449 圖表、60 張 103 頁面；不直接打包） |
| `../mobile/assets/exams/` | 打包用的 103 年掃描頁（60 張 PNG，由 `pack_exam_atlases.py` 從 `source/exams/` 複製） |
| `../mobile/assets/exams-atlas/` | 圖集（120 檔、約 29.2 MB；1688 張逐題圖片實際打包的資產） |

## 規則

- 題號以官方題本為準；`id` 為 `{year}-{subject}-{no}`（例如 `115-chinese-1`）。
- 每題只歸到一個「主要考查概念」的章節。
- `usable: false` 表示原題含必要圖表或圖片選項，純文字版無法完整呈現；這些題目都附有原卷圖，App 以「附原卷圖」呈現並隱藏過時的缺圖 `note`。無圖且 `usable:false` 才顯示「需看原卷」。
- `exams.json` 每題欄位：`images: string[]`（原卷題目／圖表／103 頁面 key）、`passageImages: string[]`（原卷選文 key）、`optionsFromImage: boolean`；正解無效時 `answer: -1`。
- 解析以繁體中文（臺灣用語）撰寫，必須與官方答案一致。
- 重新產生文字（`extract_cap_text.py` → `build_cap_exams.py`）後，執行 `python tools/compile_exam_data.py` 重新輸出 `exams.json`；分類檔 `classified/` 以題號對應，不需重跑分類。
- 圖片 key 全部由 `examImageMap.ts` 以靜態 `require()` 打包（120 張圖集 + 60 張 103 頁面 = 180 個資產），App 完全離線可用，且符合 EAS Update 單次 1000 個資產的上限。
- 重新抽取圖片（`extract_exam_images.py`）後，需再執行 `python tools/pack_exam_atlases.py` 與 `python tools/compile_exam_data.py`。

## 最新修正（字型亂碼與圖表裁切）

- `tools/extract_cap_text.py` 的 `raw_lines()` 會略過 ToUnicode 對照損壞的圖表字型（`DF*-ET/ETen`、`MicrosoftJhengHei*-ET`、`Wingdings`／`Webdings` 等）並以 `_usable_char()` 去掉控制／私用區／emoji 字元，避免圖表文字被 `page_lines()` 併入題幹造成亂碼（如 105-social-51、110-social-36、110-social-1）。
- `tools/compile_exam_data.py` 的 `display_text()` 再清一次控制／私用區字元，並移除被同列併入題幹／選項尾端的 `圖(...)`／`表(...)` 圖說（整欄只有圖說的圖片選項例外保留）。
- `tools/extract_exam_images.py`：`figure_rect()` 依題幹引用的圖說與全卷 `body_corpus` 判斷，把落在 L 形圖形外框內但不屬於圖形的題幹／選項行塗白（`apply_mask` 的 `erase`），保留圖例、座標軸刻度與圖說；圖說若未被引用只接受緊貼 base 圖形框者，避免把相鄰題目的圖說拉進來；`QNUM_LINE_RE` 使用 `(?!\d)` 避免把小數刻度（如 `0.5`、`17.0`）誤判為題號。
- 僅有圖片選文的題組（空 `groupText`）仍保留 `groupRange`，在 `images.json` 正確輸出 `passageImages`（例如 108-chinese-43/44、112-chinese-25/26）。
- 最終統計：`images.json` 共 **1748** 張（1051 題全圖、449 圖表、188 選文圖、60 張 103 頁面，32.3 MB）；`atlases.json` 為 1688 張圖表裁切排入 120 張圖集（29.2 MB）＋60 張 103 PNG（3.1 MB），App 內 `require()` 共 180 個圖片資產（208 Android assets）。
