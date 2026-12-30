# CAPReview｜108 課綱國中複習

以臺灣 **108 課綱國中階段（七上～九下）** 為範圍的離線複習 App。
收錄 9 科、222 章、888 題章節題庫（含 1,185 則深入解析、327 張觀念對照表與 27 張地理圖解），以及 13 年（115～103）65 份會考、2923 題歷屆試題；可依科目、冊別或章節挑選範圍，讀重點、做章節測驗（可加入本章歷屆試題）、刷歷屆試題測驗、複習錯題，所有學習資料只存在自己的裝置裡。

本專案為單一 **Expo 原生版（`mobile/`）**：Expo SDK 58 + Expo Router + React Native 0.88 + TypeScript，同一份程式碼可輸出 Android、iOS 與 Web（Web 版部署於 Cloudflare Pages）。舊版 WebView 包裝已完全移除。

| Expo 版首頁（原生） | 章節重點（原生） | 練習模式（原生） | 測驗結果（原生） |
| --- | --- | --- | --- |
| ![首頁](docs/screenshots-expo/native-01-home.png) | ![章節](docs/screenshots-expo/native-04-chapter.png) | ![練習](docs/screenshots-expo/native-06-quiz-feedback.png) | ![結果](docs/screenshots-expo/native-07-result.png) |

| 深色首頁（Web） | 深色我的學習（Web） | 深色章節（Web） | 深色作答（Web） |
| --- | --- | --- | --- |
| ![深色首頁](docs/screenshots-expo/dark-home.png) | ![深色我的](docs/screenshots-expo/dark-me.png) | ![深色章節](docs/screenshots-expo/dark-chapter.png) | ![深色答對特效](docs/screenshots-expo/dark-quiz-celebrate.png) |

更多畫面在 [`docs/screenshots-expo/`](docs/screenshots-expo)（`native-*.png` 為 Android 模擬器實際截圖，其餘為 Web 匯出）。

---

## 功能

**複習**

- 首頁：會考倒數（5 月第三個週六，考完自動換算隔年）、每日任務、六冊進度、繼續複習、科目總覽、累積統計。
- 依冊別複習：七上～九下各冊橫向統整所有科目（例如「七上」37 章），可從該冊直接抽 10 題跨科測驗。
- 科目頁：依冊別列出章節，顯示已複習章數、精熟度與每章狀態，可一鍵測驗本科。
- 章節頁：本章摘要、重點整理、**深入解析**（可選，補充更詳細的知識點說明）、**觀念對照表**（可選，橫向表格對比相關概念）、解題技巧、常見陷阱、關鍵字，可加入收藏、前往下一章或測驗本章（4 題）；「我的題庫」中同科目的有效自訂題目會自動加入章節測驗（卡片會顯示題數，按鈕變成「本章＋自訂（N 題）」），有歷屆會考紀錄的章節可勾選「加入這次章節測驗」，把 5／10／20 題或全部的本章歷屆試題加入章節測驗一起作答；章節頁的會考題列只顯示年份、題號、題幹與縮圖，不顯示解析，點進去題目頁才看答案與解析。
- **地理圖解（地形與氣候，1.5.1 細節升級）**：地理科 13 個章節共 27 張離線 SVG 圖解（`figures` 存在 `curriculum.json`，由 `GeoFigure.tsx` 以 `react-native-svg` 與主題色繪製）：等高線地形判讀、臺灣／中國三級階梯／東南亞／南亞／西亞北非／漠南非洲／歐洲／北美洲／中南美洲／澳大利亞地形剖面、全球氣壓帶風帶、臺灣與南亞季風、9 張氣候類型分布圖、3 張氣候圖（共 9 種氣候）以及氣候判別流程表。**細節地圖**：以 Natural Earth 公共領域向量資料離線產製並簡化成一張張 SVG 路徑（不新增 App 執行期依賴），地形圖含真實海岸線、島嶼、河川湖泊、山地／高原／平原／盆地／沙漠區塊與臺灣地形引線標註；氣候圖把氣候區裁切至真實國土輪廓並加上海岸線、邊界線與地名，涵蓋熱帶雨林、熱帶季風、熱帶莽原、熱帶／溫帶沙漠、地中海、溫帶海洋性、溫帶季風、溫帶大陸性、寒帶苔原、高地與溫帶草原等；臺灣與南亞季風改用真實陸地輪廓。地形剖面圖新增高度（m）刻度、虛線網格、依實際高度繪製的折線與編號圖例；氣候圖改為全寬雙縱軸（月均溫 °C／月降水量 mm）折線與柱狀圖、月刻度、年雨量與年溫差統計；圖例改為三欄式並依地圖實際地形動態顯示。章節頁在重點整理後顯示「圖解」區塊（含圖說與判讀提醒），深色模式同步套用；搜尋也會比對圖解標題、說明、地形區、氣候區與判別條件。
- **深入解析與觀念對照表（全 222 章）**：每章新增 4-6 則深入解析與 1-2 張觀念對照表，合計 1,185 則說明、327 張表格。例如八上歷史「清末變局與社會文化的變遷」包含條約體系、自強運動、戊戌變法、庚子後新政、改革到革命等 5 則深入解析，以及「清末三大改革對照表」（自強運動／戊戌變法／庚子後新政）與「清末重要條約對照表」（南京、天津北京、馬關、辛丑）。表格可左右滑動，深色模式同步套用；搜尋也會比對深入解析與對照表內容。
- 搜尋：搜尋章節、摘要、重點、圖解（地形／氣候）、深入解析、觀念對照表、關鍵字、技巧、陷阱與題目，支援多關鍵字（以空白分隔），命中文字以黃底標示。

**讀書計畫與桌面小工具**

- **自訂讀書計畫**（首頁「今日讀書計畫」卡片／「我的 → 自訂讀書計畫」，路由 `/plan`）：在月曆上選日期，為每個科目設定「要讀幾章（0–10 章，可只寫題）」與「要寫幾題（0–100 題，每次加減 5 題，另有 10／20／30／40 快速鈕）」，同一天每科一筆；可新增、編輯、刪除、一次清除全部，並列出接下來最多 6 天的安排。有安排的日子在月曆上顯示圓點，會考日以金色圈標示。
- **今日進度與一鍵練習**：首頁「今日讀書計畫」卡片與計畫頁以當日實際複習章數（`daily.read`）、作答題數（`daily.answered`）計算完成率、進度條與「今日達標」；計畫中的題目任務可按播放鈕直接開始該科練習模式（沿用錯題本、測驗紀錄與 `retrySpec` 流程）；只有章節的任務則連到該科複習頁。
- **Android 桌面小工具**（`tw.capreview.widget.StudyPlanWidgetProvider`，預設 4×2、可自由調整大小）：放在主畫面即可看到今天日期、**距會考天數**、今日各科要讀幾章／寫幾題，以及今日實際完成進度（例如「已讀 2/2 章・已寫 0/20 題」）；尚未排計畫時顯示引導文字。點一下小工具會以深層連結 `capreview:///plan` 直接開啟讀書計畫頁。小工具讀取 App 同步到 SharedPreferences 的輕量快照（含所有未來日期、會考日期與今日進度），不必開啟 App 也能在換日、跨時區或系統時間變更時自動換成當天的計畫；只要在 App 內新增／修改／刪除計畫或累積學習進度，小工具就會即時重繪。
- **雲端同步**：讀書計畫存於 `AppState.plan`，跟著 Google 帳號同步到 Firestore；合併採最後寫入者勝（`plan.updatedAt`，平手時跟隨文件時間）。清除全部計畫或「重設學習資料」都會同步清除。桌面小工具目前為 Android 原生功能，iOS 與網頁版可在 App 內查看今日計畫。

**好友與名片（需登入 Google）**

- **好友與好友代碼**（`/friends`，從「我的 → 好友與名片」進入）：需以 Google 帳號登入（Firebase ID token）才能使用；未登入時只顯示登入提示。首次登入自動建立個人名片與專屬 8 碼好友代碼（顯示為 `XXXX-XXXX`，由 UID 以 SHA-256 決定性產生、碰撞時換 salt）。輸入對方好友代碼送出邀請；對方可在邀請清單接受／拒絕，也可取消自己送出的邀請；若雙方互相邀請，第二次送出會直接成為好友。好友清單顯示對方名片（頭像、暱稱、狀態），可開啟名片詳情、提醒讀書或移除好友（二次確認）。好友上限 100 人、待確認邀請上限 30 則。
- **自訂名片**：可編輯暱稱（必填 ≤20 字）、狀態／座右銘（≤40 字）、頭像（12 種 emoji）與名片主題（墨綠／暖金／夕陽／晴空／紫櫻，各有淺色與深色漸層）；名片即時預覽，儲存後好友端讀取最新名片。名片只儲存與顯示暱稱、狀態、頭像、主題、好友代碼與時間戳，不儲存也不輸出 Email 或學習紀錄。**點一下名片上的好友代碼列（或編輯名片時的預覽）即可複製完整 `XXXX-XXXX` 代碼到剪貼簿**：列上提示由「點一下複製」變成「已複製！」並顯示 toast「已複製好友代碼 XXXX-XXXX」，2 秒後恢復；使用 `expo-clipboard`（Android／iOS／Web，Web 需瀏覽器允許剪貼簿權限）。
- **通知好友讀書（App 內清單，1.4.0 起）**：在好友卡片按「提醒」或好友名片按「提醒讀書」，可選快速訊息或自訂內容（1–60 字）送出；只有好友能互相提醒。對方在「讀書提醒」清單看到提醒（含發送者暱稱、頭像與主題快照、訊息與時間），未讀以金色底與圓點標示；可逐則「標記已讀」或「全部已讀」，未讀提醒數與待確認好友邀請數會加總顯示在「我的 → 好友與名片」的數字徽章（每次回到「我的」重新整理）。每人保留最新 30 則提醒。
- **背景通知（1.5.0，Android App）**：好友頁（未登入提示頁或已登入頁）的「背景通知」卡片可開啟／關閉背景通知；開啟時要求通知權限（Android 13+ `POST_NOTIFICATIONS`）、建立高優先級通知頻道 `friend-nudges`，並註冊 `expo-background-task` 週期工作（Android WorkManager；最短間隔 15 分鐘，實際時間由系統排程／Doze 決定）。開啟後即使 App 在背景或關閉，WorkManager 也會用已登入的 Firebase ID token 輪詢 `GET /api/friends`，對新的未讀提醒發出系統本地通知（標題「📚 暱稱 提醒你讀書」、內容為訊息；點通知開啟 `/friends`）；已通知 ID 記在 AsyncStorage（最多 80 筆、每次最多通知 3 則）避免重複。前景開啟好友頁或「我的」取得 overview 時也會立即通知新提醒；「傳送測試通知」可立即測試權限與頻道。**沒有遠端推播（EAS 專案未設定 FCM 憑證）**，所以不是即時推播；Web 不支援背景通知，仍只在頁面／徽章顯示未讀。
- **好友後端**：`functions/api/friends/[[path]].js` 使用既有 KV binding `SHARED_BANKS` 的 `friend:` 前綴（不影響 `bank:`）：`friend:card:<uid>`（名片）、`friend:code:<code>`（代碼 → uid）、`friend:edge:<uid>:<其他uid>`（好友關係，雙向）、`friend:reqout:<from>:<to>`／`friend:reqin:<to>:<from>`（待確認邀請，雙向）、`friend:nudge:<to>:<id>`（讀書提醒，id 為 13 碼時間戳＋8 碼隨機十六進位）。所有端點都要 `Authorization: Bearer <Firebase ID token>`，由 `functions/_lib/auth.js` 的 `verifyFirebaseToken()` 驗證，身分一律取自 token 的 `uid`；錯誤回 JSON `{error}`、`Cache-Control: no-store`、CORS `*`。端點：`GET /api/friends`（名片、好友、邀請、提醒、未讀數）、`PUT /api/friends/card`、`POST /api/friends/requests`（`{code}`，回 `{status:'pending'|'accepted', card}`）、`POST /api/friends/requests/accept`／`decline`（`{uid}`）、`DELETE /api/friends/:uid`、`POST /api/friends/nudges`（`{toUid, message}`）、`POST /api/friends/nudges/read`（`{id?}`，省略 id 表示全部已讀）。請求上限 8 KB；未設定 KV 回 503。

**雲端題庫、我的題庫、AI 出題與共享廣場**

- **題庫雲端化、縮小 APK**：章節題庫 `curriculum.json`（約 1.95 MB）、歷屆題庫 `exams.json`（約 3.66 MB）與 180 張原卷圖片（120 張圖集 WebP＋60 張 103 年掃描頁 PNG，約 32.3 MB）全部改放 Cloudflare Pages 的 `/bank`，不再打包進 App。`mobile/` 的 `assets/exams-atlas/`、`assets/exams/` 與 `src/data/*.json` 不再被 JS 靜態匯入；JS bundle 由 7.68 MB 降為約 4.31 MB，四 ABI 的 APK 由 133.76 MB 降為約 93 MB（少約 36 MB）。
- **首次下載與離線快取**：App 啟動時先讀取 `manifest.json`（版本＋content-hash 檔名），首次開啟下載兩份 JSON（約 5.6 MB）並以 `expo-file-system` 存入 `documentDirectory/capreview-bank/`；之後啟動直接讀取本機快取、完全離線可用，同時在背景檢查新版本（下載後於下次啟動生效）。原卷圖片改由 `https://capreview.pages.dev/bank/img/...` 按需載入（CDN 長快取＋系統圖片快取）；首次查看某張圖仍需網路。Web 版從同源 `/bank` 載入，`_headers` 設定 content-hash JSON 與圖片為 immutable、manifest 為 no-cache。
- **我的題庫（手動出題）**（`/mybank`，可從「測驗」設定頁或「我的 → 我的題庫與 AI 出題」進入）：選科目、填主題／章節範圍（選填）、題幹、四個選項、正解（A–D）與解析（選填）；可編輯、刪除（二次確認）、依科目篩選，按「開始練習」以練習模式作答並沿用錯題本、結果頁與「再測一次」（`retrySpec { kind:'custom', questionIds }`）。驗證要求題幹、四個非空選項與正確答案；題目存於 `AppState.customQuestions`（軟刪除保留 `deleted: true` 以便跨裝置同步收斂），登入後隨進度同步到 Firestore；錯題本與結果頁支援無章節連結的自訂題目。我的題庫列表預設只顯示科目／來源／主題標籤與題幹，不顯示選項、正確答案與解析；點一下題目卡片才會展開選項、答案與解析，再點一下可收合，編輯／刪除按鈕維持在卡片下方。 可為每題設定「題庫」分類名稱（手動出題與 AI 出題表單可輸入名稱或點選現有／線上分類，空白或「未分類」為未分類；`bank` 隨 `CustomQuestion` 一起同步到帳號，跨裝置仍保留相同分類）。**離線分類直接與線上共享題庫分類共用**：`/mybank` 會載入共享廣場的線上題庫名稱併入「題庫」篩選與出題快捷 chips（離線時使用 `capreview.bankCatalog.v1` 快取的上次線上分類；帳號自己的線上題庫會標示「我的 N 本」）；線上尚無本機題目的分類也可先選取，新增題目時自動帶入該分類。從共享廣場合併／匯入的題目也會放進同名離線題庫。列表提供「科目」與「題庫」兩排篩選 chips（可交集），上方顯示目前篩選範圍的題庫進度條：進度 = 最後一次答對題數 ÷ 總題數（0–100%，顯示已寫 A/T 題與正確率 C/A%）；全部答對時進度條 100%，正確率越高越滿。列表另有「選取題目放入題庫」選取模式：可逐題勾選或以「全選目前」批次選取（跨篩選保留已選，選取時隱藏編輯／刪除鈕），按「放入題庫…」開啟選取 sheet，可選現有題庫／線上分類、輸入新題庫名稱或選未分類，一次把所選題目移到目標離線題庫；完成後自動套用該題庫篩選並顯示 toast。
- **AI 出題（自備 API 金鑰）**：支援 OpenAI、DeepSeek、Gemini（OpenAI 相容端點）、OpenRouter、Groq 與任何自訂 OpenAI 相容 `/chat/completions` 端點（含 Ollama 等本機模型，允許 localhost http）；可設定模型、API Base URL、API 金鑰、逾時時間（可自行輸入 10–600 秒，預設 90 秒，存於本機 `capreview.ai.v1`）、科目、難度（基礎／中等／進階）、題數（可自行輸入 1–20 的整數，預設 3，另有 1／2／3／5 快速選項）與其他提示（選填，最多 300 字，會以「其他提示：…」附加到出題提示詞，可指定多用生活情境、加強計算步驟、避免時事題等；成功出題後清空）；範圍／主題改由所選科目的章節清單勾選（可多選，不選代表該科核心觀念）。提示詞要求 108 課綱臺灣國中會考風格、四選一單選、附解析、只輸出 JSON；回應解析支援 markdown code fence／前後贅字、`answer` 為 0–3 或 A–D，過濾格式錯誤的題目後加入我的題庫（標示 `AI・模型名稱`，主題帶入所選章節）。AI 的端點、模型與 API 金鑰只存本機 `capreview.ai.v1`（不同步、不經 CAPReview 伺服器）；Web 版若供應商不允許 CORS 會顯示錯誤提示，建議用 Android App。出題失敗時直接在表單顯示完整錯誤（HTTP 狀態、供應商 error message／type／code、原始回應內容（上限 2,000 字），或網路失敗時的原始例外訊息如 `TypeError: Network request failed`／`Failed to fetch`、巢狀 `cause` 與請求端點；Expo `fetch` 因自訂 timeout（預設 90 秒，可設定 10–600 秒）取消時會顯示「AI 服務回應逾時（N 秒），尚未收到端點回應。」與 `原始錯誤：fetch failed: Fetch request has been canceled`，不再誤判為一般連線失敗），長訊息或含換行時預設收合 3 行並提供「展開完整錯誤訊息／收合錯誤訊息」。AI 生成內容可能有誤，儲存前可再手動編輯。
- **AI 題目附圖（1.5.1 更新）**：AI 出題提示詞會教模型在需要時為每題加入 `figure` 結構化附圖（幾何圖、座標圖、數線、統計圖、實驗裝置、流程示意圖等），不需要時省略；「其他提示」另有「請 AI 為題目加上附圖」快速 chip 可填入畫圖要求。`figure` 使用受控 JSON 繪圖語言（`QuestionFigure`）：`line`／`arrow`／`polyline`／`rect`／`circle`／`text`，只允許 `ink`、`muted`、`grid`、`brand`、`accent`、`blue`、`green`、`red`、`orange`、`yellow`、`paper`、`none` 顏色，座標範圍、元素數（≤80）、點數（≤80）、文字長度（≤60 字）與圖面尺寸（160–420 × 100–360）皆由 `normalizeQuestionFigure()` 驗證與裁切；不解析原始 SVG／HTML，不會注入外部圖片或網址。圖形以 `react-native-svg`（`QuestionFigure.tsx`）在固定淺色紙張畫布繪製，深色模式同樣清晰；存入 `CustomQuestion.figure`（同步至 Firestore、編輯題目時保留、舊資料或格式錯誤時安全忽略），並在「我的題庫」題目卡（「附圖」標籤）、練習／模擬測驗作答頁、錯題本與測驗結果頁顯示；問 AI 時也會把附圖的 alt／圖說提供給 AI 參考。
- **AI 純文字輸出（不用 Markdown／LaTeX，1.5.1 更新）**：AI 問答、AI 出題（題幹、選項、解析、圖形文字）的提示詞明確要求純文字，禁止 Markdown（# 標題、**粗體**、`程式碼`、程式碼區塊、表格、> 引用、[文字](網址) 等）與 LaTeX（$...$、\(...\)、\[...\]、\frac、\sqrt、\angle 等命令），數學式請用一般文字與常見 Unicode 符號（x²、√、÷、≤、≥、≠、∠、△、π、°）。另以 `aiText.ts` 的 `toPlainAIText()` 在客戶端防禦性清理模型仍輸出的格式：移除 Markdown 標記／程式碼圍欄／表格分隔線，轉換常見 LaTeX 分數、根號、次方、角度、運算符號與希臘字母；AI 問答回覆於 `askAI()` 清理，AI 出題的題幹、選項、解析、主題於 `parseAIQuestions()` 清理；一般純文字與 ASCII 運算式（例如 `3 * 4 * 5`）不受影響。
- **AI 問答助教（複習／測驗中，1.5.1 更新）**：複習章節頁在「本章摘要」下方新增「問 AI 助教」卡片與 TopBar 星芒按鈕；測驗作答頁（章節測驗、模擬模式、我的題庫、歷屆會考題）在 TopBar 與解析區新增「問 AI」按鈕，作答中不必離開頁面。點擊開啟底部對話 sheet：附上目前章節（科目、冊別／章次、標題、摘要、關鍵字、重點整理、深入解析與觀念對照表）或目前題目（科目、章節、範圍、題組選文、題目、A–D 選項、目前已選選項；**只有練習模式已公布答案時**才附上正解與解析，模擬／未作答只標示「尚未公布答案與解析」，並提示原卷圖片可能造成文字不完整）。對話支援多輪上下文（保留最近 8 則訊息）、快速提問建議、清除對話、等待中指示、完整錯誤訊息（沿用 AI 出題的可展開錯誤格式與逾時／CORS 提示），以及「AI 設定」快捷鍵；沒有 API 金鑰時顯示設定引導。模型設定頁「我的 → AI 設定（模型與金鑰）」（`/ai-settings`）可選 OpenAI／DeepSeek／Gemini／OpenRouter／Groq／自訂端點、常用模型快速選項或自行輸入模型代號、API 金鑰顯示／隱藏、API Base URL 與逾時時間（10–600 秒），並與「AI 出題」共用本機 `capreview.ai.v1` 設定（驗證必填、只存在裝置、不同步）；AI 問答只在使用者送出時直接呼叫設定的端點與模型，沒有新增原生模組，舊 1.5.1 APK 可透過 EAS Update 使用（截圖 `docs/screenshots-expo/ai-settings.png`、`ai-ask-review.png`、`ai-ask-quiz.png`）。

