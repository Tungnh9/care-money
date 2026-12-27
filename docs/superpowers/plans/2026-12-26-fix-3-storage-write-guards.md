# Ghi localStorage tự động không làm sập trang & màn báo lỗi khi trang sập (phần 3 sửa lỗi dữ liệu 2026-12-26) Implementation Plan

> **Cho agent thực thi:** làm lần lượt từng task theo thứ tự, mỗi step là 1 checkbox (`- [ ]`); có skill superpowers:subagent-driven-development hay superpowers:executing-plans thì dùng.

**Nhánh:** `fix/storage-write-guards` (tách từ `developer` sau khi `fix/work-done-dates` và `fix/life-plan-shared-photos` đã merge — đây là phần 3 của chuỗi `fix/work-done-dates` → `fix/life-plan-shared-photos` → `fix/storage-write-guards` → `fix/study-game-grading` → `fix/sync-races` → `fix/finance-budget-integrity`).

**Goal:** Bộ nhớ trình duyệt đầy (hay trình duyệt chặn ghi) không còn làm sập trang nào: lần ghi tự động (trong effect, timer, lúc mở trang, trong updater của `setState`) không bao giờ để lỗi văng ra React; màn hình luôn khớp đúng thứ đang lưu; lỗi của thao tác người dùng được báo bằng toast thay vì im lặng; lịch sử tài sản luôn đúng thứ tự ngày; và nếu 1 trang vẫn sập vì lý do khác thì người dùng thấy màn báo lỗi tiếng Việt có nút "Thử lại" và lối sang thẻ Dữ liệu, thay vì trang lỗi trắng của Next.

**Architecture:** Mọi hook ghi storage theo thứ tự "ghi trước, đổi ref/state sau" (như `use-journal`/`use-work`/`use-life-plan` đang làm) — ghi lỗi thì ref và màn hình không chạy trước storage. Lần ghi tự động bọc `try/catch`: dữ liệu phụ tự tính lại được (điểm tài sản hằng ngày, lịch ôn seed, đồng hồ Pomodoro, bộ đếm khoá) thì bỏ qua im lặng, giống `setJournalDraft`/`setBackupStatus`/`setHideMoney` hiện có; thao tác học tập (mini-game chấm từ ngay trong effect) thì báo 1 toast với `id` cố định để sonner không chồng toast. Các hàm `replace*` (khôi phục bản sao ở Cài đặt) vẫn để lỗi văng ra cho `applySnapshot` trả mọi key về như cũ. 1 component dùng chung `AppError` (`src/components/app-error.tsx`) được 2 file quy ước của Next 16 render: `src/app/(app)/error.tsx` (lỗi của 1 trang — sidebar vẫn còn) và `src/app/global-error.tsx` (lỗi ở chính root layout). Lịch sử tài sản: `parseNetWorthHistory` xếp theo ngày, `appendSnapshot` tìm/chèn theo ngày thay vì giả định điểm cuối là mới nhất.

**Tech Stack:** Next.js 16.3 App Router, React 19.2, TypeScript, zod 4, zustand 5, sonner 2, Vitest 3 + React Testing Library (jsdom) — không thêm dependency nào.

**Spec:** Không có spec riêng — nguồn là các phát hiện của lần đọc toàn bộ source ngày 2026-12-26, liệt kê ở `## Phạm vi`.

## Global Constraints

- Nhánh `fix/storage-write-guards` tách từ `developer` (sau khi 2 nhánh trước trong chuỗi đã merge); 1 commit/task, message theo CLAUDE.md (`fix:` / `feat:` / `docs:` …) cộng dòng attribution mà phiên thực thi yêu cầu. Trước mỗi commit tự review `git diff` của task (CLAUDE.md mục 6). Không commit thẳng lên `developer`/`main`, không `git push` khi chủ repo chưa yêu cầu.
- Không thêm dependency.
- Trước khi viết code dùng API Next.js, đọc tài liệu đi kèm trong `node_modules/next/dist/docs/` (Next 16 có breaking changes) — Task 7–8 dựa trên `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md` (props `{ error, retry }`; `retry()` là cách khuyên dùng, `reset()` là lựa chọn ít dùng; `global-error` phải tự render `<html>`/`<body>` và không có global styles) và `node_modules/next/dist/docs/01-app/02-guides/production-checklist.md` (mục "Global Error UI" khuyên thêm `app/global-error.tsx`). Đọc lại 2 file đó trước Task 7; nếu bản Next đang cài khác (vd. prop đổi tên) thì làm theo tài liệu đang cài và ghi lại trong commit.
- Quy tắc hook của CLAUDE.md mục 3 vẫn giữ: `useStorageSync` + `reload` chỉ đọc; lần ghi dựng từ bản đọc tươi hoặc ref được `reload` cập nhật; mọi lần ghi qua `setStored*()` (đã gọi `notifyDataChanged()`); `parse*` dùng `safeArray` và dùng chung cho đọc máy lẫn `parseImportPayload`. Task 9 thêm 2 quy tắc mới (ghi trước đổi state sau; ghi tự động không văng lỗi ra React).
- Không đụng `src/features/settings/hooks/use-data-management.ts` và `src/lib/data-transfer.ts` (thuộc `fix/sync-races`), không đụng `use-finance.ts`/`use-budget.ts`/storage tài chính–ngân sách (thuộc `fix/finance-budget-integrity`). Trong `src/lib/study/use-study.ts` chỉ đổi thứ tự ghi và chặn lỗi ghi — chính sách chấm từ của mini-game để `fix/study-game-grading` làm.
- Tên file/biến/test tiếng Anh; chữ hiển thị cho người dùng tiếng Việt, đúng nguyên văn trong plan.
- **Mỗi chỗ sửa neo bằng đoạn code hiện có được trích nguyên văn, không bao giờ neo theo số dòng.** Đoạn "Tìm" phải xuất hiện đúng 1 lần trong file; không khớp (code đã đổi từ lúc viết plan) thì đọc lại file, sửa theo đúng ý của step và ghi chú trong commit.
- Test đặt trong `__tests__/` mirror cấu trúc nguồn, theo pattern file bên cạnh: `vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))` + `vi.clearAllMocks()` trong `beforeEach`; mô phỏng bộ nhớ đầy bằng `vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Quota exceeded", "QuotaExceededError") })` (chỉ 1 key thì gọi lại `realSetItem.call(window.localStorage, key, value)` cho key khác, như `use-budget.test.ts`); spy toàn file thì gỡ bằng `vi.restoreAllMocks()` trong `afterEach` để test đỏ không kéo đỏ các test sau.
- Chạy từng file test bằng `npx vitest run <path>`; full suite, `npm run lint`, `npm run format:check` và `npx tsc --noEmit` chỉ ở Task 10 (checkpoint).
- Mọi task commit ngay khi test của task xanh và đã tự review `git diff` — **không dừng giữa plan** chờ chủ repo. Mọi thứ chủ repo cần tự bấm để kiểm nằm ở "Kiểm tra tay" cuối plan; thấy sai thì sửa tiếp trên chính nhánh này. Nhánh chỉ merge vào `developer` sau khi chủ repo chạy xong "Kiểm tra tay" và duyệt.

## Quyết định cần duyệt

### 1. Lần ghi tự động không thành thì báo người dùng hay bỏ qua?

Bộ nhớ đầy thì mọi lần ghi đều lỗi. Ghi tự động (người dùng không bấm gì) mà báo toast thì mỗi lần mở trang lại hiện 1 toast; im lặng thì người dùng chỉ biết khi chính họ bấm gì đó.

- **A. Tuỳ loại dữ liệu** — bỏ qua im lặng với dữ liệu phụ tự tính lại được: điểm tài sản hằng ngày ở Tổng quan (lần mở sau ghi lại từ số liệu tài chính), lịch ôn seed lúc mở Học tập (vẫn tính được trong render), đồng hồ Pomodoro (chỉ mất việc nhớ qua lần tải lại), bộ đếm khoá đăng nhập/xoá dữ liệu (vẫn giữ trong trang đang mở). Báo toast với thao tác học tập — tick nhiệm vụ, đánh dấu đã học, chấm từ ở thẻ ôn và trong mini-game, kỷ lục — vì đó là việc người dùng vừa làm mà không lưu được; toast dùng 1 `id` cố định (`"study-save-error"`) nên 10 lần chấm hỏng trong 1 ván chỉ hiện 1 toast.
- **B. Báo toast ở mọi lần ghi hỏng**, kể cả tự động — người dùng biết ngay bộ nhớ đầy từ lúc mở Tổng quan, đổi lại mỗi lần mở trang đều có toast lỗi (người dùng không làm gì để tắt được, trừ dọn bộ nhớ).
- **C. Im lặng hết**, kể cả thao tác học tập — bấm "Nhớ"/tick nhiệm vụ mà không lưu được thì màn hình đứng yên, không giải thích.
- **Khuyên dùng: A** — giống cách repo đang xử lý nháp nhật ký, trạng thái sao lưu và cờ ẩn số tiền (bỏ qua im lặng), còn thao tác của người dùng thì như mọi hook khác (`use-journal`, `use-work`, `use-life-plan`: toast "Không thể … Vui lòng thử lại."). Plan làm A (Task 1–4). Chọn B: trong `catch` của `recordSnapshot` (Task 1), `seedReviews` (Task 2) thêm `toast.error(...)` với 1 `id` riêng, và thêm test tương ứng. Chọn C: bỏ `toast.error` trong `save` của Task 2 và bỏ 2 assert `toast.error` trong test của Task 2.

### 2. Lịch sử tài sản lệch thứ tự ngày: sửa ở đâu?

`appendSnapshot` hiện chỉ so điểm CUỐI; không nơi nào sắp xếp khi đọc. Bản sao nạp từ máy có đồng hồ chạy nhanh (điểm cuối sau hôm nay) → điểm hôm nay bị nối SAU nó; lần mở sau (đọc lại thấy điểm cuối không phải hôm nay) lại nối thêm 1 điểm trùng ngày nếu storage đã được sắp xếp.

