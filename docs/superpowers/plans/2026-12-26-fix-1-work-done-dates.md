# Ngày xong của việc không còn bị ghi đè (trang Làm việc) Implementation Plan

> **Cho agent thực thi:** làm lần lượt từng task theo thứ tự, mỗi step là 1 checkbox (`- [ ]`); có skill superpowers:subagent-driven-development hay superpowers:executing-plans thì dùng.

**Nhánh:** `fix/work-done-dates` (tách từ `developer` sau khi plan trước trong chuỗi đã merge — đây là plan đầu tiên của chuỗi 2026-12-26: `fix/work-done-dates` → `fix/life-plan-shared-photos` → `fix/storage-write-guards` → `fix/study-game-grading` → `fix/sync-races` → `fix/finance-budget-integrity`, nên tách thẳng từ `developer` hiện tại).

**Goal:** Không thao tác nào trên trang Làm việc còn âm thầm đổi ngày xong (`doneAt`) hay trạng thái xong của việc: đổi thứ tự/xoá cột không đụng tới cột "đã xong"; bảng luôn có ít nhất 2 cột; lưu hộp "Sửa việc" không kéo việc về cột cũ khi tab khác vừa chuyển/tick nó; ngày hỏng trong dữ liệu nhập vào không hiện thành "NaN".

**Architecture:** Bất biến mới của bảng Kanban nằm ở hàm thuần `src/lib/work/board.ts`: cột cuối ("đã xong") cố định ở cuối, bảng ≥ `MIN_COLUMNS` (= 2) cột — `moveColumn`/`removeColumn` trả nguyên state khi thao tác vi phạm; hộp "Quản lý cột" khoá đúng các nút đó. `parseWorkState` (chung cho đọc localStorage, nhập file, tải xuống từ cloud) giữ bất biến cho dữ liệu cũ: bảng 1 cột được thêm cột "Bắt đầu" phía trước; ngày hỏng đọc ra như không có (validator `isDayKey` dời từ life-plan sang `src/lib/date.ts`). `TaskForm` chỉ gửi `columnId` khi người dùng thật sự bấm chọn trạng thái, còn không thì nút trạng thái theo cột hiện tại của việc.

**Tech Stack:** Next.js 16.3 App Router, React 19.2, TypeScript, zod 4, Vitest + React Testing Library (jsdom) — không thêm dependency nào.

**Spec:** Không có spec riêng — nguồn là các phát hiện của lần đọc toàn bộ source ngày 2026-12-26, liệt kê ở `## Phạm vi`.

## Global Constraints

- Nhánh `fix/work-done-dates` tách từ `developer`; 1 commit/task, message theo CLAUDE.md (`fix:` / `test:` / `refactor:` ...) cộng dòng attribution mà phiên thực thi yêu cầu. Trước mỗi commit tự review `git diff` của task (CLAUDE.md mục 6). Không commit thẳng lên `developer`/`main`, không `git push` khi chủ repo chưa yêu cầu.
- Không thêm dependency. Plan không dùng API Next.js nào; nếu buộc phải đụng tới, đọc `node_modules/next/dist/docs/` trước (Next 16 có breaking changes).
- Quy ước hook (CLAUDE.md mục 3) giữ nguyên: mọi lần ghi `work-data` dựng từ `getStoredWork()` đọc tươi và đi qua `setStoredWork()`; `useStorageSync(WORK_STORAGE_KEY, reload)` với `reload` ổn định, chỉ đọc; mảng đọc từ storage/bản sao parse theo từng phần tử qua `safeArray`. Plan này không thêm chỗ ghi storage nào mới.
- Tên file/biến/test tiếng Anh; chữ hiển thị cho người dùng tiếng Việt, đúng nguyên văn trong plan.
- Mọi chỗ sửa được neo bằng đoạn code hiện có trích nguyên văn ("Thay đoạn … bằng …"), không theo số dòng. Đọc lại file ngay trước mỗi task; đoạn trích không khớp → dừng, đối chiếu lại thay vì đoán.
- Test đặt trong `__tests__/` mirror cấu trúc, theo đúng pattern file bên cạnh (`vi.mock("sonner", ...)`, `vi.useFakeTimers({ shouldAdvanceTime: true })` + `vi.setSystemTime(new Date(2026, 9, 13, 9, 0))`, `renderHook` + `waitFor`). Mô phỏng "tab khác ghi" = `window.localStorage.setItem(...)` rồi `window.dispatchEvent(new StorageEvent("storage", { key }))` trong `act`.
- Chạy từng file test bằng `npx vitest run <path>`; full suite, `npm run lint`, `npm run format:check`, `npx tsc --noEmit` chỉ ở task Checkpoint. Hook pre-commit chạy `npm run lint` + `npm run format:check`: trước mỗi commit chạy `npx prettier --write <các file vừa sửa trong src/>` (xuống dòng của code trong plan có thể lệch Prettier đôi chỗ).
- Mọi task commit ngay khi test của task xanh và đã tự review `git diff` — **không dừng giữa plan** chờ chủ repo. Thứ người dùng thấy được kiểm ở "Kiểm tra tay" cuối plan; nếu chủ repo thấy sai thì sửa tiếp trên chính nhánh này. Nhánh chỉ merge vào `developer` sau khi chủ repo chạy xong toàn bộ "Kiểm tra tay" và duyệt.

## Quyết định cần duyệt

### 1. Cột "đã xong" khi đổi thứ tự / xoá cột (work#1, kéo theo work#3)

Hiện "đã xong" = "đang nằm ở cột cuối". Đổi thứ tự hay xoá cột làm cột cuối đổi sang cột khác → `rebuild` ghi lại `done`/`doneAt` của mọi việc trong 2 cột: bấm ↑ rồi ↓ ở cột "Hoàn thành" là mọi việc đã xong mang ngày xong = hôm nay (báo cáo tuần, standup "Hôm qua", ô "Tuần này" sai theo); xoá cột cuối thì việc trong đó bị mở lại; xoá cột đầu khi chỉ còn 2 cột thì mọi việc đang mở thành "đã xong". Hộp "Quản lý cột" không cảnh báo gì.