- **共享題庫廣場（1.4.0 更新，需連網；上傳需登入）**（`/shared`，從「我的題庫 → 共享題庫廣場」進入）：
  - **上傳自己的題庫（需登入 Google；整本離線題庫上傳）**：「我的題庫 → 上傳我的題庫」未登入時只顯示登入提示，按「使用 Google 帳號登入」完成登入後才會出現上傳表單；上傳、更新、刪除都必須帶 Firebase ID token。表單直接以「選擇要上傳的離線題庫」chips 選一整本離線題庫（含「未分類」），不再逐一勾選題目；整本的有效題目一次上傳為一本線上題庫（至少 1 題、最多 100 題，超過會提示先分成多個題庫；請求上限約 300 KB）。**分類一致**：具名離線題庫的線上題庫名稱自動沿用同名分類（唯讀）；「未分類」題庫需填寫線上題庫名稱（必填 ≤60 字），上傳成功後會把該批未分類題目移到這個新分類，離線／線上一樣好找。另可填作者／暱稱（≤30 字）、說明（≤300 字）。同一帳號可再開表單選擇先前上傳的線上題庫，以所選整本離線題庫（同名分類）覆蓋更新；帳號的線上題庫清單與線上分類也會併入離線篩選（「我的 N 本」）。擁有權綁定 Google 帳號 UID：同一個帳號在任何裝置登入都能更新／刪除自己的分享；作者留空時預設使用 Google 顯示名稱。上傳 payload 不包含 `bank` 欄位。
  - **共享廣場**：瀏覽與匯入不需要登入；列表顯示名稱、作者、更新時間、說明、科目標籤與題數，可用關鍵字（名稱／作者／說明多關鍵字 AND）與科目篩選；「匯入題庫」下載完整題目、驗證格式、以內容比對略過重複題（科目＋題幹＋選項＋正解相同），新題目以 `source: 'shared'`、`sourceTitle` 記住來源，並以原題庫名稱填入 `bank`（同名離線分類）後加入我的題庫並跳到 `/mybank`，標籤顯示「共享・原題庫名稱」與「題庫・原題庫名稱」，可再編輯／練習／刪除。登入後列表會以 `mine: true` 標記自己的分享，顯示「我分享的」與「刪除分享」（二次確認；未登入時不顯示）。隱藏或刪除原分享不影響別人已匯入的題目。
  - **後端**：Cloudflare Pages Functions + KV `SHARED_BANKS`（namespace 由部署環境設定）。公開 API `functions/api/shared-banks/[[path]].js`：GET 列表（可選 Bearer token 標記 `mine`，只回傳未隱藏題庫）、GET 單筆（隱藏回 404）、POST 上傳（需 Bearer Firebase ID token）、PUT／DELETE（需登入且 `uid` 與原上傳者相同，否則 403）；`functions/_lib/auth.js` 以 Google Secure Token JWKS 驗證 RS256 簽章、`aud`／`iss`（`FIREBASE_PROJECT_ID`）／`exp`／`iat`／`sub`，並提供 `ADMIN_KEY` 常數時間比對。KV key `bank:<16碼id>`，value 存完整題庫、`ownerUid`／`ownerEmail`／`ownerName`、`status`（active／hidden）與 `moderatedAt`；metadata 只存摘要、ownerUid 與狀態（≤1024 bytes，說明截斷 90 字）。請求上限 300 KB、最多 100 題、四選項與 0–3 正解、各欄位長度與控制字元清理、固定 CORS（`*`）與 `Cache-Control: no-store`；錯誤回 JSON `{error}`。API 為 `https://capreview.pages.dev/api/shared-banks`（Web 同源 `/api/shared-banks`），可用 `EXPO_PUBLIC_API_BASE_URL` 覆寫。
- **管理後台（`/admin`）**：已登入的 Google 帳號由伺服器向 Cloudflare KV 查詢管理員名單後自動登入；管理 API 接受通過驗證的 Firebase ID token（`Authorization: Bearer <token>`）。Web 版另保留管理員金鑰備援（`X-Admin-Key` 對應 Cloudflare Pages secret `ADMIN_KEY`；只存在目前分頁 `sessionStorage`，登出即清除、不進學習資料）；原生 App 只使用 Google 管理員帳號。管理員名單存於 `SHARED_BANKS` KV（不寫死在程式碼）：`admin:emails` 可存 JSON 字串陣列（例如 `["admin@example.com"]`）或逗號／換行分隔清單，Email 比對不分大小寫且要求 Firebase `email_verified`；`admin:uids` 為可選的 UID 清單。後台顯示統計（總分享數／公開中／已隱藏／總題數／分享者數）、可搜尋題庫名稱／作者／帳號 email／UID、依狀態篩選、檢視完整題目與解析、隱藏（從共享廣場與公開 API 消失，回 404）／恢復公開、永久刪除（二次確認）。管理 API 為 `functions/api/admin/shared-banks/[[path]].js`：`GET` 列表與統計（含隱藏題庫與上傳者 email／UID）、`GET /:id` 完整內容、`PATCH /:id {status:'active'|'hidden'}`、`DELETE /:id`；`functions/api/admin/me.js` 的 `GET /api/admin/me` 回傳目前登入帳號是否為管理員（`{ admin: boolean }`）。`/admin` 會隱藏底部 tab bar；一般使用者不需此頁。

**測驗**

- 兩種模式：**練習模式**選答後立即顯示對錯與解析；**模擬模式**全部答完交卷後才看答案與分數。
- 範圍：章節測驗（4 題，可加上同科目的自訂題目與本章歷屆試題）、科目測驗（10 題）、冊別跨科測驗（10 題）、自訂範圍（冊別 × 科目 × 5/10/15/20 題）、錯題複習（最多 20 題）。
- **刷歷屆試題測驗**（獨立入口，位於「歷屆」分頁與「測驗」設定頁）：可選年度（115～103，可多選）× 科目（國文／英語／數學／社會／自然）× 題數（10／20／30／全部（原卷順序）），分練習／模擬模式；會考題保留原卷 A～D 順序，圖片選項以原卷圖片搭配 A～D 字母卡作答，文字選項顯示原文。題數選「全部」（或所選題數已涵蓋整個範圍）時，試題依原卷順序出題（年度新到舊→科目順序→原題號，不洗牌）；其他題數仍隨機抽題，再測一次也會維持相同規則。
- 章節題庫測驗（含自訂題目）每次開始時會**隨機打亂選項順序**（並重新標記 A～D），避免死背答案位置；練習模式顯示解析時會同步把解析內提到的選項字母（如「故選 A」「B 錯」「（C）」）改成打亂後的顯示字母，同時保留數學／幾何符號（`∠B`、`D = b² − 4ac`、`由 A 指向 C`）、單位（`2 A`、`60°C`）與化學式（`C₃H₈`）不被誤改；歷屆試題保留原卷 A～D 順序（圖片選項依原卷字母）。
- 測驗中可中斷，之後從測驗首頁繼續未完成的測驗。
- 結果頁：正確率、答對題數、作答時間、逐題錯題檢視（你的答案、正確答案、解析、章節連結；會考題另附原卷圖片與「看原卷題目與詳解」連結）、再測一次（`retrySpec` 會用相同範圍與模式重新抽題，章節＋歷屆也會重新抽本章會考題）。

**外觀與音效**

- **深色模式**：在「我的 → 外觀與音效」即時切換淺色／深色主題（暖米白紙張 ↔ 深墨綠夜色），所有畫面、卡片、文字、標籤與原卷圖片卡同步套用；偏好存於裝置本機（`capreview.ui.v1`），重設學習資料不會清除。
- **答題音效**：練習模式答對播放清脆的「叮」鐘聲（`correct.wav`）、答錯播放低沉「咚」聲（`wrong.wav`）；模擬模式選答播放短促輕點（`tap.wav`）。三個播放器在 App 啟動時（`UIProvider` → `initAnswerSounds()`）預先建立並快取，前幾題也能立即發聲；可在「我的 → 外觀與音效」開關，設定會保存；使用 `expo-audio` 播放內建 WAV，不依賴網路。
- **答對特效**：練習模式答對時，正確選項會彈跳並亮起綠色光暈、解析卡以彈簧縮放入場、周圍飛出 12 顆彩紙星點（`CorrectBurst`／`CorrectReveal`／`BounceView`），並顯示「+1」徽章；答錯不觸發特效。
- **我的吉祥物**（「我的 → 我的吉祥物」，`/mascot`，1.5.1 更新）：可上傳一張自己的吉祥物圖片（PNG／JPG／GIF／WebP 等，8 MB 內）；可一次上傳多個「點一下播放」的音效（MP3／WAV／M4A／OGG 等，最多 8 個、每個 15 MB 內）與多張「點一下顯示」的點擊圖片（最多 8 張、每張 8 MB 內）。點一下吉祥物會依序播放音效並顯示下一張點擊圖片（狀態顯示目前音效／圖片與點擊次數），音效清單可單獨播放或移除、圖片可移除。全部只存這台裝置（Web：IndexedDB 存檔案＋`capreview.mascot.v1` 存中繼資料；原生：複製到 document `capreview-mascot/`＋AsyncStorage 記住檔案 URI），不同步 Firestore、重設學習資料不會清除。選檔使用既有 `expo-file-system` 的 `File.pickFileAsync`（Web 用 DOM file input），不新增原生模組，已安裝的舊 1.5.1 APK 也能透過 EAS Update 正常開啟。**各頁面懸浮吉祥物**：上傳吉祥物圖片後會在所有頁面（設定頁 `/mascot` 除外）出現可拖曳的懸浮吉祥物，拖到喜歡的位置會記住座標（`capreview.mascot.overlay.v1`）；點一下會依序播放上傳音效並顯示點擊圖片；**去背圖片**（PNG alpha／WebP alpha／GIF 透明）會直接顯示輪廓（不加上圓形底卡／白邊，Web 加上輪廓陰影）；懸浮吉祥物不設關閉鈕，改在「我的吉祥物」設定中「在各頁面顯示懸浮吉祥物」開關關閉／重新開啟，並可重設懸浮位置。**縮放大小**：設定頁提供縮小／放大按鈕（每次 10%）、小 75%／中 100%／大 135%／特大 170% 預設與 60–180% 範圍，尺寸（`scale`）與位置一起存於 `capreview.mascot.overlay.v1`，懸浮吉祥物立即套用比例且可拖曳範圍同步依大小調整。

**錯題本、收藏與進度**

- 錯題本：以「最後一次作答為錯」的題目為準；答錯自動收錄，之後答對同一題即自動移除，也可手動移除或直接開始錯題複習。錯題本卡片預設不顯示選項、正確答案與解析，點一下題目才展開（再點可收合）。
- **測驗筆記（「我的 → 測驗筆記」，`/notes`）**：測驗作答頁右上角新增筆記圖示，可開啟 bottom sheet 邊作答邊記重點；同一回測驗再次打開會載入並更新同一則筆記（以 `sessionId` 綁定，不重複建立）。「我的 → 測驗筆記」顯示筆記數量 badge，可新增手動筆記（標題選填）、編輯、刪除（二次確認），並顯示「測驗筆記／手動筆記」與更新時間。筆記只存在本機 AsyncStorage `capreview.notes.v1`（Web 為 localStorage），不同步 Firestore，重設學習資料不會清除。
- 收藏章節：在章節頁或章節列表按書籤圖示加入／移除。
- 每日任務：複習 1 章、練習 5 題、完成 1 回測驗；完成任一行動即累積連續學習天數（並保留最佳紀錄）。
- 我的學習：累計答對率、測驗回數、精熟章節、最近 6 筆測驗紀錄、錯題本／收藏／搜尋／課綱說明入口，以及需二次確認的「重設學習資料」。

> 「精熟章節」= 該章 4 題都曾作答且最後一次都答對；「已複習」= 開啟過該章節頁。

## 畫面

| 複習（科目） | 測驗設定 | 模擬模式 | 錯題本 |
| --- | --- | --- | --- |
| ![科目](docs/screenshots-expo/02-subjects.png) | ![設定](docs/screenshots-expo/08-quiz-setup.png) | ![模擬](docs/screenshots-expo/09-mock-question.png) | ![錯題本](docs/screenshots-expo/10-wrongbook.png) |

| 搜尋 | 我的學習 | 課綱說明 | 重設確認 |
| --- | --- | --- | --- |
| ![搜尋](docs/screenshots-expo/11-search.png) | ![我的](docs/screenshots-expo/12-me.png) | ![課綱](docs/screenshots-expo/13-about.png) | ![重設](docs/screenshots-expo/14-reset.png) |

| 刷歷屆試題設定 | 章節加入歷屆 | 會考題練習 | 會考題結果 |
| --- | --- | --- | --- |
| ![歷屆刷題](docs/screenshots-expo/exams-quiz-setup.png) | ![章節加入歷屆](docs/screenshots-expo/chapter-exam-picker.png) | ![會考題練習](docs/screenshots-expo/exams-quiz-practice.png) | ![會考題結果](docs/screenshots-expo/exams-quiz-result.png) |

| 圖片選項會考題 | 錯題本（會考題） | 章節深入解析 | 觀念對照表 |
| --- | --- | --- | --- |
| ![圖片選項](docs/screenshots-expo/quiz-exam-picture-options.png) | ![錯題本會考題](docs/screenshots-expo/wrongbook-exam.png) | ![深入解析](docs/screenshots-expo/chapter-history-details.png) | ![對照表](docs/screenshots-expo/chapter-history-tables.png) |

| 九科章節深入解析 | 章節觀念對照表（跨科） |
| --- | --- |
| ![九科深入解析](docs/screenshots-expo/chapter-details-across-subjects.png) | ![跨科對照表](docs/screenshots-expo/chapter-details-across-subjects.png) |

| Android 深入解析（歷史） | Android 對照表（數學） |
| --- | --- |
| ![Android 歷史深入解析](docs/screenshots-expo/native-chapter-history-tables.png) | ![Android 數學深入解析](docs/screenshots-expo/native-chapter-math-details.png) |

| 讀書計畫（月曆） | 新增科目計畫 | 已排計畫與小工具預覽 | 首頁今日計畫卡片 | Android 桌面小工具 |
| --- | --- | --- | --- | --- |
| ![計畫空狀態](docs/screenshots-expo/plan-empty.png) | ![新增計畫](docs/screenshots-expo/plan-editor.png) | ![已排計畫](docs/screenshots-expo/plan-filled.png) | ![首頁計畫卡](docs/screenshots-expo/plan-home-card.png) | ![桌面小工具](docs/screenshots-expo/native-plan-widget.png) |

| Android 首頁（今日計畫卡） | Android 桌面小工具（實際桌面） |
| --- | --- |
| ![Android 今日計畫卡](docs/screenshots-expo/native-plan-home.png) | ![Android 桌面小工具](docs/screenshots-expo/native-plan-widget.png) |

| 我的題庫（空） | 自己出題 | AI 出題 | 我的題庫（3 題） |
| --- | --- | --- | --- |
| ![我的題庫空](docs/screenshots-expo/bank-empty.png) | ![自己出題](docs/screenshots-expo/bank-manual-editor.png) | ![AI 出題](docs/screenshots-expo/bank-ai-sheet.png) | ![我的題庫](docs/screenshots-expo/bank-filled.png) |

| 我的題庫練習 | 自訂題庫結果 | Android 雲端原卷圖片（1.4.0） |
| --- | --- | --- |
| ![自訂練習](docs/screenshots-expo/bank-practice.png) | ![自訂結果](docs/screenshots-expo/bank-result.png) | ![Android 雲端原卷](docs/screenshots-expo/native-cloud-exam.png) |

| 上傳題庫（未登入提示） | 共享題庫廣場 | 匯入共享題庫後 |
| --- | --- | --- |
| ![上傳分享](docs/screenshots-expo/shared-share-modal.png) | ![共享廣場](docs/screenshots-expo/shared-plaza.png) | ![匯入結果](docs/screenshots-expo/shared-imported.png) |

| 管理後台登入 | 管理後台列表 | 後台題目檢視 |
| --- | --- | --- |
| ![管理登入](docs/screenshots-expo/admin-login.png) | ![管理列表](docs/screenshots-expo/admin-dashboard.png) | ![後台詳情](docs/screenshots-expo/admin-detail.png) |

| 好友登入提示（Web） | 好友與名片（已登入） | 編輯名片 | 提醒好友讀書 |
| --- | --- | --- | --- |
| ![好友登入](docs/screenshots-expo/friends-login-gate.png) | ![好友與名片](docs/screenshots-expo/friends-dashboard.png) | ![編輯名片](docs/screenshots-expo/friends-edit-card.png) | ![提醒好友](docs/screenshots-expo/friends-nudge.png) |

| Android 背景通知（1.5.0 通知欄） | 點好友代碼複製（1.5.1 Web） |
| --- | --- |
| ![Android 背景通知](docs/screenshots-expo/native-background-notify.png) | ![複製好友代碼](docs/screenshots-expo/friends-code-copied.png) |

## 科目與章節範圍

章節順序以 108 課綱各領域學習內容為骨幹，再參考康軒、翰林、南一常見版本的單元架構統整，**不是單一出版社的目錄**。國語文依文類、語文常識與寫作能力統整，不逐課列出各版選文；英語文依溝通功能與文法進程統整。

| 領域 | 科目 | 章節數 | 七上 / 七下 / 八上 / 八下 / 九上 / 九下 |
| --- | --- | ---: | --- |
| 語文 | 國語文 | 30 | 5 / 5 / 5 / 5 / 5 / 5 |
| 語文 | 英語文 | 30 | 5 / 5 / 5 / 5 / 5 / 5 |
| 數學 | 數學 | 24 | 3 / 6 / 5 / 4 / 3 / 3 |
| 社會 | 歷史 | 34 | 6 / 6 / 6 / 6 / 6 / 4 |
| 社會 | 地理 | 33 | 6 / 6 / 6 / 6 / 6 / 3 |
| 社會 | 公民與社會 | 33 | 6 / 6 / 6 / 6 / 6 / 3 |
| 自然科學 | 生物 | 11 | 6 / 5 / 0 / 0 / 0 / 0 |
| 自然科學 | 理化 | 17 | 0 / 0 / 5 / 6 / 4 / 2 |
| 自然科學 | 地球科學 | 10 | 0 / 0 / 0 / 0 / 6 / 4 |
| **合計** | **9 科** | **222** | **37 / 39 / 38 / 38 / 41 / 29** |

每章包含：標題、副標題、摘要、2～5 個重點（含小標與說明）、解題技巧、常見陷阱、至少 2 個關鍵字，以及**恰好 4 題**四選一選擇題（含答案與解析）。全書共 888 題。

**未納入的內容**：本版聚焦國中教育會考主要考科，藝術、綜合活動、科技與健康與體育未收錄。本土語文（閩南語、客語、原住民族語等）、臺灣手語、新住民語文依各校開課語言別與師資而異，且非國中教育會考共同考科；彈性學習課程、校訂課程與部分實作評量也需依各校安排準備。App 內的「課綱說明」頁也對使用者說明了這一點。

## Expo 原生版（`mobile/`）

以 **Expo SDK 58 + Expo Router + React Native + TypeScript** 建置的原生 App：所有畫面、路由、狀態管理與測驗引擎都是 React Native 元件與 TypeScript 邏輯；章節題庫在 `mobile/src/data/curriculum.json`、會考題庫在 `mobile/src/data/exams.json`，沒有 WebView 包裝 外殼。同一份程式碼可跑 Android、iOS 與 Web。

### 技術棧與設定

