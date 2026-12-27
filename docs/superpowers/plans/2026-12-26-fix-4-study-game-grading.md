# Mini-game không làm sai lịch ôn SM-2 (Plan 4, sửa lỗi sai dữ liệu 2026-12-26) Implementation Plan

> **Cho agent thực thi:** làm lần lượt từng task theo thứ tự, mỗi step là 1 checkbox (`- [ ]`); có skill superpowers:subagent-driven-development hay superpowers:executing-plans thì dùng.

**Nhánh:** `fix/study-game-grading` — tách từ `developer` sau khi Plan 3 (`fix/storage-write-guards`) đã merge. Chuỗi: `fix/work-done-dates` → `fix/life-plan-shared-photos` → `fix/storage-write-guards` → **`fix/study-game-grading`** → `fix/sync-races` → `fix/finance-budget-integrity`.

**Goal:** Lịch ôn SM-2 chỉ đổi khi có tín hiệu nhớ/quên thật: chuyển tab hay khoá màn hình giữa ván không còn chấm "Quên" hàng loạt; mở Trắc nghiệm rồi bỏ đi không chấm gì; Ghép cặp không còn chấm "Nhớ" cho cả 6 từ; mini-game chỉ chấm từ đang tới hạn ôn — không ăn mất 10 từ mới/ngày của thẻ ôn, không đẩy lịch của từ chưa tới hạn; Gõ từ không còn rút mục có dấu câu không ai gõ đúng nguyên văn được.

**Architecture:** Sửa tại gốc, mỗi lỗi 1 chỗ. (1) Trắc nghiệm: nhịp đếm lùi bỏ qua khi `document.visibilityState === "hidden"`; ref `hasAnsweredRef` chặn chấm "Quên" cho câu hết giờ khi ván chưa nhận câu trả lời nào (cùng kiểu `hasTypedRef` sẵn có của Gõ từ). (2) Gõ từ: thay `Date.now() - start` bằng 1 đồng hồ ván `gameClockRef` — đứng khi tab ẩn, mỗi nhịp cộng tối đa `MAX_TICK_STEP_MS = 250`; ô gõ chỉ so với từ còn rơi theo đồng hồ đó. (3) Ghép cặp bỏ hẳn `onWordReviewed`. (4) Hàm thuần mới `isDueReview(state, today)` trong `srs-calculations.ts` + `useStudy().gradeFromGame(wordId, correct)` chỉ chuyển sang `gradeWord` khi từ đang tới hạn ôn; `StudyView` nối `GameTab` vào hàm này thay cho arrow gọi thẳng `gradeWord`. (5) `isTypableWord` chỉ nhận chữ cái, chữ số, khoảng trắng, gạch nối.

**Tech Stack:** Next.js 16.3 App Router, React 19.2, TypeScript, Vitest + React Testing Library (jsdom) — không thêm dependency, không dùng API Next.js nào.

**Spec:** Không có spec riêng — nguồn là các phát hiện của lần đọc toàn bộ source ngày 2026-12-26, liệt kê ở `## Phạm vi`.

## Global Constraints

- Nhánh `fix/study-game-grading` tách từ `developer` (đã có Plan 3): `git switch developer && git pull && git switch -c fix/study-game-grading`. 1 commit/task, message theo CLAUDE.md (`fix:` / `test:` / `refactor:` / `docs:`) cộng dòng attribution mà phiên thực thi yêu cầu. Trước mỗi commit tự review `git diff` của task (CLAUDE.md mục 6). Không commit thẳng lên `developer`/`main`, không `git push` khi chủ repo chưa yêu cầu, không thêm dependency.
- Plan không dùng API Next.js nào; nếu buộc phải đụng tới, đọc `node_modules/next/dist/docs/` trước (Next 16 có breaking changes).
- Theo quy ước hook của CLAUDE.md mục 3: `gradeFromGame` đọc `stateRef.current` (ref được `reload` cập nhật đồng bộ), không đọc `state` trong closure; mọi lần ghi vẫn đi qua `gradeWord` → `save` → `persist` → `setStoredStudy` (đã `notifyDataChanged()`) — đúng đường Plan 3 dựng: ghi trước, đổi state sau, ghi hỏng thì toast "Không lưu được tiến độ học…" thay vì văng lỗi ra effect của mini-game. `gradeFromGame` KHÔNG gọi thẳng `persist`/`save`. Không đụng `persist`, `save`, `reload`, `useStorageSync`, `seedReviews`, `replaceStudy`, `pomodoro-storage.ts` — các chốt chặn ghi của Plan 3 giữ nguyên, không làm lại.
- **Neo mọi chỗ sửa bằng đoạn code hiện có trích nguyên văn, không bao giờ theo số dòng.** Số dòng trong bảng `## Phạm vi` chỉ để đọc hiểu, tính trên `developer` trước Plan 3. Nếu 1 đoạn trích không còn khớp (Plan 3 đã sửa quanh đó), tìm đúng chỗ theo mô tả kèm theo rồi sửa tương đương — không dán đè.
- Test đặt trong `__tests__/` mirror cấu trúc, theo đúng pattern file bên cạnh: `vi.useFakeTimers()` (game) / `vi.useFakeTimers({ shouldAdvanceTime: true })` + `vi.setSystemTime(...)` (`useStudy`, `StudyView`), `renderHook` + `waitFor` chờ `hydrated`. Giả lập chuyển tab / khoá màn hình bằng cách đè `document.visibilityState` như `journal-view.test.tsx` (helper `setVisibility`, trả lại `"visible"` ở `afterEach`); giả lập "khoá máy rồi mở lại" bằng `vi.setSystemTime(Date.now() + X)` rồi 1 nhịp timer như `pomodoro.test.tsx`. Game nào có test Strict Mode thì giữ nguyên: updater của `setState` vẫn thuần, side effect vẫn nằm ngoài updater.
- Chạy từng file test bằng `npx vitest run <path>`; full suite, `npm run lint`, `npm run format:check`, `npx tsc --noEmit` chỉ ở Task 10.
- Mọi task commit ngay khi test của task xanh và đã tự review `git diff` — **không dừng giữa plan** chờ chủ repo. Thứ người dùng thấy được kiểm lại ở "Kiểm tra tay" của Task 10; nhánh chỉ merge vào `developer` sau khi chủ repo chạy xong "Kiểm tra tay" và duyệt.
- Tên file/biến/test tiếng Anh; chữ hiển thị tiếng Việt, đúng nguyên văn trong plan.

## Quyết định cần duyệt

### 1. Ghép cặp có được chấm lịch ôn không?

Hiện mỗi cặp ghép được báo `onWordReviewed(id, true)` → "Nhớ" cho cả 6 từ của ván. Nhưng ghép được 1 cặp chủ yếu là nhờ nhớ **vị trí** thẻ đã lật (và 2 thẻ cuối luôn tự khớp) — không chứng tỏ nhớ nghĩa.

- **A. Không chấm gì — Ghép cặp chỉ để luyện.** Điểm, kỷ lục, streak chơi vẫn ghi như cũ; lịch ôn không đổi dù chơi bao nhiêu ván.
- **B. Chỉ chấm "Nhớ" cặp ghép được mà chưa thẻ nào trong 2 thẻ từng bị lật lệch.** Thưởng cho may mắn: cặp "chưa từng lật lệch" gần như luôn là lật trúng ngẫu nhiên (thẻ thứ 2 chưa từng thấy), còn cặp ghép được nhờ biết nghĩa (đã thấy thẻ kia ở 1 lần lật lệch) lại bị loại.
- **C. Giữ nguyên.** Mỗi ván vẫn chấm "Nhớ" 6 từ; với Quyết định 2-A thì chỉ còn từ đang tới hạn bị ảnh hưởng, nhưng vẫn bị đẩy lịch đi xa (vd. 6 → 15 ngày) mà không có lần nhớ thật nào.
- **Khuyên dùng: A** — vì Ghép cặp không đo được việc nhớ nghĩa; B còn tệ hơn C ở chỗ chọn ngược tín hiệu. Plan làm A (Task 5).
- Nếu chọn **B**: ở Task 5 giữ prop `onWordReviewed` của `MatchGame` và giữ dòng `onWordReviewed?.(first.vocabId, true)`, chỉ bọc nó trong `if (!mismatchedKeysRef.current.has(first.key) && !mismatchedKeysRef.current.has(second.key))`; thêm `const mismatchedKeysRef = useRef(new Set<string>())` và ở nhánh lệch cặp (ngay trước `mismatchTimerRef.current = setTimeout(...)`) thêm `mismatchedKeysRef.current.add(first.key)` + `mismatchedKeysRef.current.add(second.key)`. Test: không xoá 3 test cũ của `match-game.test.tsx`; thay test "keeps Ghép cặp as practice only…" ở `game-tab.test.tsx` bằng 2 test trong `match-game.test.tsx` — cặp lật trúng ngay báo `(id, true)`; cặp có 1 thẻ từng lật lệch (`sorted[0]`+`sorted[2]`, chờ 800ms, rồi `sorted[0]`+`sorted[1]`) không báo. Task 9 bỏ cụm "chỉ để luyện, không chấm lịch ôn" và câu "Ghép cặp không báo gì.".
- Nếu chọn **C**: bỏ Task 5; Task 9 bỏ cụm "chỉ để luyện, không chấm lịch ôn" và đổi câu cuối đoạn mới thành "Ghép cặp báo "Nhớ" cho mỗi cặp ghép được (cũng chỉ chấm khi từ đang tới hạn).".

### 2. Mini-game được chấm những từ nào?