- **A. Chỉ sửa `appendSnapshot` theo ngày** — tìm điểm cùng ngày ở bất kỳ vị trí nào để thay, ngày mới thì chèn đúng chỗ. Dữ liệu ĐÃ lỡ lệch trên máy (hay trong file sao lưu sửa tay) vẫn lệch mãi, biểu đồ/dự báo (`forecastSavingsGoal` coi điểm đầu là cũ nhất, điểm cuối là hiện tại) đọc sai.
- **B. A + sắp xếp theo ngày trong `parseNetWorthHistory`** — hàm này dùng chung cho đọc máy lẫn `parseImportPayload`, nên dữ liệu cũ đã lệch và bản sao nhập vào đều đọc ra đúng thứ tự; `appendSnapshot` giữ thứ tự đó khi ghi thêm.
- **Khuyên dùng: B** — chỉ sắp xếp mà không có A thì sinh điểm trùng ngày (đã kiểm: lịch sử `[20/9, 28/9]`, hôm nay 25/9 → lần ghi thứ 2 trong ngày nối thêm 25/9 lần nữa); chỉ A thì không sửa được dữ liệu đã lệch. `dataFingerprint` không tính `net-worth-history` và so chuỗi thô, nên sắp xếp khi đọc không làm đổi trạng thái "có thay đổi chưa sao lưu". Plan làm B (Task 6). Chọn A: bỏ phần sửa `parseNetWorthHistory` và 2 test sắp xếp trong `net-worth-history-storage.test.ts` của Task 6.

### 3. Lần ghi do bấm nhưng đang lỗi im lặng: sửa tới đâu?

Lỗi trong handler bấm không làm sập trang, nhưng người dùng không thấy gì (dev thì hiện overlay đỏ). Đợt đọc code chỉ ra 2 chỗ trên 2 trang người dùng mở nhiều nhất: chọn quỹ cho mục tiêu mua xe (`selectFund`) và ẩn 1 gợi ý ở Tổng quan (`dismissInsight`).

- **A. Sửa đúng 2 chỗ đó** — toast "Không thể … Vui lòng thử lại.", giữ nguyên lựa chọn cũ (Task 5). Các lần ghi do bấm khác chưa có toast (`updateProfile`/`toggleModule`/`toggleMood`/`toggleTag` ở Cài đặt, `setStoredUser` lúc đăng nhập, `setSyncSecret` ở ô Secret) để lại, ghi vào báo cáo để làm sau.
- **B. Sửa mọi lần ghi do bấm chưa có toast** — thêm khoảng 6 chỗ ở 4 file, trong đó `setStoredUser` nằm trong luồng đăng nhập (cần thiết kế riêng: bộ nhớ đầy thì không đăng nhập được).
- **Khuyên dùng: A** — plan này nhắm lỗi làm sập trang; 2 chỗ trên là ứng viên đã được nêu tên, nhỏ và cùng 1 mẫu sửa. Chọn B: thêm 1 task cùng mẫu Task 5 cho từng hook còn lại.

**Không phải quyết định — làm luôn:**
- Thêm `src/app/global-error.tsx` (Task 8): tài liệu Next đi kèm nói `error.js` không bọc layout cùng cấp, lỗi ở root layout phải dùng `global-error.js`, và `production-checklist.md` khuyên thêm file này. Font trong màn này là font hệ thống (next/font chỉ gắn ở root layout, mà `global-error` thay cả root layout) — chấp nhận được cho 1 màn hiếm gặp.
- Không log thêm `console.error` trong 2 file lỗi: Next tự ghi lỗi gốc (`onCaughtError` trong `node_modules/next/dist/client/react-client-callbacks/error-boundary-callbacks.js` gọi `console.error` cả ở dev lẫn production).
- Màn lỗi không hiện `error.message` (người dùng không làm gì được với nó).

## Phạm vi

| Phát hiện | Mô tả (file:dòng lúc đọc code 2026-12-26) | Task |
| --- | --- | --- |
| nw#1a | `src/lib/net-worth/use-net-worth-history.ts:43-50` `recordSnapshot` đổi `historyRef` + state TRƯỚC `setStoredNetWorthHistory` (`net-worth-history-storage.ts:39-42`, `setItem` không bọc). Gọi từ effect `src/features/overview/components/overview-view.tsx:109-117` → `QuotaExceededError` văng ra effect, không có error boundary → Tổng quan (trang đầu tiên sau đăng nhập) sập mỗi lần mở khi bộ nhớ đầy; ref đã chạy trước nên lần gọi sau cùng giá trị cũng không ghi lại | Task 1 |
| nw#1b | `use-net-worth-history.ts:52-56` `replaceHistory` đổi state trước khi ghi → nạp bản sao lỗi ở Cài đặt thì `applySnapshot` trả chuỗi thô cũ về, chuỗi không đổi nên `useStorageSync` không đọc lại → màn hình giữ bản chưa lưu | Task 1 |
| nw#1c | `src/lib/study/use-study.ts:52-56` `persist` (cũng là `replaceStudy`) cùng lỗi thứ tự: ref/state chạy trước storage | Task 2 |
| guards#1a | `use-study.ts:154-163` `seedReviews` gọi từ effect `src/features/study/components/study-view.tsx:50-52` lúc mở Học tập (~422 entry lần đầu) → ghi lỗi văng ra effect → sập trang Học tập | Task 2 |
| guards#1b | `gradeWord`/`recordGameResult` (`use-study.ts:100-149`) chạy trong effect của mini-game: `quiz-game.tsx:83-89` (hết giờ → `advance(null)` → chấm + kết thúc ván), `spelling-game.tsx:145-158` (từ rơi → chấm "Quên") và `:169-178` (kết thúc ván) → ghi lỗi giữa ván là sập trang; trong handler bấm thì `GameTab.handleGameFinish` không tới được màn kết quả | Task 2 |
| guards#1c | `src/features/study/pomodoro-storage.ts:51-53` `setStoredPomodoro` không bọc, gọi từ effect `pomodoro.tsx:80-88` mỗi giây lúc chạy → bấm Tạm dừng/hết phiên (chuỗi dài thêm) khi bộ nhớ đầy là sập trang Học tập | Task 3 |
| guards#1d | `src/lib/use-attempt-lockout.ts:28-30` `writeState` không bọc; `registerFailure` (`:54-62`) ghi NGAY TRONG updater của `setState` — React chạy lại updater lúc render, lỗi ở đó làm sập trang Đăng nhập / Cài đặt (nhập sai mật khẩu ở "Xoá toàn bộ dữ liệu") | Task 4 |
| guards#1e | `src/lib/goals/use-car-goal-fund.ts:21-24` `selectFund` không `try/catch` → chọn quỹ hỏng thì im lặng (lỗi văng khỏi handler) | Task 5 |
| guards#1f | `src/lib/settings/use-settings.ts:137-144` `dismissInsight` không `try/catch` → ẩn gợi ý ở Tổng quan hỏng thì im lặng | Task 5 |
| guards#1 (đã kiểm, không đổi) | `journal-draft-storage.ts:48-69` (nháp, flush khi `pagehide`/`visibilitychange`), `backup-status-storage.ts:45-62`, `money-visibility-storage.ts:11-17` đã bọc `try/catch`; timer mở khoá `use-attempt-lockout.ts:47-50` được Task 4 che; `use-journal`/`use-work`/`use-life-plan`/`use-finance`/`use-budget` ghi trước đổi state sau và có toast ở thao tác bấm; Cài đặt (`updateProfile`/`toggleModule`/`toggleMood`/`toggleTag`), `setStoredUser`, `setSyncSecret` là ghi do bấm — xem Quyết định 3 | — |
| guards#2 | Không có `error.tsx`/`global-error.tsx`/ErrorBoundary nào trong `src/app` → 1 lỗi render/effect bất kỳ cho ra trang lỗi mặc định của Next (tiếng Anh, không có nút) | Task 7, Task 8 |
| nw#2 | `src/lib/net-worth/net-worth-history-calculations.ts:3-18` chỉ so điểm cuối; `net-worth-history-storage.ts:25-27` không sắp xếp → bản sao có điểm sau hôm nay làm lịch sử lệch thứ tự, sinh điểm trùng ngày | Task 6 |
| quy ước | CLAUDE.md mục 3 chưa ghi "ghi trước đổi state sau" và "ghi tự động không văng lỗi ra React"; README chưa có 3 file mới | Task 9 |

## Thay đổi ảnh hưởng tới các phần sau

- **`src/lib/study/use-study.ts` (Task 2) — `fix/study-game-grading` cần biết:**
  - `persist(next)` giờ ghi TRƯỚC (`setStoredStudy(next)`), rồi mới `stateRef.current = next` và `setState(next)`; ghi lỗi thì văng lỗi và không đổi gì. `replaceStudy` vẫn là `persist` (văng lỗi — `applySnapshot` cần).
  - Thêm `save(next)` (`useCallback`, deps `[persist]`): gọi `persist` trong `try/catch`, lỗi thì `toast.error(SAVE_ERROR, { id: SAVE_ERROR_TOAST_ID })`. `toggleTask`, `toggleLearned`, `recordGameResult`, `gradeWord` gọi `save(...)` thay cho `persist(...)` và deps đổi `[persist]` → `[save]`. Sửa chính sách chấm từ thì giữ gọi qua `save`, không gọi thẳng `persist` (mini-game chấm trong effect).
  - `seedReviews` giữ gọi `persist` nhưng bọc `try/catch` im lặng.
  - Hằng mới cấp module: `SAVE_ERROR` = "Không lưu được tiến độ học (bộ nhớ trình duyệt có thể đã đầy). Xem dung lượng ở thẻ Dữ liệu trong Cài đặt." và `SAVE_ERROR_TOAST_ID = "study-save-error"`; import mới `import { toast } from "sonner"`.
  - `recordGameResult` vẫn trả `{ isNewHighScore }` kể cả khi lưu hỏng (màn kết quả vẫn hiện, kèm toast).
  - `src/lib/__tests__/study/use-study.test.ts` giờ `vi.mock("sonner", ...)` ở đầu file và có `describe("useStudy — không ghi được (bộ nhớ đầy)")` ở cuối file — test mới của nhánh sau assert toast thì `import { toast } from "sonner"` đã có sẵn.