- Expo `~58.1.5`、React Native `0.88.2`、React `19.3.0`、TypeScript `~6.0.3`、expo-router `~58.1.2`
- `@react-native-async-storage/async-storage`（進度儲存）、`react-native-svg`（自製圖示）、`@expo/vector-icons`、`expo-linear-gradient`、`expo-audio`（答題音效）、`expo-status-bar`、`react-native-safe-area-context`、`react-native-screens`；1.5.0 新增 `expo-notifications`、`expo-background-task`、`expo-task-manager`（好友讀書提醒的背景通知）、`expo-clipboard`（1.5.1 好友代碼點擊複製）（吉祥物圖片／多選音檔上傳使用 Web DOM file input 與原生既有的 `expo-file-system` `File.pickFileAsync`，不新增原生 picker 模組）
- Web 輸出：`react-dom`、`react-native-web ~0.21.4`，`npx expo export --platform web` 產生單頁靜態網站
- `app.json`：名稱「CAPReview 國中複習」、slug `capreview`、scheme `capreview`、Android package `tw.capreview.app`、版本 `1.5.1`／versionCode `8`、直式、`predictiveBackGestureEnabled: false`；plugins 為本地 `./plugins/withAndroidCmake`、`expo-router`、`expo-splash-screen`（深墨綠 `#133F3C` 底色 + 置中圖示）與 `expo-audio`；App 內建淺色／深色主題即時切換。頁尾版號讀取 `src/lib/core.ts` 的 `APP_VERSION`（目前 `1.5.1`，`core.test.ts` 會與 `app.json` 的 `expo.version` 交叉檢查，避免版本不同步）。
- **雲端題庫與快取（1.4.0）**：`cloud/bank/` 由 `tools/build_cloud_bank.py` 產生（`manifest.json`、`curriculum.<hash>.json`、`exams.<hash>.json` 與 `img/` 180 張圖片）；`tools/attach_cloud_bank.mjs` 在 web 匯出後把整個資料夾附加到 `dist-web/bank/`，由 Cloudflare Pages 一起部署。App 端 `src/services/cloudBank.ts` + `bankStore.ts`／`bankStore.native.ts` 負責 manifest 版本檢查、下載、快取與背景更新；`expo-file-system` 已列為直接依賴（新 API `Directory`／`File`／`Paths`）。可用 `EXPO_PUBLIC_BANK_BASE_URL` 覆寫端點（預設 Web 同源 `/bank`、原生 `https://capreview.pages.dev/bank`）。目前雲端題庫版本為 `ae1fa0f07756a781`（`curriculum.f8d7719e2f.json`，1,953,455 bytes，含 27 張地理圖解細節地圖路徑；`exams.b7d1cdabc6.json`，3,661,691 bytes，manifest 為 `no-cache`，App 於背景重新下載後下次啟動生效）。
- **測驗筆記**：`src/lib/notes.ts` 為測驗筆記純邏輯（正規化、以 `sessionId`／`id` upsert、刪除、上限 200 則），`src/services/quizNotes.ts` 封裝 `capreview.notes.v1` 本機儲存，`src/app/notes.tsx` 與 `src/app/quiz/run.tsx` 提供筆記管理與作答中筆記 sheet。
- **章節圖解**：`src/lib/core.ts` 的 `GeoFigure` 型別與 `normalizeFigures`／`geoFigureSearchText` 解析並驗證 `curriculum.json` 的圖解資料；`src/components/GeoFigure.tsx` 渲染地形剖面、等高線、氣壓風帶、季風、氣候分布圖、氣候圖（climograph）與氣候判別流程，`src/app/chapter/[id].tsx` 在章節頁顯示「圖解」區塊並納入搜尋。
- **自訂吉祥物（本機）：`src/lib/mascot.ts` 為純邏輯（圖片／音訊 MIME 與副檔名判斷、型別與大小驗證、中繼資料正規化與上限、新增／移除、依序循環 `nextMascotIndex`），`src/services/mascotPicker.ts`（Web DOM file input，主圖單選／點擊圖片與音檔多選）與 `mascotPicker.native.ts`（`expo-file-system` `File.pickFileAsync` 系統檔案選擇器，支援 `multipleFiles: true` 一次多選音檔）分平台封裝；`src/services/mascotStore.ts`（Web：IndexedDB `capreview-mascot-db` 存 Blob，重載時重建 blob URL，`capreview.mascot.v1` 儲存中繼資料）與 `mascotStore.native.ts`（複製檔案至 document `capreview-mascot/`、AsyncStorage 存 file URI）分平台持久化；`src/services/mascotAudio.ts` 依 asset id 快取 `expo-audio` player 播放上傳音效；`src/app/mascot.tsx` 提供吉祥物舞台、圖片／音效／點擊圖片上傳與清單管理、懸浮顯示開關與重設位置；`src/components/FloatingMascot.tsx` 掛在 `_layout.tsx` 根層，於各頁面顯示可拖曳懸浮吉祥物（以 RN responder 手勢實作拖曳與點擊、位置 0–1 比例保存於 `capreview.mascot.overlay.v1`，由 `src/services/mascotOverlayPrefs.ts` 讀寫），點擊播放音效並顯示限時點擊圖片；去背圖片依 `transparent` 標記直接顯示輪廓，關閉改由 `/mascot` 設定頁開關控制。圖片上傳時由 `detectImageMimeFromBytes`／`detectImageTransparency` 解析 PNG／WebP／GIF 標頭（PNG 色型或 tRNS、WebP alpha flag、GIF 透明旗標）存下 `transparent`，原生選檔也以 MIME magic bytes 補強 Android 文件選擇器的檔案型別判斷。
- **自訂題庫分類、共用線上分類與進度**：`src/lib/core.ts` 的 `cleanBankName`（正規化、上限 60 字、`未分類` 視為空分類）與 `moveCustomQuestionsToBankIn`（未分類整本上傳後批次移入線上分類）搭配 `src/lib/customBanks.ts` 純函式（`cleanBankName`、`bankFilterValue`／`matchesBankFilter`、`listCustomBanks` 可合併線上分類名稱、`onlineBankCatalog`／`normalizeOnlineBankCatalog`、`customBankProgress`）供 `/mybank` 的科目×題庫篩選、未分類、線上分類同步與進度條計算使用；`src/services/bankCatalog.ts` 以 `capreview.bankCatalog.v1` 快取線上共享題庫分類（離線可用），`CustomQuestion.bank` 存入 question 資料並隨 Firestore 同步保存（上傳共享題庫時不包含此欄位；匯入共享題庫時 `bank = 原題庫名稱`）。
- **AI 出題服務**：`src/lib/aiQuestions.ts` 為純邏輯（供應商 presets、`buildAIQuestionPrompt`、`extractAIContent`、`parseAIQuestions`、`parseAICount`／`normalizeAICount` 自訂 1–20 題、`formatAIChapterScope` 將所選章節轉為範圍、`parseAITimeout`／`normalizeAITimeout` 自訂 10–600 秒逾時、`formatAIHttpError`／`isExpandableAIError` 保留完整供應商錯誤訊息與判斷是否可展開、`describeAIError` 擷取網路／fetch 例外與巢狀 `cause` 的原始訊息、`isAIAbortError`／`formatAIRequestError` 辨識 Expo fetch 的取消訊息並區分 90 秒逾時與連線失敗、`validateAIConfig`），`src/services/aiGenerator.ts` 負責本機設定 `capreview.ai.v1` 與 OpenAI 相容 `POST /chat/completions`（90 秒 timeout、Bearer 金鑰、HTTP 錯誤訊息解析）；`src/app/mybank.tsx` 的 AI 出題表單以章節勾選清單（依科目與冊別分組）取代自由輸入範圍。
- **共享題庫與管理後端（Pages Functions + KV + Firebase ID token）**：`mobile/functions/_lib/auth.js` 用 Web Crypto 驗證 Firebase ID token（Google Secure Token JWKS RS256、`aud`/`iss`/`exp`/`iat`/`sub`）與 `ADMIN_KEY` 常數時間比對；`functions/api/shared-banks/[[path]].js` 提供公開列表／讀取與需登入的上傳／更新／刪除；`functions/api/admin/shared-banks/[[path]].js` 提供管理列表／詳情／隱藏或恢復／刪除，`functions/api/admin/me.js` 提供 `GET /api/admin/me` 管理員身分查詢。`mobile/wrangler.toml` 設定 Pages 專案、`pages_build_output_dir = "dist-web"`、`[vars] FIREBASE_PROJECT_ID = "capreview-8f179"` 與 KV binding `SHARED_BANKS`（namespace ID `f7aa4b2789ef465f9c15d1d5ed0c5d22`）。管理員名單不寫在程式碼：`functions/_lib/auth.js` 的 `getAdminConfig()` 從同一個 KV 讀取 `admin:emails`（JSON 陣列或逗號／換行分隔）與可選 `admin:uids`，`isAdminUser()` 為 async 且要求 Firebase `email_verified`（UID 名單亦僅接受已驗證 token）；可用 `npx wrangler kv key put admin:emails '["admin@example.com"]' --binding SHARED_BANKS --remote` 設定（請替換為實際管理員名單，不提交到 repo）。管理員金鑰僅作 Web 備援，以 Cloudflare Pages secret `ADMIN_KEY` 保存，由維護者透過 `npx wrangler pages secret put ADMIN_KEY --project-name capreview` 設定，不寫入程式碼或版本控制。App 端 `src/services/googleAuth*.ts` 新增 `getIdToken(forceRefresh?)`，`src/services/sharedBanks.ts` 封裝公開 API（Bearer token 上傳）、管理 API（Bearer token，Web 另支援 `X-Admin-Key`）與 `getAdminStatus()`（`GET /api/admin/me`）；`src/lib/sharedBanks.ts` 提供純驗證／匯入／篩選邏輯。
- **好友／名片／讀書提醒服務（Pages Functions + KV + Firebase ID token）**：`functions/api/friends/[[path]].js` 重用 `SHARED_BANKS` KV 的 `friend:` 前綴；所有端點以 `verifyFirebaseToken()` 驗證 Bearer ID token，好友關係、名片、邀請與提醒全部綁定 token 的 `uid`（不儲存 Email）。App 端 `src/services/friends.ts` 封裝 API、`src/lib/friends.ts` 提供代碼／名片／提醒驗證、API 回應正規化與 5 種名片主題調色盤；`src/app/friends.tsx` 提供好友頁、名片編輯、提醒與未讀徽章，`src/app/me.tsx` 的「好友與名片」入口每次取得焦點時更新徽章。**1.5.0 背景通知**：`src/services/friendsNotifications.native.ts` 設定 `expo-notifications` 前景 handler、Android 高優先級頻道 `friend-nudges`、通知點擊開啟 `capreview:///friends`，並以 `expo-task-manager`＋`expo-background-task` 定義 `capreview-friend-nudge-background` 工作（最短間隔 15 分鐘）：WorkManager 以 AsyncStorage 的 enabled 設定為準，取得 `getFreshIdToken()`（`googleAuth.native.ts` 會等 Firebase Auth 從 AsyncStorage 還原）後輪詢 `GET /api/friends`，對新的未讀提醒排本地通知（已通知 ID 存在 `capreview.friends.notified.v1`，最多 80 筆、每次最多 3 則）；Web 由 `src/services/friendsNotifications.ts` no-op。`mobile/index.js` 是自訂 Expo 入口，先載入 `friendsNotifications` 再載入 `expo-router/entry`，確保 headless 背景工作也定義任務；`_layout.tsx` 啟動時呼叫 `restoreFriendBackgroundTask()`；前景好友頁／「我的」取得 overview 後也會呼叫 `notifyNewFriendNudges()`。1.5.1 另新增 `src/services/clipboard.ts`（封裝 `expo-clipboard` 的 `setStringAsync`，失敗回 false）；`friends.tsx` 的 `CardFace` 把好友代碼列改成可按的 `Pressable`（`my-friend-code-copy`），點擊後寫入剪貼簿、顯示「已複製！」與 toast，並在 2 秒後恢復。
- **本地 Expo 模組 `modules/study-plan-widget/`**：以 Expo Modules API（Kotlin）實作 Android 桌面小工具，內含 `StudyPlanWidgetModule`（JS 橋接：`syncSnapshot(json)`／`refresh()`）、`StudyPlanWidgetProvider`（AppWidgetProvider + RemoteViews 版面）與 `StudyPlanWidgetStore`（SharedPreferences 快照解析）。`modules/` 下的 `expo-module.config.json` 會由 expo-modules-autolinking 自動偵測，無須修改 `MainApplication` 或另寫 config plugin；背景更新使用 `updatePeriodMillis=1800000` 與 `DATE_CHANGED`／`TIME_SET`／`TIMEZONE_CHANGED`／`MY_PACKAGE_REPLACED`／自訂 refresh broadcast。
- `plugins/withAndroidCmake.js`：prebuild 時在 `android/gradle.properties` 寫入 `android.cmakeVersion=3.31.6`。AGP 預設的 CMake 3.22.1 內附舊版 Ninja，在 Windows 上會因 React Native codegen 的物件檔路徑超過 260 字元而失敗（`Filename longer than 260 characters` / `mkdir ... No such file or directory`）；CMake 3.31.6 內附 Ninja 1.12.1，可處理長路徑。若本機 SDK 尚無 CMake 3.31.6，請以 SDK Manager 安裝（`sdkmanager "cmake;3.31.6"`）；若清單沒有這個版本，可從 `https://dl.google.com/android/repository/cmake-3.31.6-windows.zip` 下載並解壓縮到 `%LOCALAPPDATA%\Android\Sdk\cmake\3.31.6`（需保留 `bin`、`source.properties` 等內容）。若仍受 Windows 長路徑限制，可把 `mobile/` 複製到短路徑（例如 `C:\m`）建置。
- `tsconfig.json`：路徑別名 `@/* → ./src/*`、`@/assets/* → ./assets/*`；`bun:test` 測試檔不列入 `tsc` 檢查

### 快速開始

需求：Node.js 20 以上（本專案以 Node 24 驗證）與 npm。以下指令都在 `mobile/` 內執行。

```powershell
cd mobile
npm install

npx expo start                # 開發伺服器：以 Expo Go 掃 QR code，或按 a 開 Android、w 開瀏覽器
npx expo start --web          # 直接在瀏覽器預覽（桌面寬螢幕會置中 480px 手機畫框）

npm run typecheck             # tsc --noEmit
npm test                      # bun test（需先安裝 bun；見下方「驗證」）
npm run export:web            # expo export + fix_pages_assets + attach_cloud_bank（產生 dist-web/bank）
```

- **用 Expo Go 在手機上看**：手機安裝 Expo Go，連到同一個 Wi-Fi 後掃描 `npx expo start` 的 QR code（Android 用 Expo Go 內建掃描器）。App 執行時完全離線，但第一次透過 Expo Go 載入開發包需要區網連線。
- **原生開發包／APK**：`npx expo run:android` 需要本機 JDK 17 以上與 Android SDK（設定 `ANDROID_HOME` 或 `ANDROID_SDK_ROOT`），第一次會自動 `prebuild` 產生 `android/` 並以 Gradle 建置 debug APK（需網路下載相依）；也可 `npx expo prebuild --platform android` 後用 Android Studio 開啟 `mobile/`，或執行 `gradlew assembleRelease` 建置 release APK。Windows 上建議使用 CMake 3.31.6 並將 SDK 放在預設位置 `%LOCALAPPDATA%\Android\Sdk`（詳見上一節 `plugins/withAndroidCmake.js`）。正式 release 簽章由維護者在本機設定，簽章金鑰與密碼不包含在本儲存庫。
- **雲端建置與遠端更新（EAS Update）**：專案已安裝 `expo-updates` 並附 `mobile/eas.json`、`runtimeVersion: { policy: "appVersion" }` 與「我的 → 檢查應用程式更新」功能。首次啟用請在 `mobile/` 執行：
  ```powershell
  npx eas-cli@latest login
  npx eas-cli@latest update:configure   # 連結 Expo 專案，自動寫入 updates.url 與 extra.eas.projectId
  npx eas-cli@latest channel:create production  # 若改用本機 Gradle 建置 APK，需手動建立 channel 並指向 branch
  ```
  完成後**重新建置一次 APK**（可本機 `npx expo prebuild --platform android --clean --no-install` + `gradlew :app:assembleRelease`，或 `npx eas-cli@latest build -p android --profile production`）。之後只要修改 JS、UI 或題庫（未改原生模組），即可直接遠端推送：
  ```powershell
  npx eas-cli@latest update --branch production --message "更新說明"
  ```
  注意執行 `eas update` 時需保留 `mobile/.env`（或設定 EAS Environment Variables），避免 `EXPO_PUBLIC_FIREBASE_*` 被打包為空值；若新增原生套件或更改 `app.json` 原生欄位，需調升 `version` 與 `android.versionCode` 並重新發佈 APK。
  - **圖集打包與歷次 EAS Update（1.1.1～1.5.1）**：EAS Update 單次更新上限為 1000 個資產，而原卷圖片共 1748 檔（逐題圖片 1688 張 + 103 年掃描頁 60 張）。因此 `tools/pack_exam_atlases.py` 把 104～115 年的 1688 張逐題圖片以 2px 白邊排進 **120 張圖集**（每張寬 2048、高度裁到實際使用範圍、上限 2048 的灰階 WebP，共 29.2 MB），另保留 60 張 103 年 PNG；`require()` 的圖片資產降為 **180 個**（加上圖示等約 208 個），遠低於上限；已多次用 `EAS_NO_VCS=1 npx eas-cli@latest update --branch production --environment production --platform android --non-interactive` **成功發佈**。**最新版本 1.2.0／runtime `1.2.0`（versionCode 4）**：新增原生套件 `expo-audio`（答題音效）、深色模式與移除 WebView 版，APK 已重新建置；EAS 顯示 `208 Android assets`、update group `d2450ee4-a472-4022-ac7c-4aa046d17c5d`、Android update `01a2abe0-4c6f-7f7b-a36a-88c53e4bd889`、訊息 `Add answer sound effects, dark mode, and remove WebView version (1.2.0)`；後續依序推送 `Add correct-answer effects and bell ding sounds (1.2.0)`（update group `42fe6781-2984-4307-be6c-ddb39af4ae70`、Android update `01a2ac08-a84d-7584-bd8e-eb366dd0ea1f`：答對彩紙特效與叮聲）與 `Add chapter deep-dive explanations and comparison tables (1.2.0)`（update group `8fa524b2-73af-4b22-90e9-dd4a10717303`、Android update `01a2ac23-226b-7d40-8758-7ad039dafbc7`：章節深入解析與清末三大改革／條約對照表），最新再推送 `Add deep-dive explanations and comparison tables for all 222 chapters (1.2.0)`（update group `601832e7-7536-4614-ac00-42b488628f38`、Android update `01a2ac5b-cd7e-7a1b-aabd-76d70d64e96a`：全 222 章深入解析 1,185 則與觀念對照表 327 張）。歷次 1.1.1 更新（最後為 group `9f7355f2-7dd3-4346-9491-b11d6fc51c36`／Android update `01a2abb0-1f03-72e3-9822-5aab011d5919`，刷歷屆試題、章節加入歷屆、亂碼／圖表修正）與 1.1.0 runtime 更新（group `ee4a07cb-0b94-44d5-a41f-429f124af008`）保留在 EAS 歷史中供舊版 APK 使用。**runtime 注意**：`runtimeVersion: appVersion`，1.2.0 的更新只會送到 1.2.0 APK；舊 1.1.x APK 沒有 `expo-audio` 原生模組，不會收到 1.2.0 的 OTA，需重新安裝新版 APK。**舊版 1.1.0 App 的更新**：`expo-updates` 只接受與安裝檔 `runtimeVersion` 相同的更新（1.1.0 APK 的 runtimeVersion 是 `1.1.0`，而 1.1.1 APK 是 `1.1.1`），所以 1.1.1 的更新原本不會被 1.1.0 App 收到。因為 1.1.0 與 1.1.1 的原生模組、函式庫與設定相同（只多了 JS 與圖片資產），已暫時把 `app.json` 的 `version` 改成 `1.1.0` 再執行 `eas update --branch production --platform android`（發佈後立刻還原為 `1.1.1`），額外發佈一個 **runtime `1.1.0`** 的更新（update group `ee4a07cb-0b94-44d5-a41f-429f124af008`、Android update `01a2abb0-cacb-7e7c-9288-72a0bc96eae4`、208 Android assets，訊息 `Add past-exam quiz drill and include exam questions in chapter quizzes (1.1.0 runtime)`，與 1.1.1 最新內容同步）。已在 Android 16 模擬器安裝 `dist/CAPReview-production-eas.apk`（EAS 建置的 1.1.0／versionCode 2）實測：安裝後首次啟動自動下載更新，重啟後 `115-english-2` 顯示 `Rita ______ her dogs`、`115-math-3` 顯示 `√504` 與解析 `2³ × 3²`、`115-chinese-3` 顯示 `附原卷圖`／`原卷題目`／`正確答案：D`，logcat 無 `FATAL EXCEPTION` 或 JS error。**日後更新注意**：只改 JS／資料時，若要讓舊 runtime 也收到，需用上述方式在當時的 `version` 下另發一次（或維持 `version` 不升）；有原生變更時才需調升 `version`／`versionCode` 並發新 APK；`version` 調升後 `runtimeVersion: appVersion` 會跟著變，舊 APK 只能收到針對它那個 runtime 發佈的更新。`examImageMap.ts` 對圖集圖片記錄 `crop: { x, y, aw, ah }`，`ExamImage.tsx` 的 `PaperImage` 以百分比定位把整張圖集放進裁切框、只露出對應區域（卡片、放大 Modal、章節縮圖共用；Android 以 `resizeMethod="resize"` 讓縮圖只解碼到螢幕大小，避免章節列表一次載入多張 2048×2048 全圖），103 年掃描頁仍是獨立 PNG。抽取來源改放 `cap_exams/source/exams/`（不在 `mobile/assets/` 下），只有 `mobile/assets/` 內的檔案會被 Metro 打包，APK 內因此只有 120 張圖集 + 60 張 103 頁面（不再誤包 1688 張原圖）。`version`／`versionCode` 為 1.2.0／4，`runtimeVersion: appVersion` 為 1.2.0；舊 1.1.x APK 只能收到先前針對 1.1.1／1.1.0 runtime 已發佈的 OTA，1.2.0 的原生變更（`expo-audio`）需安裝新版 APK。 **1.3.0 更新**：新增本地原生模組（Android 桌面小工具）與自訂讀書計畫，runtime 調升為 `1.3.0`（versionCode 5）；已用 `EAS_NO_VCS=1 npx eas-cli@latest update --branch production --environment production --platform android --non-interactive` 發佈 update group `ef43e8ea-16fa-45c3-a798-4e66e6c57894`、Android update `01a2acb0-a1ac-75bc-8dc7-0373ca8dc94b`（211 Android assets、訊息 `Add custom study planner and Android home-screen widget (1.3.0)`）。因包含原生模組變更，`1.2.0` 舊 APK 的 runtime 不同，不會收到此更新，需安裝 `1.3.0` APK。 **1.4.0 更新**：題庫 JSON 與原卷圖片移到雲端 `/bank`，新增 `expo-file-system` 直接依賴與「我的題庫／AI 出題」；APK 大幅縮小且 EAS Update 資產由 211 降為 **31 個 Android assets**。已發佈 update group `e8eedc5a-a2fb-4887-b1b8-7dfd6d87bdc2`、Android update `01a2acf5-f735-71e1-8c04-5ec1b21be3e0`（runtime `1.4.0`、訊息 `Move question bank to cloud, shrink APK, add custom and AI question bank (1.4.0)`）。`1.3.0` 舊 APK 不會收到 `1.4.0` 更新，需安裝 `1.4.0` APK。 後續再發佈共享題庫廣場更新：update group `e3645dee-57b5-44d1-8833-b4b90671a2e6`、Android update `01a2ad2f-2841-7f72-bcf3-925a8bcece5e`（runtime `1.4.0`、31 Android assets、訊息 `Add shared question bank plaza with upload, import and owner delete (1.4.0)`）。 再發佈登入限制／題目勾選／管理後台更新：update group `3ebd10be-60fd-4513-8e85-a149a39acb26`、Android update `01a2ad48-06e2-7c16-b5ae-c045672058fe`（runtime `1.4.0`、31 Android assets、訊息 `Require Google login to upload shared banks, add question picker and admin dashboard (1.4.0)`）。 再發佈「全部題數原卷順序」更新：update group `fbc6c5aa-5825-411e-8bf8-579da93c1286`、Android update `01a2ad78-ea3c-7a18-aa62-7bf9e04ad4f7`（runtime `1.4.0`、31 Android assets、訊息 `Keep original question order when selecting all in past-exam quizzes (1.4.0)`）。 再發佈好友功能更新：update group `27905366-312a-4167-9e62-32441f2ba62d`、Android update `01a2adef-239f-7ccb-836a-5eaa86840aa4`（runtime `1.4.0`、31 Android assets、訊息 `Add friends, custom name cards and study nudges (1.4.0)`）。 **1.5.0 更新（背景通知）**：新增原生套件 `expo-notifications`、`expo-background-task`、`expo-task-manager`，版本／runtime 調升為 `1.5.0`（versionCode 7）；`1.4.0` 舊 APK 不會收到 1.5.0 更新，需安裝 `1.5.0` APK。已發佈 runtime `1.5.0` 的 EAS Update：update group `492cc857-4b72-4ca7-a2a2-4bc9422272e9`、Android update `01a2ae2c-c5f9-7af1-88ff-d7ad80289933`（31 Android assets、訊息 `Add background notifications for friend study nudges (1.5.0)`）。 再發佈未登入頁背景通知狀態修正：update group `c6c5d424-5cac-49b0-9bbc-84e18e1cc5ca`、Android update `01a2ae38-b65f-7fa2-9c61-2a4f0720c9cb`（runtime `1.5.0`、31 Android assets、訊息 `Fix background notification status on signed-out friends page (1.5.0)`）。 **1.5.1 更新（好友代碼點擊複製）**：新增原生套件 `expo-clipboard`，版本／runtime 調升為 `1.5.1`（versionCode 8）；`1.5.0` 舊 APK 不會收到 1.5.1 更新，需安裝 `1.5.1` APK。已發佈 runtime `1.5.1` EAS Update：update group `02934ad2-1735-41de-a77e-566fd5d81715`、Android update `01a2b05c-0da5-7ee5-bcb7-22226a3bac1c`（31 Android assets、訊息 `Copy friend code with one tap (1.5.1)`）；最新 runtime `1.5.1` EAS Update 為 group `1e001e55-b9ef-4dbe-81d5-b79bbe0db825`、Android update `01a2c644-0570-7da5-bf11-e9b7171f79b3`（31 Android assets、訊息 `Disable Markdown and LaTeX in AI answers and generated questions (1.5.1)`）；前一版 `2e2129c4-955d-4e58-8392-1e976e2c713c`／`01a2c626-aea6-7832-a6ff-c38b20d54250` 新增 AI 出題結構化附圖（`Allow AI to generate structured diagrams inside questions (1.5.1)`）；再前一版 `974d91d6-a7d0-47f3-b233-44401d0aa575`／`01a2c248-f6dd-7eaa-8bd9-02fb8f7585bf` 新增 AI 出題「其他提示」（`Allow custom extra prompt instructions for AI question generation (1.5.1)`）；再前一版 `7e97e40a-f55c-402b-addb-fc5bd84d3d54`／`01a2c0fd-21d8-73c7-9082-eb8137b004c1` 新增複習與測驗中的 AI 問答助教及 `/ai-settings` 模型／API 金鑰設定（`Add Ask AI tutor during review and quiz with model and API key settings (1.5.1)`）；再前一版 `4e4bca53-ca18-42fc-ae0d-0e2a1291ec37`／`01a2bd91-2125-7e3d-8e7a-767ec1da760b` 修正氣候圖圖例排版與 0–600 mm 圖說（`Polish geography climograph legend layout and 0-600 mm caption (1.5.1)`）；再前一版 `402bd0d3-a014-4cfb-a743-d90bc71592d2`／`01a2bd86-3dc8-770a-8244-838b46f77a38` 將地理圖解升級為 Natural Earth 真實海岸線、地形區、河湖與氣候區細節地圖（`Upgrade geography maps to detailed Natural Earth coastlines, terrain and climate zones (1.5.1)`）；更早 `d74c08c7-f5d3-481f-80f9-75375896261d`／`01a2bbe8-1a4f-7dba-b98e-b18618a0dd97` 新增 27 張地理圖解；先前 `179bc60e-2bf8-41d3-ad84-57df3552514d`／`01a2b599-403f-725a-9d67-bacd215336b9` 顯示完整供應商錯誤與展開／收合，`69ff78b4-28b6-4e3f-a520-0cb32d4bbf9a`／`01a2b57a-94f7-7f0e-9445-34da93165ce8` 修正頁尾版本為 1.5.1，`e2194c57-c594-4f41-8c79-e7eed7fb4c38`／`01a2b38a-e925-7915-85cf-7e67f204347e` 包含自訂 AI 題數、AI 章節範圍選取與 Cloudflare KV 管理員名單。