Hiện mọi từ mini-game báo đều đi thẳng vào `gradeWord`: từ mới bị "giới thiệu" (đóng dấu `introducedOn`) → 1 ván Trắc nghiệm 10 câu trên kho mới dùng hết 10 từ mới của cả ngày và thẻ ôn hiện "Đã đủ 10 từ mới hôm nay — mai học tiếp nhé!"; từ chưa tới hạn bị chấm lại từ hôm nay (vd. từ hẹn 10 ngày nữa, chấm "Nhớ" hôm nay → khoảng cách nhân EF tính từ hôm nay).

- **A. Chỉ từ đã học và đang tới hạn ôn hôm nay** (đúng nhóm "N từ cần ôn" ở đầu trang); mini-game không bao giờ đưa từ mới vào lịch. Chơi xong, thẻ ôn vẫn mời đủ phần từ mới trong ngày; từ chưa tới hạn chỉ là luyện thêm. Đổi lại: học từ mới chỉ qua thẻ ôn "Từ cần ôn hôm nay" — ai chỉ chơi game thì từ mới không bao giờ vào lịch.
- **B. Từ tới hạn + từ mới trong phần còn lại của 10 từ mới/ngày.** Trắc nghiệm rút ngẫu nhiên trên cả kho (~420 từ), nên từ mới vào lịch lộn xộn, không theo thứ tự thẻ ôn; 1 lần đoán trúng (25% với 4 lựa chọn) cũng thành "Nhớ" lần đầu; thẻ ôn vẫn có thể hết từ mới sau 1 ván.
- **C. Giữ nguyên.**
- **Khuyên dùng: A** — vì chỉ thẻ ôn mới thật sự hỏi nhớ/quên theo đúng nhịp SM-2 giả định; game là luyện thêm cho từ đang tới hạn. Plan làm A (Task 6, Task 7).
- Nếu chọn **B**: trong `gradeFromGame` (Task 6) đổi điều kiện thành: từ tới hạn (`isDueReview`), hoặc từ mới (`state !== undefined && isNewWord(state)`) khi `Object.values(current.wordReviews).filter((s) => s.introducedOn === today).length < DAILY_NEW_WORDS` (import thêm `isNewWord`, `DAILY_NEW_WORDS`); test "leaves a new word alone…" đổi thành "grades a new word while today's new-word allowance lasts, and leaves it alone once it is used up"; test `StudyView` ở Task 7 đổi kỳ vọng cuối thành "0/3 nhiệm vụ · 0 từ cần ôn · 0 từ mới · ngày 14/08" (9 từ mới đã vào lịch); Task 9 đổi câu README tương ứng.
- Nếu chọn **C**: bỏ Task 6, Task 7 và phần `gradeFromGame` ở Task 9; README dòng `/study` giữ "kể cả qua mini-game".

**2b. Trả lời SAI 1 từ đã học nhưng chưa tới hạn thì sao?**

- **(i) Bỏ qua — Khuyên dùng.** Chạm nhầm trong 10 giây của Trắc nghiệm, hay từ rơi chạm đáy vì đang mải gõ từ khác, không phải tín hiệu quên đáng tin; mà "Quên" rất đắt: EF tụt 0,8 (2,5 → 1,7), khoảng cách về 1 ngày.
- **(ii) Chấm "Quên".** Nếu chọn: trong `gradeFromGame` (Task 6) đổi dòng `if (!isDueReview(...)) return` thành `const state = stateRef.current.wordReviews[wordId]` + `if (!isDueReview(state, dayKey()) && (correct || state === undefined || isNewWord(state))) return` (import thêm `isNewWord`); tách test "leaves a word that is not due yet alone, right or wrong" thành 2 test: đúng → giữ nguyên; sai → `repetitions: 0, intervalDays: 1`; Task 9 sửa câu README tương ứng.

### 3. Gõ từ với 12 mục có dấu câu

12 mục gõ được theo luật hiện tại chứa `(`, `/` hoặc `+` ("dress + clothes", "kind of + adj.", "busy (with)", "the United Kingdom (the UK)", "practice (+ sport)", "taste (good/bad/etc.)", "apply for (a job)", "younger brother/sister", "older brother/sister", "plan (to do something)", "(A and B) get along", "make (new) friends") — phải gõ đúng nguyên văn cả dấu mới trúng, nên gần như luôn rơi hết giờ và bị chấm "Quên".

- **A. Loại khỏi Gõ từ.** Gõ từ còn rút từ 389/422 mục (trước là 401); 12 mục kia vẫn có ở thẻ ôn, Trắc nghiệm, Ghép cặp, Ghi nhớ.
- **B. So khớp nới lỏng** (dùng lại luật của Ghi nhớ trong `memorize-answer.ts`: phần trong ngoặc tuỳ chọn, "a/b" là 1 trong 2...). Gõ từ đang so từng ký tự với phần đầu của từ đang rơi và bỏ ký tự không khớp — luật nới lỏng không còn "phần đầu" để so, nên phải đổi cách nhập sang gõ tự do + Enter và viết lại phần nhập cùng các test gõ.
- **Khuyên dùng: A** — vì là bản sửa nhỏ nhất chặn đúng lỗi chấm oan; B là 1 tính năng mới. Plan làm A (Task 8).
- Nếu chọn **B**: bỏ Task 8 và cụm "chỉ rút từ gõ lại được nguyên văn…" ở Task 9; tách plan riêng.

Các sửa còn lại (đứng đồng hồ Trắc nghiệm/Gõ từ khi tab ẩn, giới hạn bước đồng hồ Gõ từ, chốt "chưa trả lời câu nào" của Trắc nghiệm, chặn đếm 2 lần 1 từ ở Gõ từ) không có đánh đổi nào người dùng thấy được — plan làm thẳng.

## Phạm vi

| Phát hiện | Mô tả | Sửa ở |
|---|---|---|
| `st#1` | Trắc nghiệm: nhịp đếm lùi (`quiz-game.tsx:72-78`) vẫn chạy ở tab nền (~1 lần/giây — đúng nhịp đếm), nên rời tab ~2 phút là hết giờ liền các câu còn lại; câu hết giờ → `advance(null)` (`quiz-game.tsx:83-89`) → `onWordReviewed(id, false)` (`quiz-game.tsx:42-44`) → `gradeWord(id, "again")` (`study-view.tsx:99`), kể cả khi người chơi chưa trả lời câu nào | Task 1 (đứng đồng hồ khi tab ẩn), Task 2 (chốt "chưa trả lời câu nào") |
| `st#2` | Gõ từ: `elapsed = Date.now() - start` (`spelling-game.tsx:91-96`) — tab nền vẫn chạy, và nhịp bù sau khi khoá máy > 15 giây thấy `Date.now()` đã nhảy, nên mọi từ đang rơi chạm đáy cùng lúc (`spelling-game.tsx:98`): mất mạng, và đã gõ ≥ 1 chữ thì bị chấm "Quên" (`spelling-game.tsx:145-150`) | Task 3 |
| `st#3` | Ghép cặp chấm "Nhớ" mọi cặp ghép được (`match-game.tsx:82`) — 6 từ/ván, không có tín hiệu nhớ nghĩa | Task 5 (Quyết định 1) |
| `st#4` | Mọi từ mini-game báo đều qua `gradeWord` (`study-view.tsx:99`, `use-study.ts:120-152`): từ mới bị đóng dấu `introducedOn` (`srs-calculations.ts:31`) nên `fresh = DAILY_NEW_WORDS − introducedToday` (`srs-calculations.ts:102-103`) về 0 sau 1 ván Trắc nghiệm → thẻ ôn báo "Đã đủ 10 từ mới hôm nay — mai học tiếp nhé!" (`review-due-card.tsx:52`); từ chưa tới hạn bị chấm lại từ hôm nay | Task 6 (lib), Task 7 (nối vào `StudyView`), Task 9 (README) — Quyết định 2 |
| `st#5` | `isTypableWord` (`game-calculations.ts:13-15`) chỉ loại mục có "..." — 12 mục có `(`, `/`, `+` vẫn vào Gõ từ, phải gõ đúng nguyên văn (`spelling-game.tsx:205`) nên rơi hết giờ và bị chấm "Quên" oan | Task 8 (Quyết định 3) |
| `st#6` | Gõ từ so khớp trên `round` của lần vẽ trước (`spelling-game.tsx:205-214`): nhịp vừa đưa 1 từ chạm đáy chưa kịp vẽ lại thì gõ nốt chữ cuối làm từ đó vừa "trúng" vừa "trượt" — đếm 2 lần ("Từ 2/1"), báo cả `(id, true)` lẫn `(id, false)` | Task 4 |
| — | Lịch ôn **đã** bị mini-game làm lệch trước bản sửa | **Không sửa** — `WordReviewState` không lưu lần chấm đến từ đâu (thẻ ôn hay game), mọi cách "sửa ngược" đều phải đoán. Phần từ mới bị ăn mất chỉ ảnh hưởng đúng ngày hôm đó; từ bị đẩy lịch sẽ quay lại khi tới hạn |

## Thay đổi ảnh hưởng tới các phần sau

Plan 5 (`fix/sync-races`) và Plan 6 (`fix/finance-budget-integrity`) chạy sau plan này. Theo tên nhánh, chúng không đụng các file dưới đây; nếu có, đây là "hợp đồng" mới phải giữ:

- **`useStudy()`** trả thêm `gradeFromGame(wordId: string, correct: boolean): void` — kết quả từ mini-game phải đi qua hàm này, không gọi thẳng `gradeWord` (giữ `gradeWord` cho thẻ ôn và test). `gradeFromGame` gọi `gradeWord`, nên mọi chốt chặn ghi của Plan 3 quanh `persist`/`gradeWord` tự áp dụng.
- **`srs-calculations.ts`** export thêm `isDueReview(state: WordReviewState | undefined, today: string): boolean` = đã chấm ít nhất 1 lần (hay seed "đã học") và `dueAt <= today` — đúng nhóm `reviews` của `getTodayQueue`.
- **`MatchGame`** không còn prop `onWordReviewed`. `GameTab` vẫn truyền `onWordReviewed` cho mọi game qua kiểu `Component` của `game-registry.ts` (prop tuỳ chọn) — Ghép cặp bỏ qua, không cần sửa registry.
- **`QuizGame`**: đồng hồ đứng khi `document.visibilityState === "hidden"`; `hasAnsweredRef` chặn chấm câu hết giờ trước câu trả lời đầu tiên (kết quả ván, `mistakes`, `onFinish` không đổi).
- **`SpellingGame`**: đồng hồ ván `gameClockRef` (đứng khi tab ẩn, mỗi nhịp cộng tối đa `MAX_TICK_STEP_MS = 250`) thay cho `Date.now() - start`; `startedAt`/`nowMs` tính theo đồng hồ này; ô gõ chỉ so với `liveFallingWords()`. Ai sửa vòng lặp Gõ từ phải giữ cả 3.
- **`isTypableWord`** chỉ nhận `/^[\p{L}\p{N} -]+$/u`.
- **Plan 3** (`fix/storage-write-guards`, đã merge trước): Plan 3 đổi `persist` (ghi trước), thêm `save` (toast khi ghi hỏng) mà `gradeWord` gọi, bọc `seedReviews` trong `try/catch`, và nối 1 `describe("useStudy — không ghi được (bộ nhớ đầy)")` ở cuối `use-study.test.ts`. Plan này chỉ THÊM `gradeFromGame` (đặt ngay trước chú thích của `seedReviews`) + `isDueReview` vào import + 1 dòng ở object trả về của `use-study.ts`, và thêm test vào trong `describe("useStudy", ...)` (không vào cuối file). Neo của Task 6 đã chọn đúng những đoạn Plan 3 để nguyên. Không đụng `pomodoro-storage.ts`. README: Plan 3 sửa cây thư mục và bảng component, Task 9 sửa dòng `/study` và mục mini-game — không chồng nhau. `README.md` vốn đã không sạch `prettier --check` trên `developer` (Plan 3 cũng ghi nhận) — Task 9 không định dạng lại cả file.

## Cấu trúc file

- Modify (game): `src/features/study/components/games/quiz-game.tsx`, `spelling-game.tsx`, `match-game.tsx`
- Modify (view): `src/features/study/components/study-view.tsx`
- Modify (lib): `src/lib/study/srs-calculations.ts`, `src/lib/study/use-study.ts`, `src/lib/study/game-calculations.ts`, `src/lib/study/types.ts` (chỉ chú thích)
- Modify (docs): `README.md`
- Test sửa/thêm: `src/features/study/__tests__/components/games/{quiz-game,spelling-game,match-game,game-tab}.test.tsx`, `src/features/study/__tests__/components/study-view.test.tsx`, `src/lib/__tests__/study/{srs-calculations,use-study,game-calculations}.test.ts`
- Không tạo file mới.

---

### Task 1: Trắc nghiệm đứng đồng hồ khi tab ẩn

**Files:**
- Modify: `src/features/study/components/games/quiz-game.tsx`
- Test: `src/features/study/__tests__/components/games/quiz-game.test.tsx`

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/study/__tests__/components/games/quiz-game.test.tsx`, thay đoạn:

```tsx
describe("QuizGame", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })
```

bằng:

```tsx
// Giả lập chuyển tab / khoá màn hình — cùng cách journal-view.test.tsx đè document.visibilityState.
function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true })
}

describe("QuizGame", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    setVisibility("visible")
    vi.useRealTimers()
  })
```

Trong `src/features/study/__tests__/components/games/quiz-game.test.tsx`, thêm vào cuối file, ngay trước dòng `})` cuối cùng (cách 1 dòng trống):

```tsx
  it("stops the countdown while the tab is hidden and picks it up again on return (regression: 2 minutes on another tab timed out every question)", () => {
    const onFinish = vi.fn()
    const onWordReviewed = vi.fn()
    render(<QuizGame vocab={VOCAB} onFinish={onFinish} onWordReviewed={onWordReviewed} />)
    fireEvent.click(screen.getAllByRole("button")[0]) // đã trả lời câu 1 — câu hết giờ sau đó mới bị chấm

    setVisibility("hidden")
    act(() => {
      vi.advanceTimersByTime(120_000)
    })

    expect(screen.getByText("Câu 2/10", { exact: false })).toBeInTheDocument()
    expect(screen.getByText("còn 10s")).toBeInTheDocument()
    expect(onWordReviewed).toHaveBeenCalledTimes(1)
    expect(onFinish).not.toHaveBeenCalled()

    setVisibility("visible")
    act(() => {
      vi.advanceTimersByTime(3_000)
    })

    expect(screen.getByText("còn 7s")).toBeInTheDocument()
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/study/__tests__/components/games/quiz-game.test.tsx`
Expected: FAIL đúng 1 test — "stops the countdown while the tab is hidden…" (`Unable to find an element with the text: Câu 2/10` — trong 120 giây "ẩn" ván đã hết giờ liền tới câu 10). Các test cũ xanh.

- [ ] **Step 3: Sửa `quiz-game.tsx`**

Trong `src/features/study/components/games/quiz-game.tsx`, thay đoạn:

```tsx
    const id = setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1))
    }, 1000)
```

bằng:

```tsx
    const id = setInterval(() => {
      // Tab đang ẩn (chuyển tab, khoá màn hình) thì đứng đồng hồ: trình duyệt vẫn chạy setInterval ở tab nền
      // (thường ~1 lần/giây — đúng nhịp đếm này), nên trước đây rời tab 2 phút là hết giờ liền cả 10 câu.
      if (document.visibilityState === "hidden") return
      setSecondsLeft((s) => Math.max(0, s - 1))
    }, 1000)
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/study/__tests__/components/games/quiz-game.test.tsx src/features/study/__tests__/components/games/game-tab.test.tsx`
Expected: PASS toàn bộ (kể cả "calls onFinish exactly once when every question times out, even under React Strict Mode" — jsdom mặc định `visibilityState` là `"visible"`).

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **1** ở "Kiểm tra tay" của Task 10 kiểm lại):

```bash
git add src/features/study/components/games/quiz-game.tsx src/features/study/__tests__/components/games/quiz-game.test.tsx
git commit -m "fix: pause the quiz countdown while the tab is hidden"
```

---

### Task 2: Trắc nghiệm không chấm "Quên" câu hết giờ khi chưa trả lời câu nào

**Files:**
- Modify: `src/features/study/components/games/quiz-game.tsx`
- Test: `src/features/study/__tests__/components/games/quiz-game.test.tsx`

Test cũ đổi hành vi: "reports onWordReviewed(id, false) when a question times out without an answer" (cho câu 1 hết giờ khi chưa bấm gì và đòi chấm "Quên") — thay bằng bản "sau khi đã trả lời 1 câu".

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/study/__tests__/components/games/quiz-game.test.tsx`, thay đoạn:

```tsx
  it("reports onWordReviewed(id, false) when a question times out without an answer", () => {
    const onWordReviewed = vi.fn()
    render(<QuizGame vocab={VOCAB} onFinish={vi.fn()} onWordReviewed={onWordReviewed} />)

    const heading = screen.getByRole("heading", { level: 3 })
    const correctEntry = VOCAB.find((entry) => entry.word === heading.textContent)!

    act(() => {
      vi.advanceTimersByTime(10_000)
    })

    expect(onWordReviewed).toHaveBeenCalledWith(correctEntry.id, false)
  })
```

bằng:

```tsx
  it("reports onWordReviewed(id, false) when a question times out after the player has answered one", () => {
    const onWordReviewed = vi.fn()
    render(<QuizGame vocab={VOCAB} onFinish={vi.fn()} onWordReviewed={onWordReviewed} />)
    fireEvent.click(screen.getAllByRole("button")[0])

    const heading = screen.getByRole("heading", { level: 3 })
    const correctEntry = VOCAB.find((entry) => entry.word === heading.textContent)!

    act(() => {
      vi.advanceTimersByTime(10_000)
    })

    expect(onWordReviewed).toHaveBeenLastCalledWith(correctEntry.id, false)
  })

  it("does not grade a timed-out question 'Quên' while the player has not answered anything yet (regression: opening the quiz and walking away graded 10 words 'Quên')", () => {
    const onWordReviewed = vi.fn()
    const onFinish = vi.fn()
    render(<QuizGame vocab={VOCAB} onFinish={onFinish} onWordReviewed={onWordReviewed} />)

    for (let round = 0; round < 10; round++) {
      act(() => {
        vi.advanceTimersByTime(10_000)
      })
    }

    // Ván vẫn kết thúc như thường, cả 10 câu tính là sai — chỉ lịch ôn là không bị đụng.
    expect(onFinish).toHaveBeenCalledWith(0, 10, expect.any(Array))
    expect(onWordReviewed).not.toHaveBeenCalled()
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/study/__tests__/components/games/quiz-game.test.tsx`
Expected: FAIL đúng 1 test — "does not grade a timed-out question 'Quên'…" (`expected "spy" to not be called at all, but actually been called 10 times`). Test "…after the player has answered one" đã xanh sẵn — rào chắn để chốt mới không tắt hẳn việc chấm câu hết giờ.

- [ ] **Step 3: Sửa `quiz-game.tsx`**

Trong `src/features/study/components/games/quiz-game.tsx`, thay đoạn:

```tsx
import { useEffect, useState } from "react"
```

bằng:

```tsx
import { useEffect, useRef, useState } from "react"
```

Trong `src/features/study/components/games/quiz-game.tsx`, thay đoạn:

```tsx
  const [secondsLeft, setSecondsLeft] = useState(QUESTION_SECONDS)

  const question = questions[index]

  function advance(chosen: VocabEntry | null) {
    const gainedPoint = chosen?.id === question.correct.id
    onWordReviewed?.(question.correct.id, gainedPoint)
```

bằng:

```tsx
  const [secondsLeft, setSecondsLeft] = useState(QUESTION_SECONDS)
  // Ván này đã nhận ít nhất 1 câu trả lời chưa. Câu hết giờ khi người chơi chưa bấm câu nào (mở game rồi bỏ đi)
  // không có nghĩa là quên từ: vẫn tính là câu sai trong kết quả ván nhưng KHÔNG chấm "Quên" vào lịch ôn — cùng
  // chốt an toàn với hasTypedRef của Gõ từ.
  const hasAnsweredRef = useRef(false)

  const question = questions[index]

  function advance(chosen: VocabEntry | null) {
    const gainedPoint = chosen?.id === question.correct.id
    if (chosen) hasAnsweredRef.current = true
    if (hasAnsweredRef.current) onWordReviewed?.(question.correct.id, gainedPoint)
```

(`advance` chỉ được gọi từ `handleSelect` và effect hết giờ — không chạy lúc render, nên đọc/ghi ref ở đây hợp lệ.)

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/study/__tests__/components/games/quiz-game.test.tsx src/features/study/__tests__/components/games/game-tab.test.tsx`
Expected: PASS toàn bộ (kể cả "records a timed-out question as a mistake with no chosen meaning" — kết quả ván không đổi).

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **2** ở "Kiểm tra tay" của Task 10 kiểm lại):

```bash
git add src/features/study/components/games/quiz-game.tsx src/features/study/__tests__/components/games/quiz-game.test.tsx
git commit -m "fix: do not grade quiz timeouts before the first answer"
```

---

### Task 3: Gõ từ — đồng hồ ván đứng khi tab ẩn, không nhảy cóc sau khi khoá máy

**Files:**
- Modify: `src/features/study/components/games/spelling-game.tsx`
- Test: `src/features/study/__tests__/components/games/spelling-game.test.tsx`

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/study/__tests__/components/games/spelling-game.test.tsx`, thay đoạn:

```tsx
describe("SpellingGame", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })
```

bằng:

```tsx
// Giả lập chuyển tab / khoá màn hình — cùng cách journal-view.test.tsx đè document.visibilityState.
function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true })
}

describe("SpellingGame", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
  })

  afterEach(() => {
    setVisibility("visible")
    vi.useRealTimers()
  })
```

Trong `src/features/study/__tests__/components/games/spelling-game.test.tsx`, thêm vào cuối file, ngay trước dòng `})` cuối cùng (cách 1 dòng trống):

```tsx
  it("freezes the falling words while the tab is hidden, so switching tabs costs no lives and grades nothing (regression: words kept falling in a background tab)", () => {
    const onWordReviewed = vi.fn()
    const onFinish = vi.fn()
    render(<SpellingGame vocab={VOCAB} onFinish={onFinish} onWordReviewed={onWordReviewed} />)
    act(() => {
      vi.advanceTimersByTime(100)
    })
    typeChar(typingInput(), "z") // đã gõ — từ rơi hết giờ lúc này mới bị chấm "Quên"
    const word = screen.getAllByTestId("falling-word")[0].textContent!

    setVisibility("hidden")
    act(() => {
      vi.advanceTimersByTime(120_000)
    })

    expect(screen.queryAllByTestId("heart-full")).toHaveLength(5)
    expect(screen.getByText("Từ 0/10", { exact: false })).toBeInTheDocument()
    expect(onWordReviewed).not.toHaveBeenCalled()
    expect(onFinish).not.toHaveBeenCalled()

    setVisibility("visible")
    typeWord(typingInput(), word)

    expect(screen.getByText("Từ 1/10", { exact: false })).toBeInTheDocument()
  })

  it("does not drop every falling word at once on the one late tick after the phone was locked", () => {
    const onWordReviewed = vi.fn()
    render(<SpellingGame vocab={VOCAB} onFinish={vi.fn()} onWordReviewed={onWordReviewed} />)
    act(() => {
      vi.advanceTimersByTime(100)
    })
    typeChar(typingInput(), "z")

    // Khoá máy: trình duyệt hoãn hẳn timer; mở lại thì chỉ 1 nhịp bắn bù, Date.now() đã nhảy 1 phút.
    vi.setSystemTime(Date.now() + 60_000)
    act(() => {
      vi.advanceTimersByTime(50)
    })

    expect(screen.queryAllByTestId("heart-full")).toHaveLength(5)
    expect(onWordReviewed).not.toHaveBeenCalled()
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/study/__tests__/components/games/spelling-game.test.tsx`
Expected: FAIL đúng 2 test mới — "freezes the falling words while the tab is hidden…" (`expected [] to have a length of 5 but got +0` — cả 5 mạng đã mất khi tab "ẩn") và "does not drop every falling word at once…" (`expected [ …(4) ] to have a length of 5 but got 4`). Các test cũ xanh.

- [ ] **Step 3: Sửa `spelling-game.tsx`**

Trong `src/features/study/components/games/spelling-game.tsx`, thay đoạn:

```tsx
const TICK_MS = 50
```

bằng:

```tsx
const TICK_MS = 50
const MAX_TICK_STEP_MS = 250 // 1 nhịp cộng tối đa chừng này vào đồng hồ ván, dù Date.now() đã trôi xa hơn
```

Trong `src/features/study/components/games/spelling-game.tsx`, thay đoạn:

```tsx
  const finishedRef = useRef(false)
```

bằng:

```tsx
  const finishedRef = useRef(false)
  // Đồng hồ ván (ms) — chỉ chạy khi khu chơi đang hiện, xem vòng lặp chính bên dưới.
  const gameClockRef = useRef(0)
```

Trong `src/features/study/components/games/spelling-game.tsx`, thay đoạn:

```tsx
  // 1 vòng lặp duy nhất (setInterval, không phải requestAnimationFrame — tab chuyển nền vẫn chạy
  // tới đích, giống quy ước đã dùng ở useCountUp/count-money.tsx) cập nhật đồng thời: thời gian
  // trôi qua, từ nào rơi chạm đáy (trừ mạng), và có nên bắn thêm từ mới hay không — gộp vào 1
  // updater để tránh 2 effect riêng đọc/ghi cùng 1 state theo thứ tự khó đoán.
  useEffect(() => {
    const start = Date.now()
    const id = setInterval(() => {
      if (finishedRef.current) return
      const elapsed = Date.now() - start
      setNowMs(elapsed)
```

bằng:

```tsx
  // 1 vòng lặp duy nhất (setInterval) cập nhật đồng thời: đồng hồ ván, từ nào rơi chạm đáy (trừ mạng), và có nên
  // bắn thêm từ mới hay không — gộp vào 1 updater để tránh 2 effect riêng đọc/ghi cùng 1 state theo thứ tự khó đoán.
  // Đồng hồ ván (gameClockRef) không lấy thẳng Date.now(): tab ẩn (chuyển tab, khoá màn hình) thì đứng hẳn, và mỗi
  // nhịp chỉ cộng tối đa MAX_TICK_STEP_MS — trình duyệt hoãn timer lúc khoá máy rồi bắn bù 1 nhịp khi mở lại, lúc
  // đó Date.now() đã nhảy cả phút. Trước đây cả 2 trường hợp làm mọi từ đang rơi chạm đáy (mất mạng, chấm "Quên").
  useEffect(() => {
    let lastTickAt = Date.now()
    const id = setInterval(() => {
      const now = Date.now()
      const step = Math.min(Math.max(0, now - lastTickAt), MAX_TICK_STEP_MS)
      lastTickAt = now
      if (finishedRef.current || document.visibilityState === "hidden") return
      gameClockRef.current += step
      const elapsed = gameClockRef.current
      setNowMs(elapsed)
```