- **A. Cột cuối cố định ở cuối, bảng luôn ≥ 2 cột** — không đưa được cột cuối lên, không đưa cột khác xuống thế chỗ nó, không xoá cột cuối, không xoá khi chỉ còn 2 cột (nút bị khoá, `board.ts` cũng tự từ chối). Muốn "đổi" cột hoàn thành thì đổi tên cột cuối. Bảng đã lưu chỉ còn 1 cột (bản cũ cho xoá tới 1 cột) được thêm cột "Bắt đầu" phía trước khi đọc: việc trong cột cũ giữ nguyên "đã xong" và ngày xong, việc mới vào "Bắt đầu", bỏ tick có chỗ về (sửa luôn work#3). Khác với plan work-bento (2026-11-03) từng chủ ý hỗ trợ bảng 1 cột.
- **B. Lưu riêng id cột "đã xong"** (`doneColumnId` trong `WorkState`) — xếp cột tự do. Phải đổi kiểu dữ liệu + migrate, viết lại bố cục Bento (ô "Đã xong" theo id thay vì vị trí), `placementIndex`, `toggleTask`, gợi ý standup (cột giữa), Tổng quan; bản app cũ trên máy khác bỏ field lạ khi đồng bộ qua lại → mất `doneColumnId`. Nhiều việc hơn hẳn, rủi ro hơn; vẫn phải tự quyết khi xoá đúng cột "đã xong".
- **C. Giữ hành vi, chỉ cảnh báo** trong hộp xác nhận trước khi thao tác làm đổi cột cuối. Người dùng đồng ý là vẫn mất ngày xong; bảng 1 cột vẫn hỏng (work#3).
- **Khuyên dùng: A** — vì không còn đường nào mất ngày xong, sửa từ gốc ở hàm thuần nên mọi nơi gọi (kể cả sau này) đều được chặn, và giữ nguyên kiểu dữ liệu `work-data` (không cần migrate, không lệch giữa các máy). Plan làm A (Task 1–3).
  - Nếu chọn **C**: bỏ Task 1 và Task 3; Task 2 thay bằng thêm câu cảnh báo vào hộp xác nhận/nút ↑↓ (giữ nguyên 2 test cũ của `board.test.ts`); work#3 cần plan riêng.
  - Nếu chọn **B**: plan này không đủ — cần viết plan riêng cho mô hình dữ liệu mới; vẫn giữ được Task 4–6.
- **Dữ liệu đã hỏng không lấy lại được từ app:** ngày xong đã bị ghi đè thành ngày đổi cột, và việc đã bị "mở lại" khi xoá cột cuối (ngày xong = `null`), không còn dấu vết nào trong `work-data`. Cách duy nhất là nạp 1 file sao lưu / "Bản cũ" trên đám mây có trước lần đổi cột — nhưng như thế mất mọi thay đổi sau đó ở mọi mục. Plan không tự sửa dữ liệu cũ.

### 2. Ngày hỏng trong `work-data` (work#4)

Ngày hỏng chỉ vào được qua file sao lưu sửa tay hay bản sao hỏng (giao diện luôn ghi đúng dạng), nhưng hiện lọt thẳng ra màn hình ("NaN/NaN", "T? · NaN/NaN") và xếp sai (chuỗi "abc" lớn hơn mọi ngày nên luôn ở "Sắp tới", luôn đứng đầu danh sách đã xong); hộp sửa việc hiện "undefined/undefined/abc" và không cho lưu.

- **A. Giữ việc, bỏ riêng ngày hỏng** — hạn hỏng → "không hạn"; ngày xong hỏng → việc vẫn đã xong nhưng không rõ ngày (chip hiện "xong hôm nay" như việc cũ không có ngày xong, không tính vào báo cáo tuần / standup / "x/y xong hôm nay", đứng cuối danh sách đã xong). Standup có ngày hỏng thì bỏ riêng bản đó (ngày là định danh của standup — không biết bản đó của hôm nào). Hạn/ngày xong sai kiểu (số, thiếu hẳn) cũng đọc ra như không có thay vì bỏ cả việc.
- **B. Bỏ cả việc có ngày hỏng** — mất tên, hạn, ưu tiên của việc.
- **Khuyên dùng: A** — cùng cách trang Plan đang đọc field tuỳ chọn hỏng (`doneDay` của kế hoạch): không bao giờ mất cả bản ghi vì 1 field. Plan làm A (Task 6). Nếu chọn B: trong Task 6 bỏ `.catch(null)` ở `dueDate`/`doneAt` (giữ `.refine(isDayKey).nullable()`), và đổi kỳ vọng của test "reads a due date or finish date that is not a real day as missing, keeping the task" thành `expect(state.tasks).toEqual([])`.

Các lựa chọn còn lại (hộp sửa việc theo cột hiện tại của việc khi chưa bấm chọn trạng thái, dời `isDayKey` sang `src/lib/date.ts`) không có đánh đổi nào người dùng thấy được — plan làm thẳng.

## Phạm vi

| Phát hiện | Mô tả | Sửa ở |
|---|---|---|
| `work#1` | `rebuild` (`src/lib/work/board.ts`, nhánh `doneAt: done ? (t.done ? t.doneAt : today) : null`) chạy sau `moveColumn`/`removeColumn` mỗi khi cột cuối đổi: ↑ rồi ↓ cột "Hoàn thành" → mọi việc đã xong mang ngày hôm nay; xoá cột cuối → việc trong đó bị mở lại, mất `doneAt`; xoá cột đầu khi còn 2 cột → việc đang mở thành "đã xong". `column-manager.tsx` không khoá/không cảnh báo; `board.test.ts` đang khoá hành vi này (2 test "re-evaluates done cards …") | Task 1 (board), Task 2 (hộp Quản lý cột + README) |
| `work#3` | Bảng 1 cột: `addTask` (`src/lib/work/use-work.ts`, `const done = target.id === current.columns[current.columns.length - 1].id`) làm mọi việc mới thành "đã xong"; `toggleTask` bỏ tick chuyển về `current.columns[0]` — chính là cột cuối — nên không có tác dụng | Task 1 (không xoá xuống dưới 2 cột), Task 3 (bảng 1 cột đã lưu) |
| `work#2` | `TaskForm` (`src/features/work/components/task-form.tsx`) chụp cột 1 lần (`useState(initial.columnId ?? columns?.[0]?.id)`) nhưng lúc lưu so với `initial.columnId` đang sống (`work-view.tsx` truyền `initial={editing}`, tra lại mỗi render) → tab khác vừa chuyển/tick việc thì bấm Lưu kéo việc về cột cũ, xoá `doneAt` | Task 4 |
| `work#4` | `parseWorkState` (`src/lib/work/work-storage.ts`, `workTaskSchema` `dueDate`/`doneAt: z.string().nullable()`, `standupEntrySchema` `day: z.string()`) nhận mọi chuỗi → "NaN/NaN", xếp sai | Task 5 (dời `isDayKey`), Task 6 |

Chữ của việc (tên, hạn, ưu tiên) sửa ở 2 tab cùng lúc vẫn "lần lưu sau thắng" như hiện tại — không thuộc phạm vi.

## Thay đổi ảnh hưởng tới các phần sau

- **`isDayKey` dời nhà:** từ `src/lib/life-plan/life-plan-storage.ts` sang `src/lib/date.ts` (export cạnh `isMonthKey`). `life-plan-storage.ts` không còn export `isDayKey`; `src/lib/life-plan/use-life-plan.ts` import nó từ `@/lib/date` (dòng `import { dayKey, isDayKey } from "@/lib/date"`). **Plan 2 (`fix/life-plan-shared-photos`)** cũng sửa `use-life-plan.ts` — các đoạn trích của Plan 2 không đụng 2 dòng import này, nhưng nếu thấy khác thì đọc lại file sau khi Plan 1 đã merge. Plan nào sau cần kiểm dayKey thì import từ `@/lib/date`.
- **`board.ts`** export thêm `MIN_COLUMNS` (= 2). `moveColumn`/`removeColumn` trả nguyên state (cùng tham chiếu) khi thao tác đụng cột cuối hoặc làm bảng dưới 2 cột — `useWork.update` khi đó không ghi gì.
- **`parseWorkState`** luôn trả ≥ 2 cột (cột đầu khác cột cuối) cho mọi nguồn: localStorage, nhập file, tải xuống từ cloud (`src/lib/data-transfer.ts` gọi nó). `dueDate`/`doneAt` hỏng đọc ra `null` (không bỏ cả việc); standup có `day` hỏng bị bỏ. **Plan 5 (`fix/sync-races`, `isSnapshotEmpty`)** không phụ thuộc.
- Không đụng `src/features/settings/local-only.ts`. File dùng chung bị sửa: `src/lib/date.ts` (thêm hàm), `README.md` (hàng `/work`, hàng `date.ts`).

## Cấu trúc file

- Modify (lib): `src/lib/work/board.ts`, `src/lib/work/work-storage.ts`, `src/lib/date.ts`, `src/lib/life-plan/life-plan-storage.ts`, `src/lib/life-plan/use-life-plan.ts`
- Modify (UI): `src/features/work/components/column-manager.tsx`, `src/features/work/components/task-form.tsx`
- Modify (docs): `README.md` (hàng `/work`, hàng `date.ts`)
- Test sửa/thêm: `src/lib/__tests__/work/board.test.ts`, `src/lib/__tests__/work/work-storage.test.ts`, `src/lib/__tests__/work/use-work.test.ts`, `src/lib/__tests__/date.test.ts`, `src/features/work/__tests__/components/column-manager.test.tsx`, `src/features/work/__tests__/components/task-form.test.tsx`, `src/features/work/__tests__/components/work-view.test.tsx`

---

### Task 1: Cột "đã xong" luôn đứng cuối, bảng giữ ít nhất 2 cột (`board.ts`)

**Files:**
- Modify: `src/lib/work/board.ts`
- Test: `src/lib/__tests__/work/board.test.ts`

**Interfaces:**
- Produces: `MIN_COLUMNS` (= 2) export từ `@/lib/work/board`; `moveColumn`/`removeColumn` trả nguyên `state` khi bị từ chối. Task 2 và Task 3 dùng `MIN_COLUMNS`.

Test cũ đang khoá đúng hành vi lỗi: `"re-evaluates done cards when a different column becomes last"` (đưa cột 2 xuống cuối → thẻ 4 mất ngày xong) và `"re-evaluates done cards when the done column is removed"` (xoá cột cuối → thẻ 4 bị mở lại). Cả hai bị thay ở Step 1; `"never removes the only column left"` được thay bằng test 2 cột. Các test `moveColumn`/`removeColumn` còn lại giữ nguyên và vẫn xanh.

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/work/board.test.ts`, thay đoạn:

```ts
  it("re-evaluates done cards when a different column becomes last", () => {
    const next = moveColumn(board(), 2, 1, TODAY)

    expect(next.columns.map((c) => c.id)).toEqual([1, 3, 2])
    expect(next.tasks.find((t) => t.id === 3)).toMatchObject({ done: true, doneAt: TODAY })
    expect(next.tasks.find((t) => t.id === 4)).toMatchObject({ done: false, doneAt: null })
  })
```

bằng:

```ts
  it("never moves the done column, nor another column into its place, so no finish date is rewritten", () => {
    const state = board()

    expect(moveColumn(state, 3, -1, TODAY)).toBe(state)
    expect(moveColumn(state, 2, 1, TODAY)).toBe(state)
  })
```

và thay đoạn:

```ts
  it("never removes the only column left", () => {
    const one = { ...board(), columns: [DEFAULT_COLUMNS[0]], tasks: [task({ id: 1 })] }

    expect(removeColumn(one, 1, TODAY)).toBe(one)
  })

  it("re-evaluates done cards when the done column is removed", () => {
    const next = removeColumn(board(), 3, TODAY)

    // Cột 2 thành cột cuối → thẻ 3 xong; thẻ 4 dồn về cột 1 → chưa xong.
    expect(next.tasks.find((t) => t.id === 3)).toMatchObject({ done: true, doneAt: TODAY })
    expect(next.tasks.find((t) => t.id === 4)).toMatchObject({ columnId: 1, done: false, doneAt: null })
  })
```

bằng:

```ts
  it("never removes the done column, so its cards keep their finish dates", () => {
    const state = board()

    expect(removeColumn(state, 3, TODAY)).toBe(state)
  })

  it("keeps at least 2 columns: neither column of a 2-column board can be removed", () => {
    const two = { ...board(), columns: [DEFAULT_COLUMNS[0], DEFAULT_COLUMNS[2]], tasks: [task({ id: 1 })] }

    expect(removeColumn(two, 1, TODAY)).toBe(two)
    expect(removeColumn(two, 3, TODAY)).toBe(two)
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/work/board.test.ts`
Expected: FAIL đúng 3 test mới, cùng lỗi `AssertionError: expected { …(3) } to be { …(3) } // Object.is equality` (test 2 cột: `expected { columns: [ { id: 3, …(1) } ], …(2) } to be { …(3) }`). Các test khác xanh.

- [ ] **Step 3: Sửa `board.ts`**

Thay đoạn:

```ts
  { id: 3, title: "Hoàn thành" },
]
```

bằng:

```ts
  { id: 3, title: "Hoàn thành" },
]

// Bảng luôn có ít nhất 2 cột: cột đầu nhận việc mới và việc bỏ tick, cột cuối là cột "đã xong". Chỉ 1 cột thì cột đó
// vừa là đầu vừa là cuối — việc vừa thêm đã "xong", bỏ tick không đưa được việc ra khỏi cột.
const MIN_COLUMNS = 2
```

Thay đoạn:

```ts
function moveColumn(state: WorkState, columnId: number, delta: -1 | 1, today: string): WorkState {
  const from = state.columns.findIndex((c) => c.id === columnId)
  const to = from + delta
  if (from < 0 || to < 0 || to >= state.columns.length) return state
```

bằng:

```ts
// Cột cuối ("đã xong") luôn đứng cuối: không đưa nó lên, không đưa cột khác xuống thế chỗ nó. Đổi cột cuối là đổi
// trạng thái mọi việc của 2 cột — việc rời cột cuối mất ngày xong, việc vào thì nhận ngày hôm nay, không lấy lại được.
function moveColumn(state: WorkState, columnId: number, delta: -1 | 1, today: string): WorkState {
  const from = state.columns.findIndex((c) => c.id === columnId)
  const to = from + delta
  const last = state.columns.length - 1
  if (from < 0 || to < 0 || from === last || to >= last) return state
```

Thay đoạn:

```ts
// Thẻ của cột bị xoá dồn xuống cuối cột đầu tiên còn lại; không bao giờ xoá cột cuối cùng còn lại.
function removeColumn(state: WorkState, columnId: number, today: string): WorkState {
  if (state.columns.length <= 1 || !state.columns.some((c) => c.id === columnId)) return state
```

bằng:

```ts
// Thẻ của cột bị xoá dồn xuống cuối cột đầu tiên còn lại. Không xoá cột cuối ("đã xong" — việc trong đó sẽ mất ngày
// xong, cột trước nó thành "đã xong" thay) và không xoá khi bảng chỉ còn MIN_COLUMNS cột.
function removeColumn(state: WorkState, columnId: number, today: string): WorkState {
  const index = state.columns.findIndex((c) => c.id === columnId)
  if (index < 0 || index === state.columns.length - 1 || state.columns.length <= MIN_COLUMNS) return state
```

Thay dòng export:

```ts
export { DEFAULT_COLUMNS, addColumn, columnTasks, moveColumn, moveTask, removeColumn, renameColumn }
```

bằng:

```ts
export { DEFAULT_COLUMNS, MIN_COLUMNS, addColumn, columnTasks, moveColumn, moveTask, removeColumn, renameColumn }
```

(`moveColumn` vẫn gọi `rebuild` khi đổi 2 cột giữa — để mảng `tasks` giữ đúng thứ tự cột; cột cuối không đổi nên `rebuild` không còn đụng `done`/`doneAt`.)

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/work src/features/work`
Expected: PASS toàn bộ (gồm `use-work.test.ts` "adds a column before the done column, renames it and moves it" — chỉ đổi cột giữa — và "removeColumn moves its cards to the first remaining column" — xoá cột giữa của bảng 3 cột).

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (chạy `npx prettier --write` cho 2 file trước):

```bash
git add src/lib/work/board.ts src/lib/__tests__/work/board.test.ts
git commit -m "fix: keep the done column last so finish dates are never rewritten"
```

---

### Task 2: Hộp "Quản lý cột" khoá các nút làm đổi cột "đã xong"

**Files:**
- Modify: `src/features/work/components/column-manager.tsx`, `README.md` (hàng `/work`)
- Test: `src/features/work/__tests__/components/column-manager.test.tsx`

**Interfaces:**
- Consumes: `MIN_COLUMNS` từ Task 1.

Test cũ `"moves a column up or down, but not past either end"` bấm `'Đưa cột "Đang làm" xuống'` (đưa cột giữa xuống thế chỗ cột cuối) — nút này giờ phải bị khoá, nên test được viết lại.

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/work/__tests__/components/column-manager.test.tsx`, thay đoạn:

```tsx
function renderManager() {
  const props = {
```

bằng:

```tsx
function renderManager(columns = DEFAULT_COLUMNS) {
  const props = {
```

thay dòng:

```tsx
  render(<ColumnManager open columns={DEFAULT_COLUMNS} taskCounts={new Map([[2, 4]])} {...props} />)
```

bằng:

```tsx
  render(<ColumnManager open columns={columns} taskCounts={new Map([[2, 4]])} {...props} />)
```

và thay đoạn:

```tsx
  it("moves a column up or down, but not past either end", () => {
    const { onMove } = renderManager()

    expect(screen.getByRole("button", { name: 'Đưa cột "Bắt đầu" lên' })).toBeDisabled()
    expect(screen.getByRole("button", { name: 'Đưa cột "Hoàn thành" xuống' })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: 'Đưa cột "Đang làm" xuống' }))
    expect(onMove).toHaveBeenCalledWith(2, 1)
  })
```

bằng:

```tsx
  it("moves the columns before the done column, but never the done column nor a column into its place", () => {
    const { onMove } = renderManager()

    expect(screen.getByRole("button", { name: 'Đưa cột "Bắt đầu" lên' })).toBeDisabled()
    expect(screen.getByRole("button", { name: 'Đưa cột "Đang làm" xuống' })).toBeDisabled()
    expect(screen.getByRole("button", { name: 'Đưa cột "Hoàn thành" lên' })).toBeDisabled()
    expect(screen.getByRole("button", { name: 'Đưa cột "Hoàn thành" xuống' })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: 'Đưa cột "Bắt đầu" xuống' }))
    fireEvent.click(screen.getByRole("button", { name: 'Đưa cột "Đang làm" lên' }))
    expect(onMove.mock.calls).toEqual([
      [1, 1],
      [2, -1],
    ])
  })

  it("never deletes the done column, and says why", () => {
    renderManager()

    expect(screen.getByRole("button", { name: 'Xoá cột "Hoàn thành"' })).toBeDisabled()
    expect(screen.getByRole("button", { name: 'Xoá cột "Bắt đầu"' })).toBeEnabled()
    expect(screen.getByText(/Cột cuối là cột hoàn thành: luôn nằm cuối và không xoá được/)).toBeInTheDocument()
  })

  it("deletes no column of a board that has only 2", () => {
    renderManager([DEFAULT_COLUMNS[0], DEFAULT_COLUMNS[2]])

    expect(screen.getByRole("button", { name: 'Xoá cột "Bắt đầu"' })).toBeDisabled()
    expect(screen.getByRole("button", { name: 'Xoá cột "Hoàn thành"' })).toBeDisabled()
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/work/__tests__/components/column-manager.test.tsx`
Expected: FAIL đúng 3 test mới/viết lại (nút `'Đưa cột "Đang làm" xuống'`, `'Đưa cột "Hoàn thành" lên'`, `'Xoá cột "Hoàn thành"'` còn bật; không có câu "Cột cuối là cột hoàn thành: …"); 4 test còn lại xanh.

- [ ] **Step 3: Sửa `column-manager.tsx` và README**

Thay đoạn:

```tsx
import { Modal } from "@/components/ui/modal"
import type { WorkColumn } from "@/lib/work/types"
```

bằng:

```tsx
import { Modal } from "@/components/ui/modal"
import { MIN_COLUMNS } from "@/lib/work/board"
import type { WorkColumn } from "@/lib/work/types"
```

Thay dòng comment:

```tsx
// Hộp "Quản lý cột": đổi tên (lưu khi rời ô hoặc Enter), đổi thứ tự, xoá (hỏi lại), thêm cột trước cột cuối.
```

bằng:

```tsx
// Hộp "Quản lý cột": đổi tên (lưu khi rời ô hoặc Enter), đổi thứ tự, xoá (hỏi lại), thêm cột trước cột cuối. Cột cuối
// ("đã xong") luôn đứng cuối và không xoá được, bảng giữ ít nhất MIN_COLUMNS cột — nút nào làm khác đi thì bị khoá
// (board.ts cũng tự từ chối).
```

Thay dòng:

```tsx
          Mỗi cột là một ô trên trang. Cột cuối luôn là cột hoàn thành.
```

bằng:

```tsx
          Mỗi cột là một ô trên trang. Cột cuối là cột hoàn thành: luôn nằm cuối và không xoá được, để việc đã xong giữ
          đúng ngày xong. Bảng có ít nhất 2 cột.
```

Thay đoạn:

```tsx
                aria-label={`Đưa cột "${column.title}" lên`}
                disabled={index === 0}
```

bằng:

```tsx
                aria-label={`Đưa cột "${column.title}" lên`}
                disabled={index === 0 || index === columns.length - 1}
```

Thay đoạn:

```tsx
                aria-label={`Đưa cột "${column.title}" xuống`}
                disabled={index === columns.length - 1}
```

bằng:

```tsx
                aria-label={`Đưa cột "${column.title}" xuống`}
                disabled={index >= columns.length - 2}
```

Thay đoạn:

```tsx
                aria-label={`Xoá cột "${column.title}"`}
                disabled={columns.length <= 1}
```

bằng:

```tsx
                aria-label={`Xoá cột "${column.title}"`}
                disabled={index === columns.length - 1 || columns.length <= MIN_COLUMNS}
```

Câu "sẽ thành cột hoàn thành" trong hộp xác nhận xoá không còn xảy ra được (không xoá được cột cuối) — thay đoạn:

```tsx
              {removingCount ? ` ${removingCount} việc trong cột sẽ chuyển sang cột "${remaining[0]?.title}".` : ""}
              {removing.id === last?.id && remaining.length
                ? ` Cột "${remaining[remaining.length - 1].title}" sẽ thành cột hoàn thành — việc trong đó được tính là đã xong.`
                : ""}
```

bằng:

```tsx
              {removingCount ? ` ${removingCount} việc trong cột sẽ chuyển sang cột "${remaining[0]?.title}".` : ""}
```

(`last` vẫn dùng cho nhãn "Cột hoàn thành" và câu "Cột mới nằm trước cột …" — giữ nguyên.)

Trong `README.md`, hàng `/work`, thay đoạn:

```
Nút "Quản lý cột" cạnh tiêu đề: đổi tên/thứ tự, thêm, xoá cột.
```

bằng:

```
Nút "Quản lý cột" cạnh tiêu đề: đổi tên, thêm, xoá cột, đổi thứ tự các cột trước cột cuối — cột cuối luôn nằm cuối và không xoá được (đổi cột "đã xong" là mất ngày xong của việc), bảng có ít nhất 2 cột.
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/work src/lib/__tests__/work`
Expected: PASS toàn bộ (gồm "asks before deleting a column and says where its tasks go" — xoá cột giữa vẫn hỏi và báo việc chuyển sang "Bắt đầu").

- [ ] **Step 5: Commit**

```bash
git add src/features/work/components/column-manager.tsx src/features/work/__tests__/components/column-manager.test.tsx README.md
git commit -m "fix: lock column moves and deletes that would change the done column"
```

---

### Task 3: Bảng đã lưu chỉ còn 1 cột được thêm cột "Bắt đầu" phía trước

**Files:**
- Modify: `src/lib/work/work-storage.ts`, `README.md` (hàng `/work`)
- Test: `src/lib/__tests__/work/work-storage.test.ts`, `src/lib/__tests__/work/use-work.test.ts`, `src/features/work/__tests__/components/work-view.test.tsx`

**Interfaces:**
- Consumes: `MIN_COLUMNS` từ Task 1.
- Produces: `parseWorkState` luôn trả ≥ 2 cột.

Bản cũ cho xoá tới 1 cột; cột đó vừa là đầu vừa là cuối (work#3). Cột cũ giữ vai "đã xong" (đúng như app vẫn hiện: việc trong đó đang nằm ở ô "Đã xong"), nên việc trong đó giữ nguyên trạng thái và ngày xong; cột mới mang id kế tiếp (`nextId`) và tên `DEFAULT_COLUMNS[0].title` ("Bắt đầu"), đứng trước. Mỗi lần đọc sinh ra đúng cột đó (cùng id, cùng tên) cho tới lần ghi đầu tiên lưu nó xuống. Test work-view cũ `"still works with a single column: its tasks show in the done tile only"` vẫn xanh sau khi sửa nhưng mô tả sai hành vi mới — được viết lại thành test đỏ trước khi sửa.

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/work/work-storage.test.ts`, thêm vào cuối `describe("parseWorkState", ...)` (ngay sau test `"returns defaults for anything that is not an object"`):

```ts
  it("gives a board saved with a single column a new first column, keeping its tasks done with their dates", () => {
    const state = parseWorkState({
      columns: [{ id: 4, title: "Xong" }],
      tasks: [{ ...TASK, columnId: 4, done: true, doneAt: "2026-10-12" }],
      standups: [],
    })

    expect(state.columns).toEqual([
      { id: 5, title: "Bắt đầu" },
      { id: 4, title: "Xong" },
    ])
    expect(state.tasks).toEqual([{ ...TASK, columnId: 4, done: true, doneAt: "2026-10-12" }])
  })
```

Trong `src/lib/__tests__/work/use-work.test.ts`, thêm vào cuối `describe("useWork", ...)` (ngay sau test `"reports a failed write with a toast and returns false instead of throwing"`):

```ts
  it("gives a board saved with a single column a first column, so new tasks are not done and unticking works", async () => {
    setStoredWork({
      columns: [{ id: 1, title: "Việc" }],
      tasks: [stored({ id: 1, done: true, doneAt: "2026-10-10" })],
      standups: [],
    })
    const { result } = renderHook(() => useWork())
    await waitFor(() => expect(result.current.columns).toHaveLength(2))

    act(() => {
      result.current.addTask("Gửi báo cáo")
    })
    act(() => {
      result.current.toggleTask(1)
    })

    expect(result.current.columns).toEqual([
      { id: 2, title: "Bắt đầu" },
      { id: 1, title: "Việc" },
    ])
    expect(getStoredWork().tasks).toEqual([
      expect.objectContaining({ id: 2, title: "Gửi báo cáo", columnId: 2, done: false, doneAt: null }),
      expect.objectContaining({ id: 1, columnId: 2, done: false, doneAt: null }),
    ])
  })
```

Trong `src/features/work/__tests__/components/work-view.test.tsx`, thay đoạn:

```tsx
  it("still works with a single column: its tasks show in the done tile only", async () => {
    seed({
      columns: [{ id: 1, title: "Việc" }],
      tasks: [stored({ id: 1, title: "Một việc", done: true, doneAt: "2026-10-13" })],
    })
    render(<WorkView />)

    expect(await within(tile("Việc")).findByText("Một việc")).toBeInTheDocument()
    expect(screen.getAllByRole("region", { name: "Việc" })).toHaveLength(1)
  })
```

bằng:

```tsx
  it("gives a board saved with a single column a Bắt đầu tile in front, keeping its tasks in the done tile", async () => {
    seed({
      columns: [{ id: 1, title: "Việc" }],
      tasks: [stored({ id: 1, title: "Một việc", done: true, doneAt: "2026-10-13" })],
    })
    render(<WorkView />)

    expect(await within(tile("Việc")).findByText("Một việc")).toBeInTheDocument()
    expect(screen.getAllByRole("region", { name: "Việc" })).toHaveLength(1)
    expect(within(tile("Bắt đầu")).queryByText("Một việc")).not.toBeInTheDocument()
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/work/work-storage.test.ts src/lib/__tests__/work/use-work.test.ts src/features/work/__tests__/components/work-view.test.tsx`
Expected: FAIL đúng 3 test mới: `parseWorkState` trả 1 cột (`expected [ { id: 4, …(1) } ] to deeply equal [ { id: 5, …(1) }, { id: 4, …(1) } ]`); `useWork` hết giờ chờ ở `waitFor` (`expected [ { id: 1, title: 'Việc' } ] to have a length of 2 but got 1`); `WorkView` không tìm thấy region "Bắt đầu" (`Unable to find an accessible element with the role "region" and name "Bắt đầu"`).

- [ ] **Step 3: Sửa `work-storage.ts` và README**

Thay đoạn import:

```ts
import { notifyDataChanged } from "@/lib/data-change-bus"
import { safeArray } from "@/lib/safe-array"
import { DEFAULT_COLUMNS } from "@/lib/work/board"
```

bằng:

```ts
import { notifyDataChanged } from "@/lib/data-change-bus"
import { nextId } from "@/lib/next-id"
import { safeArray } from "@/lib/safe-array"
import { DEFAULT_COLUMNS, MIN_COLUMNS } from "@/lib/work/board"
```

Ngay TRƯỚC dòng comment:

```ts
// Việc và standup là lịch sử tích luỹ — 1 bản ghi hỏng chỉ bị bỏ riêng nó (safeArray). Standup định
```

thêm:

```ts
// Bảng luôn có ít nhất MIN_COLUMNS cột (xem board.ts). Không có cột nào (bản lưu thời chưa có bảng) thì dùng bảng mặc
// định. Bản lưu thời còn cho xoá tới 1 cột: cột đó vừa là đầu vừa là cột "đã xong" — thêm cột "Bắt đầu" trước nó để việc
// mới không thành "đã xong" ngay và bỏ tick có chỗ về; việc trong cột cũ giữ nguyên trạng thái và ngày xong.
function boardColumns(stored: WorkColumn[]): WorkColumn[] {
  if (!stored.length) return DEFAULT_COLUMNS
  if (stored.length >= MIN_COLUMNS) return stored
  return [{ id: nextId(stored), title: DEFAULT_COLUMNS[0].title }, ...stored]
}

```

Trong `parseWorkState`, thay đoạn:

```ts
  const stored = safeArray(workColumnSchema, parsed.columns)
  const columns = stored.length ? stored : DEFAULT_COLUMNS
```

bằng:

```ts
  const columns = boardColumns(safeArray(workColumnSchema, parsed.columns))
```

Trong `README.md`, hàng `/work`, thay đoạn (đã sửa ở Task 2):

```
bảng có ít nhất 2 cột.
```

bằng:

```
bảng có ít nhất 2 cột (bảng cũ chỉ còn 1 cột được thêm cột "Bắt đầu" phía trước).
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/work src/features/work src/lib/__tests__/data-transfer.test.ts`
Expected: PASS toàn bộ (`data-transfer.test.ts` "restores the board's columns, tasks and standups from the file" dùng bảng 2 cột — không đổi).

- [ ] **Step 5: Commit**

```bash
git add src/lib/work/work-storage.ts src/lib/__tests__/work/work-storage.test.ts src/lib/__tests__/work/use-work.test.ts src/features/work/__tests__/components/work-view.test.tsx README.md
git commit -m "fix: give a board saved with one column a first column"
```

---

### Task 4: Lưu hộp "Sửa việc" không kéo việc về cột cũ khi nơi khác vừa chuyển nó

**Files:**
- Modify: `src/features/work/components/task-form.tsx`
- Test: `src/features/work/__tests__/components/task-form.test.tsx`, `src/features/work/__tests__/components/work-view.test.tsx`

Nút trạng thái sáng theo `pickedColumnId ?? initial.columnId` — tức là luôn đúng cái sẽ được lưu: chưa bấm chọn thì theo cột hiện tại của việc (đổi theo khi tab khác chuyển việc), đã bấm thì giữ cột vừa bấm. Chỉ gửi `columnId` khi người dùng đã bấm chọn 1 cột khác cột hiện tại. 2 test cũ về nút trạng thái giữ nguyên và vẫn xanh.

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/work/__tests__/components/task-form.test.tsx`, thêm vào cuối `describe("TaskForm", ...)` (ngay sau test `"leaves the column out when the status was not changed, so saving does not undo a move made elsewhere"`):

```tsx
  it("follows a move made elsewhere while open, and saves without pulling the task back", () => {
    const onSubmit = vi.fn()
    const props = { today: TODAY, columns: DEFAULT_COLUMNS, onSubmit, onCancel: vi.fn(), onDelete: vi.fn() }
    const { rerender } = render(<TaskForm {...props} initial={{ ...PLAIN, columnId: 1 }} />)

    // Tab khác vừa tick xong việc này — trang đọc lại, hộp sửa nhận việc đã ở cột "Hoàn thành".
    rerender(<TaskForm {...props} initial={{ ...PLAIN, columnId: 3 }} />)

    expect(screen.getByRole("button", { name: "Hoàn thành" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("button", { name: "Bắt đầu" })).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))
    expect(onSubmit).toHaveBeenCalledWith({ title: "Gửi báo cáo", dueDate: null, priority: "normal" })
  })

  it("still moves the task to the status picked here, even after a move made elsewhere", () => {
    const onSubmit = vi.fn()
    const props = { today: TODAY, columns: DEFAULT_COLUMNS, onSubmit, onCancel: vi.fn(), onDelete: vi.fn() }
    const { rerender } = render(<TaskForm {...props} initial={{ ...PLAIN, columnId: 1 }} />)

    fireEvent.click(screen.getByRole("button", { name: "Đang làm" }))
    rerender(<TaskForm {...props} initial={{ ...PLAIN, columnId: 3 }} />)

    expect(screen.getByRole("button", { name: "Đang làm" })).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))
    expect(onSubmit).toHaveBeenCalledWith({ title: "Gửi báo cáo", dueDate: null, priority: "normal", columnId: 2 })
  })
```

Trong `src/features/work/__tests__/components/work-view.test.tsx`, thay 2 dòng import:

```tsx
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
```

```tsx
import { DEFAULT_WORK_STATE, getStoredWork, setStoredWork } from "@/lib/work/work-storage"
```

lần lượt bằng:

```tsx
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
```

```tsx
import { DEFAULT_WORK_STATE, WORK_STORAGE_KEY, getStoredWork, setStoredWork } from "@/lib/work/work-storage"
```

rồi thêm ngay sau test `"changes a task's status from the editor"`:

```tsx
  it("keeps a task ticked in another tab done when its editor here is saved", async () => {
    seed({ tasks: [stored({ id: 1, title: "Viết test" })] })
    render(<WorkView />)
    fireEvent.click(await within(tile("Bắt đầu")).findByRole("button", { name: "Viết test" }))
    const dialog = screen.getByRole("dialog", { name: "Sửa việc" })

    // Tab khác vừa tick xong việc này (hôm qua) — trình duyệt báo sang tab này, hộp sửa vẫn mở.
    act(() => {
      const ticked = stored({ id: 1, title: "Viết test", columnId: 3, done: true, doneAt: "2026-10-12" })
      window.localStorage.setItem(WORK_STORAGE_KEY, JSON.stringify({ ...DEFAULT_WORK_STATE, tasks: [ticked] }))
      window.dispatchEvent(new StorageEvent("storage", { key: WORK_STORAGE_KEY }))
    })
    fireEvent.change(within(dialog).getByLabelText("Tên việc"), { target: { value: "Viết test cho form" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }))

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Sửa việc" })).not.toBeInTheDocument())
    expect(getStoredWork().tasks[0]).toMatchObject({
      title: "Viết test cho form",
      columnId: 3,
      done: true,
      doneAt: "2026-10-12",
    })
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/work/__tests__/components/task-form.test.tsx src/features/work/__tests__/components/work-view.test.tsx`
Expected: FAIL đúng 2 test: `"follows a move made elsewhere while open, …"` (nút "Hoàn thành" `aria-pressed="false"`) và `"keeps a task ticked in another tab done when its editor here is saved"` (việc bị kéo về `columnId: 1`, `done: false`, `doneAt: null`). `"still moves the task to the status picked here, …"` đã xanh từ trước — đó là test giữ hành vi.

- [ ] **Step 3: Sửa `task-form.tsx`**

Thay dòng:

```tsx
  const [columnId, setColumnId] = useState(initial.columnId ?? columns?.[0]?.id)
```

bằng:

```tsx
  // Cột người dùng bấm chọn ở dòng "Trạng thái"; null = chưa chọn, nút sáng theo cột HIỆN TẠI của việc (`initial` đổi
  // theo khi tab khác chuyển việc trong lúc hộp đang mở) — nút đang sáng luôn đúng là cột sẽ được lưu.
  const [pickedColumnId, setPickedColumnId] = useState<number | null>(null)
  const columnId = pickedColumnId ?? initial.columnId ?? columns?.[0]?.id
```

Thay đoạn:

```tsx
    // Chỉ gửi cột khi người dùng đổi trạng thái — không thì lưu hộp sửa sẽ kéo việc về cột cũ nếu tab khác
    // vừa chuyển nó đi (vd. vừa tick xong).
    onSubmit(
      columnId !== undefined && columnId !== initial.columnId
        ? { title, dueDate, priority, columnId }
        : { title, dueDate, priority }
    )
```

bằng:

```tsx
    // Chỉ gửi cột khi người dùng tự chọn 1 trạng thái khác cột hiện tại — không thì lưu hộp sửa sẽ kéo việc về cột cũ
    // nếu tab khác vừa chuyển nó đi (vd. vừa tick xong).
    onSubmit(
      pickedColumnId !== null && pickedColumnId !== initial.columnId
        ? { title, dueDate, priority, columnId: pickedColumnId }
        : { title, dueDate, priority }
    )
```

Thay dòng:

```tsx
                onClick={() => setColumnId(c.id)}
```

bằng:

```tsx
                onClick={() => setPickedColumnId(c.id)}
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/work src/lib/__tests__/work`
Expected: PASS toàn bộ (gồm "moves the task to another column with the status buttons", "leaves the column out when the status was not changed, …", "changes a task's status from the editor").

- [ ] **Step 5: Commit**

```bash
git add src/features/work/components/task-form.tsx src/features/work/__tests__/components/task-form.test.tsx src/features/work/__tests__/components/work-view.test.tsx
git commit -m "fix: keep a move made elsewhere when saving the task editor"
```

---

### Task 5: Dời `isDayKey` sang `src/lib/date.ts`

**Files:**
- Modify: `src/lib/date.ts`, `src/lib/life-plan/life-plan-storage.ts`, `src/lib/life-plan/use-life-plan.ts`, `README.md` (hàng `date.ts`)
- Test: `src/lib/__tests__/date.test.ts`

**Interfaces:**
- Produces: `isDayKey(value: string): boolean` export từ `@/lib/date`; `@/lib/life-plan/life-plan-storage` thôi export `isDayKey`. Task 6 dùng.

Chỉ dời chỗ, không đổi hành vi: `work-storage.ts` (Task 6) cần đúng validator mà trang Plan đang dùng, và 1 domain không nên import từ storage của domain khác.

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/date.test.ts`, thay đoạn import:

```ts
  formatShortDayKey,
  isMonthKey,
```

bằng:

```ts
  formatShortDayKey,
  isDayKey,
  isMonthKey,
```

và ngay TRƯỚC dòng:

```ts
describe("shiftMonth", () => {
```

thêm:

```ts
describe("isDayKey", () => {
  it("accepts only a yyyy-mm-dd key of a day that exists", () => {
    expect(isDayKey("2026-10-13")).toBe(true)
    expect(isDayKey("2028-02-29")).toBe(true)
    expect(isDayKey("2026-02-30")).toBe(false)
    expect(isDayKey("2026-1-5")).toBe(false)
    expect(isDayKey("13/10/2026")).toBe(false)
    expect(isDayKey(" 2026-10-13")).toBe(false)
    expect(isDayKey("")).toBe(false)
  })
})

```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/date.test.ts`
Expected: FAIL đúng test `isDayKey` với `TypeError: (0 , isDayKey) is not a function` (date.ts chưa export); 33 test còn lại xanh.

- [ ] **Step 3: Dời hàm**

Trong `src/lib/date.ts`, thay đoạn (cuối `parseDayInput`):

```ts
  return dayKey(date)
}

function daysBetween(from: string, to: string): number {
```

bằng:

```ts
  return dayKey(date)
}

// dayKey hợp lệ: đúng dạng "yyyy-mm-dd" của 1 ngày có thật (parseDayInput đọc ra lại y nguyên chuỗi đó). Dữ liệu được
// xếp và so ngày bằng so chuỗi dayKey — ngày sai dạng sẽ nằm lạc chỗ, và tách ra số thì thành NaN.
function isDayKey(value: string): boolean {
  return parseDayInput(value) === value
}

function daysBetween(from: string, to: string): number {
```

và trong khối export, thay:

```ts
  formatShortDate,
  isMonthKey,
```

bằng:

```ts
  formatShortDate,
  isDayKey,
  isMonthKey,
```

Trong `src/lib/life-plan/life-plan-storage.ts`, thay dòng:

```ts
import { parseDayInput } from "@/lib/date"
```

bằng:

```ts
import { isDayKey } from "@/lib/date"
```

xoá đoạn:

```ts
// dayKey hợp lệ: đúng dạng "yyyy-mm-dd" của 1 ngày có thật (parseDayInput đọc ra lại y nguyên chuỗi đó).
// Dòng thời gian xếp và đặt vạch "Hôm nay" bằng so chuỗi dayKey — ngày sai dạng sẽ nằm lạc chỗ.
function isDayKey(value: string): boolean {
  return parseDayInput(value) === value
}

```

và trong khối export cuối file, thay:

```ts
  getStoredLifePlan,
  isDayKey,
  isTargetMonth,
```

bằng:

```ts
  getStoredLifePlan,
  isTargetMonth,
```

Trong `src/lib/life-plan/use-life-plan.ts`, thay dòng:

```ts
import { dayKey } from "@/lib/date"
```

bằng:

```ts
import { dayKey, isDayKey } from "@/lib/date"
```

và trong khối import từ `@/lib/life-plan/life-plan-storage`, thay:

```ts
  getStoredLifePlan,
  isDayKey,
  isTargetMonth,
```

bằng:

```ts
  getStoredLifePlan,
  isTargetMonth,
```

Trong `README.md`, hàng `date.ts`, thay đoạn:

```
`isMonthKey` (key tháng đúng dạng YYYY-MM, tháng 01–12) · `monthsFrom`
```

bằng:

```
`isMonthKey` (key tháng đúng dạng YYYY-MM, tháng 01–12) · `isDayKey` (dayKey đúng dạng yyyy-mm-dd của 1 ngày có thật) · `monthsFrom`
```

Kiểm không còn ai import `isDayKey` từ life-plan: `git grep -n "isDayKey"` chỉ còn `src/lib/date.ts`, `src/lib/life-plan/life-plan-storage.ts` (2 chỗ dùng trong schema), `src/lib/life-plan/use-life-plan.ts`, test `date.test.ts`.

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/date.test.ts src/lib/__tests__/life-plan src/features/life-plan src/lib/__tests__/data-transfer.test.ts`
Expected: PASS toàn bộ (hành vi life-plan không đổi: "refuses a note with a blank title, a day that does not exist or 11 photos, writing nothing" vẫn báo "Ngày ghi chép không hợp lệ.").

- [ ] **Step 5: Commit**

```bash
git add src/lib/date.ts src/lib/life-plan/life-plan-storage.ts src/lib/life-plan/use-life-plan.ts src/lib/__tests__/date.test.ts README.md
git commit -m "refactor: share isDayKey from the date helpers"
```

---

### Task 6: Ngày hỏng trong `work-data` đọc ra như không có

**Files:**
- Modify: `src/lib/work/work-storage.ts`
- Test: `src/lib/__tests__/work/work-storage.test.ts`

**Interfaces:**
- Consumes: `isDayKey` từ `@/lib/date` (Task 5).

Theo Quyết định 2 (A). `.catch(null)` của zod 4 (đã thử trên zod 4.4.3 của repo) trả `null` cho chuỗi không phải ngày có thật, cho giá trị sai kiểu và cho key thiếu hẳn. Việc thiếu field bắt buộc khác (`priority`, `done`, `createdAt` …) vẫn bị bỏ như trước — 2 test "drops only the … malformed task" của `work-storage.test.ts` và `data-transfer.test.ts` giữ nguyên. `createdAt` không hiện ở đâu và không tham gia phép tính nào nên để nguyên.

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/work/work-storage.test.ts`, thêm vào cuối `describe("parseWorkState", ...)`:

```ts
  it("reads a due date or finish date that is not a real day as missing, keeping the task", () => {
    const state = parseWorkState({
      columns: DEFAULT_COLUMNS,
      tasks: [
        { ...TASK, id: 1, dueDate: "2026-13-45" },
        { ...TASK, id: 2, dueDate: "13/10/2026" },
        { ...TASK, id: 3, columnId: 3, done: true, doneAt: "hôm qua" },
        { ...TASK, id: 4, dueDate: 20261013 },
      ],
      standups: [],
    })

    expect(state.tasks).toEqual([
      { ...TASK, id: 1, dueDate: null },
      { ...TASK, id: 2, dueDate: null },
      { ...TASK, id: 3, columnId: 3, done: true, doneAt: null },
      { ...TASK, id: 4, dueDate: null },
    ])
  })

  it("drops a standup whose day is not a real day, keeping the others", () => {
    const state = parseWorkState({ tasks: [], standups: [{ ...STANDUP, day: "2026-02-30" }, STANDUP] })

    expect(state.standups).toEqual([STANDUP])
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/work/work-storage.test.ts`
Expected: FAIL đúng 2 test mới: `expected [ { id: 1, …(7) }, …(2) ] to deeply equal [ { id: 1, …(7) }, …(3) ]` (việc 1–3 còn nguyên chuỗi hỏng, việc 4 bị bỏ hẳn) và `expected [ { day: '2026-02-30', …(3) }, …(1) ] to deeply equal [ { day: '2026-10-13', …(3) } ]` (standup ngày hỏng còn trong danh sách).

- [ ] **Step 3: Kiểm ngày trong `workTaskSchema` và `standupEntrySchema`**

Thay đoạn import (đã có từ Task 3):

```ts
import { notifyDataChanged } from "@/lib/data-change-bus"
import { nextId } from "@/lib/next-id"
```

bằng:

```ts
import { notifyDataChanged } from "@/lib/data-change-bus"
import { isDayKey } from "@/lib/date"
import { nextId } from "@/lib/next-id"
```

Thay đoạn:

```ts
// columnId tuỳ chọn khi đọc: bản lưu thời chưa có bảng Kanban không có field này (xem parseWorkState).
const workTaskSchema = z.object({
  id: z.number(),
  title: z.string(),
  dueDate: z.string().nullable(),
  priority: z.enum(["high", "normal", "low"]),
  columnId: z.number().optional(),
  done: z.boolean(),
  doneAt: z.string().nullable(),
  createdAt: z.string(),
})

const standupEntrySchema: z.ZodType<StandupEntry> = z.object({
  day: z.string(),
```

bằng:

```ts
// columnId tuỳ chọn khi đọc: bản lưu thời chưa có bảng Kanban không có field này (xem parseWorkState). Hạn hay ngày
// xong không phải 1 ngày có thật (file sửa tay, bản sao hỏng) đọc ra như không có — không bao giờ kéo mất cả việc, cũng
// không lọt ra màn hình thành "NaN/NaN" hay xếp lệch (so chuỗi dayKey là so ngày).
const workTaskSchema = z.object({
  id: z.number(),
  title: z.string(),
  dueDate: z.string().refine(isDayKey).nullable().catch(null),
  priority: z.enum(["high", "normal", "low"]),
  columnId: z.number().optional(),
  done: z.boolean(),
  doneAt: z.string().refine(isDayKey).nullable().catch(null),
  createdAt: z.string(),
})

// Ngày là định danh của 1 standup (mỗi ngày 1 bản): ngày hỏng thì không biết bản đó của hôm nào — bỏ riêng bản đó.
const standupEntrySchema: z.ZodType<StandupEntry> = z.object({
  day: z.string().refine(isDayKey),
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/work src/features/work src/lib/__tests__/data-transfer.test.ts src/features/settings src/features/overview`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

```bash
git add src/lib/work/work-storage.ts src/lib/__tests__/work/work-storage.test.ts
git commit -m "fix: read malformed work dates as missing"
```

---

### Task 7: Checkpoint — kiểm tra toàn bộ nhánh

**Files:** không sửa file nào (chỉ sửa nếu 1 bước dưới đây báo lỗi — khi đó quay về đúng task gây lỗi, sửa, chạy lại test của task đó, commit `fix: ...` riêng).

- [ ] **Step 1: Kiểm kiểu**

Run: `npx tsc --noEmit`
Expected: không in lỗi nào (exit 0). Đặc biệt không còn chỗ nào import `isDayKey` từ `@/lib/life-plan/life-plan-storage`.

- [ ] **Step 2: Lint và định dạng**

Run: `npm run lint` rồi `npm run format:check`
Expected: 0 error, 0 warning mới; "All matched files use Prettier code style!".

- [ ] **Step 3: Toàn bộ test**

Run: `npm run test`
Expected: PASS toàn bộ suite — gồm các test mới/viết lại của plan: 3 `board`, 3 `column-manager`, 3 `work-storage`, 1 `use-work`, 2 `task-form`, 2 `work-view`, 1 `date`.

- [ ] **Step 4: Tự review diff**

Run: `git diff developer --stat` rồi `git diff developer -- src/ README.md`
Kiểm: không chỗ nào ghi `work-data` ngoài `setStoredWork`; `rebuild`/`moveTask`/`addColumn` không đổi; `use-work.ts` không đổi; không đụng `src/features/settings/local-only.ts` hay file nào của trang Plan ngoài 2 dòng import `isDayKey`.

### Kiểm tra tay

Chạy `npm run dev`, đăng nhập như thường. Trước khi bắt đầu, vào **Cài đặt → Xuất file JSON** để có bản sao lưu dữ liệu thật — mục 4 và 5 sửa dữ liệu trang Làm việc, mục 6 nạp lại file gốc để trả mọi thứ về như cũ. "Tab A"/"Tab B" = 2 tab cùng trình duyệt, cùng địa chỉ app.

1. **Nút của hộp "Quản lý cột"**
   - Mở `/work`, bấm nút "Quản lý cột" cạnh tiêu đề. Đầu hộp hiện "Mỗi cột là một ô trên trang. Cột cuối là cột hoàn thành: luôn nằm cuối và không xoá được, để việc đã xong giữ đúng ngày xong. Bảng có ít nhất 2 cột."
   - Hàng "Hoàn thành" (nhãn "Cột hoàn thành"): nút lên, xuống, xoá đều mờ, bấm không có gì. Hàng ngay trước nó: nút xuống mờ. Hàng đầu: nút lên mờ.
   - Lỗi cũ để so: trước bản sửa, bấm "lên" ở hàng "Hoàn thành" rồi "xuống" lại là mọi việc trong ô "Đã xong" đổi chip thành "xong hôm nay".
2. **Đổi thứ tự cột giữa không đụng ngày xong**
   - Trong ô "Hoàn thành" bấm "Xem tất cả", ghi lại chip ngày của 1–2 việc xong từ trước hôm nay (vd. "xong 20/12"). Chưa có việc nào như thế thì làm mục 5 trước (nó tạo 1 bảng thử) rồi quay lại.
   - "Quản lý cột" → thêm cột "Chờ duyệt": nó nằm ngay trước cột cuối. Bấm "lên"/"xuống" cho "Chờ duyệt" và "Đang làm" vài lần: chỉ các cột trước cột cuối đổi chỗ. Mở lại "Xem tất cả" ở ô "Hoàn thành": chip ngày của các việc đã ghi không đổi.
3. **Xoá cột**
   - Xoá "Chờ duyệt": hộp hỏi lại chỉ nói việc trong cột chuyển sang cột đầu (không còn câu "… sẽ thành cột hoàn thành"). Xác nhận.
   - Xoá thêm cột cho tới khi còn 2 cột: lúc đó nút xoá của cả 2 hàng đều mờ. Ô "Đã xong" vẫn giữ nguyên các việc và ngày xong.
4. **Hộp "Sửa việc" và tab khác**
   - Mở `/work` ở Tab A và Tab B. Tab A: bấm tên 1 việc đang ở cột đầu để mở hộp "Sửa việc" (để nguyên hộp mở).
   - Tab B: tick xong đúng việc đó. Quay lại Tab A (không tải lại): ở dòng "Trạng thái", nút của cột cuối đang sáng.
   - Tab A: sửa tên việc (vd. thêm " — sửa"), bấm Lưu. Việc nằm trong ô "Đã xong" với tên mới, chip "xong hôm nay"; Tab B sau khi tự đọc lại cũng vậy. Lỗi cũ để so: trước bản sửa việc nhảy về cột đầu, mất trạng thái xong.
   - Tab A: mở lại hộp sửa việc đó, bấm nút cột đầu ở "Trạng thái", Lưu: việc về cột đầu (chọn tay vẫn chuyển được).
5. **Bảng đã lưu 1 cột và ngày hỏng (dữ liệu cũ / file sửa tay)**
   - Ở `/work`, mở DevTools → Console, dán rồi Enter:
     ```js
     localStorage.setItem("work-data", JSON.stringify({ columns: [{ id: 1, title: "Việc" }], tasks: [{ id: 1, title: "Việc cũ", dueDate: "2026-13-45", priority: "normal", columnId: 1, done: true, doneAt: "hôm qua", createdAt: "2026-10-01" }, { id: 2, title: "Việc xong tuần trước", dueDate: null, priority: "normal", columnId: 1, done: true, doneAt: "2026-12-20", createdAt: "2026-12-01" }], standups: [{ day: "2026-02-30", yesterday: "", today: "- A", blockers: "" }] }))
     ```
     rồi tải lại trang.
   - Có ô "Bắt đầu" (rộng hết hàng) và ô "Việc" (ô đã xong) chứa "Việc cũ" và "Việc xong tuần trước" ("xong 20/12"). Không chỗ nào hiện "NaN"; "Việc cũ" không nằm trong ô "Sắp tới".
   - Thêm nhanh 1 việc ở ô đầu trang: nó vào "Bắt đầu", chưa xong. Bỏ tick "Việc xong tuần trước": nó về cuối ô "Bắt đầu".
   - Bấm tên "Việc cũ": ô "Hạn" trống (không còn "undefined/undefined/…"), Lưu được.
   - "Quản lý cột": 2 hàng "Bắt đầu" và "Việc", cả 2 nút xoá đều mờ.
6. **Trả dữ liệu thật về như cũ**
   - **Cài đặt → Nhập từ file** → chọn file sao lưu GỐC xuất lúc đầu → "Thay dữ liệu". Mở `/work`: bảng, việc và standup như trước khi kiểm.

Xong cả 6 mục → báo lại để chủ repo duyệt, merge `fix/work-done-dates` vào `developer` rồi mới tách nhánh cho Plan 2 (`fix/life-plan-shared-photos`).