- **Web 靜態部署**：`npm run export:web` 會產生 SPA、修正資產路徑並把 `cloud/bank/` 複製到 `dist-web/bank/`，之後把 `dist-web/` 放到任何靜態空間即同時提供雲端題庫；若只部署 SPA 而沒有 `/bank`，App 首次啟動會停在「題庫載入失敗」。`app.json` 的 `web.output` 為 `single`（單頁 SPA），伺服器需把非檔案路徑 fallback 到 `index.html`，深層連結重新整理才會正常；本機可用 `python -m http.server 8087 --directory mobile/dist-web` 直接開根路徑預覽（`/` 會轉址到 `/home`）。
  - 已部署到 Cloudflare Pages：<https://capreview.pages.dev>（最新 1.5.1 部署：<https://8429a377.capreview.pages.dev>）。重新部署：
    ```powershell
    cd mobile
    npm run export:web
    npx wrangler pages deploy dist-web --project-name capreview --branch main
    ```
  - Cloudflare Pages 注意事項：`mobile/public/_redirects` 只列出 expo-router 路由（`/* / 200` 這種 catch-all 會連 JS bundle 都改寫成 HTML，造成空白頁）；`mobile/public/.assetsignore` 用來覆寫 wrangler 預設排除 `node_modules` 路徑的行為；`tools/fix_pages_assets.mjs`（已包含在 `npm run export:web`）會把 `assets/node_modules/` 改名為 `assets/vendor/` 並改寫 bundle 內引用，否則 Expo 的字型與圖片不會被上傳。

建置 Android release APK（產物在 `mobile/android/app/build/outputs/apk/release/app-release.apk`；加上 `-PreactNativeArchitectures=arm64-v8a` 可只編 arm64 以縮小體積）：

```powershell
cd mobile
npx expo prebuild --platform android --clean --no-install   # 重新產生 android/ 並套用 plugins/withAndroidCmake.js
cd android
.\gradlew.bat :app:assembleRelease "-PreactNativeArchitectures=arm64-v8a,x86_64" --console=plain
adb install -r app\build\outputs\apk\release\app-release.apk  # 安裝到已連線的裝置或模擬器
```

- **GitHub Releases（直接發佈建置好的 APK）**：完成本機 release APK 後，在 `mobile/` 執行 `npm run release:apk`（或 `python ../tools/release_apk.py`）即可把 `dist/CAPReview-production.apk`（找不到時改用 Gradle 的 `app-release.apk`）上傳到 GitHub Releases：`tools/release_apk.py` 讀取 `mobile/app.json` 的版本／versionCode，預設建立 `v<version>` 標籤（例如 `v1.5.1`）與 `CAPReview v<version>` 標題，Release notes 自動附版本、檔名、大小、SHA-256 與安裝說明，可用 `--notes "更新內容"`、`--notes-file`、`--tag`、`--title`、`--apk`、`--draft`、`--prerelease`、`--no-replace`、`--move-tag`、`--dry-run` 調整；同一 tag 的 Release 已存在時會更新內容並替換同名 APK，加上 `--move-tag`（需先 push）會把 tag 移到最新 commit。GitHub 權杖依序讀取環境變數 `GH_TOKEN`／`GITHUB_TOKEN`、Git Credential Manager（`git credential fill`）或 `gh auth token`，不寫入 repo、也不會輸出到終端；若憑證沒有權限可設定 `$env:GH_TOKEN` 或執行 `gh auth login`。目前版本 `v1.5.1` 已發佈至 GitHub Releases：<https://github.com/iPigTW/CAPReview/releases/tag/v1.5.1>。

### 資料與圖示

- 章節題庫與會考題庫的 canonical 資料為 `mobile/src/data/curriculum.json`（9 科／222 章／888 題；每章含 4-6 則深入解析與 0-2 張觀念對照表，合計 1,185 則、327 張；地理科另含 27 張地形與氣候 SVG 圖解，內容由 DeepSeek V4.1 Flash 1214 subagents 生成後再經結構與內容規則驗證）與 `mobile/src/data/exams.json`（2923 題）；舊版 WebView 的 `app/`、根目錄 Gradle 專案與相關輸出工具已移除。
- `content/` 保留為早期部分科目文字原稿；`cap_exams/` 為會考題抽取、分類、圖集打包的資料與稽核目錄（詳見 `cap_exams/README.md`）。
- 圖示由 `python tools/make_expo_icons.py` 產生：`mobile/assets/` 的 `icon.png`、`adaptive-icon.png`、`splash-icon.png`、`favicon.png`；答題音效為 `mobile/assets/sounds/{correct,wrong,tap}.wav`。

### Google 帳號雲端同步（Firebase Auth + Cloud Firestore，選用）

Expo 原生版已內建 **Google 帳號登入 + Cloud Firestore 跨裝置同步**（`mobile/src/lib/sync.ts`、`mobile/src/services/googleAuth*.ts`、`mobile/src/services/cloudSync.ts` 與 `/sync` 設定說明頁）。未填入 Firebase 憑證前，App 維持 100% 離線使用且不報錯；完成以下步驟即可啟用：