- **`src/lib/net-worth/use-net-worth-history.ts` (Task 1):** `recordSnapshot` ghi trước; ghi lỗi thì nuốt (không đổi ref/state, lần gọi sau thử lại). `replaceHistory` ghi trước, lỗi thì văng và không đổi gì. Chữ ký 2 hàm không đổi.
- **`net-worth-history-calculations.ts` (Task 6):** xoá `shouldRecordSnapshot` (không còn nơi dùng); `appendSnapshot` tìm điểm cùng ngày ở mọi vị trí, ngày mới chèn đúng thứ tự.
- **`parseNetWorthHistory` (Task 6) — `fix/sync-races` cần biết:** trả mảng đã xếp theo ngày tăng dần, nên `parseImportPayload(...).data.netWorthHistory` cũng đã xếp; `data-transfer.ts` không phải sửa gì.
- **`useSettings.dismissInsight`, `useCarGoalFund.selectFund` (Task 5):** không còn văng lỗi; lỗi ghi thì toast và giữ nguyên.
- **`src/lib/use-attempt-lockout.ts`, `src/features/study/pomodoro-storage.ts` (Task 3–4):** hàm ghi tự nuốt lỗi.
- **Test có sẵn bị sửa khung:** `afterEach` của `src/lib/__tests__/use-attempt-lockout.test.ts` và `src/features/study/__tests__/components/pomodoro.test.tsx` có thêm `vi.restoreAllMocks()`; `src/lib/__tests__/goals/use-car-goal-fund.test.ts` có `vi.mock("sonner", ...)`.
- **Quy ước mới trong CLAUDE.md mục 3 (Task 9)** — `fix/sync-races` và `fix/finance-budget-integrity` phải theo: ghi storage trước rồi mới đổi state/ref; `replace*` để lỗi văng; ghi tự động (effect, timer, `pagehide`, lúc mở trang, updater `setState`) không bao giờ để lỗi văng ra React. `use-finance`/`use-budget` hiện đã ghi trước đổi state sau — giữ nguyên thứ tự đó.
- **Màn lỗi:** sau plan này, 1 lỗi render/effect trong trang `(app)` hiện `AppError` (sidebar còn), lỗi ở root layout hiện `global-error`. Nhánh sau thêm trang/route mới trong `(app)` thì tự được bọc.

## Cấu trúc file

```
src/
├── app/
│   ├── global-error.tsx                         # MỚI (Task 8) — lỗi ở root layout: tự có <html>/<body>, render AppError
│   ├── __tests__/global-error.test.tsx          # MỚI (Task 8)
│   └── (app)/
│       ├── error.tsx                            # MỚI (Task 7) — lỗi của 1 trang: AppError thay phần nội dung
│       └── __tests__/error.test.tsx             # MỚI (Task 7)
├── components/
│   ├── app-error.tsx                            # MỚI (Task 7) — màn báo lỗi dùng chung
│   └── __tests__/app-error.test.tsx             # MỚI (Task 7)
├── features/
│   ├── overview/__tests__/components/overview-view.test.tsx     # Task 1 (thêm test)
│   └── study/
│       ├── pomodoro-storage.ts                                  # Task 3
│       └── __tests__/components/{study-view,pomodoro}.test.tsx  # Task 2, Task 3 (thêm test)
└── lib/
    ├── net-worth/{use-net-worth-history,net-worth-history-storage,net-worth-history-calculations}.ts  # Task 1, Task 6
    ├── study/use-study.ts                       # Task 2
    ├── use-attempt-lockout.ts                   # Task 4
    ├── goals/use-car-goal-fund.ts               # Task 5
    ├── settings/use-settings.ts                 # Task 5
    └── __tests__/{net-worth,study,goals,settings}/…, use-attempt-lockout.test.ts   # test tương ứng
CLAUDE.md, README.md                             # Task 9
```

---

### Task 1: Tổng quan không sập khi không ghi được điểm tài sản hôm nay

**Files:**
- Modify: `src/lib/net-worth/use-net-worth-history.ts`
- Test: `src/lib/__tests__/net-worth/use-net-worth-history.test.ts`, `src/features/overview/__tests__/components/overview-view.test.tsx`

**Interfaces:**
- Consumes: `setStoredNetWorthHistory` (văng lỗi khi `setItem` lỗi — giữ nguyên).
- Produces: `recordSnapshot(net, savingsTotal)` không bao giờ văng lỗi; ghi hỏng thì `history`/`historyRef` giữ nguyên. `replaceHistory(next)` ghi hỏng thì văng lỗi và `history` giữ nguyên.

- [ ] **Step 1: Viết test thất bại**

Thêm vào CUỐI file `src/lib/__tests__/net-worth/use-net-worth-history.test.ts` (sau dấu `})` cuối cùng của file):

```ts

describe("useNetWorthHistory — không ghi được (bộ nhớ đầy)", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 8, 25, 9, 0))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function failEveryWrite() {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })
  }

  it("recordSnapshot does not throw and keeps the history equal to what is stored when the write fails", async () => {
    setStoredNetWorthHistory([{ date: "2026-09-24", net: 1, savingsTotal: 1 }])
    const { result } = renderHook(() => useNetWorthHistory())
    await waitFor(() => expect(result.current.history).toHaveLength(1))
    failEveryWrite()

    act(() => {
      result.current.recordSnapshot(10_000_000, 5_000_000)
    })

    expect(result.current.history).toEqual([{ date: "2026-09-24", net: 1, savingsTotal: 1 }])
    expect(getStoredNetWorthHistory()).toEqual([{ date: "2026-09-24", net: 1, savingsTotal: 1 }])
  })

  it("saves today's snapshot on the next call after a failed write, instead of believing it was saved", async () => {
    const { result } = renderHook(() => useNetWorthHistory())
    await waitFor(() => expect(result.current.history).toEqual([]))
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })

    act(() => {
      result.current.recordSnapshot(10_000_000, 5_000_000)
    })
    act(() => {
      result.current.recordSnapshot(10_000_000, 5_000_000)
    })

    const today = { date: "2026-09-25", net: 10_000_000, savingsTotal: 5_000_000 }
    expect(getStoredNetWorthHistory()).toEqual([today])
    expect(result.current.history).toEqual([today])
  })

  it("replaceHistory lets a failed write throw and leaves the history unchanged, so a restore can roll back", async () => {
    setStoredNetWorthHistory([{ date: "2026-09-24", net: 1, savingsTotal: 1 }])
    const { result } = renderHook(() => useNetWorthHistory())
    await waitFor(() => expect(result.current.history).toHaveLength(1))
    failEveryWrite()

    act(() => {
      expect(() => result.current.replaceHistory([{ date: "2026-09-01", net: 9, savingsTotal: 9 }])).toThrow()
    })

    expect(result.current.history).toEqual([{ date: "2026-09-24", net: 1, savingsTotal: 1 }])
  })
})
```

Thêm vào CUỐI file `src/features/overview/__tests__/components/overview-view.test.tsx` (sau dấu `})` cuối cùng của file; file này lấy hàm net-worth bằng `await import(...)` trong từng test, test mới làm y như vậy, không thêm import đầu file):

```tsx

describe("OverviewView — bộ nhớ đầy", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 7, 14, 9, 0))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("still opens when today's net-worth snapshot cannot be saved", async () => {
    const { getStoredNetWorthHistory, NET_WORTH_HISTORY_KEY } =
      await import("@/lib/net-worth/net-worth-history-storage")
    const realSetItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      if (key === NET_WORTH_HISTORY_KEY) throw new DOMException("Quota exceeded", "QuotaExceededError")
      realSetItem.call(window.localStorage, key, value)
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("Tài chính")).toBeInTheDocument())
    expect(getStoredNetWorthHistory()).toEqual([])
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/net-worth/use-net-worth-history.test.ts src/features/overview/__tests__/components/overview-view.test.tsx`
Expected: FAIL đúng 4 test mới — 2 test `recordSnapshot` và test Tổng quan đỏ với `QuotaExceededError: Quota exceeded` (lỗi văng ra khỏi `act`/`render`, chính là cú sập trang); test `replaceHistory` đỏ ở assert cuối (`expected [ Array(1) ] to deeply equal [ Array(1) ]` — màn hình đã đổi dù không lưu được). Các test cũ vẫn xanh.

- [ ] **Step 3: Sửa `use-net-worth-history.ts`**

Trong `src/lib/net-worth/use-net-worth-history.ts`, tìm:

```ts
  const recordSnapshot = useCallback((net: number, savingsTotal: number) => {
    const current = historyRef.current
    const next = appendSnapshot(current, { date: dayKey(), net, savingsTotal })
    if (next === current) return
    historyRef.current = next
    setHistory(next)
    setStoredNetWorthHistory(next)
  }, [])

  const replaceHistory = useCallback((next: NetWorthHistory) => {
    historyRef.current = next
    setHistory(next)
    setStoredNetWorthHistory(next)
  }, [])
```

thay bằng:

```ts
  // Cả 2 hàm ghi storage TRƯỚC rồi mới đổi ref/state: ghi lỗi (bộ nhớ đầy) thì ref và màn hình vẫn khớp đúng thứ
  // đang lưu, không chạy trước nó.
  const recordSnapshot = useCallback((net: number, savingsTotal: number) => {
    const current = historyRef.current
    const next = appendSnapshot(current, { date: dayKey(), net, savingsTotal })
    if (next === current) return
    try {
      setStoredNetWorthHistory(next)
    } catch {
      // Gọi tự động từ effect của Tổng quan, không do bấm: văng lỗi ra effect là sập cả trang, lần mở nào cũng
      // sập. Bỏ qua điểm hôm nay — ref chưa đổi nên lần gọi sau (số liệu đổi, lần mở trang sau) ghi lại.
      return
    }
    historyRef.current = next
    setHistory(next)
  }, [])

  // Khôi phục bản sao / xoá dữ liệu ở Cài đặt: ghi lỗi thì để lỗi văng ra (nơi gọi cần nó để trả mọi key về như
  // cũ), màn hình chưa đổi gì.
  const replaceHistory = useCallback((next: NetWorthHistory) => {
    setStoredNetWorthHistory(next)
    historyRef.current = next
    setHistory(next)
  }, [])
```

(Ghi trước thì `setStoredNetWorthHistory` gọi `notifyDataChanged()` → `useStorageSync` của chính hook này đọc lại cùng nội dung rồi ta đặt `next` — 2 bản giống hệt nhau, không sao; `use-journal`/`use-work` vẫn chạy đúng thứ tự này.)

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/net-worth src/features/overview src/features/settings`
Expected: PASS toàn bộ (gồm các test khôi phục/xoá dữ liệu ở Cài đặt dùng `replaceHistory`).

- [ ] **Step 5: Commit**

```bash
git add src/lib/net-worth/use-net-worth-history.ts src/lib/__tests__/net-worth/use-net-worth-history.test.ts src/features/overview/__tests__/components/overview-view.test.tsx
git commit -m "fix: keep Overview open when the daily net-worth snapshot cannot be saved"
```

---

### Task 2: Học tập không sập khi không lưu được tiến độ

**Files:**
- Modify: `src/lib/study/use-study.ts`
- Test: `src/lib/__tests__/study/use-study.test.ts`, `src/features/study/__tests__/components/study-view.test.tsx`

**Interfaces:**
- Consumes: `setStoredStudy` (văng lỗi khi `setItem` lỗi — giữ nguyên); `toast` từ `sonner` (Toaster đã mount trong `src/app/(app)/layout.tsx`).
- Produces: `toggleTask`/`toggleLearned`/`recordGameResult`/`gradeWord`/`seedReviews` không bao giờ văng lỗi; ghi hỏng thì state/`stateRef` giữ nguyên, 4 hàm đầu báo `toast.error(SAVE_ERROR, { id: "study-save-error" })`, `seedReviews` im lặng. `replaceStudy` ghi hỏng thì văng lỗi, state giữ nguyên. Chữ ký mọi hàm không đổi.

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/study/use-study.test.ts`, tìm:

```ts
import { act, renderHook, waitFor } from "@testing-library/react"

import { useStudy } from "@/lib/study/use-study"
```

thay bằng:

```ts
import { act, renderHook, waitFor } from "@testing-library/react"
import { toast } from "sonner"

import { useStudy } from "@/lib/study/use-study"
```

Tìm:

```ts
import { dayKey } from "@/lib/date"

describe("useStudy", () => {
```

thay bằng:

```ts
import { dayKey } from "@/lib/date"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe("useStudy", () => {
```

Thêm vào CUỐI file đó (sau dấu `})` cuối cùng):

```ts

describe("useStudy — không ghi được (bộ nhớ đầy)", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 0, 1, 9, 0))
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function failEveryWrite() {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })
  }

  it("seedReviews (run from StudyView's mount effect) skips the write silently instead of throwing", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    failEveryWrite()

    act(() => {
      result.current.seedReviews([{ id: "v-0001", word: "apple", meaning: "quả táo", addedAt: "2026-01-01" }])
    })

    expect(result.current.wordReviews).toEqual({})
    expect(getStoredStudy().wordReviews).toEqual({})
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("grades and game results that cannot be saved show one shared error toast instead of throwing", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    failEveryWrite()

    let outcome: { isNewHighScore: boolean } | undefined
    act(() => {
      result.current.gradeWord("v-0001", "good")
      result.current.gradeWord("v-0002", "again")
      outcome = result.current.recordGameResult("quiz", 7)
    })

    expect(outcome).toEqual({ isNewHighScore: true })
    expect(result.current.wordReviews).toEqual({})
    expect(result.current.gameHighScores.quiz).toBe(0)
    expect(getStoredStudy()).toEqual(DEFAULT_STUDY_STATE)
    expect(toast.error).toHaveBeenCalledTimes(3)
    expect(toast.error).toHaveBeenCalledWith(
      "Không lưu được tiến độ học (bộ nhớ trình duyệt có thể đã đầy). Xem dung lượng ở thẻ Dữ liệu trong Cài đặt.",
      { id: "study-save-error" }
    )
  })

  it("builds the next change from what is stored, not from a change that failed to save", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })

    act(() => {
      result.current.toggleTask(0)
    })
    act(() => {
      result.current.toggleTask(1)
    })

    expect(getStoredStudy().tasks.map((task) => task.done)).toEqual([false, true, false])
    expect(result.current.tasks.map((task) => task.done)).toEqual([false, true, false])
  })

  it("replaceStudy lets a failed write throw and leaves the state unchanged, so a restore can roll back", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    failEveryWrite()

    act(() => {
      expect(() => result.current.replaceStudy({ ...DEFAULT_STUDY_STATE, learned: ["v-0009"] })).toThrow()
    })

    expect(result.current.learned).toEqual([])
    expect(toast.error).not.toHaveBeenCalled()
  })
})
```

Thêm vào CUỐI file `src/features/study/__tests__/components/study-view.test.tsx` (sau dấu `})` cuối cùng; `STUDY_STORAGE_KEY`, `VOCAB`, `GRAMMAR` đã có sẵn trong file):

```tsx

describe("StudyView — bộ nhớ đầy", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 7, 14, 9, 0))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("still opens when the review schedule seeded on the first visit cannot be saved", async () => {
    const realSetItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      if (key === STUDY_STORAGE_KEY) throw new DOMException("Quota exceeded", "QuotaExceededError")
      realSetItem.call(window.localStorage, key, value)
    })

    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() =>
      expect(screen.getByText("0/3 nhiệm vụ · 0 từ cần ôn · 10 từ mới · ngày 14/08")).toBeInTheDocument()
    )
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/study/use-study.test.ts src/features/study/__tests__/components/study-view.test.tsx`
Expected: FAIL đúng 5 test mới — 3 test hook đầu và test StudyView đỏ với `QuotaExceededError: Quota exceeded`; test `replaceStudy` đỏ với `expected [ 'v-0009' ] to deeply equal []`. Các test cũ vẫn xanh (mock `sonner` không ảnh hưởng test cũ).

- [ ] **Step 3: Sửa `use-study.ts`**

Trong `src/lib/study/use-study.ts`, tìm:

```ts
import { useCallback, useEffect, useRef, useState } from "react"

import { dayKey } from "@/lib/date"
```

thay bằng:

```ts
import { useCallback, useEffect, useRef, useState } from "react"

import { toast } from "sonner"
import { dayKey } from "@/lib/date"
```

Tìm:

```ts
import type { GameType, ReviewGrade, VocabEntry } from "@/lib/study/types"

function useStudy() {
```

thay bằng:

```ts
import type { GameType, ReviewGrade, VocabEntry } from "@/lib/study/types"

// Cùng 1 id: mini-game chấm từng từ một, cả ván không lưu được thì sonner chỉ cập nhật 1 toast, không chồng hàng
// chục cái.
const SAVE_ERROR =
  "Không lưu được tiến độ học (bộ nhớ trình duyệt có thể đã đầy). Xem dung lượng ở thẻ Dữ liệu trong Cài đặt."
const SAVE_ERROR_TOAST_ID = "study-save-error"

function useStudy() {
```

Tìm:

```ts
  const persist = useCallback((next: StudyState) => {
    stateRef.current = next
    setState(next)
    setStoredStudy(next)
  }, [])
```

thay bằng:

```ts
  // Ghi storage TRƯỚC rồi mới đổi ref/state: ghi lỗi (bộ nhớ đầy) thì stateRef và màn hình vẫn khớp đúng thứ đang
  // lưu, thao tác kế tiếp không dựng tiếp từ 1 thay đổi chưa lưu được. Lỗi văng ra cho nơi gọi — khôi phục bản sao ở
  // Cài đặt (replaceStudy) cần đúng lỗi này để trả mọi key về như cũ.
  const persist = useCallback((next: StudyState) => {
    setStoredStudy(next)
    stateRef.current = next
    setState(next)
  }, [])

  // Thao tác của trang Học tập ghi qua đây chứ không gọi thẳng persist: mini-game chấm từ và chốt ván ngay trong
  // effect (hết giờ, từ rơi chạm đáy), lỗi ghi văng ra effect là sập cả trang. Nuốt lỗi, báo 1 toast.
  const save = useCallback(
    (next: StudyState) => {
      try {
        persist(next)
      } catch {
        toast.error(SAVE_ERROR, { id: SAVE_ERROR_TOAST_ID })
      }
    },
    [persist]
  )
```

Tìm (cuối `toggleTask`):

```ts
      persist({ ...current, tasks, tasksDay: today })
    },
    [persist]
  )
```

thay bằng:

```ts
      save({ ...current, tasks, tasksDay: today })
    },
    [save]
  )
```

Tìm (cuối `toggleLearned`):

```ts
      persist({ ...current, learned, wordReviews })
    },
    [persist]
  )

  const recordGameResult = useCallback(
```

thay bằng:

```ts
      save({ ...current, learned, wordReviews })
    },
    [save]
  )

  const recordGameResult = useCallback(
```

Tìm (trong `recordGameResult`):

```ts
        persist({ ...current, gameHighScores, gameStreak })
      }
      return { isNewHighScore }
    },
    [persist]
  )
```

thay bằng:

```ts
        save({ ...current, gameHighScores, gameStreak })
      }
      return { isNewHighScore }
    },
    [save]
  )
```

Tìm (cuối `gradeWord`):

```ts
      const learned = addToLearned ? [...current.learned, wordId] : current.learned
      persist({ ...current, learned, wordReviews })
    },
    [persist]
  )
```

thay bằng:

```ts
      const learned = addToLearned ? [...current.learned, wordId] : current.learned
      save({ ...current, learned, wordReviews })
    },
    [save]
  )
```

Tìm (trong `seedReviews`):

```ts
      if (wordReviews !== current.wordReviews) {
        persist({ ...current, wordReviews })
      }
```

thay bằng:

```ts
      if (wordReviews !== current.wordReviews) {
        try {
          persist({ ...current, wordReviews })
        } catch {
          // Gọi từ effect lúc mở trang, không do bấm — văng lỗi ra là sập cả trang Học tập. Không báo gì: lịch ôn vẫn
          // tính được ngay trong render (ensureReviewStates), lần mở trang sau ghi lại.
        }
      }
```

`seedReviews` giữ deps `[persist]`; `replaceStudy: persist` ở cuối hook giữ nguyên. Sau khi sửa, `grep -n "persist(" src/lib/study/use-study.ts` chỉ còn 3 dòng: chú thích có sẵn phía trên `stateRef` ("cập nhật ĐỒNG BỘ ngay trong persist()" — vẫn đúng, giữ nguyên), lời gọi trong `save` và lời gọi trong `seedReviews`.

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/study src/features/study src/features/overview src/features/settings`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

```bash
git add src/lib/study/use-study.ts src/lib/__tests__/study/use-study.test.ts src/features/study/__tests__/components/study-view.test.tsx
git commit -m "fix: stop failed study saves from crashing the Study page"
```

---

### Task 3: Pomodoro vẫn chạy khi không lưu được đồng hồ

**Files:**
- Modify: `src/features/study/pomodoro-storage.ts`
- Test: `src/features/study/__tests__/components/pomodoro.test.tsx`

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/study/__tests__/components/pomodoro.test.tsx`, tìm:

```tsx
  afterEach(() => {
    vi.useRealTimers()
  })

  it("starts at 25:00 in work mode with no sessions yet", () => {
```

thay bằng:

```tsx
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("starts at 25:00 in work mode with no sessions yet", () => {
```

Tìm:

```tsx
  it("keeps the time of a timer saved before sessions were tied to a day, but not its stale session count", () => {
```

thay bằng:

```tsx
  it("keeps counting down when the browser cannot save the timer (storage full)", () => {
    render(<Pomodoro />)
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })

    fireClickAndAdvance("Bắt đầu", 3000)

    expect(screen.getByText("24:57")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Tạm dừng" })).toBeInTheDocument()
  })

  it("keeps the time of a timer saved before sessions were tied to a day, but not its stale session count", () => {
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/study/__tests__/components/pomodoro.test.tsx`
Expected: FAIL đúng test mới với `QuotaExceededError: Quota exceeded` (effect ghi đồng hồ văng lỗi ngay sau khi bấm "Bắt đầu").