Phần còn lại của updater `setRound((prev) => { ... })` giữ nguyên — nó đã dùng `elapsed` cho cả `missedNow`, `canSpawn`, `startedAt` lẫn `lastSpawnAt`.

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/study/__tests__/components/games/spelling-game.test.tsx src/features/study/__tests__/components/games/game-tab.test.tsx`
Expected: PASS toàn bộ — các test cũ dùng `vi.advanceTimersByTime` (mỗi nhịp 50ms, dưới `MAX_TICK_STEP_MS`) nên thời gian rơi/bắn từ không đổi.

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **3** ở "Kiểm tra tay" của Task 10 kiểm lại):

```bash
git add src/features/study/components/games/spelling-game.tsx src/features/study/__tests__/components/games/spelling-game.test.tsx
git commit -m "fix: freeze the spelling game clock while the tab is hidden"
```

---

### Task 4: Gõ từ — từ vừa chạm đáy không còn "gõ trúng" được

**Files:**
- Modify: `src/features/study/components/games/spelling-game.tsx`
- Test: `src/features/study/__tests__/components/games/spelling-game.test.tsx`

**Interfaces:**
- Consumes: `gameClockRef` của Task 3 (cập nhật đồng bộ ngay trong nhịp, trước khi React vẽ lại).

- [ ] **Step 1: Viết test thất bại**

Test cố ý cho đúng 1 nhịp chạy **ngoài** `act` để dựng lại khe hở có thật trên trình duyệt: nhịp setInterval đã đưa từ chạm đáy nhưng React chưa vẽ lại, thì chữ cuối tới. React sẽ cảnh báo "not wrapped in act" — `console.error` được tắt riêng cho 2 dòng đó.

Trong `src/features/study/__tests__/components/games/spelling-game.test.tsx`, thêm vào cuối file, ngay trước dòng `})` cuối cùng (cách 1 dòng trống):

```tsx
  it("does not count a word as both typed and missed when its last letter lands on the tick it hits the bottom (regression: the round counted it twice)", () => {
    const onWordReviewed = vi.fn()
    // Lượt chỉ có 1 từ: "word0" xuất hiện ở nhịp đầu (50ms) và chạm đáy ở nhịp 15050ms.
    render(<SpellingGame vocab={[vocab("0")]} onFinish={vi.fn()} onWordReviewed={onWordReviewed} />)
    act(() => {
      vi.advanceTimersByTime(15_000)
    })
    typeWord(typingInput(), "word")

    // Nhịp làm từ chạm đáy chạy NGOÀI act: React chưa kịp vẽ lại thì chữ cuối đã tới — đúng khe hở giữa 1 nhịp
    // setInterval và lần vẽ lại của nó trên trình duyệt thật. Cảnh báo "not wrapped in act" là có chủ đích.
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
    vi.advanceTimersByTime(50)
    typeChar(typingInput(), "0")
    consoleError.mockRestore()

    expect(screen.getByText("Từ 1/1", { exact: false })).toBeInTheDocument()
    expect(onWordReviewed.mock.calls).toEqual([["0", false]])
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/study/__tests__/components/games/spelling-game.test.tsx`
Expected: FAIL đúng 1 test — "does not count a word as both typed and missed…" (`Unable to find an element with the text: Từ 1/1` — màn hiện "Từ 2/1": từ vừa tính "rơi mất" vừa tính "gõ trúng").

- [ ] **Step 3: Sửa `spelling-game.tsx`**

Trong `src/features/study/components/games/spelling-game.tsx`, thay đoạn:

```tsx
  function isPrefixOfFallingWord(text: string): boolean {
    return round.fallingWords.some((w) => w.entry.word.toLowerCase().startsWith(text))
  }
```

bằng:

```tsx
  // Từ còn đang rơi theo đồng hồ ván. Nhịp vừa đưa 1 từ chạm đáy đã cập nhật gameClockRef nhưng React có thể chưa
  // kịp vẽ lại (round ở đây vẫn còn từ đó) — gõ nốt chữ cuối đúng lúc ấy không được tính từ đó vừa "gõ trúng" vừa
  // "rơi mất" (đếm 2 lần, chấm cả "Nhớ" lẫn "Quên").
  function liveFallingWords(): FallingWord[] {
    return round.fallingWords.filter((w) => gameClockRef.current - w.startedAt < FALL_DURATION_MS)
  }

  function isPrefixOfFallingWord(text: string): boolean {
    return liveFallingWords().some((w) => w.entry.word.toLowerCase().startsWith(text))
  }
```

Trong `src/features/study/components/games/spelling-game.tsx`, thay đoạn:

```tsx
      const exact = round.fallingWords.find((w) => w.entry.word.toLowerCase() === next)
```

bằng:

```tsx
      const exact = liveFallingWords().find((w) => w.entry.word.toLowerCase() === next)
```

(`liveFallingWords`/`isPrefixOfFallingWord` chỉ được gọi trong `handleChange` — không chạy lúc render, nên đọc ref ở đây hợp lệ.)

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/study/__tests__/components/games/spelling-game.test.tsx`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit:

```bash
git add src/features/study/components/games/spelling-game.tsx src/features/study/__tests__/components/games/spelling-game.test.tsx
git commit -m "fix: stop a spelling word from counting as typed and missed at once"
```

---

### Task 5: Ghép cặp chỉ để luyện, không chấm lịch ôn (Quyết định 1-A)

**Files:**
- Modify: `src/features/study/components/games/match-game.tsx`
- Test: `src/features/study/__tests__/components/games/game-tab.test.tsx`, `src/features/study/__tests__/components/games/match-game.test.tsx`

Test cũ đổi hành vi: 3 test `onWordReviewed` của `match-game.test.tsx` ("reports onWordReviewed(vocabId, true) when a pair is matched", "does NOT call onWordReviewed when a pair is mismatched", "does not crash when onWordReviewed is omitted") — xoá, vì prop không còn (2 test đầu còn lỗi kiểu ở `tsc`). "forwards onWordReviewed down to the active game" của `game-tab.test.tsx` đang chơi Ghép cặp — chuyển sang Trắc nghiệm.

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/study/__tests__/components/games/game-tab.test.tsx`, thay đoạn:

```tsx
    fireEvent.click(screen.getByText("Ghép cặp"))
    const cards = screen.getAllByRole("button").filter((b) => b.hasAttribute("data-vocab-id"))
    const sorted = [...cards].sort((a, b) =>
      (a.getAttribute("data-vocab-id") ?? "").localeCompare(b.getAttribute("data-vocab-id") ?? "")
    )
    fireEvent.click(sorted[0])
    fireEvent.click(sorted[1])

    expect(onWordReviewed).toHaveBeenCalledWith(sorted[0].getAttribute("data-vocab-id"), true)
  })
```

bằng:

```tsx
    fireEvent.click(screen.getByText("Trắc nghiệm"))
    const word = screen.getByRole("heading", { level: 3 }).textContent
    const correct = VOCAB.find((entry) => entry.word === word)!
    fireEvent.click(screen.getByRole("button", { name: correct.meaning }))

    expect(onWordReviewed).toHaveBeenCalledWith(correct.id, true)
  })

  it("keeps Ghép cặp as practice only: matching every pair reports nothing to the review schedule", () => {
    const onWordReviewed = vi.fn()
    render(
      <GameTab
        vocab={VOCAB}
        highScores={HIGH_SCORES}
        streak={STREAK}
        onFinish={vi.fn(() => ({ isNewHighScore: false }))}
        onWordReviewed={onWordReviewed}
      />
    )

    fireEvent.click(screen.getByText("Ghép cặp"))
    playMatchGameToCompletion()

    expect(onWordReviewed).not.toHaveBeenCalled()
  })