1. **建立 Firebase 專案**：前往 [Firebase Console](https://console.firebase.google.com/) 新增專案，並在 **Build → Authentication → Sign-in method** 啟用 **Google** 登入。
2. **取得 Web 設定與 Web Client ID**：
   - 在 **專案設定 → 一般 → 您的應用程式** 新增「網頁（Web）」應用程式，記下 `apiKey`、`authDomain`、`projectId`、`storageBucket`、`messagingSenderId`、`appId`。
   - 在 Authentication 啟用 Google 登入後展開「Web SDK 設定」，記下 **網頁用戶端 ID（Web client ID）**（格式為 `*.apps.googleusercontent.com`）。
3. **登錄 Android 應用程式與 SHA-1**（原生 Google 登入必填）：
   - 新增 Android 應用程式，套件名稱填 `tw.capreview.app`。
   - 在 Firebase Console 的 Android 應用程式設定中加入本機 release 簽章憑證的 SHA-1／SHA-256（可用 `keytool` 或 `gradlew signingReport` 從你自己的簽章金鑰取得；簽章金鑰與密碼不包含在本儲存庫，也不應提交）。
   - 若使用 debug 簽章測試，加入對應的 debug 憑證指紋；若透過 Google Play 上架（Play App Signing），再加入 Play Console「應用程式完整性」顯示的指紋。
   - 更換簽章金鑰後需在 Firebase 重新加入指紋，否則 Google 登入可能回傳 `DEVELOPER_ERROR (10)`。
4. **建立 Cloud Firestore 並設定安全性規則**：
   - 在 **Build → Firestore Database** 建立資料庫。
   - 在「規則」分頁貼上（每位使用者只能讀寫自己的 `users/{uid}/data/progress`）：
     ```
     rules_version = '2';
     service cloud.firestore {
       match /databases/{database}/documents {
         match /users/{uid}/data/{docId} {
           allow read, write: if request.auth != null && request.auth.uid == uid;
         }
       }
     }
     ```
5. **填入環境變數並重新建置**：
   - 複製 `mobile/.env.example` 為 `mobile/.env`（已加入 `.gitignore`），填入上方取得的值。
   - Android 重新執行 `cd mobile/android && .\gradlew.bat :app:assembleRelease "-PreactNativeArchitectures=arm64-v8a,x86_64" --console=plain`（`EXPO_PUBLIC_*` 會於建置期打進 JS bundle）。
   - Web 開發／匯出前也需有 `mobile/.env`，並在 Firebase Authentication 的「授權網域」加入你的部署網域（本機測試已內建 `localhost`）。
6. **iOS（未來擴充）**：在 `mobile/app.json` plugins 加入 `["@react-native-google-signin/google-signin", { "iosUrlScheme": "com.googleusercontent.apps.<IOS_CLIENT_ID>" }]` 後於 macOS／Xcode 建置。

**同步規則**：本機資料 key 為 `capreview.state.v1`（沿用舊版 JSON 結構，舊進度可相容載入），同步中繼資料（更新時間、重設時間與移除 tombstone）另存 `capreview.sync.meta.v1`。登入後會在啟動、回到前景與進度變更（防抖 3 秒）時自動雙向合併，也可在「我的 → 雲端同步」手動按「立即同步」。進行中的未完成測驗只留在當前裝置。

### 簽章與機密資料

- 正式版 APK 由維護者以私人簽章金鑰簽署；**簽章金鑰、密碼、簽章設定檔與其他憑證不包含在本儲存庫，也不應提交到版本控制**（相關檔案已列入 `.gitignore`）。
- `plugins/withAndroidSigning.js` 只負責在本機 prebuild 時套用維護者自己的簽章設定；若本機沒有簽章設定，建置流程退回一般 debug 簽章。
- 請勿在本儲存庫或 Issue／PR 中貼上任何金鑰、密碼、Firebase 服務帳號、Cloudflare secret、`.env` 內容或簽章檔。
- 建置產物（`dist/` 的 APK、`mobile/dist-web/`、`mobile/android/` 等）與簽章憑證不納入版本控制；本文件提到的 APK 大小與 SHA-256 僅供本機／EAS 建置結果核對。
- 不同簽章金鑰產生的 APK 無法互相覆蓋安裝；散佈正式版前請確認使用的簽章設定與 Firebase 指紋一致。

- 圖示由 `tools/make_expo_icons.py` 產生：`icon.png`（1024×1024）、`adaptive-icon.png`（Android 自適應前景）、`splash-icon.png`、`favicon.png`，沿用深墨綠底與金色「復」字。

### `mobile/` 目錄結構

```
cloud/bank/                             # 雲端題庫（部署到 Cloudflare Pages /bank，不進 APK）
├─ manifest.json                        # 版本、content-hash JSON 檔名、圖片數量／大小
├─ curriculum.<hash>.json / exams.<hash>.json
└─ img/                                 # 120 張圖集 WebP + 60 張 103 掃描 PNG（32.3 MB，按需載入）

mobile/
├─ app.json / package.json / tsconfig.json / package-lock.json / eas.json / wrangler.toml
├─ index.js                             # 自訂 Expo 入口：先載入 friendsNotifications（TaskManager 定義）再載入 expo-router/entry
├─ bunfig.toml / test-preload.ts        # bun test 預載：把 .webp/.png 匯入替換成暫存 id
├─ .env.example                         # Firebase / Google 設定範本（複製為 .env）
├─ functions/api/shared-banks/[[path]].js  # Cloudflare Pages Function：共享題庫 API（KV binding SHARED_BANKS）
├─ functions/api/friends/[[path]].js     # Cloudflare Pages Function：好友／名片／讀書提醒 API（KV friend: 前綴，Bearer Firebase ID token）
├─ plugins/
│  ├─ withAndroidCmake.js               # prebuild 時寫入 android.cmakeVersion=3.31.6（僅 Windows）
│  └─ withAndroidSigning.js             # prebuild 時套用本機簽章設定（簽章檔不入庫）
├─ public/                              # 原樣複製進 web 匯出（Cloudflare Pages 用）
│  ├─ _redirects / _headers / .assetsignore
├─ assets/
│  ├─ icon.png / adaptive-icon.png / splash-icon.png / favicon.png
│  ├─ exams/                            # 103 年掃描頁（60 張 PNG，由 pack_exam_atlases.py 從 cap_exams/source/exams/ 複製，App 直接 require）
│  └─ exams-atlas/                      # 圖集（120 張 WebP、29.2 MB，由 pack_exam_atlases.py 產生；1688 張逐題圖片實際打包的資產）
├─ android/                              # `expo prebuild` 產生（已列 .gitignore；內含 release APK 建置產物）
├─ modules/study-plan-widget/            # 本地 Expo 模組：Android 桌面小工具（AppWidgetProvider、RemoteViews 版面、SharedPreferences 快照）
│  ├─ expo-module.config.json / package.json
│  └─ android/src/main/                  # AndroidManifest、Kotlin 原始碼、layout／drawable／xml／strings 資源
├─ src/
│  ├─ app/                              # Expo Router 路由（file-based）
│  │  ├─ _layout.tsx                    # SafeAreaProvider + StoreProvider + Stack（headerShown:false）+ PersistentTabBar + Toast / ResetOverlay
│  │  ├─ index.tsx                      # 轉址到 /home
│  │  ├─ +not-found.tsx                 # 找不到內容頁
│  │  ├─ home.tsx / subjects.tsx / plan.tsx / mybank.tsx / shared.tsx / admin.tsx / me.tsx / friends.tsx / sync.tsx
│  │  ├─ volume/[vol].tsx / subject/[id].tsx / chapter/[id].tsx
│  │  ├─ quiz/index.tsx / quiz/run.tsx / result/[id].tsx   # 章節與會考題共用作答／結果畫面（examQ 顯示原卷選文、圖片與字母選項卡）
│  │  ├─ exams/index.tsx                # 第五分頁：年度 × 科目總覽 + 刷歷屆試題入口
│  │  ├─ exams/quiz.tsx                 # 刷歷屆試題測驗設定（年度 × 科目 × 題數 × 模式；全部題數依原卷順序）
│  │  ├─ exams/paper/[year]/[subject].tsx   # 試卷題目列表（附圖／需看原卷標籤）
│  │  ├─ exams/q/[id].tsx               # 題目詳解（原卷選文／題目圖、圖片選項提示、解析、章節連結）
│  │  └─ wrongbook.tsx / bookmarks.tsx / search.tsx / about.tsx
│  ├─ components/
│  │  ├─ Screen.tsx                     # TopBar + ScrollView、常駐 PersistentTabBar（滑動膠囊）與 useSwitchTab / useTopBack
│  │  ├─ ExamImage.tsx                  # 原卷圖片卡 + 全螢幕 Modal 放大／縮小／關閉
│  │  ├─ ui.tsx                         # 按鈕、卡片、標籤、進度條、進度環、章節色塊、SVG 圖示等
│  │  ├─ Overlays.tsx                   # Toast、重設確認底部 sheet（RN Modal）、載入畫面
│  │  ├─ SyncStatus.tsx                 # 同步狀態的文字與顏色描述
│  │  ├─ ChapterRow.tsx / DailyCard.tsx / TodayPlanCard.tsx / NotFound.tsx
│  ├─ config/firebase.ts                # 讀取 EXPO_PUBLIC_* 的 Firebase 設定
│  ├─ services/
│  │  ├─ googleAuth.ts / googleAuth.native.ts   # Web 與原生（google-signin）Google 登入
│  │  ├─ googleAuth.types.ts
│  │  ├─ cloudSync.ts                   # Firestore 讀寫（users/{uid}/data/progress）
│  │  ├─ bankDownload.ts / bankStore.ts / bankStore.native.ts   # 題庫下載與快取（Web 記憶體／原生 expo-file-system）
│  │  ├─ cloudBank.ts                    # manifest 版本檢查、下載、hydrate 前載入、背景更新
│  │  ├─ aiGenerator.ts                  # AI 出題請求、本機 AI 設定（capreview.ai.v1）
│  │  ├─ sharedBanks.ts                  # 共享題庫 API 呼叫（Bearer ID token／X-Admin-Key）
│  │  ├─ friends.ts                     # 好友／名片／讀書提醒 API 呼叫（Bearer Firebase ID token）
│  │  ├─ friendsNotifications.ts / .native.ts / .types.ts   # 背景通知（Web no-op；原生 expo-notifications + expo-background-task 15 分鐘輪詢、本地通知去重、測試通知）
│  │  ├─ clipboard.ts                    # expo-clipboard 包裝（1.5.1 好友代碼點擊複製；Web／Android／iOS）
│  │  └─ studyPlanWidget.ts             # 將讀書計畫快照同步給 Android 桌面小工具（Web／iOS 為 no-op）
│  ├─ lib/
│  │  ├─ core.ts                        # 純邏輯：資料索引（啟動時 hydrateCurriculum／hydrateExamBankForCore／setCustomQuestionRuntime）（含 details／tables 深入解析與觀念對照表）、選項洗牌、作答記錄、錯題本、每日任務、連續天數、倒數、搜尋、狀態合併，以及讀書計畫（PlanTask／StudyPlan、增刪改、進度計算、小工具快照）；bankQuestion() 統一查詢章節題庫與歷屆會考題
│  │  ├─ theme.ts                       # 明亮／深色兩套 ThemeColors 調色盤 + 字型 + 陰影
│  │  ├─ examQuiz.ts                    # 刷歷屆試題／章節加入歷屆的抽題與重試範圍（retrySpec）
│  │  ├─ sync.ts                        # 純邏輯：雲端合併、tombstone、指紋
│  │  ├─ exams.ts                       # 會考題索引、圖片對照 lookup、note 隱藏規則
│  │  ├─ examImageMap.ts                # 自動產生：image key → { w, h, require(asset), crop? }（180 個 require：120 圖集 + 60 張 103 頁面）
│  │  ├─ friends.ts                     # 純邏輯：好友代碼格式／驗證、名片驗證與主題調色盤、提醒驗證、API 回應正規化
│  │  ├─ core.test.ts / plan.test.ts / sync.test.ts / exams.test.ts / examQuiz.test.ts / customQuestions.test.ts / aiQuestions.test.ts / aiAsk.test.ts / questionFigure.test.ts / aiText.test.ts / sharedBanks.test.ts / friends.test.ts   # bun test（186 項、251,907 次斷言，sharedBanks.test.ts 與 friends.test.ts 以 Firebase JWT/JWKS mock 測試登入驗證與 API handler；friends.test.ts 另含背景通知去重選取／上限；exams.test.ts 含選項圖說／題組提示／頁尾與人工覆寫測試；examQuiz.test.ts 含全部題數原卷順序與再測一次測試）
│  │  └─ theme.ts                       # 色彩、字型、陰影
│  ├─ store/store.tsx                   # 狀態 + AsyncStorage（capreview.state.v1 / capreview.sync.meta.v1）+ 自動同步
│  ├─ store/ui.tsx                      # UI 偏好（capreview.ui.v1：深色模式、答題音效）+ useTheme / useThemedStyles；AI 端點／金鑰另存本機 capreview.ai.v1（不同步）
│  └─ data/
│     ├─ curriculum.json                # 章節題庫 canonical 資料（9 科／222 章／888 題；含 1,185 則深入解析、327 張觀念對照表）
│     └─ exams.json                     # 由 tools/compile_exam_data.py 產生（2923 題，含 images/passageImages/optionsFromImage）
└─ dist-web/                            # 最近一次 expo export --platform web 的產物
```

### 原生版架構與行為對照

- **路由**：`/home`、`/subjects`、`/plan`（讀書計畫）、`/mybank`（我的題庫：手動＋AI 出題／上傳分享）、`/shared`（共享題庫廣場：瀏覽／匯入）、`/admin`（共享題庫管理後台）、`/friends`（好友與名片：好友代碼加好友、點好友代碼複製、自訂名片、讀書提醒）、`/volume/:vol`、`/subject/:id`、`/chapter/:id`、`/quiz`、`/quiz/run`（可帶 `?from=quiz`、`?from=exam`、`?from=plan` 或 `?from=bank`）、`/result/:id`、`/exams`、`/exams/quiz`、`/exams/paper/:year/:subject`、`/exams/q/:id`、`/wrongbook`、`/bookmarks`、`/notes`、`/mascot`（我的吉祥物）、`/search`、`/me`、`/about`、`/sync`。root Stack 關閉預設標頭，每個畫面自帶 shell（TopBar + ScrollView + TabBar），tabbar 在版面流內、不覆蓋內容。桌面小工具以 `capreview:///plan` 深層連結直接開啟 `/plan`；`/bank/*` 是雲端題庫靜態路徑（不是 App 路由），`_redirects` 只列出 `/mybank` 等 SPA 路由。
- **Tab 與返回**：底部 5 個 tab（首頁／複習／測驗／歷屆／我的）切換時先 `router.canDismiss() → dismissAll()` 再 `replace` 到該 tab 的根路由，等效原版的 `switchTab()` 重設堆疊；再點同一個 tab 也會回到根路由。`/plan` 在底部列高亮「首頁」；`/mybank` 與 `/shared` 高亮「測驗」，可從測驗設定頁或「我的 → 我的題庫與 AI 出題」進入；共享廣場匯入完成後 `router.push('/mybank')`；`/friends`、`/notes` 與 `/mascot` 在底部列高亮「我的」（從「我的 → 好友與名片／測驗筆記／我的吉祥物」進入）；`/admin` 不顯示底部 tab bar，管理員登入後可返回或登出。TopBar 返回鈕：`router.canGoBack() ? router.back() : router.replace('/home')`。「課綱說明」與首頁一樣採大標題版面、不顯示 TopBar，以 tabbar 或系統返回離開。
- **測驗流程**：章節／科目／冊別／錯題本／再測一次的「開始」直接 `push('/quiz/run')`；從 `/quiz` 設定頁開始則帶 `from=quiz`；從 `/exams/quiz` 刷歷屆試題開始則帶 `from=exam`（返回鍵回到 `/exams/quiz`）；從首頁「今日讀書計畫」或 `/plan` 的播放鈕開始該科練習則帶 `from=plan`；從「我的題庫」開始自訂練習帶 `from=bank`（返回鍵回到 `/mybank` 或上一頁）。作答頁的 TopBar 返回鈕與 Android 硬體返回鍵（`BackHandler`）依 `from` 回到對應設定頁／計畫頁／題庫頁，其餘 `router.replace('/quiz')`。交卷或最後一題完成後以 `router.replace('/result/:id')` 進入結果頁；再測一次以 `push('/quiz/run')` 保留原結果頁在堆疊中；自訂題庫的 `retrySpec.kind === 'custom'` 會重建同一批題目（已刪除的題目自動略過，全部刪除則不可重測）。切換下一題時 ScrollView 回到頂端。
- **作答與記錄**：練習模式選答後立即記錄、鎖定其他選項、顯示「答對了！／答錯了，正確答案是 X。」與解析；模擬模式選答只標示已選、不顯示對錯與解析，最後一題按「交卷並看結果」才批次記錄，未作答的題目列入結果頁錯題檢視但不寫入錯題本。完整規則（錯題本最後一次作答為錯才保留、答對自動清除並 `daily.fixed += 1`、連續天數、每日任務等）全部集中在 `src/lib/core.ts`，方便 `bun test` 直接測試。作答在練習模式會依對錯播放 `correct.wav`／`wrong.wav`，模擬模式選答播放 `tap.wav`（可在「我的 → 外觀與音效」關閉）。歷屆會考題透過 `bankQuestion()` 共用同一測驗引擎、錯題本、qstats 與歷史紀錄（id 如 `115-natural-37`）；`examQuiz.ts` 的 `buildExamQuizParams()`／`buildChapterQuizParams()` 建立 `retrySpec`，讓「再測一次」重現相同範圍。
- **狀態儲存**：`src/store/store.tsx` 以 ref 保存最新 state、同步 React state，每次變更非同步寫入 AsyncStorage 的 `capreview.state.v1`（沿用舊版 JSON 結構，舊資料與缺欄位由 `mergeLoadedState` 巢狀合併，補上 `plan` 與 `customQuestions`：自訂題目以 id 合併、`updatedAt` 新者勝、軟刪除向其他裝置傳播，重設學習資料會一併清除）；`src/store/ui.tsx` 另存裝置本機的 UI 偏好 `capreview.ui.v1`（`{ theme: 'light' | 'dark', sound: boolean }`），AI 端點／模型／API 金鑰存 `capreview.ai.v1`，吉祥物中繼資料存 `capreview.mascot.v1`（檔案在原生 document 目錄／Web IndexedDB），懸浮顯示與座標存 `capreview.mascot.overlay.v1`，皆不同步、重設學習資料不會清除；載入完成前只顯示載入畫面，不掛載 Stack。
- **雲端題庫載入流程**：`RootLayout` 在掛載 Store／Router 前呼叫 `loadCloudBank()`：原生第一次啟動下載 manifest→`curriculum.<hash>.json`→`exams.<hash>.json` 並寫入 `capreview-bank/`，之後啟動直接讀本機快取（離線可用）並在背景比對 manifest 版本、下載新內容供下次啟動使用；Web 版在記憶體快取，靠瀏覽器 HTTP 快取與 CDN。成功後呼叫 `hydrateCurriculum()` 重建章節／題庫索引、`hydrateExamBank()` 重建 `examQuestions`／`examPapers`／`examByChapter` 等 live bindings、`hydrateExamBankForCore()` 重建 `bankQuestion` 的歷屆對照；`examImageMap.ts` 只保留 1748 個圖片 key 的維度、相對檔名與圖集裁切，`ExamImage.tsx` 以 `bankImageUrl(asset.file)` 從 `/bank/img/...` 載入。首次載入失敗（無網路且無快取）會顯示「題庫載入失敗」與重試按鈕；`test-preload.ts` 在 bun 測試載入同一份 JSON 以維持 109 項測試的同步介面。
- **共享題庫 API 與權限（1.4.0 更新）**：公開 API 以 KV 列表（只讀 metadata、排除 `status === 'hidden'`；KV eventually consistent，剛上傳／刪除後列表可能數秒至一分鐘同步）產生共享廣場；若 GET 列表帶 `Authorization: Bearer <Firebase ID token>` 會驗證後為自己的題庫加上 `mine: true`，無 token 或 token 無效（401）不回傳私有欄位。上傳（POST）必須通過 `verifyFirebaseToken()`，之後把 `ownerUid`／`ownerEmail`／`ownerName` 存入 KV（不回傳公開 API）；PUT／DELETE 先驗證 token、再檢查 `pack.ownerUid === uid`，不同帳號回 403；舊匿名資料（無 ownerUid）只能由管理後台處理。App 的「上傳我的題庫」在未登入時只顯示 Google 登入提示；登入後 `shareBankKey` 選擇一整本離線題庫，`runShare()` 以該分類全部有效題目組成 draft（具名題庫以同名為線上題庫名稱；未分類題庫填寫名稱後上傳並把本機題目移入同名分類），透過 `getIdToken()` 取得最新 ID token 呼叫 API；成功後不用本機擁有權憑證，任何裝置登入同一 Google 帳號即可在共享廣場看到「我分享的」並更新／刪除（`mine` 由伺服器依 token uid 計算）。`/mybank` 另以 `listSharedBanks()` 取得線上題庫名稱併入離線分類清單（含帳號 `mine` 題庫），並快取於 `capreview.bankCatalog.v1`。管理後台 `/admin` 以已登入管理員的 Bearer ID token 呼叫 `/api/admin/shared-banks`（`isAdminUser()` 讀取 KV `admin:emails`／`admin:uids` 判定，非管理員回 403；Web 另可以 `X-Admin-Key` 呼叫，未設定 `ADMIN_KEY` secret 時金鑰流程回 503）；`/api/admin/me` 回傳 `{ admin }`，前端據此顯示「我的」管理入口與自動登入後台。列表／詳情可讀 admin metadata 與完整題目，PATCH 切換 `status`（`metadataFor()` 同步更新 KV metadata，公開 API 立即隱藏／恢復），DELETE 永久刪除。`ownerEmail` 僅管理後台可見。
- **讀書計畫與桌面小工具**：`core.ts` 的 `PlanTask`／`StudyPlan` 以本地日期 `YYYY-MM-DD` 為 key，每天每科最多一筆 `{ subjectId, chapters: 0–10, questions: 0–100 }`；`savePlanTaskIn`／`removePlanTaskIn`／`clearStudyPlanIn` 會單調遞增 `plan.updatedAt`，`normalizeStudyPlan` 過濾壞資料、未知科目、重複科目與全零任務；`planProgressFor` 以當日 `daily.read`／`daily.answered`（過去日期用 `days[dateKey]`、未來為 0）計算完成率。雲端 `sync.ts` 將 `plan` 納入同步，以 `plan.updatedAt` 最後寫入者勝（平手依 `updatedAt` 偏好遠端或本機）並在重設時清除。`_layout.tsx` 的 `RootNavigator` 在 state 變動（200ms debounce）與 App 回到前景時呼叫 `syncStudyPlanWidget(state)`：`buildStudyWidgetSnapshot` 產生含 `examDateMs`、今日與所有未來計畫日、今日進度的 JSON，透過本地 Expo 模組 `StudyPlanWidget.syncSnapshot` 寫入 Android SharedPreferences 並更新所有小工具；Web／iOS 自動 no-op。
- **外觀**：明亮主題為暖米白 `#F7F4EE`、深墨綠 `#164E4A`、橘 `#F26B3A`、金黃 `#F2C14E`；深色主題為深墨綠夜色 `#0E1918`、卡片 `#162523`、亮青綠 `#339688` 與金色點綴。所有畫面透過 `theme.ts` 的 `lightColors`／`darkColors`、`useTheme()`、`useThemedStyles()` 動態套用，切換即時生效；Web 版桌面以 `#E7E1D4`（深色 `#070D0D`）作外圍背景、置中 480px 畫框（`boxShadow: 0 0 70px rgba(22, 78, 74, 0.13)`）。
- **Web 與原生**：重設確認皆為底部 sheet（以透明 `Modal` 實作，可按系統返回鍵或「先不要」關閉）；Web 建置的深層連結需要 SPA fallback（見上）；桌面寬螢幕置中 480px 手機畫框，深色模式外圍背景同步改為 `#070D0D`。
- **依賴精簡**：`package.json` 只保留實際使用與 Expo Router 必要的套件，已移除 `create-expo-app` 預設模板的 `@expo/ui`、`expo-symbols`、`expo-glass-effect`、`expo-image`、`expo-device`、`expo-web-browser`，以及本專案未使用的 `react-native-reanimated`、`react-native-worklets`、`react-native-gesture-handler`（Expo Router 的預設 native stack 不需要它們）；套件管理只用 npm，僅保留 `package-lock.json`（已移除 `bun.lock`；`expo-doctor` 19/20，唯一未過為 `expo-audio` 的 `expo-asset` peer dependency 警告，該套件已由 `expo` 間接提供，不影響建置與執行）。

### 驗證結果（Expo 版）

```powershell
cd mobile
bun test                                         # 186 pass / 0 fail、251,907 expect() calls（15 個測試檔；aiText.test.ts 覆蓋 Markdown／LaTeX 清理，questionFigure.test.ts 覆蓋附圖 schema 白名單／裁切／錯誤元素丟棄，aiQuestions.test.ts 含 AI 附圖解析與提示詞，customQuestions.test.ts 含附圖保存／編輯保留／舊資料安全忽略；AI 問答另有 aiAsk.test.ts；friends.test.ts 以 Web Crypto 產生 RS256 JWT／mock JWKS 測試 Firebase 登入驗證、名片／好友邀請／讀書提醒與限制 handler，以及背景通知選取／去重；sharedBanks.test.ts 測共享題庫、KV 管理員名單（admin:emails／admin:uids、大小寫與逗號／換行解析）／/api/admin/me 與 admin API；exams.test.ts 23 萬餘次斷言涵蓋 2923 題與選項清理、examQuiz.test.ts 含全部題數原卷順序）
npx tsc --noEmit                                 # 0 errors
npx expo-doctor                                  # 19/20（唯一未過：expo-audio 的 peer dependency expo-asset 警告；套件已由 expo 間接提供，不影響建置與執行）
npm run export:web                               # expo export + fix_pages_assets + attach_cloud_bank（dist-web/bank）
npx expo export --platform android --platform ios      # 產生 Hermes bundle，驗證原生打包（非 APK）

# 在 repo 根目錄執行：Playwright E2E（Chromium 480×940、SPA fallback、自動計算當天會考倒數）
python tools/validate_expo.py --shots docs/screenshots-expo
```

- **Playwright E2E（`tools/validate_expo.py`）**：以 Chromium 480×940 手機視窗載入 `dist-web/`（自訂靜態伺服器對深層路徑 fallback 到 `index.html`），**最新一輪 693 項全數通過（未加 `--shots`；加 `--shots` 時截圖另存 `docs/screenshots-expo`，依抽題分支總數會略異）、console 錯誤 0 則**（AI 測試故意觸發的 mocked HTTP 401 與網路中斷已在記錄 console 前濾除）；截圖寫到 `--shots` 指定的資料夾（未指定時寫到暫存資料夾）。**AI 問答助教**：`/me → menu-ai-settings` 進入 `/ai-settings` 驗證已載入 DeepSeek／deepseek-chat／已填金鑰、清空金鑰儲存顯示「請填寫 API 金鑰」、切換 `deepseek-reasoner` 模型 chip、顯示／隱藏金鑰、逾時改 180 秒後儲存到本機 `capreview.ai.v1`；`chapter/math-7-1-1` 的「問 AI 助教」開啟複習對話 sheet，驗證模型與複習 context 提示、快速提問填字、送出時帶 `model: deepseek-reasoner`／`Authorization: Bearer sk-e2e-ask-key`／`模式：章節複習`／`科目：數學`／`本章摘要`／`重點整理`、顯示 AI 回覆、追問保留 `system/user/assistant/user` 對話歷史、清除對話回空狀態；章節測驗 `/quiz/run` 的「問 AI」按鈕開啟測驗對話，驗證 context 含`模式：測驗中`／`目前題目`／`選項：`／`尚未公布答案與解析`且不含官方解析，回覆顯示後仍停留在測驗頁（截圖 `ai-settings.png`、`ai-ask-review.png`、`ai-ask-quiz.png`）。**AI 純文字**：AI 出題／問答請求的 system prompt 含「不要使用 Markdown」「LaTeX」等限制；mocked AI 問答回覆含 `**先移項**` 與 `$$\frac{1}{2}$$`，畫面驗證顯示「先移項」、`x = 4`、`1/2` 且不含 `**`／`\frac`／`$`；mocked AI 出題解析含 `**1 和 7**` 與 `x^2`，儲存後驗證為 `x²` 且無 Markdown／LaTeX 殘留。**AI 題目附圖**：mocked AI 回應第一題含 `figure` 數線（10 個元素、藍色 7 與圖說「圖(一) 數線」）；驗證 system prompt 含 `figure`／`diagram`／`polyline` 繪圖指示、成功解析並存入 `customQuestions[0].figure`、題目卡顯示「附圖」標籤與 SVG、3 題我的題庫練習中出現附圖題目並由 `QuestionFigure` 正常渲染，另一題無 `figure` 時不強加附圖（截圖 `bank-filled.png`、`bank-practice.png`、`bank-result.png`）。**AI 出題其他提示**：AI 出題 sheet 顯示「其他提示（選填）」欄位、最多 300 字提示與字數統計；按「請 AI 為題目加上附圖」chip 會填入畫圖要求，再填入「多用生活情境題，並加強計算步驟」後驗證失敗與成功請求的提示詞都含「其他提示：多用生活情境題，並加強計算步驟」，成功後清空欄位並新增題目（截圖 `bank-ai-sheet.png`）。**地理圖解**：`geography-7-1-3` 顯示臺灣地形圖（真實海岸線、地形區塊、引線標註、高度軸剖面圖與編號圖例）、`geography-8-1-2` 顯示裁切至真實國土的中國氣候分布圖（37 條以上 SVG 路徑、秦嶺—淮河與臺灣／海南標示）與三欄圖例、`geography-7-1-5` 顯示全寬雙軸氣候圖（0–600 mm／−30–40°C 圖例、年雨量與年溫差）及等高線、氣壓風帶、季風、氣候判別表，`geography-8-2-2` 顯示南亞地形、季風與氣候圖。流程包含：首頁倒數「143 天／5 月 15 日（六）」、每日任務與 6 冊進度 → 複習 tab 領域篩選（只留生物／理化／地科）→ 科目頁 30 章 → 章節列表書籤收藏／章節頁 visit 記錄（`studied`、`daily.read`、`streak`）→ 下一章與 TopBar 返回 → tab 切換重設堆疊 → 重新整理後狀態保留；章節測驗練習模式故意答錯（「答錯了，正確答案是 X」、解析、錯題本、作答鎖定）→ 第 3、4 題答對 → 75% 結果頁（錯題檢視）→ 再測一次四題全對 → 100% 結果頁；模擬模式「九下 × 數學」5 題（選答不顯示解析、計時器跳動、進度條、交卷前錯題本與 `daily` 不變）→ 交卷 → 80% 結果頁；未完成測驗返回後的續答卡與續答完成；錯題本非空清單（卡片預設隱藏答案與解析，點一下才展開，再點可收合）→ 錯題複習答對 → 自動清除 → 空狀態；搜尋提示、`絕對值` 建議、gold 底命中標記、多關鍵字 AND、無結果、清除、點結果進章節再返回保留查詢；我的學習三統計、今日任務詳情、最近測驗、課綱說明（9 科／222 章／888 題）；收藏頁移除至空狀態；重設底部 sheet 取消保留資料 → 確認清除 → toast 與首頁歸零；**歷屆試題**：總覽 2923 題與附圖說明、年度切換、115 國文卷「附圖」標籤（q1 無圖對照）、115-chinese-3 原卷圖顯示且 `<img>` 解碼成功 → 過時 note 隱藏 → 圖片選項提示與「正確答案：D」→ 點圖開 `exam-image-modal`（100% → 150% → 200% 寬度加倍 → 縮小 → 關閉）、115-natural-45 原卷選文＋原卷題目雙圖與選文圖 Modal、103-chinese-1 掃描頁面圖（第 2 頁）、章節頁會考列縮圖且不顯示解析；英語填空底線 115-english-2 `Rita ______ her dogs`（無殘留 U+2006）、數學根號 115-math-3 `若 √504 的最簡根式為 a √b`、上標編譯 115-math-7 `4x² − 3x − 5`（頁面無 `<sup>`）與解析 `(4x² − 3x − 5)`（無 `4x^2`）、115-math-3 解析 `504 = 2³ × 3² × 7`（無 `2^3`）、104-math-6 選項 `−6x² + 4x`、自然下標 115-natural-19 `CH₄`／`CO₂`（頁面無 `<sub>`）；**刷歷屆試題與章節加入歷屆**：`/quiz` 設定頁與 `/exams` 分頁入口 → `/exams/quiz` 年度 × 科目 × 題數篩選（115 年・自然 50 題可抽 10 題）→ `/quiz/run?from=exam`（會考題・練習模式、原卷 A–D 順序、`retrySpec`）→ 答錯一題顯示解析並記入錯題本 → 其餘答對 → 9/10 結果頁與會考錯題卡（含原卷圖）→ 再測一次重建同範圍 10 題 → 再回 `/exams/quiz` 確認「題數」提示「選『全部』依原卷順序出題；其他題數隨機抽題」與 chip「全部（原卷順序）」，選 115 年・自然・全部（原卷順序）後摘要為「115 年會考・自然」「可抽 50 題・本次抽取 50 題」，開始後 session 50 題順序等於原卷 1～50 題（`retrySpec.count == 0`、選項皆原卷 A–D），頁面顯示 `1 / 50` 與「自然・第 1 題」（截圖 `exams-quiz-setup-all.png`）→ 錯題本顯示會考標籤與原卷連結；章節 `english-9-1-1` 勾選全部 2 題歷屆加入章節測驗（4＋2＝6 題）→ 混合作答（圖片選項會考題顯示原卷圖、提示與 A–D 字母卡）→ 6/6 結果與章節 `retrySpec`；**章節深入解析與觀念對照表**：`history-8-1-6` 顯示「深入解析 5 則」（條約體系、自強運動、戊戌變法、庚子後新政、改革到革命）與「觀念對照表 2 表」（清末三大改革對照表：自強運動／戊戌變法／庚子後新政；清末重要條約對照表），並抽樣檢查 9 科代表章節（國語文／英語文／數學／歷史／地理／公民與社會／生物／理化／地球科學）皆顯示深入解析與至少 1 張對照表，表格可左右滑動；**深色模式與答題音效**：我的「外觀與音效」切換深色 → `capreview.ui.v1` 儲存 `{theme:'dark',sound:true}`、頁框／卡片即時套用深色、首頁維持深色、重新整理後仍為深色 → 章節頁與作答頁深色截圖 → 作答時攔截 `HTMLAudioElement.play`：第 1 題答對立即播放 `correct.wav`，並出現 `correct-effect`／`correct-burst`（12 顆粒子）與「+1」徽章；下一題答錯播放 `wrong.wav` 且不顯示答對特效 → 關閉答題音效後再次答錯不播放音訊 → 切回淺色即時生效（特效截圖 `dark-quiz-celebrate.png`）；**自訂讀書計畫與桌面小工具預覽**：首頁空狀態 CTA → `/plan`（月曆、會考倒數、小工具說明）→ 新增數學（3 章／25 題）→ 新增英文（0 章／10 題，只寫題）→ 編輯數學為 4 章 → 刪除英文（先取消再確認）→ 月曆選明天新增國文（1 章／10 題）→ 「接下來的安排」顯示兩天 → 首頁今日計畫卡顯示 `1 科・讀 4 章・寫 25 題` 與依實際 `daily.read`／`daily.answered` 計算的進度 → 按播放鈕啟動 `數學・今日計畫 25 題` 練習（25 題皆 `math-*`、`/quiz/run`）→ 回 `/plan` 清除全部（確認文案說明不影響已複習章節）→ `plan.days` 為空、學習紀錄保留、小工具預覽與空狀態同步；`chapter/nope` 找不到頁；桌面 1440×900 外圍 `#E7E1D4`、480px 置中畫框與陰影；**雲端題庫與我的題庫（1.4.0）**：`exams/q/115-chinese-3` 的資源請求包含 `/bank/manifest.json`、`/bank/curriculum.<hash>.json`、`/bank/exams.<hash>.json` 與 `/bank/img/...`，且不再請求 `/assets/exams-atlas/`；`/quiz → go-mybank` 進入 `/mybank` 空狀態、tab 高亮測驗 → 手動出題驗證（空白題幹顯示「請輸入題目」）→ 填數學／主題／題庫「數學複習」／題幹／四選項／正解 C／解析並儲存 → 卡片預設只顯示題幹與「點一下查看選項、答案與解析」（無「✓ 正確答案」與解析）→ 點一下展開顯示「C. 4　✓ 正確答案」與解析 → 再點可收合 →「開始練習（1 題）」→ 編輯題目與正解改 B，`createdAt` 保留、`updatedAt` 遞增 → AI 出題 sheet 選 DeepSeek preset 自動帶入 `https://api.deepseek.com/chat/completions`／`deepseek-chat`；範圍／主題改為章節勾選清單（初始未選取、開啟顯示數學章節、勾選「數與數線」顯示已選 1 章、切英文科目清單換成英文章節並重置、切回數學重選、收合保留摘要）；題數可自行輸入（預設 3、按 2 快速鈕帶入、輸入 99 顯示「請輸入 1–20 的整數題數」且不呼叫 API、改 6 後按鈕顯示「請 AI 出 6 題」）；逾時時間預設 90 秒（提示 10–600 秒），輸入 5 顯示「請輸入 10–600 的整數秒數」且不呼叫 API，改 120 後清除錯誤；mocked 端點先模擬網路中斷（`route.abort`）顯示「無法連線到 AI 服務：TypeError: Failed to fetch」、提示與「請求端點：https://api.deepseek.com/chat/completions」，可展開（高度 57→76 px）；接著回 HTTP 401 長錯誤（`invalid api key`、`authentication_error`、`invalid_api_key`）直接顯示完整訊息且不新增題目，長訊息有「展開完整錯誤訊息」按鈕（展開後高度 57→133 px、顯示「端點權限」全文，可再收合），第二次成功回 2 題（答案分別為字母 `B` 與數字 `2`），請求含 `Authorization: Bearer ...`、模型、科目、`範圍／主題：數與數線`、難度與 `題數：6`，儲存為 `source:'ai'`／`model:'deepseek-chat'` 且主題帶入「數與數線」，AI 設定（含 `timeoutSec:120`）存於本機 `capreview.ai.v1` 不在同步 state；AI 出題表單可填「儲存到題庫」=「AI 衝刺」，AI 題目寫入該 `bank` → 題庫進度初始 0%（已寫 0/3、正確率 0%）→ 題庫 chips「AI 衝刺（2）」「數學複習（1）」篩選只顯示該題庫並更新按鈕／進度標題，科目＋題庫可交集（英文＋AI 衝刺顯示空狀態），清除恢復全部 3 題 → 選取模式（工具列、逐題勾選、全選目前、隱藏編輯鈕）→ 把 1 題放進新題庫「段考複習」並驗證只顯示該題與新標籤 → 再以選取模式選取目前題庫並放回現有題庫「數學複習」→ 還原全部 3 題與原題庫 chips → 科目篩選（英文顯示空狀態）→ 開始練習 `?from=bank`（3 題，全部 `custom-*`）→ 第一題故意答錯進錯題本（練習解析中的「故選 X」會依本題打亂後的選項順序自動改寫）、其餘答對 → 回到我的題庫確認題庫進度條顯示 67%（已寫 3/3、正確率 67%、bar 寬度比例約 0.67）→ 結果頁 2/3、自訂 `retrySpec`、錯題卡顯示「我的題庫／自訂題目」且不因無章節而 crash → 再測一次重建 3 題 → 刪除手動題（先取消保留、再確認軟刪除，剩 2 題 AI 題）→ 開 `math-7-1-1` 章節頁顯示「自訂題目 2 題」與按鈕「本章＋自訂（6 題）」→ 開始測驗後 6 題含章節 4 題與 2 題同科目自訂題目、`retrySpec` 記錄 `customIds` → 測驗中開啟右上角筆記 sheet，空白儲存顯示驗證錯誤，輸入並儲存後 `capreview.notes.v1` 建立 1 則含 `sessionId`／測驗範圍的筆記，重新打開載入原文、修改後仍為同 1 則 → 前往「我的」確認 `menu-notes` 顯示數量 1 → `/notes` 列出該筆記、新增手動筆記（空內容驗證、標題／內文儲存）、從筆記頁修改測驗筆記、刪除手動筆記（先取消保留、再確認移除，剩 1 則）→ 我的頁 `menu-mybank` 顯示數量 2；**我的吉祥物（1.5.1 更新）**：`/me → 我的吉祥物` 進入 `/mascot` 空狀態（上傳按鈕、0/8 音效與圖片）→ file chooser 上傳 `icon.png` 後舞台顯示並解碼成功（`mascot-main-image`）→ 一次多選 `correct.wav`／`wrong.wav`／`tap.wav` 三個音檔，音效卡顯示 3/8 與三個檔名 → 一次多選 `icon.png`／`splash-icon.png` 兩張點擊圖片（2/8）→ 攔截 `HTMLMediaElement.play` 驗證點一下吉祥物播放第一個音效並顯示 `icon.png`，第二下切到 `wrong.wav`＋`splash-icon.png`，第三下切到 `tap.wav`＋`icon.png`（已點 3 次）→ `capreview.mascot.v1` 存 image＋3 sounds＋2 reactions（不含 blob URI）→ 移除第一個音效後清單剩 2 個且中繼資料同步 → 重新整理後吉祥物圖片、兩個音效與兩張點擊圖片由 IndexedDB 還原，點一下播放 `wrong.wav` 並顯示 `icon.png`。**懸浮吉祥物（各頁面顯示）**：`/mascot` 設定頁顯示懸浮開關（預設已開啟）且不在設定頁重複顯示 → 切到首頁出現去背 `floating-mascot`（背景透明、無圓形底卡、無關閉鈕）與上傳圖片 → 點一下播放音效並顯示 `floating-mascot-reaction`、第二下切換不同點擊圖片 → 以滑鼠拖曳到新位置且 `capreview.mascot.overlay.v1` 記錄新比例座標 → 切到複習頁與我的頁仍顯示且位置一致 → 回到 `/mascot` 設定頁按懸浮開關關閉（狀態「已關閉」、`enabled:false`），回首頁不再出現 → 再進設定頁重新開啟並重設位置回預設座標（縮放 100%）→ 放大鈕→110%、縮小鈕→100%、按「大 135%」預設且 prefs `scale:1.35` → 回首頁懸浮吉祥物實際寬度由約 64px 放大到約 86px → 最後再從設定頁關閉避免影響後續流程。**共享題庫（登入限制＋管理後台，1.4.0 更新）**：未登入在 `/mybank → 上傳我的題庫` 只看到「上傳題目前需要先登入」登入提示（無標題／題目輸入框、無送出按鈕、不建立任何本機憑證）→ 以 Playwright 攔截 `/api/shared-banks*` 與 `/api/admin/shared-banks*` 模擬 KV API：未登入公開廣場可載入兩份題庫（無「我分享的」與刪除鈕）、關鍵字搜尋、科目篩選、空搜尋狀態、匯入他人 2 題（`source:'shared'`／來源標題、標籤「共享・同學的英文題庫」、總數 4 題）、重複匯入不新增；`/admin` 不顯示 tab bar，錯誤管理員金鑰顯示 401 錯誤，正確金鑰登入後顯示統計（總分享 2／公開中 2／已隱藏 0／總題數 4／分享者 2）與帳號 email／UID、金鑰只存 `sessionStorage`；後台搜尋（名稱／作者／email）、查看完整題目與解析、隱藏題庫（統計更新、公開廣場不再顯示）、重新載入後由 `sessionStorage` 自動恢復登入、篩選已隱藏、恢復公開、刪除先取消再確認（永久移除、統計更新）、登出清除 session；真實 Google 登入流程未以 Playwright 自動化（以 handler 單元測試與 live API 401/管理 API 實測涵蓋）。**線上分類共用＋整本離線題庫上傳（1.5.1 更新）**：`/mybank` 載入線上共享題庫分類（含帳號自己的線上題庫），篩選 chips 出現線上專屬分類（數量 0，點選顯示引導空狀態）→ 新增手動題目自動帶入所選線上分類 `bank` → 上傳我的題庫表單改為整本離線題庫 chips（不再有逐題勾選／科目選題清單）→ 預設所選離線題庫的線上名稱與標題唯讀沿用 → 選既有帳號分享（同名離線題庫）更新時送出整本題庫、payload 不含 `bank` → 切換不同離線題庫更新標題與科目 → 選「未分類」需填新名稱、成功後本機未分類題目移入該分類並同步線上分類目錄與 `capreview.bankCatalog.v1` 離線快取；共享廣場匯入的題目 `bank` 與 `sourceTitle` 同為原題庫名稱。**管理員 Google 帳號（KV 名單）**：另以獨立瀏覽器 context 寫入 Firebase 持久化使用者並攔截 `/api/admin/me`、`/api/admin/shared-banks*`：管理員帳號在「我的」看到「共享題庫管理後台」入口（`/api/admin/me` 帶 Bearer token 回 `{admin:true}`），進入 `/admin` 自動以 Bearer token 載入統計且不呼叫 `X-Admin-Key`；非管理員帳號不顯示管理入口、`/api/admin/me` 回 `{admin:false}`，開啟 `/admin` 顯示「僅限管理員帳號進入」與「此帳號沒有管理員權限」、保留重新驗證按鈕與網頁版金鑰備援（截圖 `admin-account-denied.png`），管理 API 帶 Bearer token 收到 403。 同一已登入 context 另驗證線上分類共用與整本離線題庫上傳（詳見上方「線上分類共用＋整本離線題庫上傳」）。 **好友與名片（登入限制＋已登入 UI，1.4.0 更新）**：未登入從 `/me → menu-friends` 進入 `/friends` 只顯示「先登入 Google 帳號」登入提示（有「使用 Google 帳號登入」按鈕、無名片或好友內容，截圖 `friends-login-gate.png`）→ 另以獨立瀏覽器 context 在 IndexedDB 寫入 Firebase Auth 的持久化使用者（不需真實 Google 登入）並以 Playwright 攔截 `/api/friends*` 模擬後端，驗證已登入 UI：`/me` 的「好友與名片」徽章為未讀提醒 2＋好友邀請 1＝3、GET 帶 `Bearer fake-access` → 好友頁顯示自訂名片（好友代碼 ALIC-E234，列上有「點一下複製」與複製圖示）、好友阿博、邀請小美、等待大衛、提醒清單（2 則未讀、已讀標記）與 tab「我的」高亮 → 點擊好友代碼列後 `navigator.clipboard.readText()` 為 `ALIC-E234`、toast 顯示「已複製好友代碼 ALIC-E234」、列上變成「已複製！」（截圖 `friends-code-copied.png`） → 編輯名片先驗證空白暱稱（不呼叫 API）再送出名稱／狀態／頭像／主題（PUT 內容正確、名片即時更新）→ 好友代碼輸入自動格式化為 XXXX-XXXX、無效代碼本地錯誤、有效代碼送出（pending 加入等待列）、互相邀請自動成為好友（accepted）、未知代碼顯示後端錯誤 → 接受小美、取消大衛邀請 → 好友名片 sheet → 提醒阿博（預設訊息、快速訊息 chip、自訂內容皆驗證，POST 內容正確）→ 單筆標記已讀（2→1）→ 全部已讀（沒有未讀）→ 移除小法（先取消保留、再確認後 DELETE 並關閉 sheet）→ 回 `/me` 重新取得 overview、徽章清零；全程所有 API 呼叫都帶 Bearer token，只有刻意測試的 404 與偽 token Firestore 400／offline 警告被濾除，無其他 console／page error。真實 Google 登入 popup 與原生已登入好友 UI 未自動化，API 由 `friends.test.ts` handler 測試與 live 401 實測涵蓋。 Web 版好友頁的「背景通知」卡片顯示「Web 版不支援背景通知」與「僅 Android App」，無切換按鈕（`friends-notify-card`）。
- **原生打包（JS bundle）**：`npx expo export --platform android --platform ios` 成功產生 Android 與 iOS 的 Hermes bytecode bundle（各約 3.6 MB），代表原生端的模組解析、匯入與 JS 打包沒有錯誤。
- **Android release APK 建置**：以本機 Android SDK（platform `android-37`、build-tools `37.0.0`、NDK `27.1.12297006`、CMake `3.31.6`）與 OpenJDK 25 直接執行 `gradlew :app:assembleRelease`（`reactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64`），**建置成功**。正式簽章版產物為 `dist/CAPReview-production.apk`（**98,424,365 bytes，約 93.9 MB**，SHA-256 `F2726BB43AE70486B945D6C99177DC96B570566D0541C5E39EE88FC9EA5262EF`，versionCode 8／versionName 1.5.1，1452 個 zip 項目；JS bundle 4,756,176 bytes，含 AI 純文字輸出清理（禁止 Markdown／LaTeX）、AI 出題結構化附圖（`QuestionFigure` 繪圖與題庫／作答／錯題／結果頁顯示）、AI 出題「其他提示」欄位、複習／測驗中的 AI 問答助教與 `/ai-settings` 模型／API 金鑰設定、27 張地理圖解的 Natural Earth 真實海岸線／地形區／氣候區細節地圖、全寬雙軸氣候圖、Google 登入上傳、好友與名片、好友代碼點擊複製（expo-clipboard）、讀書提醒、管理後台、刷歷屆「全部」原卷順序與 1.5.0 背景通知（自訂入口、expo-notifications／background-task），四種 ABI 各 27 個 `.so`，APK 內只剩 15 個 WebP（圖示等）與 3 個音效 WAV，**不再包含** 120 張圖集與 60 張 103 年掃描頁，較 1.3.0 的 133,760,190 bytes 減少 35,568,661 bytes／約 26.6%）。以維護者私人 release 簽章金鑰簽署（金鑰與密碼不由本儲存庫提供）；`aapt2 dump badging`：package `tw.capreview.app`、versionCode 8、versionName 1.5.1、minSdk 24、targetSdk 36、compileSdk 37、launchable-activity `tw.capreview.app.MainActivity`。**注意**：若 `assets/` 或靜態匯入的圖片有增刪，增量建置前要先刪除 `android/app/build/generated/res/react/release`（或 `gradlew :app:clean`），否則 `createBundleReleaseJsAndAssets` 會保留已移除的舊資源；本次從 1.3.0 更新時就曾因舊圖集仍留在 `generated/res/react/release` 而只縮到 130.3 MB，清除後才得到 97.4 MB。先前的 debug 簽章版本保留於 `dist/CAPReview-expo-release.apk`（僅供舊機測試）。
- **EAS 雲端建置（expo.dev）**：`npx eas-cli build -p android --profile production --non-interactive --wait` 在 EAS Build 上**建置成功**（build ID `6325f440-4d6b-4ddc-a6bd-3155fecaff92`，<https://expo.dev/accounts/ipig/projects/capreview/builds/6325f440-4d6b-4ddc-a6bd-3155fecaff92>），產物下載為 `dist/CAPReview-production-eas.apk`（**101,454,871 bytes，約 96.8 MB**，四種 ABI 各 26 個 `.so`，1420 個 zip 項目，versionCode 6／versionName 1.4.0，SHA-256 `7D085043CDB241944CDC405665475C768ACD9216DDB4C621F3F8D4D1FDE6E8C3`，artifact：<https://expo.dev/artifacts/eas/c4Em96U7Y67JqtLZpnwuO6XJogDzXhUpaPFu_YWZ5ns.apk>）。與本機 APK 同樣已移除 120 張圖集＋60 張 103 頁面（EAS 上傳的專案封存僅 2.1 MB，先前含圖集時約 33.9 MB），APK 內只剩 15 個 WebP、3 個 WAV、JS bundle 4,271,816 bytes；`aapt2 dump xmltree` 確認 manifest 仍含 `tw.capreview.widget.StudyPlanWidgetProvider`。EAS 使用 Expo 伺服器管理的 remote Android 簽章設定，與本機 release 簽章不同，兩者不可互相覆蓋安裝；使用哪一個版本散布，就在 Firebase 登錄對應的簽章指紋。此 EAS Build 為 1.4.0 基礎包（runtime `1.4.0`），最新 EAS Update 為 group `27905366-312a-4167-9e62-32441f2ba62d`／Android update `01a2adef-239f-7ccb-836a-5eaa86840aa4`（runtime `1.4.0`、31 Android assets、訊息 `Add friends, custom name cards and study nudges (1.4.0)`；好友／名片／讀書提醒、刷歷屆「全部」原卷順序、選項清理、登入限制、題目勾選與管理後台皆為 JS＋雲端題庫／Cloudflare 後端功能，透過 OTA 推送給已安裝 1.4.0 APK 的裝置，無需重新建置原生包）。 **1.5.0 EAS 雲端建置**（build ID `89b254a7-13e2-4070-9e40-2254c0d2960a`，<https://expo.dev/accounts/ipig/projects/capreview/builds/89b254a7-13e2-4070-9e40-2254c0d2960a>）已**建置完成**，產物下載為 `dist/CAPReview-production-eas.apk`（**102,177,821 bytes，約 97.4 MB**，四種 ABI 各 27 個 `.so`，1451 個 zip 項目，versionCode 7／versionName 1.5.0，SHA-256 `BA3FD342945A4709D8575198466D9FABBEC2721B48D4EA547C97DDA5E1EDAD34`，artifact：<https://expo.dev/artifacts/eas/rQ7GjtKSvEvmva8siVv9p-MKByGI1QQ87JaAC3Qoqtk.apk>；內嵌 JS bundle 4,512,348 bytes、15 個 WebP、3 個 WAV、manifest 含 `POST_NOTIFICATIONS` 與通知服務，使用 Expo remote 簽章，與本機 release APK 簽章不同不可互相覆蓋）。此 EAS 包為 runtime `1.5.0` 基礎包，首次啟動會透過 OTA 取得最新 runtime `1.5.0` EAS Update（group `c6c5d424-5cac-49b0-9bbc-84e18e1cc5ca`／Android update `01a2ae38-b65f-7fa2-9c61-2a4f0720c9cb`，含未登入頁背景通知狀態修正）；1.5.0 內嵌 bundle 已含自訂入口、背景工作與通知套件。先前 1.4.0 EAS 建置（`6325f440-…`、101,454,871 bytes）已被此版本取代。 **1.5.1 EAS 雲端建置**（expo-clipboard 好友代碼複製）已**建置完成**：build ID `d2315ac4-e0cf-4e27-bc9c-f06068588e75`（<https://expo.dev/accounts/ipig/projects/capreview/builds/d2315ac4-e0cf-4e27-bc9c-f06068588e75>），產物下載為 `dist/CAPReview-production-eas.apk`（**102,205,601 bytes，約 97.5 MB**，四種 ABI 各 27 個 `.so`，1452 個 zip 項目，versionCode 8／versionName 1.5.1，SHA-256 `0C9DC33D5C9AC479DF2E6170D3411E980E8A54D80ED4CCBCB30D4791EAC47F4E`，artifact：<https://expo.dev/artifacts/eas/5p3EBmEBaZFffFu5gkl4Cjus-Zkof4jerNsrwwsP240.apk>；內嵌 JS bundle 4,523,336 bytes、15 個 WebP、3 個 WAV、manifest 含 `POST_NOTIFICATIONS` 與通知服務、dex 含 `expo/modules/clipboard`，使用 Expo remote 簽章，與本機 release APK 簽章不同不可互相覆蓋）。此 EAS 包已是 runtime `1.5.1`，已包含 1.5.1 好友代碼複製與背景通知；最新 runtime `1.5.1` EAS Update 為 group `1e001e55-b9ef-4dbe-81d5-b79bbe0db825`／Android update `01a2c644-0570-7da5-bf11-e9b7171f79b3`（訊息 `Disable Markdown and LaTeX in AI answers and generated questions (1.5.1)`；先前更新為 `2e2129c4-955d-4e58-8392-1e976e2c713c`／`01a2c626-aea6-7832-a6ff-c38b20d54250`（AI 出題結構化附圖）、`974d91d6-a7d0-47f3-b233-44401d0aa575`／`01a2c248-f6dd-7eaa-8bd9-02fb8f7585bf`（AI 出題其他提示）、`7e97e40a-f55c-402b-addb-fc5bd84d3d54`／`01a2c0fd-21d8-73c7-9082-eb8137b004c1`（AI 問答助教與 `/ai-settings`）、`4e4bca53-ca18-42fc-ae0d-0e2a1291ec37`／`01a2bd91-2125-7e3d-8e7a-767ec1da760b`（氣候圖圖例與 0–600 mm 圖說）、`402bd0d3-a014-4cfb-a743-d90bc71592d2`／`01a2bd86-3dc8-770a-8244-838b46f77a38`（Natural Earth 地理細節地圖）、`d74c08c7-f5d3-481f-80f9-75375896261d`／`01a2bbe8-1a4f-7dba-b98e-b18618a0dd97`（新增 27 張地理圖解）與 `179bc60e-2bf8-41d3-ad84-57df3552514d`／`01a2b599-403f-725a-9d67-bacd215336b9`、`69ff78b4-28b6-4e3f-a520-0cb32d4bbf9a`／`01a2b57a-94f7-7f0e-9445-34da93165ce8`、`e2194c57-c594-4f41-8c79-e7eed7fb4c38`／`01a2b38a-e925-7915-85cf-7e67f204347e` 與 `02934ad2-1735-41de-a77e-566fd5d81715`／`01a2b05c-0da5-7ee5-bcb7-22226a3bac1c`）。先前 1.5.0 EAS 建置（`89b254a7-…`、102,177,821 bytes）與 1.4.0 EAS 建置（`6325f440-…`）已被此版本取代。
- **讀書計畫與桌面小工具原生測試（1.3.0，Android 16、x86_64、1080×2400）**：以最新 `dist/CAPReview-production.apk` `adb install -r` 覆蓋 1.2.0（versionCode 4 → 5）後，以 `adb`／uiautomator 實測：首頁顯示「今日讀書計畫」卡片與「安排今日計畫」→ 進入 `/plan` 顯示月曆、會考倒數 141 天與小工具說明 → 新增「數學 2 章／20 題」、再新增「英文 1 章／10 題」→ 小工具快照同步成功（於 Pixel Launcher 長按 → 小工具 → CAPReview 拖到桌面，預設 `4 × 2` 可調大小）：實際顯示「12/25 週五／今日讀書計畫／2 科・讀 3 章・寫 30 題／距會考 141 天」、兩列科目與「已讀 3/3 章・已寫 0/30 題 →」；點一下小工具以 `capreview:///plan` 直接開讀書計畫頁；清除全部計畫後小工具即時變成「尚未安排，點一下開始規劃」與引導文字，無需重開 App。過程中修掉兩個只在真機出現的問題：`android.view.View` 不允許被 AppWidgetHostView inflate（改用 `ImageView` 作分隔線與色條）以及列數未先全部隱藏導致預覽佔位列殘留（每次更新先 `hideAllRows`）。release R8 建置後本地模組仍正常註冊與同步，logcat 無 `FATAL EXCEPTION`、無 `InflateException`；小工具截圖見 `docs/screenshots-expo/native-plan-widget.png`。
- **雲端題庫／我的題庫原生測試（1.4.0，Android 16、x86_64、1080×2400）**：以 `dist/CAPReview-production.apk`（versionCode 6／1.4.0）`adb install -r` 覆蓋 1.3.0 後啟動：首次啟動成功從 `https://capreview.pages.dev/bank` 下載 manifest、兩份 JSON 與建立本機快取，首頁正常載入 222 章統計。開飛航模式（`cmd connectivity airplane-mode enable`）強制停止再開，首頁仍由 `capreview-bank/` 快取完整載入（不依賴網路）；關閉飛航後以深層連結 `capreview:///exams/q/115-chinese-3` 開啟題目，原卷題目圖片改由 `/bank/img/exams-atlas/...` 成功載入（截圖 `native-cloud-exam.png`）。`capreview:///mybank` 開啟「我的題庫」空狀態、標題與提示正常；手動出題 sheet 可開啟並顯示科目、主題、題幹、四選項與解析欄位；AI 出題 sheet 可開啟 preset 並在未填金鑰時按「請 AI 出 3 題」顯示「請填寫 API 金鑰」驗證錯誤（未使用真實金鑰呼叫外部 AI）。logcat 無 `FATAL EXCEPTION`、無 JS error。 最新選項清理部署後（雲端題庫 `4a10407e96f497f0`）再以同一 APK 實測：啟動後等待背景下載、強制停止再開，深層連結 `capreview:///exams/q/115-social-21` 的選項 D 已只顯示「《臺灣總督府公文類纂》」（uiautomator 無「圖(八)志：」「類纂：」字樣），背景更新與下次啟動生效流程正常。 最新「全部題數原卷順序」APK（`4F1FC889…`）安裝後以 `capreview:///exams/quiz` 實測：畫面「題數」提示為「選『全部』依原卷順序出題；其他題數隨機抽題」、chip 為「全部（原卷順序）」；依序點選 115、自然、全部（原卷順序）後摘要顯示「115 年會考・自然」「可抽 50 題・本次抽取 50 題」，按「開始刷題」進入作答頁顯示「115 年會考」「自然・第 1 題」「1 / 50」（截圖 `native-exam-all-order.png`），logcat 無 `FATAL EXCEPTION`。 最新好友功能 APK（`EEE14111…`、bundle 4,390,708 bytes）安裝後以 `capreview:///friends` 實測：未登入顯示「先登入 Google 帳號」登入提示與「使用 Google 帳號登入」按鈕，底部 tab「我的」高亮，無好友卡片或名單（截圖 `native-friends-login.png`）；logcat 無 `FATAL EXCEPTION`。 1.5.0 背景通知 APK（受測建置 `FDF40CA1…`；最終交付 `73B9216E…` 僅修正未登入頁的背景通知狀態載入，`versionCode 7`、bundle 4,512,332 bytes）安裝後於 Android 16 模擬器實測（`adb shell pm grant tw.capreview.app android.permission.POST_NOTIFICATIONS`）：`capreview:///friends` 未登入提示頁下方出現「背景通知」卡片（「未開啟」／「開啟背景通知」）→ 點「開啟背景通知」後狀態變「已開啟」、按鈕變「關閉背景通知」並出現「傳送測試通知」；`dumpsys jobscheduler` 可見 `androidx.work.systemjobscheduler@tw.capreview.app/androidx.work.impl.background.systemjob.SystemJobService` 週期工作已排入 → 點「傳送測試通知」後 `dumpsys notification` 顯示 `pkg=tw.capreview.app`、頻道 `friend-nudges`（好友讀書提醒、importance=4）、標題「📚 讀書提醒測試」與內容，通知欄截圖 `native-background-notify.png`；合併後 manifest 含 `POST_NOTIFICATIONS`、`RECEIVE_BOOT_COMPLETED`，logcat 無 `FATAL EXCEPTION`。實際好友提醒的背景輪詢（WorkManager 最短 15 分鐘）需要已登入 Google 帳號，模擬器未登入故以單元測試（去重／上限）與通知排程／測試通知實測涵蓋。 1.5.1 APK（`2863843D…`、versionCode 8、bundle 4,523,336 bytes）安裝後確認 `versionName=1.5.1`、dex 含 `expo/modules/clipboard`／`ExpoClipboard`；`capreview:///friends` 未登入頁正常啟動，背景通知卡片沿用已保存的「已開啟」狀態，logcat 無 `FATAL EXCEPTION`。原生已登入下的好友代碼點擊複製 UI 未自動化（Web E2E 已驗證實際剪貼簿內容；原生使用同一 `expo-clipboard` API）。 最新本機 APK（`52B9620E…`、98,346,925 bytes、bundle 4,678,732 bytes）安裝後以 `capreview:///mybank` 開啟 AI 出題 sheet，確認「範圍／章節」選取欄位（展開顯示數學「七上」「數與數線」「標準分解式與分數運算」等章節）與「可自行輸入 1–20 題」自訂題數欄位、「逾時時間」欄位（預設 90 秒、提示 10–600 秒）正常顯示；我的題庫卡片預設隱藏答案與解析、點一下可展開（實機 uiautomator 驗證）；另以 `capreview:///me`、`capreview:///about` 確認頁尾顯示 `CAPReview v1.5.1`（舊 `v1.4.0` 已消失），logcat 無 `FATAL EXCEPTION`。 最新地理圖解細節升級版 APK（`29460AF8…`、98,361,593 bytes、bundle 4,693,400 bytes）安裝後清除 App 資料重新下載雲端題庫 `ae1fa0f07756a781`，以 `capreview:///chapter/geography-7-1-3` 與 `geography-8-1-2` 實測：臺灣地形圖（真實海岸線、地形區塊、12 個引線標註、動態三欄圖例與高度軸剖面圖）、中國氣候分布圖（裁切國土的多氣候區塊、海岸線、秦嶺—淮河標示與 3 欄圖例）與全寬雙軸氣候圖皆正常繪製，logcat 無 `FATAL EXCEPTION` 或 JS error。 最新 AI 問答助教版 APK（`A40FAA44…`、98,398,925 bytes、bundle 4,730,732 bytes）安裝後以 `capreview:///ai-settings` 實測 AI 設定頁（供應商 chips、模型 chips 與輸入框、API Key 顯示切換、端點與逾時欄位）正常顯示且底部「我的」tab 高亮；`capreview:///chapter/math-7-1-1` 顯示「問 AI 助教」卡片與 TopBar 星芒按鈕，點擊開啟對話 sheet，未填金鑰時顯示「先設定 AI 模型與 API 金鑰」引導與「前往設定」按鈕，logcat 無 `FATAL EXCEPTION` 或 JS error。實際 AI 回覆以 Playwright mocked 端點驗證；真實供應商金鑰未在模擬器上實測。 最新 AI 出題其他提示版 APK（`7168F1C6…`、98,400,101 bytes、bundle 4,731,912 bytes）安裝後以 `capreview:///mybank` 開啟 AI 出題 sheet，確認「其他提示（選填）」欄位、最多 300 字提示、範例 placeholder 與說明文字正常顯示，logcat 無 `FATAL EXCEPTION` 或 JS error。 最新 AI 附圖版 APK（`2455ADFA…`、98,414,125 bytes、bundle 4,745,932 bytes）安裝後以 `capreview:///mybank` 開啟 AI 出題 sheet，確認「請 AI 為題目加上附圖」chip 與更新後的提示文字正常顯示，logcat 無 `FATAL EXCEPTION` 或 JS error。圖形渲染與題庫／測驗整合由 Web E2E mocked 端點與 `questionFigure.test.ts` 驗證。 最新 AI 純文字版 APK（`F2726BB4…`、98,424,365 bytes、bundle 4,756,176 bytes）內含純文字提示與清理邏輯；Markdown／LaTeX 清理由 `aiText.test.ts`、`aiQuestions.test.ts` 與 Web E2E mocked 端點驗證。
- **共享題庫／管理後台原生測試（1.4.0 更新，Android 16、x86_64、1080×2400，live API）**：安裝重建後的 `dist/CAPReview-production.apk` 後，App 內「我的題庫 → 上傳我的題庫」在未登入時只顯示「上傳題目前需要先登入」與 Google 登入按鈕，沒有上傳表單，符合登入限制。以 `capreview:///admin` 開啟管理後台（底部 tab bar 隱藏），先顯示管理員金鑰登入頁；以 adb 輸入正式 `ADMIN_KEY` 後成功登入 live 後台，顯示五項統計（皆 0）與「目前沒有任何共享題庫」空狀態（live API 實測 `GET /api/admin/shared-banks` 回 200、錯誤金鑰 401、未帶 `ADMIN_KEY` 環境時 503；未登入／無效 token 的 `POST /api/shared-banks` 回 401「請先登入 Google 帳號」）。公開廣場瀏覽與匯入（不需登入）已在前一輪原生測試驗證，API 相容；登入後的實際上傳／勾選題目／更新／刪除 UI 因模擬器沒有可自動化的 Google 帳號未做點擊測試，改由 `sharedBanks.test.ts` 以 Web Crypto 產生 RS256 Firebase ID token（含錯誤簽章／aud／iss／exp／kid 與不同 uid 403）及 admin handler 完整測試，並以 live API 驗證未登入 401 與管理 API。logcat 無 `FATAL EXCEPTION`、無 JS error。最新 1.5.1（線上分類共用＋整本離線題庫上傳＋批次選取放入題庫＋我的吉祥物與跨頁懸浮吉祥物＋地理圖解）APK 重新安裝後以 `capreview:///mybank` 與 `capreview:///mascot` 開啟正常，吉祥物「上傳吉祥物圖片」可開啟 Android 系統文件選擇器（DocumentsUI），實際選取 `mascot-test.png` 後成功顯示「已上傳／目前：mascot-test.png・27.5 KB」，不再出現「請上傳圖片」；去背 PNG 會標記並直接顯示輪廓，懸浮吉祥物改由設定頁開關關閉；設定頁顯示「大小：100%（60–180%）」、縮小／放大按鈕與小 75%／中 100%／大 135%／特大 170% 預設；縮放按鈕／預設可調整 60–180% 大小且座標持久化；logcat 無 `FATAL EXCEPTION` 或 JS 模組錯誤。不再依賴 `expo-image-picker`／`expo-document-picker`，舊 1.5.1 APK 透過 EAS Update 也能正常開啟吉祥物。
- **原卷圖片版原生測試（1.2.0，Android 16、x86_64、1080×2400）**：以 `adb install -r` 安裝 `dist/CAPReview-production.apk` 後執行 `native_exams_smoke.py`，**70 / 70 項通過**、logcat 無 `FATAL EXCEPTION` 也無 `ReactNativeJS` error/warning（本輪新增 5 項深色模式／答題音效檢查：我的頁深色開關、切換後「目前使用深色主題」文案、首頁深色模式可正常渲染、答題音效開關、關閉後「已關閉答題提示音」文案；並新增 2 項章節深入解析／觀念對照表檢查：`history-8-1-6` 顯示深入解析與清末三大改革對照表、`math-7-1-1` 顯示深入解析與數線運算規則整理；作答流程實際使用 `expo-audio` 播放音效亦無 crash 或 JS error；原 1.1.1 的 61 項—刷歷屆試題設定頁、章節加入 2 題歷屆、按鈕「本章＋歷屆（6 題）」、混合測驗 1 / 6 等—全數保留通過）（同一流程在圖集版、英語填空底線／數學根號／解析上標版 APK 都重跑通過；截圖確認圖集裁切在原生 Android 的題目卡片、200% 放大 Modal、原卷選文卡、章節縮圖都正確顯示；章節頁連續捲動後 `dumpsys meminfo` 的 Native Heap 約 142 MB、PSS 約 259 MB，`resizeMethod="resize"` 讓縮圖只解碼成螢幕尺寸）。新增圖表／亂碼回歸檢查：`110-social-36` 題幹「影響」與選項 D「俾斯麥推動國家統一」皆乾淨（無舊版快取亂碼字或尾端黏著 `圖(十六)`）、`105-social-51` 選項無 DF 字型亂碼、`115-natural-37` 圖表卡（`原卷圖表`）正常顯示與可點開放大（見 `docs/screenshots-expo/native-exams-q-social-clean.png` 等最新原生截圖）；先前文字修正檢查：`115-english-2` 顯示 `Rita ______ her dogs` 且無不可見 U+2006、`115-math-3` 題幹顯示 `√504`／`a√b` 且解析顯示 `2³ × 3²`（無 `2^3`）、`115-math-7` 顯示 `4x²` 且無 `<sup>`、`104-math-6` 選項顯示 `−6x² + 4x`、`115-natural-19` 顯示 `CH₄`／`CO₂`（無 `<sub>`）、`112-math-9` 解析顯示 `2ᵃ × 3ᵇ`、`111-natural-11` 顯示 `Iᴬ`／`Iᴮ`（Android 實機字型皆正常顯示，見 `native-exams-q-english-blank.png`、`native-exams-q-math-radical.png`、`native-exams-q-natural-subscript.png`、`native-exams-q-math-letter-sup.png`、`native-exams-q-natural-sup.png`）。完整驗證流程：歷屆總覽顯示 2923 題與「附原卷圖表可點開放大」→ 115 國文試卷出現「附圖」標籤 → 第 1 題（無圖）不顯示「附原卷圖」→ 章節頁會考紀錄列顯示縮圖（`109 年國文第 44 題原卷圖`、`115 年國文第 3 題原卷圖`）→ 第 3 題（`optionsFromImage`）：顯示「附原卷圖」、原卷題目圖卡（`原卷題目`／`點圖放大`）、圖片選項提示與「正確答案：D」、無文字選項、不顯示過時缺圖 note → 點圖開啟全螢幕 Modal（標題「原卷題目」、`100%`、＋／－／✕ 按鈕、`150%` → `200%` → 縮小 → 關閉，見 `native-exams-image-modal.png`）→ 第 25 題：原卷選文圖卡＋原卷題目圖卡＋提示「正確答案：A」，兩張圖都能開 Modal → 103 年國文第 1 題：`103 年原卷頁面（第 2 頁）`掃描頁圖卡與文字選項。原生畫面存於 `docs/screenshots-expo/native-exams-*.png`。
- **Android 模擬器原生測試（舊版 1.1.0，Android 16、x86_64、1080×2400）**：以 `adb install -r` 安裝正式簽章 APK 後，透過 `adb` 操作與螢幕擷取、`android.exe layout --flat --no-idle` 讀取原生元件樹。在 9 科、888 題的新資料集上驗證：科目列表只剩 9 科（健康與體育、藝術已移除）→ 國語文章節頁 → 「測驗本章（4 題）」→ 逐題作答（答對／答錯解析）→ 結果頁（2 / 4、正確率、答對題數、答錯或未答）→ logcat 無 `FATAL EXCEPTION`、無 JS error/warning。較早的完整 104 項原生煙霧測試（含硬體返回鍵、重設 sheet、AsyncStorage 重啟保留等）是在先前的資料集上執行。流程包含：冷啟動首頁（標題、會考倒數、每日任務、`已複習 0 / 318 章`、`連續學習 0 天`、各區塊）→ 複習 tab → 科目頁「國語文」→ 章節頁（摘要／重點整理／解題技巧／常見陷阱／關鍵字）→ 章節測驗練習模式（練習模式標籤、`1 / 2`、四個選項、選答後立即顯示「答對了！」／「答錯了，正確答案是 C。」與解析、下一題、第二題、看結果）→ 結果頁（正確率、答對題數、作答時間、答錯或未答）→ 強制停止再開（AsyncStorage 保留 `已複習 1 / 318 章` 與續答卡）→ 再次進入章節測驗後按**硬體返回鍵**回到 `/quiz` 設定頁並保留「上次測驗還沒完成・已作答 0 / 2 題」續答卡，點續答卡再按返回鍵回設定頁 → 我的頁「重設學習資料」：**硬體返回鍵關閉底部 sheet**、再開改按「先不要」關閉 sheet、再開按「確認重設」顯示「已重設學習資料」toast、回到首頁且進度歸零 → 測驗 tab、錯題本空狀態、回首頁；全程 logcat 無 `FATAL EXCEPTION`、無 `ReactNativeJS` error/warning。
- **尚未驗證**：實體 arm64 手機（POCO X8 Pro Max）尚未在可安裝時操作；arm64-v8a 原生函式庫與全部 JS 已包含在 APK，但實機的觸控手感、系統列安全區域、硬體返回鍵與各廠牌桌面小工具仍建議以 `adb install -r dist/CAPReview-production.apk` 實測。iOS 尚未建置（需 macOS 與 Xcode），桌面小工具目前只提供 Android AppWidget；`bankStore.native.ts` 的 `expo-file-system` 快取在 iOS 上未經實測。AI 出題與 AI 問答在 Android 已驗證表單、設定與對話 sheet 顯示，成功回覆路徑由 Playwright mocked 端點與 bun 單元測試涵蓋；尚未以真實供應商金鑰在模擬器上實測（各家 CORS、模型名稱與費率依供應商為準）。
- Expo 版畫面截圖存於 [`docs/screenshots-expo/`](docs/screenshots-expo)：`native-*.png` 為 Android 16 模擬器實際畫面（首頁、複習、科目、章節、作答、解析、結果、測驗設定、重設 sheet、錯題本空狀態），`native-plan-widget.png` 為 Android 桌面小工具實際畫面（2 科、距會考 141 天與當日進度），`native-plan-home.png` 為 Android 首頁今日計畫卡（2 科、進度條與各科播放鈕），`native-plan-page.png` 為 Android 計畫頁下半部（接下來安排、小工具預覽與桌面設定步驟），`native-cloud-exam.png` 為 1.4.0 從雲端 `/bank/img` 載入原卷圖片的 Android 題目頁；`bank-empty.png`／`bank-manual-editor.png`／`bank-ai-sheet.png`／`bank-filled.png`／`bank-practice.png`／`bank-result.png` 為 1.4.0「我的題庫」手動出題、AI 出題與自訂練習結果的 Web 截圖，`shared-share-modal.png`（未登入登入提示）／`shared-plaza.png`／`shared-imported.png` 與 `admin-login.png`／`admin-dashboard.png`／`admin-detail.png` 為共享題庫與管理後台的 Web 截圖，`friends-login-gate.png`（未登入提示）／`friends-dashboard.png`（已登入名片、好友與提醒清單）／`friends-edit-card.png`／`friends-nudge.png` 與 `native-friends-login.png` 為好友與名片的 Web／Android 截圖，`native-background-notify.png` 為 1.5.0 Android 通知欄的「📚 讀書提醒測試」截圖，`friends-dashboard.png` 已更新為顯示好友代碼「點一下複製」提示、`friends-code-copied.png` 為點擊後顯示「已複製！」與 toast 的 1.5.1 截圖，`exams-*.png` 為原卷圖片與文字修正畫面，`native-home-dark.png`／`native-me-dark.png` 為 1.2.0 深色模式原生截圖，`native-chapter-history-tables.png`／`native-chapter-math-details.png` 為全章節深入解析與觀念對照表的原生截圖，`plan-empty.png`／`plan-editor.png`／`plan-filled.png`／`plan-home-card.png` 為 1.3.0 讀書計畫月曆、新增科目 sheet、已排計畫與小工具預覽、首頁今日計畫卡的 Web 截圖，`dark-*.png` 為 Web 深色模式截圖，其餘為 Web 匯出在 480px 寬、@2x 下的截圖（含桌面置中畫框 `desktop-home.png`）。

---

### 歷屆試題（115～103 年會考）

| 原卷題目＋圖片選項 | 點圖放大（200%） | 原卷選文＋原卷題目 | 103 年掃描頁面 |
| --- | --- | --- | --- |
| ![原卷題目](docs/screenshots-expo/exams-q-image.png) | ![放大](docs/screenshots-expo/exams-q-image-zoom.png) | ![原卷選文](docs/screenshots-expo/exams-q-passage-image.png) | ![103 頁面](docs/screenshots-expo/exams-q-103-page.png) |

| 歷屆總覽 | 試卷列表（附圖標籤） | 章節會考紀錄（縮圖） |
| --- | --- | --- |
| ![總覽](docs/screenshots-expo/exams-index.png) | ![試卷](docs/screenshots-expo/exams-paper.png) | ![章節紀錄](docs/screenshots-expo/exams-chapter-records.png) |

| 英語填空底線（Web） | 數學根號＋解析上標（Web） | 英語填空底線（Android） | 數學根號＋解析上標（Android） |
| --- | --- | --- | --- |
| ![英語填空](docs/screenshots-expo/exams-q-english-blank.png) | ![數學根號](docs/screenshots-expo/exams-q-math-radical.png) | ![Android 英語填空](docs/screenshots-expo/native-exams-q-english-blank.png) | ![Android 數學根號](docs/screenshots-expo/native-exams-q-math-radical.png) |

| 自然下標 CH₄／CO₂（Android） | 上標字母 2ᵃ × 3ᵇ（Android） | 上標字母 Iᴬ／Iᴮ（Android） |
| --- | --- | --- |
| ![Android 自然下標](docs/screenshots-expo/native-exams-q-natural-subscript.png) | ![Android 上標字母](docs/screenshots-expo/native-exams-q-math-letter-sup.png) | ![Android 血型上標](docs/screenshots-expo/native-exams-q-natural-sup.png) |

- **分區**：底部第五個「歷屆」分頁。選年度（115→103）→ 選科目（國文／英語／數學／社會／自然）→ 題目列表 → 題目詳解（原卷選文圖、原卷題目／圖表、選項、正解、解析、對應章節）。附圖可點一下開全螢幕 Modal，以 ＋／－ 按鈕放大縮小（100%～400%）並拖曳捲動。
- **章節對照**：每個章節頁新增「歷屆會考出現紀錄」，列出對應年度的會考題、解析與原卷縮圖；點擊可開啟完整題目。
- **規模**：13 個年度（115～103）共 65 份試卷、**2923 題**，涵蓋 217 / 222 章；每題都有年度、科目、章節、正解與解析。其中 **1898 題附原卷圖片**（166 題僅有選文圖）、**437 題的選項含圖片**（以原卷題目圖呈現並標示正確答案字母）；811 題原本文字擷取不完整的 `usable:false` 題目全部有原卷圖。
- **圖片**：題目詳解頁有圖時顯示「附原卷圖」標籤、原卷選文與題目圖片卡，並隱藏已過時的缺圖 note；圖片選項題以「本題選項為圖片，請對照上方原卷題目作答。」＋正解字母（`exam-answer`）取代文字選項；103 年直接顯示掃描原卷頁面（`103-{subject}-pNN`）。試卷列表有圖的題目顯示「附圖」標籤，無圖且不可用才顯示「需看原卷」。
- **資料與圖片流程**：官方試題 PDF（cap.rcpet.edu.tw）→ 文字解析＋原卷圖片裁切 → 逐題分類到課綱章節。
  - `tools/fetch_cap_exams.py`：下載各年度試題與答案。
  - `tools/extract_cap_text.py`：擷取文字（保留上標、去除頁碼頁尾、依版面座標排序）；英語試題本依向量底線將填空空白還原為 `______`（104～115 共 186 題，排除中文／社會／自然科的排版底線），數學依填色根號字形＋上方橫線還原 `√`（104～115 共 100 個，被開方數非單一數字或變數時加括號，例如 `√504`、`√((−5)<sup>6</sup>)`、`√(b<sup>2</sup> − 4 a c)`）。
  - `tools/build_cap_exams.py`：解析題幹、選項、答案與題組選文 → `cap_exams/raw/`。
  - 分類與解析 → `cap_exams/classified/`（規則見 `cap_exams/CLASSIFY_TASK.md`）。
  - `tools/extract_exam_images.py`：以 PyMuPDF 逐頁定位題號與圖形，記憶體移除 104～106 年粉紅浮水印，裁切原卷題目（`-full`）、圖表（`-fig`）與題組選文（`passageImages`）→ `cap_exams/source/exams/`（抽取來源，不直接打包）；判定圖片選項（空／重複／超長選項或不可用且缺選項）並標記 `optionsFromImage`；103 年使用去浮水印整頁掃描 PNG。輸出 **1748 檔／32.3 MB**（188 選文、1051 全題、449 圖表、60 張 103 頁面），清單寫入 `cap_exams/images.json`。
  - `tools/pack_exam_atlases.py`：把 1688 張逐題圖片排進 120 張圖集（每張 2048×≤2048、2px 白邊、灰階 WebP，共 29.2 MB）→ `mobile/assets/exams-atlas/atlas-NNN.webp` 與 `cap_exams/atlases.json`（每張圖的 `atlas`／`x`／`y`）；103 年 60 張掃描頁不進圖集，從 `cap_exams/source/exams/` 複製到 `mobile/assets/exams/`，並清空該目錄其他檔案（抽取來源不在 `mobile/assets/` 下，避免 1688 張原圖被 Metro 一起打包）。會檢查圖集內圖片不重疊、尺寸與 `images.json` 一致、`mobile/assets/exams/` 只有 `103-*.png`。
  - `tools/compile_exam_data.py`：合併 raw／classified／`images.json`／`atlases.json`，不再略過空或重複選項題（正解無效時 `answer=-1`），並把 raw 的 `<sup>`／`<sub>` 標記與解析的 `^` 次方都轉成可讀文字（`x<sup>2</sup>`→`x²`、`Fe<sup>3+</sup>`→`Fe³⁺`、`10<sup>-2</sup>`→`10⁻²`、`H<sub>2</sub>O`→`H₂O`、`4<sup>th</sup>`→`4th`；解析 `2^3 × 3^2`→`2³ × 3²`、`10^-5`→`10⁻⁵`、`(1.025)^7`→`(1.025)⁷`、`7^(10+2−4)`→`7⁽¹⁰⁺²⁻⁴⁾`、`SO4^2-`→`SO4²⁻`、`2^a × 3^b`→`2ᵃ × 3ᵇ`、`4^k`→`4ᵏ`、`I^A`→`Iᴬ`；下標字母／中文用 `_`，如 `a_n`、`L_甲`；`exams.json` 不留 `<sup>`／`<sub>` 標籤或 `^`），輸出 `mobile/src/data/exams.json` 與 `mobile/src/lib/examImageMap.ts`（1748 個 key → 180 個 `require()`：圖集圖片附 `crop`、103 頁面獨立）。
  - **亂碼、圖說與選項備註清理修正**：`extract_cap_text.py` 略過 ToUnicode 損壞的 DF ET／MicrosoftJhengHei／Wingdings 等字型，`compile_exam_data.py` 的 `display_text()` 再移除控制／私用區／emoji 字元與被併入題幹或選項尾端的 `圖(...)`／`表(...)` 圖說（例如 105-social-51、110-social-36 已完全乾淨）。`display_option_text()` 進一步清掉選項尾端誤接的圖表註解與名詞解釋（例如 115-social-21 選項 D 只留「《臺灣總督府公文類纂》」，不再附帶「圖(八)志：…類纂：…」；另有 114-social-28、107-social-53 等）、下一大題／題組的閱讀提示與前言（`請閱讀下列…`、`請閱讀並回答…`、`以下…改寫自…`、英文 `第二部分：題組…`，即使沒有空白間隔也切掉，例如 112-chinese-26、115-english-19/43、114-english-19；前一輪已處理 115-chinese-23、114-natural-16、113-math-23 等 16 題文字選項），以及試卷頁尾（`試題結束` 與頁碼 `14 試題結束`，涵蓋選項與 groupText／stem；例如 115-chinese-42、114-english-43、109-natural-54 的純頁尾選項會清成空字串）。少數 PDF 欄位抽取把圖形標號（A/B/C/D、P/E/Q）或表格數字黏在選項後、無法用通用規則安全切割者，以 `OPTION_OVERRIDES` 人工核對原卷答案與解析後覆寫 12 題（例如 110-math-4、110-math-25、105-math-22、105-math-25、105-math-1、109-natural-15、110-social-40、106-social-49、104-social-12、110-social-48、114-social-15、107-social-53）。`extract_exam_images.py` 以圖說引用與 `body_corpus` 排除 L 形圖形外框內的題幹／選項文字（110-natural-22、113-natural-9、106-natural-7、114-social-40 等），保留軸刻度（107-natural-9 的 0.5）、圖例與圖說，並修正 `QNUM_RE` 讓小數刻度不被誤判為題號；僅有圖片選文的題組（如 108-chinese-43/44、112-chinese-25/26、113-english-26/27）保留 `passageImages` 並正確歸到題組。`extract_exam_images.py` 以圖說引用與 `body_corpus` 排除 L 形圖形外框內的題幹／選項文字（110-natural-22、113-natural-9、106-natural-7、114-social-40 等），保留軸刻度（107-natural-9 的 0.5）、圖例與圖說，並修正 `QNUM_RE` 讓小數刻度不被誤判為題號；僅有圖片選文的題組（如 108-chinese-43/44、112-chinese-25/26、113-english-26/27）保留 `passageImages` 並正確歸到題組。最新 1.5.1 部署 `https://8429a377.capreview.pages.dev`（主站 `https://capreview.pages.dev`）。
- **限制**：英語聽力（需音檔）、數學非選擇題與寫作測驗未收錄；103 年官方檔案為掃描檔，以頁面圖視覺轉錄，少數冷僻字可能有誤。無圖題目若文字擷取不完整才顯示 note；有原卷圖時不再顯示缺圖說明。選項的圖表註解、閱讀提示與「試題結束」頁尾已清理，並人工覆寫 12 題；但 PDF 欄位抽取仍可能把少數題目的圖表刻度／表格數字黏進選項或題幹（例如部分社會／自然題的圖表數據），如發現可再個別回報。
- **驗證**：`tools/validate_exam_batch.py` 檢查分類檔；`mobile/src/lib/exams.test.ts` 檢查 2923 題／65 份試卷、所有圖片 key 都在 `EXAM_IMAGE_MAP` 且檔名規則正確、`optionsFromImage` 必有圖、103 年 232 題皆有頁面圖、note 隱藏規則與章節覆蓋 217 章；`exams.test.ts` 另檢查選項清理（115-social-21 選項 D 僅「《臺灣總督府公文類纂》」、16 題文字選項、頁尾「試題結束」不出現在任何選項、所有文字選項不再含閱讀提示或空白分隔圖說、12 題人工覆寫值），以及英語填空底線（186 題 `______`、115-english-2 等）、數學根號（104～115 共 25 題含 `√`、115-math-3／112-math-4／114-math-8／104-math-8、103-math-1）、上／下標與解析次方編譯（`115-math-7` 的 `4x²`、`104-math-6` 的 `(3x − 2)²`、`104-math-10` 的 `O₁`、`115-natural-19` 的 `CH₄`／`CO₂`、`115-natural-30` 的 `S_甲`、解析 `115-math-3` 的 `504 = 2³ × 3² × 7`、`115-math-7` 的 `(4x² − 3x − 5)`、`115-math-8` 的 `10⁵`、`115-math-17` 的 `(1.025)⁷`、`115-math-18` 的 `√(13² − 12²)`、`112-math-9` 的 `2ᵃ × 3ᵇ`、`103-math-2` 的 `2⁵ × 7⁶ × 11⁴`、`111-math-24` 的 `4ᵏ`、`111-natural-11` 的 `Iᴬ`、`106-natural-29` 的 `SO4²⁻`）以及全部 2923 題文字不含 `<sup>`／`<sub>` 或 `^`；`tools/validate_expo.py` 的「Exams」段落以 Playwright 檢查圖片顯示與解碼、圖片選項提示、原卷選文、Modal 縮放、章節縮圖、英語填空底線、數學根號與上／下標顯示。


## 資料來源、編寫方式與限制

- 章節骨幹依《十二年國民基本教育課程綱要》總綱與各領域綱要的學習內容條目，並參考公開的版本對照資料與康軒、翰林、南一常見單元架構統整；**未重製任何教科書內文、題庫或圖表**。
- 每章摘要、重點、技巧、陷阱、關鍵字、題目與解析皆為本專案重新編寫的複習整理與練習題，非會考官方試題，也不保證涵蓋所有命題。實際選文、實驗、教學順序與升學制度請以各校版本、當年各就學區簡章為準。
- 每章 4 題，以「每章數個觀念檢查」為設計目標；需要大量刷題時可搭配自訂範圍測驗反覆抽題（每次選項順序也會重新打亂）。
- 部分科目（如生物、理化、地科）依課綱規畫只出現在特定冊別，因此部分冊別的科數較少或完全沒有該科（例如七上、七下沒有理化與地科，八上、八下沒有生物與地科）。
- 提供明亮與深色兩種主題（「我的 → 外觀與音效」即時切換，預設明亮）；使用系統內建襯線／無襯線字型；未實作朗讀或手寫筆記。
- 共享題庫廣場需要網路連線（Cloudflare Pages Functions + KV）；**上傳／更新／刪除需登入 Google 帳號**，瀏覽與匯入仍公開。管理後台以 Cloudflare KV 的管理員名單（`admin:emails`／可選 `admin:uids`，位於 `SHARED_BANKS` namespace）授權已登入的 Google 帳號，名單變更於下一次 API 請求即生效、無需重新部署；Web 版另保留單一靜態 `ADMIN_KEY` 備援（存於 Cloudflare Pages secret，登入後只放 sessionStorage／記憶體），沒有角色權限或操作稽核紀錄；金鑰外洩時請立即用 `wrangler pages secret put ADMIN_KEY` 更換。上傳的題庫只做長度／格式／大小與 Firebase 身分驗證，沒有自動內容審核；管理員需自行隱藏或刪除不適當內容。KV 列表為 eventually consistent，剛上傳、隱藏或刪除後列表可能數秒至一分鐘才更新；原上傳者的 `ownerEmail`／`ownerUid` 會存在 KV 並僅供管理後台檢視（公開 API 不輸出）；管理後台目前沒有檢舉佇列或復原垃圾桶，刪除為永久。
- **好友與名片／背景通知限制**：好友、名片與讀書提醒都需要 Google 登入；**1.5.0 背景通知是本機系統通知＋定期背景輪詢**（`expo-background-task`／Android WorkManager，最短間隔 15 分鐘，Doze／省電模式可能延遲，不是即時推播；EAS 專案未設定 FCM 憑證，因此沒有遠端推播）。需在好友頁手動開啟並允許系統通知權限（Web 版不支援背景通知，仍顯示頁面／徽章未讀）；好友上限 100 人、待確認邀請 30 則、每人保留最新 30 則提醒。只有好友能互相提醒，沒有封鎖／檢舉或管理後台好友審核；KV 為 eventually consistent，剛新增／移除好友或送出提醒後可能需要數秒至一分鐘同步。好友 API 不儲存或回傳 Email，但名片（暱稱、狀態、頭像、主題、好友代碼）會提供給好友與受邀對象；背景通知的已通知 ID 只存在裝置 AsyncStorage。已登入 Web UI 以「IndexedDB 寫入 Firebase 持久化使用者＋Playwright 攔截 `/api/friends*`」自動化驗證；原生已登入好友 UI、真實 Google 登入 popup 與實際背景輪詢送達尚未自動化（由 handler／通知去重單元測試、原生通知排程與測試通知、live 401 實測涵蓋）。好友代碼點一下即可複製到系統剪貼簿（Web 版需瀏覽器允許剪貼簿權限；原生由 `expo-clipboard` 寫入，複製成功提示 2 秒後恢復）。
- 目前正式簽章 APK 為 `dist/CAPReview-production.apk`（本機簽章，1.5.1／versionCode 8，98,424,365 bytes，SHA-256 `F2726BB43AE70486B945D6C99177DC96B570566D0541C5E39EE88FC9EA5262EF`，含最終 JS bundle 4,756,176 bytes、AI 純文字輸出清理、AI 出題結構化附圖、AI 出題「其他提示」欄位、複習／測驗 AI 問答助教與 `/ai-settings` 模型／API 金鑰設定、地理圖解細節地圖、Google 登入上傳、好友與名片、好友代碼點擊複製、讀書提醒、背景通知、管理後台與刷歷屆「全部」原卷順序 UI）；`dist/CAPReview-expo-release.apk` 是早期 Expo debug 簽章建置（僅供舊機覆蓋測試）。`dist/CAPReview-production-eas.apk` 是 EAS 雲端 production 建置的 1.5.1／versionCode 8 四 ABI 通用包（102,205,601 bytes，SHA-256 `0C9DC33D5C9AC479DF2E6170D3411E980E8A54D80ED4CCBCB30D4791EAC47F4E`，Expo remote 簽章，build ID `d2315ac4-e0cf-4e27-bc9c-f06068588e75`，內嵌 bundle 4,523,336 bytes；latest runtime 1.5.1 EAS Update `1e001e55-b9ef-4dbe-81d5-b79bbe0db825`（Android update `01a2c644-0570-7da5-bf11-e9b7171f79b3`）提供後續 JS）。

## 授權與致謝

- 課綱內容依據教育部《十二年國民基本教育課程綱要》整理；「108 課綱」相關名稱屬其各自權利人。
- 圖示、版面、程式碼與答題音效（程式合成的 WAV）為本專案原創。使用 Expo / React Native 生態套件（Expo Router、AsyncStorage、react-native-svg、@expo/vector-icons、expo-linear-gradient、expo-audio 等，依各自授權條款），未內嵌第三方字型檔。

---

版本 1.4.0・臺灣 108 課綱國中複習