- [ ] **Step 3: Bọc lần ghi**

Trong `src/features/study/pomodoro-storage.ts`, tìm:

```ts
function setStoredPomodoro(state: PomodoroState) {
  window.localStorage.setItem(POMODORO_STORAGE_KEY, JSON.stringify(state))
}
```

thay bằng:

```ts
// Ghi từ effect của Pomodoro, mỗi giây lúc đồng hồ chạy — không do bấm. Bộ nhớ đầy hay trình duyệt chặn thì bỏ qua:
// chỉ mất việc nhớ đồng hồ qua lần tải lại trang, đồng hồ trên màn hình vẫn chạy đúng. Văng lỗi ra effect là sập cả
// trang Học tập.
function setStoredPomodoro(state: PomodoroState) {
  try {
    window.localStorage.setItem(POMODORO_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Bỏ qua — xem chú thích trên.
  }
}
```

(Key `study-pomodoro` không nằm trong `RESTORE_KEYS` và không có hook nào theo dõi, nên vẫn không gọi `notifyDataChanged()` như trước.)

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/study`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

```bash
git add src/features/study/pomodoro-storage.ts src/features/study/__tests__/components/pomodoro.test.tsx
git commit -m "fix: keep the Pomodoro running when its state cannot be saved"
```

---

### Task 4: Nhập sai mật khẩu khi bộ nhớ đầy không làm sập trang

**Files:**
- Modify: `src/lib/use-attempt-lockout.ts`
- Test: `src/lib/__tests__/use-attempt-lockout.test.ts`

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/use-attempt-lockout.test.ts`, tìm:

```ts
  afterEach(() => {
    vi.useRealTimers()
  })

  it("starts unlocked with the full number of attempts remaining", async () => {
```

thay bằng:

```ts
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("starts unlocked with the full number of attempts remaining", async () => {
```

Tìm:

```ts
  it("persists attempts across remounts via localStorage", async () => {
```

thay bằng:

```ts
  it("still counts a failed attempt when the browser cannot save it (storage full)", async () => {
    const { result } = renderHook(() => useAttemptLockout("full-storage-lockout-test"))
    await waitFor(() => expect(result.current.remainingAttempts).toBe(MAX_ATTEMPTS))
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })

    act(() => result.current.registerFailure())

    expect(result.current.remainingAttempts).toBe(MAX_ATTEMPTS - 1)
    expect(result.current.isLocked).toBe(false)
  })

  it("persists attempts across remounts via localStorage", async () => {
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/use-attempt-lockout.test.ts`
Expected: FAIL đúng test mới với `QuotaExceededError: Quota exceeded` — lỗi văng ra từ updater của `setState` lúc React render.

- [ ] **Step 3: Bọc lần ghi**

Trong `src/lib/use-attempt-lockout.ts`, tìm:

```ts
function writeState(storageKey: string, state: LockoutState) {
  window.localStorage.setItem(storageKey, JSON.stringify(state))
}
```

thay bằng:

```ts
// Bộ nhớ đầy hay trình duyệt chặn thì bỏ qua: số lần sai và khoá vẫn giữ trong trang đang mở, chỉ không nhớ qua lần
// tải lại. Không được văng lỗi: registerFailure ghi ngay trong updater của setState, React chạy lại updater lúc
// render — lỗi ở đó làm sập cả trang (Đăng nhập, Cài đặt).
function writeState(storageKey: string, state: LockoutState) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state))
  } catch {
    // Bỏ qua — xem chú thích trên.
  }
}
```

(Che luôn lần ghi trong `setTimeout` mở khoá và `registerSuccess`. Việc `registerFailure` ghi trong updater là thói quen cũ, không đổi ở plan này.)

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/use-attempt-lockout.test.ts src/features/login src/features/settings/__tests__/components/reset-card.test.tsx src/features/settings/__tests__/components/confirm-wipe-modal.test.tsx`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

```bash
git add src/lib/use-attempt-lockout.ts src/lib/__tests__/use-attempt-lockout.test.ts
git commit -m "fix: keep counting lockout attempts when storage is full"
```

---

### Task 5: Báo lỗi khi chọn quỹ / ẩn gợi ý mà không lưu được

**Files:**
- Modify: `src/lib/goals/use-car-goal-fund.ts`, `src/lib/settings/use-settings.ts`
- Test: `src/lib/__tests__/goals/use-car-goal-fund.test.ts`, `src/lib/__tests__/settings/use-settings.test.ts`

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/goals/use-car-goal-fund.test.ts`, tìm:

```ts
import { describe, it, expect, beforeEach } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"

import { getCarGoalFundName, setCarGoalFundName } from "@/lib/goals/car-goal-storage"
import { useCarGoalFund } from "@/lib/goals/use-car-goal-fund"

describe("useCarGoalFund", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })
```

thay bằng:

```ts
import { describe, it, expect, beforeEach, vi } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"
import { toast } from "sonner"

import { getCarGoalFundName, setCarGoalFundName } from "@/lib/goals/car-goal-storage"
import { useCarGoalFund } from "@/lib/goals/use-car-goal-fund"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe("useCarGoalFund", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
  })
```

Tìm:

```ts
  it("follows a link changed elsewhere in this tab, e.g. a fund rename on the Tài chính page", async () => {
```

thay bằng:

```ts
  it("shows an error toast and keeps the current fund when the choice cannot be saved", async () => {
    window.localStorage.setItem("car-goal-fund-name", "Quỹ cũ")
    const { result } = renderHook(() => useCarGoalFund())
    await waitFor(() => expect(result.current.fundName).toBe("Quỹ cũ"))
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })

    act(() => {
      result.current.selectFund("Quỹ mua xe")
    })
    spy.mockRestore()

    expect(result.current.fundName).toBe("Quỹ cũ")
    expect(getCarGoalFundName()).toBe("Quỹ cũ")
    expect(toast.error).toHaveBeenCalledWith("Không thể lưu quỹ đã chọn. Vui lòng thử lại.")
  })

  it("follows a link changed elsewhere in this tab, e.g. a fund rename on the Tài chính page", async () => {
```

Trong `src/lib/__tests__/settings/use-settings.test.ts` (đã có `vi.mock("sonner", ...)` và `vi.clearAllMocks()`), tìm:

```ts
  it("reloads the shared settings when another tab changes them", async () => {
```

thay bằng:

```ts
  it("shows an error toast and keeps the insight when hiding it cannot be saved", async () => {
    const { result } = renderHook(() => useSettings())
    await waitFor(() => expect(result.current.settings).toEqual(DEFAULT_SETTINGS))
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("quota exceeded")
    })

    act(() => {
      result.current.dismissInsight("savings-forecast")
    })
    setItemSpy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith("Không thể ẩn gợi ý này. Vui lòng thử lại.")
    expect(result.current.settings.dismissedInsights).toEqual([])
    expect(getStoredSettings().dismissedInsights).toEqual([])
  })

  it("reloads the shared settings when another tab changes them", async () => {
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/goals/use-car-goal-fund.test.ts src/lib/__tests__/settings/use-settings.test.ts`
Expected: FAIL đúng 2 test mới — `QuotaExceededError: Quota exceeded` và `Error: quota exceeded` văng ra khỏi `act` (đúng chỗ đang im lặng với người dùng).

- [ ] **Step 3: Bắt lỗi và báo**

Trong `src/lib/goals/use-car-goal-fund.ts`, tìm:

```ts
import { useCallback, useEffect, useState } from "react"

import { useStorageSync } from "@/lib/use-storage-sync"
```

thay bằng:

```ts
import { useCallback, useEffect, useState } from "react"

import { toast } from "sonner"
import { useStorageSync } from "@/lib/use-storage-sync"
```

Tìm:

```ts
  const selectFund = useCallback((name: string | null) => {
    setCarGoalFundName(name)
    setFundName(name)
  }, [])
```

thay bằng:

```ts
  // Ghi trước, đổi state sau: không ghi được (bộ nhớ đầy) thì báo và giữ nguyên quỹ đang gắn, thay vì văng lỗi khỏi
  // handler mà người dùng không thấy gì.
  const selectFund = useCallback((name: string | null) => {
    try {
      setCarGoalFundName(name)
    } catch {
      toast.error("Không thể lưu quỹ đã chọn. Vui lòng thử lại.")
      return
    }
    setFundName(name)
  }, [])
```

Trong `src/lib/settings/use-settings.ts` (đã import `toast`), tìm:

```ts
      if (current.dismissedInsights.includes(id)) return
      persist({ ...current, dismissedInsights: [...current.dismissedInsights, id] })
```

thay bằng:

```ts
      if (current.dismissedInsights.includes(id)) return
      try {
        persist({ ...current, dismissedInsights: [...current.dismissedInsights, id] })
      } catch {
        toast.error("Không thể ẩn gợi ý này. Vui lòng thử lại.")
      }
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/goals src/lib/__tests__/settings src/features/goals src/features/overview`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

```bash
git add src/lib/goals/use-car-goal-fund.ts src/lib/settings/use-settings.ts src/lib/__tests__/goals/use-car-goal-fund.test.ts src/lib/__tests__/settings/use-settings.test.ts
git commit -m "fix: report a failed fund link or insight dismiss instead of failing silently"
```

---

### Task 6: Lịch sử tài sản luôn đúng thứ tự ngày

**Files:**
- Modify: `src/lib/net-worth/net-worth-history-calculations.ts`, `src/lib/net-worth/net-worth-history-storage.ts`
- Test: `src/lib/__tests__/net-worth/net-worth-history-calculations.test.ts`, `src/lib/__tests__/net-worth/net-worth-history-storage.test.ts`, `src/lib/__tests__/net-worth/use-net-worth-history.test.ts`

**Interfaces:**
- Produces: `appendSnapshot(history, snapshot)` — điểm cùng ngày ở bất kỳ vị trí nào: giá trị y hệt thì trả lại đúng `history` (cùng reference), khác thì thay tại chỗ; ngày chưa có thì chèn trước điểm đầu tiên có ngày lớn hơn (không có thì nối cuối). `parseNetWorthHistory(value)` trả mảng đã xếp theo `date` tăng dần (sort ổn định). Xoá `shouldRecordSnapshot`.

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/net-worth/net-worth-history-calculations.test.ts`, tìm:

```ts
import { shouldRecordSnapshot, appendSnapshot } from "@/lib/net-worth/net-worth-history-calculations"
import type { NetWorthSnapshot } from "@/lib/net-worth/net-worth-history-storage"