```

Trong `src/features/study/__tests__/components/games/match-game.test.tsx`, xoá đoạn sau (cùng dòng trống ngay sau nó):

```tsx
  it("reports onWordReviewed(vocabId, true) when a pair is matched", () => {
    const onWordReviewed = vi.fn()
    render(<MatchGame vocab={VOCAB} onFinish={vi.fn()} onWordReviewed={onWordReviewed} />)

    const sorted = sortedByVocabId(screen.getAllByRole("button"))
    fireEvent.click(sorted[0])
    fireEvent.click(sorted[1]) // sorted[0]/[1] luôn là 1 cặp giống nhau

    expect(onWordReviewed).toHaveBeenCalledWith(sorted[0].getAttribute("data-vocab-id"), true)
  })

  it("does NOT call onWordReviewed when a pair is mismatched", () => {
    const onWordReviewed = vi.fn()
    render(<MatchGame vocab={VOCAB} onFinish={vi.fn()} onWordReviewed={onWordReviewed} />)

    const sorted = sortedByVocabId(screen.getAllByRole("button"))
    fireEvent.click(sorted[0])
    fireEvent.click(sorted[2]) // chắc chắn khác vocabId — chắc chắn lệch cặp

    expect(onWordReviewed).not.toHaveBeenCalled()
  })

  it("does not crash when onWordReviewed is omitted", () => {
    render(<MatchGame vocab={VOCAB} onFinish={vi.fn()} />)

    const sorted = sortedByVocabId(screen.getAllByRole("button"))
    expect(() => {
      fireEvent.click(sorted[0])
      fireEvent.click(sorted[1])
    }).not.toThrow()
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/study/__tests__/components/games/game-tab.test.tsx src/features/study/__tests__/components/games/match-game.test.tsx`
Expected: FAIL đúng 1 test — "keeps Ghép cặp as practice only…" (`expected "spy" to not be called at all, but actually been called 6 times`). "forwards onWordReviewed down to the active game" (bản Trắc nghiệm) đã xanh sẵn.

- [ ] **Step 3: Sửa `match-game.tsx`**

Trong `src/features/study/components/games/match-game.tsx`, thay đoạn:

```tsx
interface MatchGameProps {
  vocab: VocabEntry[]
  onFinish: (score: number, total?: number) => void
  onWordReviewed?: (wordId: string, correct: boolean) => void
}
```

bằng:

```tsx
// Ghép cặp chỉ để luyện: không báo onWordReviewed (không chấm lịch ôn). Ghép được 1 cặp là nhờ nhớ VỊ TRÍ thẻ đã
// lật (hay chỉ còn đúng 2 thẻ cuối), không chứng tỏ nhớ nghĩa — trước đây mỗi ván chấm "Nhớ" cho đủ 6 từ.
interface MatchGameProps {
  vocab: VocabEntry[]
  onFinish: (score: number, total?: number) => void
}
```

Trong `src/features/study/components/games/match-game.tsx`, thay đoạn:

```tsx
function MatchGame({ vocab, onFinish, onWordReviewed }: MatchGameProps) {
```

bằng:

```tsx
function MatchGame({ vocab, onFinish }: MatchGameProps) {
```

Trong `src/features/study/components/games/match-game.tsx`, thay đoạn:

```tsx
      setMatchBurst(nextMatched.length)
      onWordReviewed?.(first.vocabId, true)
      if (nextMatched.length === actualPairCount) {
```

bằng:

```tsx
      setMatchBurst(nextMatched.length)
      if (nextMatched.length === actualPairCount) {
```

Trong `src/features/study/components/games/match-game.tsx`, thay đoạn:

```tsx
    // KHÔNG gọi onWordReviewed ở nhánh lệch cặp bên dưới — lật lệch thường do quên vị trí thẻ
    // trên bàn chơi, không phải quên nghĩa từ; chấm "Quên" ở đây sẽ làm nhiễu lịch ôn SRS.
    mismatchTimerRef.current = setTimeout(() => {
```

bằng:

```tsx
    mismatchTimerRef.current = setTimeout(() => {
```

`game-registry.ts` không đổi: kiểu `Component` có `onWordReviewed` tuỳ chọn, `MatchGame` bỏ prop vẫn gán được; `GameTab` vẫn truyền, Ghép cặp bỏ qua.

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/study/__tests__/components/games/game-tab.test.tsx src/features/study/__tests__/components/games/match-game.test.tsx src/features/study/__tests__/game-registry.test.ts`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **4** ở "Kiểm tra tay" của Task 10 kiểm lại):

```bash
git add src/features/study/components/games/match-game.tsx src/features/study/__tests__/components/games/game-tab.test.tsx src/features/study/__tests__/components/games/match-game.test.tsx
git commit -m "fix: keep the match game out of the review schedule"
```

---

### Task 6: `isDueReview` + `useStudy().gradeFromGame` — chỉ chấm từ đang tới hạn ôn (Quyết định 2-A)

**Files:**
- Modify: `src/lib/study/srs-calculations.ts`, `src/lib/study/use-study.ts`
- Test: `src/lib/__tests__/study/srs-calculations.test.ts`, `src/lib/__tests__/study/use-study.test.ts`

**Interfaces:**
- Produces: `isDueReview(state: WordReviewState | undefined, today: string): boolean`; `useStudy().gradeFromGame(wordId: string, correct: boolean): void` — dùng ở Task 7.

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/study/srs-calculations.test.ts`, thay đoạn:

```ts
  getTodayQueue,
  isNewWord,
} from "@/lib/study/srs-calculations"
```

bằng:

```ts
  getTodayQueue,
  isDueReview,
  isNewWord,
} from "@/lib/study/srs-calculations"
```

Trong `src/lib/__tests__/study/srs-calculations.test.ts`, thêm ngay trước đoạn:

```ts
describe("getTodayQueue", () => {
```

phần sau (cách 1 dòng trống):

```ts
describe("isDueReview", () => {
  const TODAY = "2026-01-10"

  it("is true for a word already studied whose review day has come", () => {
    const studied = { ...initialReviewState("v-1", "2026-01-01"), repetitions: 1, lastReviewedAt: "t", dueAt: TODAY }
    const forgotten = applyGrade(initialReviewState("v-2", "2026-01-08"), "again", "2026-01-09", "t")

    expect(isDueReview(studied, TODAY)).toBe(true)
    expect(isDueReview({ ...studied, dueAt: "2026-01-05" }, TODAY)).toBe(true)
    // Quên hôm qua (repetitions về 0 nhưng đã có lần chấm) và seed "đã học" tới hạn cũng là lượt ôn thật.
    expect(isDueReview(forgotten, TODAY)).toBe(true)
    expect(isDueReview(seedLearnedReviewState("v-3", "2026-01-04"), TODAY)).toBe(true)
  })

  it("is false for a new word, a word not due yet, and a word with no review state", () => {
    const later = {
      ...initialReviewState("v-1", "2026-01-01"),
      repetitions: 2,
      lastReviewedAt: "t",
      dueAt: "2026-01-11",
    }

    expect(isDueReview(initialReviewState("v-2", "2026-01-01"), TODAY)).toBe(false)
    expect(isDueReview(later, TODAY)).toBe(false)
    expect(isDueReview(undefined, TODAY)).toBe(false)
  })
})
```

Trong `src/lib/__tests__/study/use-study.test.ts`, thay đoạn (Plan 3 giữ nguyên dòng này, chỉ thêm `vi.mock("sonner", ...)` ngay dưới):

```ts
import { dayKey } from "@/lib/date"
```

bằng:

```ts
import { dayKey, shiftDay } from "@/lib/date"
import type { WordReviewState } from "@/lib/study/types"
```

Trong `src/lib/__tests__/study/use-study.test.ts`, thêm ngay sau đoạn (đuôi của test cuối trong `describe("useStudy", ...)` — KHÔNG thêm vào cuối file: Plan 3 đã nối `describe("useStudy — không ghi được (bộ nhớ đầy)")` ở cuối, mọi lần ghi trong đó đều hỏng):

```ts
    expect(result.current.learned).toEqual([])
    expect(result.current.wordReviews["v-0007"]).toEqual(graded)
  })
```

phần sau (cách 1 dòng trống):

```ts
  describe("gradeFromGame (mini-game answers)", () => {
    // Đã chấm "Nhớ" 1 lần hôm qua → tới hạn ôn đúng hôm nay (vi.setSystemTime ở beforeEach).
    function review(wordId: string, overrides: Partial<WordReviewState> = {}): WordReviewState {
      return {
        wordId,
        easeFactor: 2.5,
        intervalDays: 1,
        repetitions: 1,
        dueAt: dayKey(),
        lastReviewedAt: "2025-12-31T09:00:00.000Z",
        ...overrides,
      }
    }

    async function renderWithReviews(wordReviews: Record<string, WordReviewState>) {
      window.localStorage.setItem(STUDY_STORAGE_KEY, JSON.stringify({ ...DEFAULT_STUDY_STATE, wordReviews }))
      const view = renderHook(() => useStudy())
      await waitFor(() => expect(view.result.current.hydrated).toBe(true))
      return view
    }

    it("grades a word due for review today: a right answer as Nhớ, a wrong one as Quên", async () => {
      const { result } = await renderWithReviews({ "v-0001": review("v-0001"), "v-0002": review("v-0002") })

      act(() => {
        result.current.gradeFromGame("v-0001", true)
        result.current.gradeFromGame("v-0002", false)
      })

      expect(getStoredStudy().wordReviews["v-0001"]).toMatchObject({ repetitions: 2, intervalDays: 6 })
      expect(getStoredStudy().wordReviews["v-0002"]).toMatchObject({ repetitions: 0, intervalDays: 1 })
    })

    it("leaves a new word alone, so a game never uses up the day's new words (regression: one quiz introduced 10 random new words)", async () => {
      const fresh = review("v-0003", { repetitions: 0, intervalDays: 0, lastReviewedAt: null })
      const { result } = await renderWithReviews({ "v-0003": fresh })

      act(() => {
        result.current.gradeFromGame("v-0003", true)
      })

      expect(getStoredStudy().wordReviews["v-0003"]).toEqual(fresh)
    })

    it("leaves a word that is not due yet alone, right or wrong", async () => {
      const later = review("v-0014", { repetitions: 3, intervalDays: 15, dueAt: shiftDay(dayKey(), 3) })
      const { result } = await renderWithReviews({ "v-0014": later })

      act(() => {
        result.current.gradeFromGame("v-0014", false)
      })
      act(() => {
        result.current.gradeFromGame("v-0014", true)
      })

      expect(getStoredStudy().wordReviews["v-0014"]).toEqual(later)
    })

    it("ignores a word that has no review entry yet", async () => {
      const { result } = await renderWithReviews({})

      act(() => {
        result.current.gradeFromGame("v-0005", true)
      })

      expect(getStoredStudy().wordReviews["v-0005"]).toBeUndefined()
    })
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/study/srs-calculations.test.ts src/lib/__tests__/study/use-study.test.ts`
Expected: FAIL đúng 6 test mới — 2 test `isDueReview` (`TypeError: … isDueReview is not a function`) và 4 test `gradeFromGame` (`TypeError: result.current.gradeFromGame is not a function`). Các test cũ xanh.

- [ ] **Step 3: Thêm `isDueReview` và `gradeFromGame`**

Trong `src/lib/study/srs-calculations.ts`, thêm ngay sau đoạn:

```ts
function isNewWord(state: WordReviewState): boolean {
  return state.repetitions === 0 && state.lastReviewedAt === null
}
```

phần sau (cách 1 dòng trống):

```ts
// Lượt ôn thật tới hạn hôm nay (đúng nhóm `reviews` của getTodayQueue): đã chấm ít nhất 1 lần hay seed "đã học",
// và dueAt đã tới. Mini-game chỉ được chấm những từ này — xem useStudy().gradeFromGame.
function isDueReview(state: WordReviewState | undefined, today: string): boolean {
  return state !== undefined && !isNewWord(state) && state.dueAt <= today
}
```

Trong `src/lib/study/srs-calculations.ts`, thay đoạn:

```ts
  isNewWord,
  type TodayQueue,
```

bằng:

```ts
  isNewWord,
  isDueReview,
  type TodayQueue,
```

Trong `src/lib/study/use-study.ts`, thay đoạn (nếu Plan 3 đã đổi danh sách import này, chỉ thêm `isDueReview` theo thứ tự abc):

```ts
import {
  applyGrade,
  ensureReviewStates,
  initialReviewState,
  seedLearnedReviewState,
} from "@/lib/study/srs-calculations"
```

bằng:

```ts
import {
  applyGrade,
  ensureReviewStates,
  initialReviewState,
  isDueReview,
  seedLearnedReviewState,
} from "@/lib/study/srs-calculations"
```

Trong `src/lib/study/use-study.ts`, thêm ngay trước đoạn (dòng đầu chú thích của `seedReviews`, ngay sau `gradeWord` — Plan 3 không đổi dòng này, còn đuôi `gradeWord` thì Plan 3 đã đổi `persist(...)`/`[persist]` thành `save(...)`/`[save]`):

```ts
  // Ghi lại 1 lần các entry SRS còn thiếu (từ mới, hoặc lần đầu bật tính năng) ngay khi dữ liệu
```

phần sau (cách 1 dòng trống):

```ts
  // Đáp án từ mini-game (Trắc nghiệm, Gõ từ): chỉ chấm từ đang tới hạn ôn hôm nay — đúng → "Nhớ", sai → "Quên".
  // Từ mới và từ chưa tới hạn chỉ là luyện thêm, lịch ôn giữ nguyên: trước đây 1 ván 10 câu đưa luôn 10 từ mới ngẫu
  // nhiên vào lịch (hết phần từ mới cả ngày của thẻ ôn) và đẩy lịch của từ chưa tới hạn đi xa.
  const gradeFromGame = useCallback(
    (wordId: string, correct: boolean) => {
      if (!isDueReview(stateRef.current.wordReviews[wordId], dayKey())) return
      gradeWord(wordId, correct ? "good" : "again")
    },
    [gradeWord]
  )
```

Trong `src/lib/study/use-study.ts`, thay đoạn (object trả về của hook):

```ts
    gradeWord,
    seedReviews,
```

bằng:

```ts
    gradeWord,
    gradeFromGame,
    seedReviews,
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/study/srs-calculations.test.ts src/lib/__tests__/study/use-study.test.ts`
Expected: PASS toàn bộ (kể cả các test của Plan 3 trong `use-study.test.ts`).

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit:

```bash
git add src/lib/study/srs-calculations.ts src/lib/study/use-study.ts src/lib/__tests__/study/srs-calculations.test.ts src/lib/__tests__/study/use-study.test.ts
git commit -m "fix: add a game grading path that only touches words due for review"
```

---

### Task 7: `StudyView` nối mini-game vào `gradeFromGame`

**Files:**
- Modify: `src/features/study/components/study-view.tsx`, `src/lib/study/types.ts` (chú thích `introducedOn`)
- Test: `src/features/study/__tests__/components/study-view.test.tsx`

**Interfaces:**
- Consumes: `useStudy().gradeFromGame` của Task 6.

Test cũ đổi hành vi: "feeds mini-game results into the SRS schedule via gradeWord" (ghép 1 cặp rồi đòi "9 từ mới" — tức đòi game ăn 1 từ mới) — thay bằng test dưới.

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/study/__tests__/components/study-view.test.tsx`, thay đoạn:

```tsx
  it("feeds mini-game results into the SRS schedule via gradeWord", async () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getByRole("button", { name: "Trò chơi" }))
    fireEvent.click(screen.getByText("Ghép cặp"))
    const cards = screen.getAllByRole("button").filter((b) => b.hasAttribute("data-vocab-id"))
    const sorted = [...cards].sort((a, b) =>
      (a.getAttribute("data-vocab-id") ?? "").localeCompare(b.getAttribute("data-vocab-id") ?? "")
    )
    fireEvent.click(sorted[0])
    fireEvent.click(sorted[1]) // luôn là 1 cặp giống nhau — chắc chắn ăn cặp, bất kể 6 cặp nào được rút ngẫu nhiên

    fireEvent.click(screen.getByRole("button", { name: "Hôm nay" }))
    await waitFor(() =>
      expect(screen.getByText("0/3 nhiệm vụ · 0 từ cần ôn · 9 từ mới · ngày 14/08")).toBeInTheDocument()
    )
  })
```

bằng:

```tsx
  it("lets a mini-game grade only the words due for review today, never new words (regression: one quiz used up the day's new words)", async () => {
    // v-9: chấm "Nhớ" hôm qua → tới hạn ôn hôm nay. v-0..v-8: từ mới (seedReviews tạo lịch lúc mở trang).
    window.localStorage.setItem(
      STUDY_STORAGE_KEY,
      JSON.stringify({
        wordReviews: {
          "v-9": {
            wordId: "v-9",
            easeFactor: 2.5,
            intervalDays: 1,
            repetitions: 1,
            dueAt: "2026-08-14",
            lastReviewedAt: "2026-08-13T09:00:00.000Z",
          },
        },
      })
    )
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)
    await waitFor(() =>
      expect(screen.getByText("0/3 nhiệm vụ · 1 từ cần ôn · 9 từ mới · ngày 14/08")).toBeInTheDocument()
    )

    // Kho 10 từ → Trắc nghiệm hỏi đủ cả 10 từ, mỗi từ 1 câu; trả lời đúng hết.
    fireEvent.click(screen.getByRole("button", { name: "Trò chơi" }))
    fireEvent.click(screen.getByText("Trắc nghiệm"))
    for (let i = 0; i < 10; i++) {
      const word = screen.getByRole("heading", { level: 3 }).textContent
      const correct = VOCAB.find((entry) => entry.word === word)!
      fireEvent.click(screen.getByRole("button", { name: correct.meaning }))
    }

    await waitFor(() =>
      expect(screen.getByText("0/3 nhiệm vụ · 0 từ cần ôn · 9 từ mới · ngày 14/08")).toBeInTheDocument()
    )
    const { wordReviews } = JSON.parse(window.localStorage.getItem(STUDY_STORAGE_KEY) ?? "{}")
    expect(wordReviews["v-9"]).toMatchObject({ repetitions: 2, dueAt: "2026-08-20" })
    for (const entry of VOCAB.slice(0, 9)) {
      expect(wordReviews[entry.id].lastReviewedAt).toBeNull()
    }
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/study/__tests__/components/study-view.test.tsx`
Expected: FAIL đúng 1 test — "lets a mini-game grade only the words due for review today…" (`Unable to find an element with the text: 0/3 nhiệm vụ · 0 từ cần ôn · 9 từ mới · ngày 14/08` — đầu trang hiện "0 từ mới": cả 9 từ mới đã bị ván Trắc nghiệm đưa vào lịch).

- [ ] **Step 3: Nối `GameTab` vào `gradeFromGame`**

Trong `src/features/study/components/study-view.tsx`, thay đoạn (danh sách lấy từ `useStudy()`):

```tsx
    gradeWord,
    hydrated,
```

bằng:

```tsx
    gradeWord,
    gradeFromGame,
    hydrated,
```

Trong `src/features/study/components/study-view.tsx`, thay đoạn:

```tsx
            onWordReviewed={(wordId, correct) => gradeWord(wordId, correct ? "good" : "again")}
```

bằng:

```tsx
            onWordReviewed={gradeFromGame}
```

Trong `src/lib/study/types.ts`, thay đoạn:

```ts
  // dayKey lần đầu 1 từ MỚI được chấm (thẻ ôn hay mini-game) — để đếm số từ mới đã học hôm nay. Từ chấm trước khi
  // có field này, hay từ seed "đã học", không có.
```

bằng:

```ts
  // dayKey lần đầu 1 từ MỚI được chấm ở thẻ ôn (mini-game không chấm từ mới — xem useStudy().gradeFromGame) — để
  // đếm số từ mới đã học hôm nay. Từ chấm trước khi có field này, hay từ seed "đã học", không có.
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/study/__tests__/components/study-view.test.tsx src/features/study/__tests__/components/games/game-tab.test.tsx src/lib/__tests__/study/use-study.test.ts`
Expected: PASS toàn bộ (thẻ ôn vẫn chấm qua `gradeWord(..., { markLearned: true })` — các test "grading a due word from Hôm nay…" không đổi).

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **5** ở "Kiểm tra tay" của Task 10 kiểm lại):

```bash
git add src/features/study/components/study-view.tsx src/lib/study/types.ts src/features/study/__tests__/components/study-view.test.tsx
git commit -m "fix: let mini-games grade only words due for review"
```

---

### Task 8: Gõ từ chỉ rút mục gõ lại được nguyên văn (Quyết định 3-A)

**Files:**
- Modify: `src/lib/study/game-calculations.ts`
- Test: `src/lib/__tests__/study/game-calculations.test.ts`

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/study/game-calculations.test.ts`, thay đoạn:

```ts
  it("accepts a normal word with no placeholder", () => {
    expect(isTypableWord(vocab("normal", "hello"))).toBe(true)
  })
```

bằng:

```ts
  it("accepts a normal word with no placeholder", () => {
    expect(isTypableWord(vocab("normal", "hello"))).toBe(true)
  })

  it("rejects a word with brackets, a slash or a plus sign, which nobody types exactly as written", () => {
    expect(isTypableWord(vocab("paren", "busy (with)"))).toBe(false)
    expect(isTypableWord(vocab("slash", "younger brother/sister"))).toBe(false)
    expect(isTypableWord(vocab("plus", "dress + clothes"))).toBe(false)
    expect(isTypableWord(vocab("dot", "kind of + adj."))).toBe(false)
  })

  it("accepts spaces, hyphens and capitals, which are typed as is", () => {
    expect(isTypableWord(vocab("space", "New Zealand"))).toBe(true)
    expect(isTypableWord(vocab("hyphen", "T-shirt"))).toBe(true)
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/study/game-calculations.test.ts`
Expected: FAIL đúng 1 test — "rejects a word with brackets, a slash or a plus sign…" (`expected true to be false`). "accepts spaces, hyphens and capitals…" đã xanh sẵn — rào chắn để luật mới không loại nhầm "T-shirt", "New Zealand", "part-time".

- [ ] **Step 3: Sửa `isTypableWord`**

Trong `src/lib/study/game-calculations.ts`, thay đoạn:

```ts
// Một số mục trong content/vocabulary.jsonl là mẫu collocation chứa dấu "..." literal (vd.
// "offer ... (to ...)", "go to ...") — không thể gõ đúng chữ để so khớp chính xác. Loại các mục
// này khỏi vòng Gõ từ (SpellingGame) trước khi rút ngẫu nhiên, để người chơi không bao giờ gặp
// từ không thể thắng được. Trắc nghiệm/Ghép cặp không cần lọc vì không yêu cầu gõ chữ.
function isTypableWord(entry: VocabEntry): boolean {
  return !entry.word.includes("...")
}
```

bằng:

```ts
// Gõ từ (SpellingGame) chỉ rút mục gõ lại được đúng từng chữ: chữ cái, chữ số, khoảng trắng, gạch nối ("part-time",
// "T-shirt"). Mục có dấu khác trong content/vocabulary.jsonl — mẫu collocation "..." ("offer ... (to ...)"), ngoặc
// ("busy (with)"), "/" ("younger brother/sister"), "+" ("dress + clothes") — không ai gõ đúng nguyên văn được: từ rơi
// hết giờ và bị chấm "Quên" oan. Trắc nghiệm/Ghép cặp không cần lọc vì không yêu cầu gõ chữ.
function isTypableWord(entry: VocabEntry): boolean {
  return /^[\p{L}\p{N} -]+$/u.test(entry.word)
}
```

(Regex `\p{…}` với cờ `u` đã dùng sẵn trong `src/features/study/memorize-answer.ts`, `tsc` với `target: ES2017` nhận được.)

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/study/game-calculations.test.ts src/features/study/__tests__/components/games/spelling-game.test.tsx`
Expected: PASS toàn bộ (kho test của Gõ từ là "word0".."word9", vẫn gõ được).

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **6** ở "Kiểm tra tay" của Task 10 kiểm lại):

```bash
git add src/lib/study/game-calculations.ts src/lib/__tests__/study/game-calculations.test.ts
git commit -m "fix: leave punctuated entries out of the spelling game"
```

---

### Task 9: README — mini-game chấm lịch ôn thế nào

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Sửa dòng `/study`**

Trong `README.md`, thay đoạn (giữa dòng `/study` của bảng route):

```markdown
rồi tối đa 10 từ mới mỗi ngày gắn nhãn "Mới" — đếm theo ngày từ mới được chấm lần đầu, `introducedOn`, kể cả qua mini-game — 5 thẻ mỗi lượt
```

bằng:

```markdown
rồi tối đa 10 từ mới mỗi ngày gắn nhãn "Mới" — đếm theo ngày từ mới được chấm lần đầu ở thẻ ôn, `introducedOn` (mini-game không bao giờ chấm từ mới) — 5 thẻ mỗi lượt
```

- [ ] **Step 2: Sửa bảng mini-game**

Trong `README.md`, thay đoạn:

```markdown
| Trắc nghiệm (`quiz`) | Chọn đúng nghĩa trong 4 lựa chọn, 10 câu, mỗi câu giới hạn 10 giây | `quiz-game.tsx` |
| Ghép cặp (`match`) | Lật thẻ tìm đúng cặp từ ↔ nghĩa, 6 cặp, nổ pháo hoa (`Fireworks`) mỗi lần ghép đúng | `match-game.tsx` |
| Gõ từ (`spelling`) | "Falling words" — từ rơi dần xuống, gõ đúng từ trước khi chạm đáy, 5 mạng, 10 từ/lượt | `spelling-game.tsx` |
```

bằng:

```markdown
| Trắc nghiệm (`quiz`) | Chọn đúng nghĩa trong 4 lựa chọn, 10 câu, mỗi câu giới hạn 10 giây (đồng hồ đứng khi chuyển tab hay khoá màn hình) | `quiz-game.tsx` |
| Ghép cặp (`match`) | Lật thẻ tìm đúng cặp từ ↔ nghĩa, 6 cặp, nổ pháo hoa (`Fireworks`) mỗi lần ghép đúng; chỉ để luyện, không chấm lịch ôn | `match-game.tsx` |
| Gõ từ (`spelling`) | "Falling words" — từ rơi dần xuống, gõ đúng từ trước khi chạm đáy, 5 mạng, 10 từ/lượt; chỉ rút từ gõ lại được nguyên văn (chữ, số, khoảng trắng, gạch nối — bỏ mục có "...", ngoặc, "/", "+"); từ đứng yên khi chuyển tab hay khoá màn hình | `spelling-game.tsx` |
```

- [ ] **Step 3: Thêm đoạn mô tả cách chấm**

Trong `README.md`, thêm ngay sau đoạn (cuối đoạn `game-registry.ts` là nguồn sự thật duy nhất…):

```markdown
1 streak chơi hàng ngày dùng chung cho cả 3 game (`GameStreak`).
```

phần sau (cách 1 dòng trống):

```markdown
Trắc nghiệm và Gõ từ báo từng từ trả lời đúng/sai qua `onWordReviewed` → `useStudy().gradeFromGame`: chỉ từ **đang tới hạn ôn hôm nay** (đã chấm ít nhất 1 lần hay seed "đã học", `dueAt` đã tới — `isDueReview` trong `srs-calculations.ts`) mới được chấm, đúng → "Nhớ", sai → "Quên", vẫn tối đa 1 lần chấm/từ/ngày như thẻ ôn; từ mới và từ chưa tới hạn chỉ là luyện thêm, lịch ôn giữ nguyên. Câu hết giờ khi chưa trả lời câu nào, hay từ rơi chạm đáy khi chưa gõ chữ nào, không bị chấm "Quên". Ghép cặp không báo gì.
```

- [ ] **Step 4: Commit**

Tự đọc lại 3 chỗ vừa sửa so với code của Task 1–8 rồi commit:

```bash
git add README.md
git commit -m "docs: describe how the mini-games grade the review schedule"
```

---

### Task 10: Checkpoint

- [ ] **Step 1: Kiểu**

Run: `npx tsc --noEmit`
Expected: không lỗi (đặc biệt: không còn chỗ nào truyền `onWordReviewed` thẳng cho `<MatchGame>`).

- [ ] **Step 2: Lint + định dạng**

Run: `npm run lint` rồi `npm run format:check`
Expected: sạch cả 2 (`npm run format` nếu `format:check` báo file nào, rồi xem lại diff).

- [ ] **Step 3: Toàn bộ test**

Run: `npm run test`
Expected: PASS toàn bộ.

- [ ] **Step 4: Review cả nhánh**

Run: `git log --oneline developer..HEAD` (9 commit, đúng thứ tự Task 1–9) và `git diff developer...HEAD --stat` — chỉ các file ở `## Cấu trúc file`. Đọc lại `git diff developer...HEAD` 1 lượt.

### Kiểm tra tay

Chạy `npm run dev`, đăng nhập, mở `/study`. Mỗi mục ghi lại dòng đầu trang dạng "x/3 nhiệm vụ · N từ cần ôn · M từ mới · ngày dd/mm" trước khi làm, để so.

1. **Trắc nghiệm + chuyển tab** (lỗi gốc `st#1`): tab "Trò chơi" → "Trắc nghiệm", trả lời câu 1, rồi chuyển sang tab trình duyệt khác khoảng 2 phút, quay lại. Kỳ vọng: vẫn ở "Câu 2/10", thanh thời gian gần như nguyên chỗ cũ, đếm tiếp từ đó. (Trước bản sửa: quay lại đã thấy màn kết quả, gần như 0 điểm.) Trên điện thoại: khoá màn hình ~1 phút giữa câu rồi mở lại — cùng kỳ vọng.
2. **Trắc nghiệm mở rồi bỏ đi**: "Về màn chọn", vào lại "Trắc nghiệm", không bấm gì, để yên tab ~2 phút cho hết cả 10 câu. Kỳ vọng: màn kết quả 0/10 như thường, nhưng dòng đầu trang không đổi N, M so với lúc trước.
3. **Gõ từ + chuyển tab / khoá máy** (lỗi gốc `st#2`): vào "Gõ từ", gõ 1 chữ bất kỳ, rồi chuyển tab ~1 phút, quay lại. Kỳ vọng: vẫn 5 tim, các từ đứng đúng chỗ cũ rồi rơi tiếp. Trên điện thoại: khoá màn hình ~30 giây giữa ván rồi mở — cùng kỳ vọng (trước bản sửa: mất tim ngay khi mở máy).
4. **Ghép cặp** (lỗi gốc `st#3`): ghi lại N, M; chơi hết 1 ván "Ghép cặp". Kỳ vọng: màn kết quả, kỷ lục/streak như cũ; N, M không đổi.
5. **Từ mới không bị game ăn mất** (lỗi gốc `st#4`): ở ngày còn từ mới (M > 0), chơi hết 1 ván "Trắc nghiệm" (trả lời gì cũng được). Kỳ vọng: M không đổi; tab "Hôm nay" thẻ "Từ cần ôn hôm nay" vẫn có thẻ gắn nhãn "Mới". (Trước bản sửa: M tụt, có khi thẻ báo "Đã đủ 10 từ mới hôm nay — mai học tiếp nhé!" ngay sau 1 ván.) Nếu N > 0 và ván có hỏi trúng từ đang tới hạn, N giảm đúng số từ đó.
6. **Gõ từ không còn mục có dấu câu** (lỗi gốc `st#5`): chơi vài ván "Gõ từ". Kỳ vọng: không lần nào rơi mục có "(", "/", "+" hay "..." (vd. "busy (with)", "younger brother/sister", "dress + clothes"); "T-shirt", "part-time" vẫn có thể xuất hiện và gõ được.
7. **Thẻ ôn vẫn như cũ**: tab "Hôm nay", "Hiện nghĩa" 1 thẻ, bấm "Nhớ". Kỳ vọng: thẻ hiện "✓ Đã chấm: Nhớ", dòng đầu trang giảm N (thẻ ôn) hoặc M (thẻ "Mới") đi 1.

Xong cả 7 mục → báo lại để chủ repo duyệt, merge `fix/study-game-grading` vào `developer`.