describe("shouldRecordSnapshot", () => {
  it("returns true when history is empty", () => {
    expect(shouldRecordSnapshot([], "2026-09-21")).toBe(true)
  })

  it("returns false when the last entry is already today", () => {
    const history: NetWorthSnapshot[] = [{ date: "2026-09-21", net: 1, savingsTotal: 1 }]
    expect(shouldRecordSnapshot(history, "2026-09-21")).toBe(false)
  })

  it("returns true when the last entry is an earlier day", () => {
    const history: NetWorthSnapshot[] = [{ date: "2026-09-20", net: 1, savingsTotal: 1 }]
    expect(shouldRecordSnapshot(history, "2026-09-21")).toBe(true)
  })
})

describe("appendSnapshot", () => {
```

thay bằng:

```ts
import { appendSnapshot } from "@/lib/net-worth/net-worth-history-calculations"
import type { NetWorthSnapshot } from "@/lib/net-worth/net-worth-history-storage"

describe("appendSnapshot", () => {
  it("starts an empty history with the first snapshot", () => {
    expect(appendSnapshot([], { date: "2026-09-21", net: 1, savingsTotal: 1 })).toEqual([
      { date: "2026-09-21", net: 1, savingsTotal: 1 },
    ])
  })

```

Tìm (cuối file):

```ts
    expect(next[1]).toEqual({ date: "2026-09-20", net: 2, savingsTotal: 2 })
    expect(next[2]).toEqual({ date: "2026-09-21", net: 3, savingsTotal: 3 })
  })
})
```

thay bằng:

```ts
    expect(next[1]).toEqual({ date: "2026-09-20", net: 2, savingsTotal: 2 })
    expect(next[2]).toEqual({ date: "2026-09-21", net: 3, savingsTotal: 3 })
  })

  it("puts a new day before a later-dated entry (backup from a device whose clock ran ahead), not after it", () => {
    const history: NetWorthSnapshot[] = [
      { date: "2026-09-19", net: 1, savingsTotal: 1 },
      { date: "2026-09-30", net: 9, savingsTotal: 9 },
    ]
    const next = appendSnapshot(history, { date: "2026-09-21", net: 2, savingsTotal: 2 })

    expect(next.map((entry) => entry.date)).toEqual(["2026-09-19", "2026-09-21", "2026-09-30"])
  })

  it("updates that day's entry in place even when a later-dated entry follows it", () => {
    const history: NetWorthSnapshot[] = [
      { date: "2026-09-19", net: 1, savingsTotal: 1 },
      { date: "2026-09-21", net: 2, savingsTotal: 2 },
      { date: "2026-09-30", net: 9, savingsTotal: 9 },
    ]

    expect(appendSnapshot(history, { date: "2026-09-21", net: 2, savingsTotal: 2 })).toBe(history)
    expect(appendSnapshot(history, { date: "2026-09-21", net: 3, savingsTotal: 3 })).toEqual([
      { date: "2026-09-19", net: 1, savingsTotal: 1 },
      { date: "2026-09-21", net: 3, savingsTotal: 3 },
      { date: "2026-09-30", net: 9, savingsTotal: 9 },
    ])
  })
})
```

Trong `src/lib/__tests__/net-worth/net-worth-history-storage.test.ts`, tìm:

```ts
import {
  NET_WORTH_HISTORY_KEY,
  getStoredNetWorthHistory,
  setStoredNetWorthHistory,
} from "@/lib/net-worth/net-worth-history-storage"
```

thay bằng:

```ts
import {
  NET_WORTH_HISTORY_KEY,
  getStoredNetWorthHistory,
  parseNetWorthHistory,
  setStoredNetWorthHistory,
} from "@/lib/net-worth/net-worth-history-storage"
```

Tìm:

```ts
  it("falls back to an empty array when localStorage has corrupted JSON", () => {
```

thay bằng:

```ts
  it("reads the history sorted by date even if it was stored out of order", () => {
    window.localStorage.setItem(
      NET_WORTH_HISTORY_KEY,
      JSON.stringify([
        { date: "2026-09-30", net: 9, savingsTotal: 9 },
        { date: "2026-09-01", net: 1, savingsTotal: 1 },
        { date: "2026-09-15", net: 5, savingsTotal: 5 },
      ])
    )

    expect(getStoredNetWorthHistory().map((entry) => entry.date)).toEqual(["2026-09-01", "2026-09-15", "2026-09-30"])
  })

  it("sorts a history coming from a backup file or the cloud the same way", () => {
    const history = parseNetWorthHistory([
      { date: "2026-09-02", net: 2, savingsTotal: 2 },
      { date: "2026-09-01", net: 1, savingsTotal: 1 },
    ])

    expect(history.map((entry) => entry.date)).toEqual(["2026-09-01", "2026-09-02"])
  })

  it("falls back to an empty array when localStorage has corrupted JSON", () => {
```

Trong `src/lib/__tests__/net-worth/use-net-worth-history.test.ts`, tìm (cuối `describe("useNetWorthHistory", ...)` đầu tiên):

```ts
    expect(getStoredNetWorthHistory()[3]).toEqual({ date: "2026-09-25", net: 9_999_999, savingsTotal: 8_888_888 })
  })
})
```

thay bằng:

```ts
    expect(getStoredNetWorthHistory()[3]).toEqual({ date: "2026-09-25", net: 9_999_999, savingsTotal: 8_888_888 })
  })

  it("keeps one entry for today, in date order, when a restored history already has a later date", async () => {
    setStoredNetWorthHistory([
      { date: "2026-09-20", net: 1, savingsTotal: 1 },
      { date: "2026-09-28", net: 2, savingsTotal: 2 },
    ])
    const { result } = renderHook(() => useNetWorthHistory())
    await waitFor(() => expect(result.current.history).toHaveLength(2))

    act(() => {
      result.current.recordSnapshot(5, 5)
    })
    act(() => {
      result.current.recordSnapshot(6, 6)
    })

    expect(getStoredNetWorthHistory()).toEqual([
      { date: "2026-09-20", net: 1, savingsTotal: 1 },
      { date: "2026-09-25", net: 6, savingsTotal: 6 },
      { date: "2026-09-28", net: 2, savingsTotal: 2 },
    ])
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/net-worth`
Expected: FAIL đúng 5 test mới: 2 test `appendSnapshot` mới (ngày bị nối sau 30/9; `toBe(history)` sai vì điểm bị nối thêm), 2 test sắp xếp (đọc ra đúng thứ tự đã lưu), test hook (`2026-09-25` đứng sau `2026-09-28`). Test "starts an empty history…" xanh ngay (hành vi cũ đã đúng).

- [ ] **Step 3: Sửa `appendSnapshot` và `parseNetWorthHistory`**

Trong `src/lib/net-worth/net-worth-history-calculations.ts`, tìm:

```ts
function shouldRecordSnapshot(history: NetWorthSnapshot[], today: string): boolean {
  const last = history[history.length - 1]
  return !last || last.date !== today
}

function appendSnapshot(history: NetWorthSnapshot[], snapshot: NetWorthSnapshot): NetWorthSnapshot[] {
  if (shouldRecordSnapshot(history, snapshot.date)) return [...history, snapshot]
  // Đã có bản ghi cho hôm nay — nhưng bản ghi đó có thể đến từ 1 lần gọi CÒN CHƯA có dữ liệu
  // thật (vd. component gọi recordSnapshot ngay trong effect đầu tiên, trước khi 1 hook khác
  // như useFinance kịp hydrate xong). Ghi đè bằng giá trị MỚI NHẤT nếu khác, thay vì giữ mãi
  // giá trị cũ (có thể là 0) suốt cả ngày — coi lần gọi sau trong cùng ngày là bản cập nhật, không
  // phải bản ghi trùng.
  const last = history[history.length - 1]
  if (last.net === snapshot.net && last.savingsTotal === snapshot.savingsTotal) return history
  return [...history.slice(0, -1), snapshot]
}

export { shouldRecordSnapshot, appendSnapshot }
```

thay bằng:

```ts
// Lịch sử xếp theo ngày tăng dần, mỗi ngày 1 điểm — biểu đồ và dự báo (forecastSavingsGoal) coi điểm đầu là cũ
// nhất, điểm cuối là mới nhất. Không mặc định "ngày mới luôn đứng cuối": bản sao nạp từ máy có đồng hồ chạy nhanh
// có thể đã có điểm của ngày SAU hôm nay — nối hôm nay vào sau nó là lệch thứ tự, và lần gọi sau trong ngày không
// còn thấy điểm hôm nay ở cuối nên lại nối thêm 1 điểm trùng ngày.
function appendSnapshot(history: NetWorthSnapshot[], snapshot: NetWorthSnapshot): NetWorthSnapshot[] {
  const index = history.findIndex((entry) => entry.date === snapshot.date)
  if (index === -1) {
    const later = history.findIndex((entry) => entry.date > snapshot.date)
    if (later === -1) return [...history, snapshot]
    return [...history.slice(0, later), snapshot, ...history.slice(later)]
  }
  // Đã có bản ghi cho ngày này — nhưng bản ghi đó có thể đến từ 1 lần gọi CÒN CHƯA có dữ liệu
  // thật (vd. component gọi recordSnapshot ngay trong effect đầu tiên, trước khi 1 hook khác
  // như useFinance kịp hydrate xong). Ghi đè bằng giá trị MỚI NHẤT nếu khác, thay vì giữ mãi
  // giá trị cũ (có thể là 0) suốt cả ngày — coi lần gọi sau trong cùng ngày là bản cập nhật, không
  // phải bản ghi trùng.
  const existing = history[index]
  if (existing.net === snapshot.net && existing.savingsTotal === snapshot.savingsTotal) return history
  return history.map((entry, i) => (i === index ? snapshot : entry))
}

export { appendSnapshot }
```

Trong `src/lib/net-worth/net-worth-history-storage.ts`, tìm:

```ts
// Tách riêng để data-transfer.ts (import/export/đồng bộ cloud) dùng lại đúng 1 quy tắc lọc
// từng phần tử, thay vì tự viết lại logic validate ở nơi khác.
function parseNetWorthHistory(value: unknown): NetWorthHistory {
  return safeArray(netWorthSnapshotSchema, value)
}
```

thay bằng:

```ts
// Tách riêng để data-transfer.ts (import/export/đồng bộ cloud) dùng lại đúng 1 quy tắc lọc
// từng phần tử, thay vì tự viết lại logic validate ở nơi khác. Xếp lại theo ngày tăng dần (sort ổn định — 2 điểm
// cùng ngày giữ thứ tự gốc): biểu đồ, dự báo và appendSnapshot coi điểm cuối là mới nhất, mà bản sao sửa tay hay
// lịch sử đã lỡ ghi lệch (điểm hôm nay nối sau 1 điểm ngày tương lai) không theo thứ tự đó. date luôn đúng dạng
// YYYY-MM-DD nên so chuỗi là so ngày.
function parseNetWorthHistory(value: unknown): NetWorthHistory {
  return safeArray(netWorthSnapshotSchema, value).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}
```

(`safeArray` luôn trả 1 mảng mới — `.sort()` tại chỗ không đụng tới dữ liệu đầu vào.)

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/net-worth src/lib/__tests__/data-transfer.test.ts src/lib/__tests__/backup src/features/overview src/features/settings`
Expected: PASS toàn bộ. `grep -rn "shouldRecordSnapshot" src` không còn kết quả.

- [ ] **Step 5: Commit**

```bash
git add src/lib/net-worth/net-worth-history-calculations.ts src/lib/net-worth/net-worth-history-storage.ts src/lib/__tests__/net-worth
git commit -m "fix: keep net-worth history in date order"
```

---

### Task 7: Màn báo lỗi cho các trang trong `(app)`

**Files:**
- Create: `src/components/app-error.tsx`, `src/app/(app)/error.tsx`
- Test: `src/components/__tests__/app-error.test.tsx`, `src/app/(app)/__tests__/error.test.tsx`

**Interfaces:**
- Consumes: quy ước `error.js` của Next 16.3 — đọc lại `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md` trước khi viết: component phải là Client Component, nhận `{ error: Error & { digest?: string }, retry: () => void }` (`retry` ổn định từ v16.3.0, khuyên dùng; `reset` ít dùng); `error.js` bọc page và layout con của đoạn đó nhưng KHÔNG bọc `layout.js` cùng cấp — nên `src/app/(app)/error.tsx` hiện bên trong `src/app/(app)/layout.tsx` (sidebar, `Toaster` vẫn còn). Thư mục `__tests__` bắt đầu bằng `_` là thư mục riêng, Next không coi là route (như `src/app/(app)/_components/__tests__/` đang có).
- Produces: `AppError({ retry })` export có tên từ `src/components/app-error.tsx`; `default export AppSegmentError` trong `src/app/(app)/error.tsx`.

- [ ] **Step 1: Viết test thất bại**

Tạo `src/components/__tests__/app-error.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

import { AppError } from "@/components/app-error"

describe("AppError", () => {
  it("says the saved data is safe and retries the page on Thử lại", () => {
    const retry = vi.fn()
    render(<AppError retry={retry} />)

    expect(screen.getByRole("alert")).toHaveTextContent("Trang này vừa gặp lỗi")
    expect(screen.getByRole("alert")).toHaveTextContent("Dữ liệu đã lưu trên máy vẫn còn nguyên.")

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }))

    expect(retry).toHaveBeenCalledTimes(1)
  })

  it("links to the Dữ liệu card in Cài đặt", () => {
    render(<AppError retry={vi.fn()} />)

    expect(screen.getByRole("link", { name: "Mở thẻ Dữ liệu" })).toHaveAttribute("href", "/settings#data")
  })
})
```

Tạo `src/app/(app)/__tests__/error.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

import AppSegmentError from "../error"

describe("(app)/error.tsx", () => {
  it("shows the shared error screen and hands Thử lại to Next's retry", () => {
    const retry = vi.fn()
    render(<AppSegmentError error={new Error("boom")} retry={retry} />)

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }))

    expect(screen.getByText("Trang này vừa gặp lỗi")).toBeInTheDocument()
    expect(retry).toHaveBeenCalledTimes(1)
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/components/__tests__/app-error.test.tsx "src/app/(app)/__tests__/error.test.tsx"`
Expected: FAIL cả 2 file — không resolve được `@/components/app-error` và `../error` (file chưa có).

- [ ] **Step 3: Tạo component và file `error.tsx`**

Tạo `src/components/app-error.tsx`:

```tsx
"use client"

import Link from "next/link"

import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Empty } from "@/components/ob/empty"

interface AppErrorProps {
  retry: () => void
}

// Màn thay cho 1 trang văng lỗi lúc render hay trong effect, dùng chung cho src/app/(app)/error.tsx và
// src/app/global-error.tsx. Không hiện error.message: người dùng không làm gì được với nó, và Next đã tự ghi lỗi gốc
// ra console.
function AppError({ retry }: AppErrorProps) {
  return (
    <Card role="alert" className="mx-auto w-full max-w-[560px]">
      <Empty
        title="Trang này vừa gặp lỗi"
        hint="Dữ liệu đã lưu trên máy vẫn còn nguyên. Bấm Thử lại; vẫn lỗi thì mở thẻ Dữ liệu ở Cài đặt xem bộ nhớ trình duyệt có đầy không."
      >
        <div className="flex flex-wrap justify-center gap-[10px]">
          <Button variant="primary" size="sm" type="button" onClick={() => retry()}>
            Thử lại
          </Button>
          <Link href="/settings#data" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Mở thẻ Dữ liệu
          </Link>
        </div>
      </Empty>
    </Card>
  )
}

export { AppError }
```

Tạo `src/app/(app)/error.tsx`:

```tsx
"use client"

import { AppError } from "@/components/app-error"

interface AppSegmentErrorProps {
  error: Error & { digest?: string }
  retry: () => void
}

// Ranh giới lỗi của mọi trang trong (app): 1 trang văng lỗi lúc render hay trong effect thì chỉ phần nội dung thay
// bằng màn báo lỗi, layout (app) — sidebar, Toaster — vẫn còn. Props theo
// node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md: `retry` (ổn định từ 16.3) tải
// lại rồi render lại đoạn này. Next tự ghi lỗi gốc ra console nên ở đây không log thêm.
export default function AppSegmentError({ retry }: AppSegmentErrorProps) {
  return <AppError retry={retry} />
}
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/components "src/app/(app)"`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

```bash
git add src/components/app-error.tsx src/components/__tests__/app-error.test.tsx "src/app/(app)/error.tsx" "src/app/(app)/__tests__/error.test.tsx"
git commit -m "feat: show a recovery screen when a page inside the app crashes"
```

---

### Task 8: Màn báo lỗi khi chính root layout lỗi (`global-error.tsx`)

**Files:**
- Create: `src/app/global-error.tsx`
- Test: `src/app/__tests__/global-error.test.tsx`

**Interfaces:**
- Consumes: mục "Global Error" của `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md` — `global-error` thay cả root layout khi hiện, phải tự render `<html>` và `<body>`, không có global styles/font của root layout, không export `metadata` được (dùng `<title>` của React). Lỗi ở `src/app/layout.tsx` (`AuthGuard`, `TooltipProvider`) và ở `src/app/(app)/layout.tsx` (Sidebar, `MoneyVisibilityProvider`) rơi vào đây.
- Produces: `default export GlobalError({ retry })`.

- [ ] **Step 1: Viết test thất bại**

Tạo `src/app/__tests__/global-error.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

import GlobalError from "../global-error"

describe("global-error.tsx", () => {
  it("renders its own Vietnamese document with the shared error screen and retries on Thử lại", () => {
    const retry = vi.fn()
    // global-error thay cả root layout nên tự trả về <html>/<body> — render thẳng vào document.
    render(<GlobalError error={new Error("boom")} retry={retry} />, { container: document })

    expect(document.documentElement).toHaveAttribute("lang", "vi")
    expect(screen.getByText("Trang này vừa gặp lỗi")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }))

    expect(retry).toHaveBeenCalledTimes(1)
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/app/__tests__/global-error.test.tsx`
Expected: FAIL — không resolve được `../global-error`.

- [ ] **Step 3: Tạo `global-error.tsx`**

Tạo `src/app/global-error.tsx`:

```tsx
"use client"

import "./globals.css"
import { AppError } from "@/components/app-error"

interface GlobalErrorProps {
  error: Error & { digest?: string }
  retry: () => void
}

// Lỗi ở chính root layout (AuthGuard, TooltipProvider) hay ở layout (app) (Sidebar) — error.tsx không bọc được layout
// cùng cấp nên Next hiện file này, thay cả root layout: phải tự có <html>/<body> và tự nạp globals.css (mục Global
// Error trong node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md). Font next/font chỉ
// gắn ở root layout nên ở đây dùng font hệ thống.
export default function GlobalError({ retry }: GlobalErrorProps) {
  return (
    <html lang="vi">
      <body className="flex min-h-svh items-center justify-center p-4 [font-family:system-ui,sans-serif]">
        <title>Orange Banana</title>
        <AppError retry={retry} />
      </body>
    </html>
  )
}
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/app src/components`
Expected: PASS toàn bộ (gồm `src/app/__tests__/globals-css.test.ts` có sẵn).

- [ ] **Step 5: Commit**

```bash
git add src/app/global-error.tsx src/app/__tests__/global-error.test.tsx
git commit -m "feat: show a Vietnamese recovery screen when the root layout crashes"
```

---

### Task 9: Ghi quy ước mới vào CLAUDE.md và 3 file mới vào README

**Files:**
- Modify: `CLAUDE.md`, `README.md`

- [ ] **Step 1: CLAUDE.md mục 3 — 2 quy tắc ghi storage mới**

Trong `CLAUDE.md`, tìm:

```md
mỗi domain có đúng 1 hàm `parse*` dùng chung cho đọc máy lẫn `parseImportPayload`. Ngoại lệ của (1):
```

thay bằng:

```md
mỗi domain có đúng 1 hàm `parse*` dùng chung cho đọc máy lẫn `parseImportPayload`. (5) ghi storage TRƯỚC rồi mới đổi state/ref — ghi lỗi (bộ nhớ đầy) thì màn hình và ref vẫn khớp đúng thứ đang lưu; `replace*` (khôi phục bản sao / xoá dữ liệu ở Cài đặt) để lỗi văng ra cho nơi gọi trả mọi key về như cũ. (6) lần ghi không do người dùng bấm — trong effect, timer, `visibilitychange`/`pagehide`, lúc mở trang, hay trong updater của `setState` — không bao giờ để lỗi văng ra React (lỗi trong effect/render làm sập cả trang): bọc `try/catch`; dữ liệu phụ tự tính lại được (điểm tài sản hằng ngày, lịch ôn seed, đồng hồ Pomodoro, nháp, trạng thái sao lưu) thì bỏ qua im lặng, thao tác của người dùng chạy trong effect (mini-game chấm từ) thì báo `toast.error` với 1 `id` cố định để không chồng toast. Ngoại lệ của (1):
```

- [ ] **Step 2: CLAUDE.md mục 3 — 2 file lỗi của Next cũng là shell mỏng**

Trong `CLAUDE.md`, tìm:

```md
Không viết business logic (state, validate, gọi API) trực tiếp trong `page.tsx`.
```

thay bằng:

```md
Không viết business logic (state, validate, gọi API) trực tiếp trong `page.tsx`.
- `src/app/(app)/error.tsx` (1 trang văng lỗi — sidebar vẫn còn) và `src/app/global-error.tsx` (lỗi ở chính root layout — tự có `<html>`/`<body>`, tự nạp `globals.css`) cũng là shell mỏng: chỉ render `AppError` từ `src/components/app-error.tsx` và chuyển prop `retry` của Next 16.3 (xem `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md`).
```

- [ ] **Step 3: README — cây thư mục và bảng component**

Trong `README.md`, tìm:

```md
│   ├── layout.tsx             # root layout: nạp 3 font (display/text/num), metadata, bọc <AuthGuard>
```

thay bằng:

```md
│   ├── layout.tsx             # root layout: nạp 3 font (display/text/num), metadata, bọc <AuthGuard>
│   ├── global-error.tsx        # lỗi ở chính root layout — thay cả trang, tự có <html>/<body>, render AppError
```

Tìm:

```md
│       ├── layout.tsx          # bọc <MoneyVisibilityProvider>, render Sidebar + <Toaster>
```

thay bằng:

```md
│       ├── layout.tsx          # bọc <MoneyVisibilityProvider>, render Sidebar + <Toaster>
│       ├── error.tsx           # 1 trang văng lỗi → AppError thay phần nội dung, sidebar vẫn dùng được
```

Tìm:

```md
│   ├── auth-guard.tsx      # bọc root layout, check localStorage, đẩy về /login nếu chưa đăng nhập
```

thay bằng:

```md
│   ├── app-error.tsx       # màn báo lỗi dùng chung cho (app)/error.tsx và global-error.tsx
│   ├── auth-guard.tsx      # bọc root layout, check localStorage, đẩy về /login nếu chưa đăng nhập
```

Tìm:

```md
| `AuthGuard` | `src/components/auth-guard.tsx` |
```

thay bằng:

```md
| `AppError` | `src/components/app-error.tsx` | `retry` — màn "Trang này vừa gặp lỗi" (nút "Thử lại" gọi `retry` của Next, link "Mở thẻ Dữ liệu" tới `/settings#data`), render bởi `src/app/(app)/error.tsx` và `src/app/global-error.tsx` |
| `AuthGuard` | `src/components/auth-guard.tsx` |
```

- [ ] **Step 4: Kiểm định dạng phần vừa sửa**

Run: `git diff --check -- CLAUDE.md README.md`
Expected: không in gì (không dư khoảng trắng cuối dòng). Không chạy `prettier --write` trên 2 file này: lúc viết plan `npx prettier --check CLAUDE.md README.md` đã báo cả 2 file từ TRƯỚC khi sửa, định dạng lại là đổi cả file ngoài phạm vi task (`npm run format:check` chỉ kiểm `src/`). Đọc lại diff: cột chú thích `#` của 3 dòng mới thẳng với dòng bên dưới; dòng `AuthGuard` của bảng "Khác" còn nguyên phần "Bọc `children` trong root layout…" phía sau (đoạn "Tìm" chỉ là đầu dòng đó).

- [ ] **Step 5: Commit**

```bash
git add CLAUDE.md README.md
git commit -m "docs: record storage write rules and the error screens"
```

---

### Task 10: Checkpoint

- [ ] **Step 1: Kiểu**

Run: `npx tsc --noEmit`
Expected: không lỗi.

- [ ] **Step 2: Lint và định dạng**

Run: `npm run lint` rồi `npm run format:check`
Expected: sạch cả 2. `format:check` báo file nào thì chạy `npm run format`, xem lại diff (chỉ khác định dạng) rồi commit `chore: format` riêng.

- [ ] **Step 3: Toàn bộ test**

Run: `npm run test`
Expected: PASS toàn bộ.

- [ ] **Step 4: Rà diff cả nhánh**

Run: `git diff developer --stat` rồi `git diff developer -- src/lib/study/use-study.ts src/lib/net-worth`
Expected: chỉ các file trong `## Cấu trúc file`; `use-study.ts` chỉ đổi thứ tự ghi, thêm `save`/hằng toast và bọc `seedReviews` (không đổi logic chấm từ); không file nào trong `src/features/settings/hooks/`, `src/lib/data-transfer.ts`, `src/lib/finance/`, `src/lib/budget/` bị sửa.

- [ ] **Step 5: Báo chủ repo** chạy "Kiểm tra tay" bên dưới; chưa merge.

### Kiểm tra tay

Chạy `npm run dev`, đăng nhập, mở DevTools (F12) → tab Console. Các bước 2–7 làm khi bộ nhớ đã bị lấp đầy ở bước 1; bước 8 dọn lại.

1. **Chuẩn bị**
   - Cài đặt → thẻ Dữ liệu → "Xuất file JSON" để giữ 1 bản sao trước khi thử.
   - Để Tổng quan chắc chắn phải ghi điểm tài sản hôm nay, xoá điểm của hôm nay (nếu có) — dán vào Console:
     ```js
     (() => {
       const today = new Date().toLocaleDateString("sv")
       const history = JSON.parse(localStorage.getItem("net-worth-history") || "[]")
       localStorage.setItem("net-worth-history", JSON.stringify(history.filter((point) => point.date !== today)))
     })()
     ```
   - Lấp đầy bộ nhớ tới đúng ký tự cuối bằng 1 key giả `__fill__`:
     ```js
     (() => {
       const KEY = "__fill__"
       let filled = ""
       let chunk = "x".repeat(1024 * 1024)
       while (chunk.length > 0) {
         try {
           localStorage.setItem(KEY, filled + chunk)
           filled += chunk
         } catch {
           chunk = chunk.slice(0, Math.floor(chunk.length / 2))
         }
       }
       console.log("Đã lấp", filled.length, "ký tự")
     })()
     ```
     Kỳ vọng: Console in "Đã lấp … ký tự"; `localStorage.setItem("thu", "1")` giờ báo `QuotaExceededError`.

2. **Tổng quan** — tải lại `/overview`.
   - Kỳ vọng: trang mở bình thường (không có "Application error"/overlay đỏ), không có toast. `JSON.parse(localStorage.getItem("net-worth-history")).map((p) => p.date)` không có ngày hôm nay.

3. **Học tập — tab Hôm nay**
   - Tick 1 nhiệm vụ → hiện toast đỏ "Không lưu được tiến độ học (bộ nhớ trình duyệt có thể đã đầy). Xem dung lượng ở thẻ Dữ liệu trong Cài đặt.", nhiệm vụ KHÔNG đổi trạng thái, trang không sập.
   - Pomodoro: bấm "Bắt đầu", chờ vài giây, "Tạm dừng", "Tiếp tục", "Đặt lại" → đồng hồ chạy/dừng đúng, trang không sập.

4. **Học tập — tab Trò chơi** — chơi "Trắc nghiệm", để 1 câu hết giờ (10 giây, không bấm gì) rồi trả lời tiếp tới hết ván.
   - Kỳ vọng: lúc nào cũng chỉ có 1 toast lỗi như trên (không chồng nhiều cái), ván chạy tới hết và hiện màn kết quả, trang không sập.

5. **Mục tiêu** — ở thẻ "Mua xe ô tô", bấm 1 nút quỹ (cần sẵn ít nhất 1 quỹ tiết kiệm ở Tài chính).
   - Kỳ vọng: toast "Không thể lưu quỹ đã chọn. Vui lòng thử lại.", nút đang chọn giữ nguyên.
   - (Nếu Tổng quan đang có thẻ "Gợi ý cho bạn") bấm × "Ẩn gợi ý này" → toast "Không thể ẩn gợi ý này. Vui lòng thử lại.", gợi ý vẫn còn.

6. **Cài đặt → "Xoá toàn bộ dữ liệu"** — nhập 1 mật khẩu SAI rồi xác nhận (KHÔNG nhập mật khẩu đúng), sau đó đóng hộp thoại.
   - Kỳ vọng: báo sai mật khẩu như thường, trang Cài đặt không sập.

7. **Màn báo lỗi** (cần extension React DevTools; không có thì bỏ qua bước này)
   - Ở Tổng quan, tab Components của React DevTools → chọn `OverviewView` → bấm nút ép lỗi (biểu tượng "!" — "Force the selected component into an errored state").
   - Kỳ vọng: phần nội dung thành thẻ "Trang này vừa gặp lỗi" kèm "Thử lại" và "Mở thẻ Dữ liệu"; sidebar vẫn bấm được. Tắt nút ép lỗi rồi bấm "Thử lại" → Tổng quan hiện lại. Ép lỗi lần nữa rồi bấm "Mở thẻ Dữ liệu" → sang Cài đặt, cuộn tới thẻ Dữ liệu.
   - (Tuỳ chọn) chọn `Sidebar` rồi ép lỗi → cả trang thành màn "Trang này vừa gặp lỗi" trên nền trắng, chữ font hệ thống (`global-error`); "Thử lại" hoặc tải lại trang để về.

8. **Dọn bộ nhớ** — Console: `localStorage.removeItem("__fill__")`, tải lại trang.
   - Kỳ vọng: tick nhiệm vụ ở Học tập lưu được (tải lại vẫn còn), Tổng quan ghi lại điểm tài sản hôm nay (`net-worth-history` có ngày hôm nay).

9. **Thứ tự lịch sử tài sản** — Console:
   ```js
   (() => {
     const history = JSON.parse(localStorage.getItem("net-worth-history") || "[]")
     history.push({ date: "2099-01-01", net: 1, savingsTotal: 1 })
     localStorage.setItem("net-worth-history", JSON.stringify(history))
   })()
   ```
   rồi tải lại Tổng quan và chạy `JSON.parse(localStorage.getItem("net-worth-history")).slice(-2).map((p) => p.date)`.
   - Kỳ vọng: `[<hôm nay>, "2099-01-01"]` — hôm nay đứng TRƯỚC 2099, không có 2 điểm trùng ngày hôm nay. Dọn: chạy lại snippet trên với `history.filter((point) => point.date !== "2099-01-01")` thay cho dòng `push`, hoặc nạp file JSON ở bước 1.

10. Có gì khác lạ so với trước khi thử → Cài đặt → nạp file JSON đã xuất ở bước 1.

Xong cả 10 mục → báo lại để chủ repo duyệt, merge `fix/storage-write-guards` vào `developer`, rồi mới tách `fix/study-game-grading`.
