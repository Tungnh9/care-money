# Ảnh của ghi chép không còn bị xoá nhầm hay rơi mất (trang Plan) Implementation Plan

> **Cho agent thực thi:** làm lần lượt từng task theo thứ tự, mỗi step là 1 checkbox (`- [ ]`); có skill superpowers:subagent-driven-development hay superpowers:executing-plans thì dùng.

**Nhánh:** `fix/life-plan-shared-photos` (tách từ `developer` sau khi Plan 1 `fix/work-done-dates` đã được duyệt và merge — plan thứ 2 của chuỗi 2026-12-26: `fix/work-done-dates` → `fix/life-plan-shared-photos` → `fix/storage-write-guards` → `fix/study-game-grading` → `fix/sync-races` → `fix/finance-budget-integrity`).

**Goal:** Không thao tác nào trên trang Plan còn xoá trên Cloudinary 1 ảnh mà ghi chép khác vẫn đang dùng, hay âm thầm gỡ ảnh khỏi ghi chép: xoá ghi chép và bỏ ảnh khi sửa chỉ xoá ảnh không ghi chép nào còn dùng; "Ảnh đã dùng" đếm mỗi ảnh 1 lần; lưu form sửa không làm mất ảnh nơi khác vừa thêm vào chính ghi chép đó; Esc/Huỷ lúc ảnh vừa chọn còn đang thu nhỏ thì hỏi lại trước khi bỏ.

**Architecture:** Hàm thuần mới `unusedImageIds(ids, notes)` trong `src/lib/life-plan/life-plan-calculations.ts` lọc ra ảnh không ghi chép nào trỏ tới. `removeUnusedPhotos(ids, secret)` trong `src/features/life-plan/note-photos.ts` đọc tươi `getStoredLifePlan()` — gọi SAU khi ghi chép đã xoá/đã lưu — rồi chỉ xoá (Cloudinary + cache IndexedDB) những ảnh đó; 2 đường xoá ảnh cũ (xoá ghi chép ở `life-plan-view.tsx`, bỏ ảnh khi sửa ở `note-form-modal.tsx`) cùng dùng nó. `imageBytesUsed` đếm theo mã ảnh. `updateNote(id, input, baseImageIds?)` của `useLifePlan` gộp ảnh 3 chiều (ảnh lúc mở form / ảnh form gửi / ảnh trong bản đọc tươi) bằng hàm `mergeImages` cấp module; trang truyền `baseImageIds` từ ghi chép lúc mở form. `NoteFormModal` tính "đang thu nhỏ ảnh" là có thay đổi chưa lưu.

**Tech Stack:** Next.js 16.3 App Router, React 19.2, TypeScript, Vitest + React Testing Library (jsdom) — không thêm dependency nào.

**Spec:** Không có spec riêng — nguồn là các phát hiện của lần đọc toàn bộ source ngày 2026-12-26, liệt kê ở `## Phạm vi`.

## Global Constraints

- Nhánh `fix/life-plan-shared-photos` tách từ `developer` (đã có Plan 1); 1 commit/task, message theo CLAUDE.md (`fix:` / `test:` / `refactor:` ...) cộng dòng attribution mà phiên thực thi yêu cầu. Trước mỗi commit tự review `git diff` của task (CLAUDE.md mục 6). Không commit thẳng lên `developer`/`main`, không `git push` khi chủ repo chưa yêu cầu.
- Không thêm dependency. Plan không dùng API Next.js nào; nếu buộc phải đụng tới, đọc `node_modules/next/dist/docs/` trước (Next 16 có breaking changes).
- Quy ước hook (CLAUDE.md mục 3) giữ nguyên: mọi lần ghi `life-plan-data` dựng từ `getStoredLifePlan()` đọc tươi và đi qua `setStoredLifePlan()`; `useStorageSync(LIFE_PLAN_STORAGE_KEY, reload)` không đổi. Plan này không thêm chỗ ghi storage nào mới — `removeUnusedPhotos` chỉ đọc.
- Tên file/biến/test tiếng Anh; chữ hiển thị cho người dùng tiếng Việt, đúng nguyên văn trong plan.
- Mọi chỗ sửa được neo bằng đoạn code hiện có trích nguyên văn ("Thay đoạn … bằng …"), không theo số dòng. Đọc lại file ngay trước mỗi task; đoạn trích không khớp → dừng, đối chiếu lại thay vì đoán. Các đoạn trích là code SAU khi Plan 1 đã merge (Plan 1 chỉ đổi 2 dòng import của `use-life-plan.ts`, plan này không trích 2 dòng đó).
- Test đặt trong `__tests__/` mirror cấu trúc, theo đúng pattern file bên cạnh (`vi.mock("sonner", ...)`, mock `image-cache`/`image-api`/`compress-image`, `vi.useFakeTimers({ shouldAdvanceTime: true })` + `vi.setSystemTime(new Date(2026, 9, 29, 9, 0))`, `renderHook` + `waitFor`). Mô phỏng "tab khác vừa ghi, trang chưa kịp đọc lại" = `window.localStorage.setItem(LIFE_PLAN_STORAGE_KEY, ...)` không bắn sự kiện — như các test "deleted elsewhere" đang có.
- Chạy từng file test bằng `npx vitest run <path>`; full suite, `npm run lint`, `npm run format:check`, `npx tsc --noEmit` chỉ ở task Checkpoint. Hook pre-commit chạy `npm run lint` + `npm run format:check`: trước mỗi commit chạy `npx prettier --write <các file vừa sửa trong src/>`.
- Mọi task commit ngay khi test của task xanh và đã tự review `git diff` — **không dừng giữa plan** chờ chủ repo. Thứ người dùng thấy được kiểm ở "Kiểm tra tay" cuối plan; nếu chủ repo thấy sai thì sửa tiếp trên chính nhánh này. Nhánh chỉ merge vào `developer` sau khi chủ repo chạy xong toàn bộ "Kiểm tra tay" và duyệt.

## Quyết định cần duyệt

### 1. Ảnh nhiều ghi chép cùng dùng (lp#1)

2 ghi chép có thể trỏ cùng 1 ảnh: "Nạp và giữ" (Cài đặt → Nhập từ file / tải xuống từ đám mây) giữ bản trên máy của 1 ghi chép với id mới khi id + ngày + tiêu đề khác bản sắp nạp (`sameNote` trong `src/features/settings/local-only.ts`) — chỉ cần sửa tiêu đề trên 1 máy là có 2 ghi chép mang chung mảng `images`; file sao lưu sửa tay cũng vậy. Hiện xoá 1 trong 2 ghi chép (hay bỏ ảnh khỏi 1 trong 2 khi sửa) là ảnh bị xoá trên Cloudinary và trong cache → ghi chép còn lại hỏng ảnh vĩnh viễn.

- **A. Kiểm lúc xoá:** chỉ xoá những ảnh mà không ghi chép nào trên máy này còn dùng (đọc tươi storage sau khi ghi chép đã xoá/lưu). Hộp "Xoá ghi chép?" chỉ đếm số ảnh sẽ thật sự rời Cloudinary. Không đổi kiểu dữ liệu, không đụng `local-only.ts`, áp dụng cho mọi nguồn trùng (cặp đã có sẵn, file sửa tay, lần nhập sau). Giới hạn: chỉ biết các ghi chép **trên máy này** — 1 máy khác chưa đồng bộ mà có ghi chép dùng ảnh đó thì vẫn mất ảnh (server ảnh không biết ảnh thuộc ghi chép nào; giới hạn có sẵn của thiết kế, plan không đổi).
- **B. Chặn từ nguồn:** "Nạp và giữ" bỏ ảnh khỏi bản trên máy được giữ lại (hay không giữ ghi chép trùng). Không cứu được các cặp đã có, không chặn file sửa tay; bản trên máy mất ảnh của nó ngay lúc nạp.
- **C. Đếm tham chiếu** lưu kèm mỗi ảnh — đổi kiểu `life-plan-data`, phải migrate và đồng bộ đúng giữa các máy; quá nặng cho lỗi này.
- **Khuyên dùng: A** — sửa đúng chỗ xoá nên mọi nguồn trùng đều an toàn, thay đổi nhỏ (1 hàm thuần + 1 hàm bọc), không đụng dữ liệu đã lưu. Plan làm A (Task 1–2).
  - Nếu chọn **B**: bỏ Task 1–2, cần plan riêng sửa `src/features/settings/local-only.ts` (`keepLocalOnly`) + test của nó; Task 3–5 giữ nguyên.
  - Nếu chọn **C**: plan này không đủ — cần plan riêng cho mô hình dữ liệu mới; vẫn giữ được Task 3–5.

### 2. Sửa ghi chép trong lúc nơi khác đổi ảnh của chính nó (lp#2)

Form sửa chụp danh sách ảnh lúc mở; `updateNote` ghi nguyên danh sách form gửi. Tab khác (hay 1 lần nhập file) thêm ảnh vào chính ghi chép đó trong lúc form mở → bấm Lưu là ảnh đó rời ghi chép (vẫn nằm trên Cloudinary, không ghi chép nào trỏ tới — mồ côi); tab khác vừa bỏ 1 ảnh (đã xoá nó trên Cloudinary) → bấm Lưu ghi trả lại mã ảnh đó thành ô ảnh hỏng.

- **A. Gộp ảnh:** kết quả = ảnh của bản đọc tươi, trừ ảnh form đã bỏ, cộng ảnh form vừa tải lên. Ảnh nơi khác thêm được giữ, ảnh nơi khác bỏ không bị ghi trả lại. Gộp lại quá 10 ảnh thì từ chối với câu "Ghi chép này vừa có thêm ảnh ở nơi khác — gộp lại là quá 10 ảnh. Huỷ, mở lại ghi chép rồi bỏ bớt ảnh." (form giữ mở, ảnh vừa tải lên bị xoá lại như mọi lần lưu hỏng). Chữ (tiêu đề, nội dung, ngày, kế hoạch gắn) vẫn "lần lưu sau thắng" như hiện tại.
- **B. Từ chối lưu** khi ảnh của ghi chép đã đổi ở nơi khác kể từ lúc mở form ("Ảnh của ghi chép này vừa đổi ở nơi khác — huỷ rồi mở lại ghi chép để sửa tiếp."). Đơn giản hơn ~10 dòng, nhưng người dùng phải gõ lại phần chữ vừa sửa.
- **Khuyên dùng: A** — không mất gì của bên nào trong trường hợp hay gặp nhất (1 tab thêm ảnh, tab kia sửa chữ) và không bắt gõ lại; khi không có ai đổi gì ở nơi khác, kết quả y hệt hiện nay (cùng thứ tự ảnh). Plan làm A (Task 4).
  - Nếu chọn **B**: trong Task 4 thay `mergeImages` bằng so mã ảnh của `existing.images` với `baseImageIds` (khác → `toast.error("Ảnh của ghi chép này vừa đổi ở nơi khác — huỷ rồi mở lại ghi chép để sửa tiếp.")`, `return false`); 3 test hook mới đổi kỳ vọng thành `ok === false` và storage giữ nguyên bản tab khác ghi; test trang đổi thành kỳ vọng toast lỗi, form còn mở.

Các lựa chọn còn lại ("Ảnh đã dùng" đếm mỗi mã ảnh 1 lần; ảnh đang thu nhỏ tính là thay đổi chưa lưu) không có đánh đổi nào người dùng thấy được — plan làm thẳng.

### Dữ liệu đã hỏng không lấy lại được từ app

- Ảnh đã bị xoá khỏi Cloudinary trong khi ghi chép khác còn trỏ tới: app không giữ bản nào khác. Máy nào còn ảnh đó trong cache IndexedDB (`life-plan-images`) thì vẫn hiện trên máy ấy tới khi cache bị dọn ("Bắt đầu lại", xoá dữ liệu trình duyệt), nhưng app không có đường đưa ảnh từ cache lên lại. Ghi chép mang ảnh hỏng: sửa ghi chép → "Bỏ ảnh" ô hỏng → Lưu — server coi ảnh không còn trên Cloudinary là đã xoá xong (`destroyOnCloudinary` nhận `"not found"`), nên không báo lỗi.
- Ảnh mồ côi do lp#2 (đã bị gỡ khỏi ghi chép nhưng vẫn nằm trên Cloudinary): app không liệt kê được, vẫn chiếm dung lượng gói Free; chỉ thấy và xoá được trong Media Library của Cloudinary (thư mục `life-plan/production`). Plan không tự dọn.

## Phạm vi

| Phát hiện | Mô tả | Sửa ở |
|---|---|---|
| `lp#1` (xoá) | `deleteNote` (`src/features/life-plan/components/life-plan-view.tsx`) gọi `removePhotos(photoIds, getSyncSecret())` với mọi ảnh của ghi chép vừa xoá, không kiểm ghi chép khác; hộp xác nhận đếm `deletingNote.images.length` | Task 1 |
| `lp#1` (sửa) | `handleSubmit` (`src/features/life-plan/components/note-form-modal.tsx`) xoá mọi ảnh bỏ khỏi form (`removePhotos(droppedIds, secret)`) dù ghi chép khác còn dùng | Task 2 |
| `lp#1` (dung lượng) | `imageBytesUsed` (`src/lib/life-plan/life-plan-calculations.ts`) cộng kích thước theo từng ghi chép → ảnh dùng chung bị cộng nhiều lần, "Ảnh đã dùng" cao hơn dung lượng thật trên Cloudinary | Task 3 |
| `lp#2` | `updateNote` (`src/lib/life-plan/use-life-plan.ts`, `noteRecord(id, input, current.plans)`) ghi nguyên `input.images` của form → ảnh nơi khác vừa thêm bị gỡ (mồ côi trên Cloudinary), ảnh nơi khác vừa bỏ bị ghi trả lại thành ảnh hỏng | Task 4 |
| `lp#3` | `dirty` của `note-form-modal.tsx` không tính `compressing` → chọn ảnh rồi Esc/Huỷ/chạm ra ngoài trước khi ảnh đầu thu nhỏ xong là form đóng luôn, không hỏi, mất ảnh vừa chọn | Task 5 |

## Thay đổi ảnh hưởng tới các phần sau

- **Export mới:** `unusedImageIds(ids: string[], notes: LifeNote[]): string[]` từ `@/lib/life-plan/life-plan-calculations`; `removeUnusedPhotos(ids: string[], secret: string): Promise<boolean>` từ `src/features/life-plan/note-photos.ts` (chỉ trong feature). `note-photos.ts` giờ đọc `getStoredLifePlan()` (chỉ đọc). `removePhotos` giữ nguyên, vẫn dùng để xoá lại ảnh vừa tải lên khi lưu hỏng.
- **`imageBytesUsed`** đếm mỗi mã ảnh 1 lần.
- **`useLifePlan().updateNote(id, input, baseImageIds?)`** có tham số thứ 3 tuỳ chọn; không truyền thì hành vi như cũ (ghi nguyên `input.images`). Nơi gọi duy nhất là `life-plan-view.tsx` (hàm mới `submitNote`). Thêm 1 câu báo lỗi mới khi gộp quá 10 ảnh.
- **Không đụng `src/features/settings/local-only.ts`** — "Nạp và giữ" vẫn tạo được 2 ghi chép dùng chung ảnh; plan làm cho việc đó an toàn chứ không chặn nó.
- **Phụ thuộc Plan 1:** Plan 1 đổi 2 dòng import của `use-life-plan.ts` (`import { dayKey, isDayKey } from "@/lib/date"`, bỏ `isDayKey` khỏi import từ `life-plan-storage`). Task 4 chỉ trích dòng `import type { … } from "@/lib/life-plan/types"` và thân `updateNote` — không xung đột.
- **Plan sau:** Plan 3 (`fix/storage-write-guards`) chỉ đối chiếu `use-life-plan.ts`, không sửa. Plan nào sau này sửa `handleSubmit` của `note-form-modal.tsx`, `deleteNote`/`onSubmit` của `life-plan-view.tsx` hay `updateNote` thì trích theo code sau plan này.
- File dùng chung bị sửa: `README.md` (hàng `/life-plan`).

## Cấu trúc file

- Modify (lib): `src/lib/life-plan/life-plan-calculations.ts`, `src/lib/life-plan/use-life-plan.ts`
- Modify (feature): `src/features/life-plan/note-photos.ts`, `src/features/life-plan/components/life-plan-view.tsx`, `src/features/life-plan/components/note-form-modal.tsx`
- Modify (docs): `README.md` (hàng `/life-plan`)
- Test thêm: `src/lib/__tests__/life-plan/life-plan-calculations.test.ts`, `src/lib/__tests__/life-plan/use-life-plan.test.ts`, `src/features/life-plan/__tests__/note-photos.test.ts`, `src/features/life-plan/__tests__/components/life-plan-view.test.tsx`, `src/features/life-plan/__tests__/components/note-form-modal.test.tsx`

---

### Task 1: Xoá ghi chép giữ lại ảnh mà ghi chép khác còn dùng

**Files:**
- Modify: `src/lib/life-plan/life-plan-calculations.ts`, `src/features/life-plan/note-photos.ts`, `src/features/life-plan/components/life-plan-view.tsx`
- Test: `src/lib/__tests__/life-plan/life-plan-calculations.test.ts`, `src/features/life-plan/__tests__/note-photos.test.ts`, `src/features/life-plan/__tests__/components/life-plan-view.test.tsx`

**Interfaces:**
- Produces: `unusedImageIds(ids, notes)` (giữ thứ tự của `ids`), `removeUnusedPhotos(ids, secret)` (true khi mọi ảnh cần xoá đã rời Cloudinary; ảnh còn dùng thì không đụng và tính như đã xong). Task 2 dùng `removeUnusedPhotos`.

Theo Quyết định 1 (A). Không test cũ nào khoá hành vi lỗi: các test "xoá ghi chép" hiện có chỉ có 1 ghi chép mang ảnh, vẫn xanh.

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/life-plan/life-plan-calculations.test.ts`, thay đoạn import:

```ts
  planTimelineDay,
  type TimelineEntry,
} from "@/lib/life-plan/life-plan-calculations"
```

bằng:

```ts
  planTimelineDay,
  unusedImageIds,
  type TimelineEntry,
} from "@/lib/life-plan/life-plan-calculations"
```

và thay đoạn cuối file:

```ts
  it("is zero with no photos at all", () => {
    expect(imageBytesUsed({ notes: [note({ id: 1 })], plans: [] })).toBe(0)
  })
})
```

bằng:

```ts
  it("is zero with no photos at all", () => {
    expect(imageBytesUsed({ notes: [note({ id: 1 })], plans: [] })).toBe(0)
  })
})

describe("unusedImageIds", () => {
  it("keeps only the photos no note uses, in the order given", () => {
    const notes = [note({ id: 1, images: [photo(1)] }), note({ id: 2, images: [photo(3), photo(1)] })]

    expect(unusedImageIds([photo(3).id, photo(2).id, photo(1).id, photo(4).id], notes)).toEqual([
      photo(2).id,
      photo(4).id,
    ])
  })

  it("keeps every photo when no note is left", () => {
    expect(unusedImageIds([photo(1).id], [])).toEqual([photo(1).id])
  })
})
```

Trong `src/features/life-plan/__tests__/note-photos.test.ts`, thay đoạn import:

```ts
import { deleteCachedImage, putCachedImage } from "@/lib/life-plan/image-cache"
import type { LifePlanImage } from "@/lib/life-plan/types"
import { deleteLifePlanImage, uploadLifePlanImage } from "../image-api"
import { removePhoto, removePhotos, uploadPhoto } from "../note-photos"
```

bằng:

```ts
import { deleteCachedImage, putCachedImage } from "@/lib/life-plan/image-cache"
import { setStoredLifePlan } from "@/lib/life-plan/life-plan-storage"
import type { LifeNote, LifePlanImage } from "@/lib/life-plan/types"
import { deleteLifePlanImage, uploadLifePlanImage } from "../image-api"
import { removePhoto, removePhotos, removeUnusedPhotos, uploadPhoto } from "../note-photos"
```

và thêm vào cuối file:

```ts

describe("removeUnusedPhotos", () => {
  // Bản trên máy giữ lại khi "Nạp và giữ": id mới, cùng ảnh 1 với ghi chép vừa xoá.
  const copy: LifeNote = {
    id: 2,
    day: "2026-10-01",
    title: "Đi xem nhà (bản trên máy)",
    content: "",
    images: [cloudPhoto(1)],
  }

  beforeEach(() => {
    window.localStorage.clear()
  })

  it("deletes only the photos no note on this device still uses, from the cache and from Cloudinary", async () => {
    vi.mocked(deleteLifePlanImage).mockResolvedValue(true)
    setStoredLifePlan({ notes: [copy], plans: [] })

    expect(await removeUnusedPhotos([cloudPhoto(1).id, cloudPhoto(2).id], SECRET)).toBe(true)
    expect(vi.mocked(deleteCachedImage).mock.calls).toEqual([[cloudPhoto(2).id]])
    expect(vi.mocked(deleteLifePlanImage).mock.calls).toEqual([[cloudPhoto(2).id, SECRET]])
  })

  it("touches nothing and reports success when every photo is still used", async () => {
    setStoredLifePlan({ notes: [copy], plans: [] })

    expect(await removeUnusedPhotos([cloudPhoto(1).id], SECRET)).toBe(true)
    expect(deleteCachedImage).not.toHaveBeenCalled()
    expect(deleteLifePlanImage).not.toHaveBeenCalled()
  })
})
```

Trong `src/features/life-plan/__tests__/components/life-plan-view.test.tsx`, trong `describe("LifePlanView — xoá ghi chép", ...)`, thay đoạn:

```tsx
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã xoá ghi chép "Chỉ có chữ"'))
    expect(getStoredLifePlan().notes).toEqual([])
    expect(deleteLifePlanImage).not.toHaveBeenCalled()
  })
})
```

bằng:

```tsx
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã xoá ghi chép "Chỉ có chữ"'))
    expect(getStoredLifePlan().notes).toEqual([])
    expect(deleteLifePlanImage).not.toHaveBeenCalled()
  })

  it("keeps on Cloudinary and in the cache the photos another note still uses, deleting only the rest", async () => {
    // Ghi chép 2 là bản trên máy giữ lại khi "Nạp và giữ": id mới, cùng ảnh 1.
    const copy = storedNote({ id: 2, title: "Đi xem nhà (sửa trên điện thoại)", images: [cloudPhoto(1)] })
    seed({ notes: [storedNote({ id: 1, title: "Đi xem nhà", images: [cloudPhoto(1), cloudPhoto(2)] }), copy] })
    render(<LifePlanView />)

    fireEvent.click(await screen.findByRole("button", { name: 'Xoá ghi chép "Đi xem nhà" ngày 01/10/2026' }))
    const confirm = screen.getByRole("alertdialog", { name: "Xoá ghi chép?" })
    expect(confirm).toHaveTextContent("cùng 1 ảnh của nó trên Cloudinary")
    fireEvent.click(within(confirm).getByRole("button", { name: "Xoá" }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã xoá ghi chép "Đi xem nhà"'))
    expect(getStoredLifePlan().notes).toEqual([copy])
    expect(vi.mocked(deleteLifePlanImage).mock.calls).toEqual([[cloudPhoto(2).id, SECRET]])
    expect(vi.mocked(deleteCachedImage).mock.calls).toEqual([[cloudPhoto(2).id]])
  })

  it("does not mention photos when every photo of the note is still used by another note", async () => {
    seed({
      notes: [
        storedNote({ id: 1, title: "Đi xem nhà", images: [cloudPhoto(1)] }),
        storedNote({ id: 2, title: "Đi xem nhà (sửa trên điện thoại)", images: [cloudPhoto(1)] }),
      ],
    })
    render(<LifePlanView />)

    fireEvent.click(await screen.findByRole("button", { name: 'Xoá ghi chép "Đi xem nhà" ngày 01/10/2026' }))
    const confirm = screen.getByRole("alertdialog", { name: "Xoá ghi chép?" })
    expect(confirm).toHaveTextContent('Xoá ghi chép "Đi xem nhà" ngày 01/10/2026 sẽ không thể hoàn tác.')
    fireEvent.click(within(confirm).getByRole("button", { name: "Xoá" }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã xoá ghi chép "Đi xem nhà"'))
    expect(deleteLifePlanImage).not.toHaveBeenCalled()
    expect(deleteCachedImage).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/life-plan/life-plan-calculations.test.ts src/features/life-plan/__tests__/note-photos.test.ts src/features/life-plan/__tests__/components/life-plan-view.test.tsx`
Expected: FAIL đúng 6 test mới — 2 test `unusedImageIds` với `TypeError: (0 , unusedImageIds) is not a function`, 2 test `removeUnusedPhotos` với `TypeError: removeUnusedPhotos is not a function`; 2 test trang với "Expected element to have text content" (hộp xác nhận ghi "cùng 2 ảnh…"/"cùng 1 ảnh…"). Các test cũ xanh (48 test).

- [ ] **Step 3: Thêm `unusedImageIds`, `removeUnusedPhotos` và dùng ở chỗ xoá ghi chép**

Trong `src/lib/life-plan/life-plan-calculations.ts`, thay dòng:

```ts
export { buildTimeline, imageBytesUsed, isPlanOverdue, planTargetDay, planTimelineDay, type TimelineEntry }
```

bằng:

```ts
// Những ảnh trong `ids` mà không ghi chép nào trong `notes` còn trỏ tới, giữ thứ tự của `ids`. 2 ghi chép có thể dùng
// chung 1 ảnh (bản trên máy giữ lại khi "Nạp và giữ", file sửa tay) — ảnh còn được dùng thì không được xoá.
function unusedImageIds(ids: string[], notes: LifeNote[]): string[] {
  const used = new Set(notes.flatMap((note) => note.images.map((image) => image.id)))
  return ids.filter((id) => !used.has(id))
}

export {
  buildTimeline,
  imageBytesUsed,
  isPlanOverdue,
  planTargetDay,
  planTimelineDay,
  unusedImageIds,
  type TimelineEntry,
}
```

Trong `src/features/life-plan/note-photos.ts`, thay đoạn import:

```ts
import { deleteCachedImage, putCachedImage } from "@/lib/life-plan/image-cache"
import type { LifePlanImage } from "@/lib/life-plan/types"
```

bằng:

```ts
import { deleteCachedImage, putCachedImage } from "@/lib/life-plan/image-cache"
import { unusedImageIds } from "@/lib/life-plan/life-plan-calculations"
import { getStoredLifePlan } from "@/lib/life-plan/life-plan-storage"
import type { LifePlanImage } from "@/lib/life-plan/types"
```

và thay dòng:

```ts
export { removePhoto, removePhotos, uploadPhoto }
```

bằng:

```ts
// Như removePhotos nhưng chừa lại ảnh mà 1 ghi chép trên máy vẫn dùng — đọc tươi từ storage, nên gọi SAU khi ghi chép
// đã được xoá hay lưu (bỏ ảnh). Ảnh còn dùng thì giữ cả trên Cloudinary lẫn trong cache, và tính như đã xong.
async function removeUnusedPhotos(ids: string[], secret: string): Promise<boolean> {
  return removePhotos(unusedImageIds(ids, getStoredLifePlan().notes), secret)
}

export { removePhoto, removePhotos, removeUnusedPhotos, uploadPhoto }
```

Trong `src/features/life-plan/components/life-plan-view.tsx`, thay dòng:

```tsx
import { buildTimeline, imageBytesUsed } from "@/lib/life-plan/life-plan-calculations"
```

bằng:

```tsx
import { buildTimeline, imageBytesUsed, unusedImageIds } from "@/lib/life-plan/life-plan-calculations"
```

thay dòng:

```tsx
import { removePhotos } from "../note-photos"
```

bằng:

```tsx
import { removeUnusedPhotos } from "../note-photos"
```

thay đoạn:

```tsx
  if (deletingNoteId !== null && !deletingNote) setDeletingNoteId(null)
  if (deletingPlanId !== null && !deletingPlan) setDeletingPlanId(null)
```

bằng:

```tsx
  if (deletingNoteId !== null && !deletingNote) setDeletingNoteId(null)
  if (deletingPlanId !== null && !deletingPlan) setDeletingPlanId(null)
  // Số ảnh sẽ thật sự rời Cloudinary khi xoá: ảnh 1 ghi chép khác vẫn dùng thì được giữ (xem deleteNote).
  const deletingPhotoCount = deletingNote
    ? unusedImageIds(
        deletingNote.images.map((image) => image.id),
        notes.filter((note) => note.id !== deletingNote.id)
      ).length
    : 0
```

thay đoạn:

```tsx
  // Xoá ghi chép trên máy trước, rồi xoá ảnh của nó trên Cloudinary và trong cache. Xoá trên cloud lỗi thì ghi chép
  // vẫn đã xoá — báo để chủ app biết còn ảnh mồ côi.
  async function deleteNote(id: number) {
    const removed = lifePlan.removeNote(id)
    if (!removed) return
    const photoIds = removed.images.map((image) => image.id)
    if (photoIds.length && !(await removePhotos(photoIds, getSyncSecret()))) {
```

bằng:

```tsx
  // Xoá ghi chép trên máy trước, rồi xoá ảnh của nó trên Cloudinary và trong cache — trừ ảnh 1 ghi chép khác vẫn dùng
  // (bản trên máy giữ lại khi "Nạp và giữ" mang cùng ảnh). Xoá trên cloud lỗi thì ghi chép vẫn đã xoá — báo để chủ app
  // biết còn ảnh mồ côi.
  async function deleteNote(id: number) {
    const removed = lifePlan.removeNote(id)
    if (!removed) return
    const photoIds = removed.images.map((image) => image.id)
    if (photoIds.length && !(await removeUnusedPhotos(photoIds, getSyncSecret()))) {
```

và trong hộp "Xoá ghi chép?", thay đoạn:

```tsx
              {deletingNote.images.length ? ` cùng ${deletingNote.images.length} ảnh của nó trên Cloudinary` : ""} sẽ
              không thể hoàn tác.
```

bằng (Prettier dồn chữ lên dòng trên vì dòng đã ngắn lại — chữ hiển thị không đổi):

```tsx
              {deletingPhotoCount ? ` cùng ${deletingPhotoCount} ảnh của nó trên Cloudinary` : ""} sẽ không thể hoàn
              tác.
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/life-plan src/features/life-plan`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

```bash
git add src/lib/life-plan/life-plan-calculations.ts src/features/life-plan/note-photos.ts src/features/life-plan/components/life-plan-view.tsx src/lib/__tests__/life-plan/life-plan-calculations.test.ts src/features/life-plan/__tests__/note-photos.test.ts src/features/life-plan/__tests__/components/life-plan-view.test.tsx
git commit -m "fix: keep photos another note still uses when deleting a note"
```

---

### Task 2: Bỏ ảnh khi sửa ghi chép giữ lại ảnh mà ghi chép khác còn dùng

**Files:**
- Modify: `src/features/life-plan/components/note-form-modal.tsx`, `README.md` (hàng `/life-plan`)
- Test: `src/features/life-plan/__tests__/components/life-plan-view.test.tsx`

**Interfaces:**
- Consumes: `removeUnusedPhotos` (Task 1).

Theo Quyết định 1 (A). Hai test cũ "deletes a photo removed while editing on Cloudinary and in the cache, once the note is saved" (`life-plan-view.test.tsx`) và "says so when a photo dropped from the note cannot be deleted on Cloudinary, after saving the note" (`note-form-modal.test.tsx`) không có ghi chép nào khác dùng ảnh bị bỏ → vẫn xoá như cũ, giữ nguyên.

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/life-plan/__tests__/components/life-plan-view.test.tsx`, trong `describe("LifePlanView — lưu ghi chép có ảnh", ...)`, thay đoạn:

```tsx
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(getStoredLifePlan().notes[0].images).toEqual([cloudPhoto(1)])
    expect(deleteLifePlanImage).not.toHaveBeenCalled()
    expect(deleteCachedImage).not.toHaveBeenCalled()
  })
})
```

bằng:

```tsx
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(getStoredLifePlan().notes[0].images).toEqual([cloudPhoto(1)])
    expect(deleteLifePlanImage).not.toHaveBeenCalled()
    expect(deleteCachedImage).not.toHaveBeenCalled()
  })

  it("keeps a photo removed while editing on Cloudinary and in the cache when another note still uses it", async () => {
    seed({
      notes: [
        storedNote({ id: 1, title: "Đi xem nhà", images: [cloudPhoto(1), cloudPhoto(2)] }),
        storedNote({ id: 2, title: "Đi xem nhà (sửa trên điện thoại)", images: [cloudPhoto(1)] }),
      ],
    })
    render(<LifePlanView />)
    fireEvent.click(await screen.findByRole("button", { name: 'Sửa ghi chép "Đi xem nhà" ngày 01/10/2026' }))
    const dialog = screen.getByRole("dialog", { name: "Sửa ghi chép" })

    fireEvent.click(within(dialog).getByRole("button", { name: "Bỏ ảnh 1" }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    // Bước xoá ảnh đã bỏ chạy ngay sau khi form đóng: chờ nó chạy hết rồi mới kiểm.
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(getStoredLifePlan().notes.map((note) => note.images)).toEqual([[cloudPhoto(2)], [cloudPhoto(1)]])
    expect(deleteLifePlanImage).not.toHaveBeenCalled()
    expect(deleteCachedImage).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/life-plan/__tests__/components/life-plan-view.test.tsx`
Expected: FAIL đúng test mới — `expected "spy" to not be called at all, but actually been called 1 times` (`deleteLifePlanImage` đã xoá ảnh 1 mà ghi chép 2 còn dùng); các test khác xanh.

- [ ] **Step 3: Dùng `removeUnusedPhotos` cho ảnh bỏ khi sửa**

Trong `src/features/life-plan/components/note-form-modal.tsx`, thay dòng:

```tsx
import { removePhoto, removePhotos, uploadPhoto } from "../note-photos"
```

bằng:

```tsx
import { removePhoto, removePhotos, removeUnusedPhotos, uploadPhoto } from "../note-photos"
```

và thay đoạn (cuối `handleSubmit`):

```tsx
    // Ảnh cũ đã bỏ khỏi ghi chép: xoá trên Cloudinary và trong cache sau khi ghi chép đã lưu. Xoá trên cloud lỗi thì
    // vẫn giữ ghi chép như đã lưu và báo — chấp nhận còn ảnh mồ côi.
    const droppedIds = (note?.images ?? [])
      .filter((image) => !kept.some((item) => item.id === image.id))
      .map((image) => image.id)
    if (droppedIds.length && !(await removePhotos(droppedIds, secret))) toast.error(DROPPED_NOT_DELETED)
```

bằng:

```tsx
    // Ảnh cũ đã bỏ khỏi ghi chép: xoá trên Cloudinary và trong cache sau khi ghi chép đã lưu — trừ ảnh 1 ghi chép khác
    // vẫn dùng. Xoá trên cloud lỗi thì vẫn giữ ghi chép như đã lưu và báo — chấp nhận còn ảnh mồ côi.
    const droppedIds = (note?.images ?? [])
      .filter((image) => !kept.some((item) => item.id === image.id))
      .map((image) => image.id)
    if (droppedIds.length && !(await removeUnusedPhotos(droppedIds, secret))) toast.error(DROPPED_NOT_DELETED)
```

(`removePhotos` vẫn dùng ở nhánh `!onSubmit(input)` để xoá lại ảnh vừa tải lên — ảnh mới tải lên chưa ghi chép nào dùng.)

Trong `README.md`, hàng `/life-plan`, thay đoạn:

```
mỗi máy chỉ tải về 1 lần rồi giữ trong IndexedDB; đầu trang hiện tổng dung lượng ảnh đã dùng.
```

bằng:

```
mỗi máy chỉ tải về 1 lần rồi giữ trong IndexedDB; xoá ghi chép hay bỏ ảnh khi sửa thì ảnh rời cả Cloudinary lẫn IndexedDB, trừ ảnh 1 ghi chép khác trên máy vẫn dùng (2 bản của 1 ghi chép sau "Nạp và giữ" mang chung ảnh); đầu trang hiện tổng dung lượng ảnh đã dùng.
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/life-plan`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

```bash
git add src/features/life-plan/components/note-form-modal.tsx src/features/life-plan/__tests__/components/life-plan-view.test.tsx README.md
git commit -m "fix: keep a photo removed while editing when another note still uses it"
```

---

### Task 3: "Ảnh đã dùng" đếm mỗi ảnh 1 lần

**Files:**
- Modify: `src/lib/life-plan/life-plan-calculations.ts`, `README.md` (hàng `/life-plan`)
- Test: `src/lib/__tests__/life-plan/life-plan-calculations.test.ts`

Test cũ "adds up the size of every photo of every note" dùng ảnh khác mã nhau → giữ nguyên, vẫn xanh.

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/life-plan/life-plan-calculations.test.ts`, thay đoạn:

```ts
    expect(imageBytesUsed(state)).toBe(450_500)
  })
```

bằng:

```ts
    expect(imageBytesUsed(state)).toBe(450_500)
  })

  it("counts a photo two notes share only once, as it takes space on Cloudinary once", () => {
    const state = {
      notes: [note({ id: 1, images: [photo(150_000), photo(250_000)] }), note({ id: 2, images: [photo(150_000)] })],
      plans: [],
    }

    expect(imageBytesUsed(state)).toBe(400_000)
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/life-plan/life-plan-calculations.test.ts`
Expected: FAIL đúng test mới — `expected 550000 to be 400000`.

- [ ] **Step 3: Đếm theo mã ảnh**

Trong `src/lib/life-plan/life-plan-calculations.ts`, thay đoạn:

```ts
// Tổng dung lượng ảnh đã đưa lên Cloudinary, tính từ kích thước lưu kèm mỗi ảnh trên máy.
function imageBytesUsed(state: LifePlanState): number {
  return state.notes.reduce((sum, note) => sum + note.images.reduce((noteSum, image) => noteSum + image.bytes, 0), 0)
}
```

bằng:

```ts
// Tổng dung lượng ảnh đã đưa lên Cloudinary, tính từ kích thước lưu kèm mỗi ảnh trên máy. Đếm theo mã ảnh: 1 ảnh
// nhiều ghi chép cùng dùng chỉ nằm 1 lần trên Cloudinary.
function imageBytesUsed(state: LifePlanState): number {
  const bytesById = new Map(state.notes.flatMap((note) => note.images.map((image) => [image.id, image.bytes] as const)))
  return [...bytesById.values()].reduce((sum, bytes) => sum + bytes, 0)
}
```

Trong `README.md`, hàng `/life-plan`, thay đoạn:

```
; đầu trang hiện tổng dung lượng ảnh đã dùng. Chữ nằm trong localStorage
```

bằng:

```
; đầu trang hiện tổng dung lượng ảnh đã dùng (ảnh nhiều ghi chép cùng dùng tính 1 lần). Chữ nằm trong localStorage
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/life-plan src/features/life-plan`
Expected: PASS toàn bộ (gồm "shows how much photo space the notes use, in MB with one Vietnamese decimal" của trang).

- [ ] **Step 5: Commit**

```bash
git add src/lib/life-plan/life-plan-calculations.ts src/lib/__tests__/life-plan/life-plan-calculations.test.ts README.md
git commit -m "fix: count a photo shared by two notes once in the photo space used"
```

---

### Task 4: Lưu form sửa gộp ảnh với thay đổi ở nơi khác

**Files:**
- Modify: `src/lib/life-plan/use-life-plan.ts`, `src/features/life-plan/components/life-plan-view.tsx`
- Test: `src/lib/__tests__/life-plan/use-life-plan.test.ts`, `src/features/life-plan/__tests__/components/life-plan-view.test.tsx`

**Interfaces:**
- Produces: `updateNote(id: number, input: LifeNoteInput, baseImageIds?: string[]): boolean`. Có `baseImageIds` (mã ảnh của ghi chép lúc mở form) thì ảnh được gộp; không có thì ghi nguyên `input.images` như cũ.

Theo Quyết định 2 (A). Các test `updateNote` cũ gọi 2 tham số → hành vi không đổi, giữ nguyên. Kiểm "quá 10 ảnh" của `noteInputError` (trên `input.images`) vẫn chạy trước; kiểm thêm trên kết quả gộp.

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/life-plan/use-life-plan.test.ts`, thay đoạn:

```ts
    expect(ok).toBe(false)
    expect(errorMessages()).toEqual(["Ghi chép này vừa bị xoá ở nơi khác — không còn gì để cập nhật."])
    expect(getStoredLifePlan().notes).toEqual([])
  })
```

bằng:

```ts
    expect(ok).toBe(false)
    expect(errorMessages()).toEqual(["Ghi chép này vừa bị xoá ở nơi khác — không còn gì để cập nhật."])
    expect(getStoredLifePlan().notes).toEqual([])
  })

  it("updateNote keeps a photo another tab added to the note while the form was open", async () => {
    const [kept, added] = photos(2)
    seed({ notes: [storedNote({ id: 1, images: [kept] })] })
    const { result } = await renderLifePlan()
    // Tab khác vừa thêm 1 ảnh vào chính ghi chép này — ghi thẳng, chưa kịp đọc lại.
    window.localStorage.setItem(
      LIFE_PLAN_STORAGE_KEY,
      JSON.stringify({ notes: [storedNote({ id: 1, images: [kept, added] })], plans: [] })
    )

    let ok = false
    act(() => {
      ok = result.current.updateNote(1, { ...NOTE_INPUT, images: [kept] }, [kept.id])
    })

    expect(ok).toBe(true)
    expect(getStoredLifePlan().notes[0]).toMatchObject({ title: "Đi xem nhà", images: [kept, added] })
  })

  it("updateNote drops the photos removed here, adds the ones uploaded here, and never writes back one removed elsewhere", async () => {
    const [a, b, c, uploaded] = photos(4)
    seed({ notes: [storedNote({ id: 1, images: [a, b, c] })] })
    const { result } = await renderLifePlan()
    // Tab khác vừa bỏ ảnh b (và đã xoá nó trên Cloudinary).
    window.localStorage.setItem(
      LIFE_PLAN_STORAGE_KEY,
      JSON.stringify({ notes: [storedNote({ id: 1, images: [a, c] })], plans: [] })
    )

    act(() => {
      // Form mở lúc ghi chép còn a, b, c: bỏ c, tải lên 1 ảnh mới.
      result.current.updateNote(1, { ...NOTE_INPUT, images: [a, b, uploaded] }, [a.id, b.id, c.id])
    })

    expect(getStoredLifePlan().notes[0].images).toEqual([a, uploaded])
  })

  it("updateNote refuses when the photos added elsewhere and here together pass 10, keeping the note as stored", async () => {
    const all = photos(11)
    seed({ notes: [storedNote({ id: 1, images: all.slice(0, 5) })] })
    const { result } = await renderLifePlan()
    const elsewhere = storedNote({ id: 1, images: all.slice(0, 6) })
    window.localStorage.setItem(LIFE_PLAN_STORAGE_KEY, JSON.stringify({ notes: [elsewhere], plans: [] }))

    let ok = true
    act(() => {
      ok = result.current.updateNote(
        1,
        { ...NOTE_INPUT, images: [...all.slice(0, 5), ...all.slice(6)] },
        all.slice(0, 5).map((image) => image.id)
      )
    })

    expect(ok).toBe(false)
    expect(errorMessages()).toEqual([
      "Ghi chép này vừa có thêm ảnh ở nơi khác — gộp lại là quá 10 ảnh. Huỷ, mở lại ghi chép rồi bỏ bớt ảnh.",
    ])
    expect(getStoredLifePlan().notes).toEqual([elsewhere])
  })
```

Trong `src/features/life-plan/__tests__/components/life-plan-view.test.tsx`, trong `describe("LifePlanView — lưu ghi chép có ảnh", ...)`, thay đoạn (cuối test thêm ở Task 2):

```tsx
    expect(getStoredLifePlan().notes.map((note) => note.images)).toEqual([[cloudPhoto(2)], [cloudPhoto(1)]])
    expect(deleteLifePlanImage).not.toHaveBeenCalled()
    expect(deleteCachedImage).not.toHaveBeenCalled()
  })
})
```

bằng:

```tsx
    expect(getStoredLifePlan().notes.map((note) => note.images)).toEqual([[cloudPhoto(2)], [cloudPhoto(1)]])
    expect(deleteLifePlanImage).not.toHaveBeenCalled()
    expect(deleteCachedImage).not.toHaveBeenCalled()
  })

  it("keeps a photo another tab added to the note while it was being edited here", async () => {
    seed({ notes: [storedNote({ id: 1, title: "Đi xem nhà", images: [cloudPhoto(1)] })] })
    render(<LifePlanView />)
    fireEvent.click(await screen.findByRole("button", { name: 'Sửa ghi chép "Đi xem nhà" ngày 01/10/2026' }))
    const dialog = screen.getByRole("dialog", { name: "Sửa ghi chép" })
    typeInto(dialog, "Tiêu đề", "Đi xem nhà lần 2")
    // Tab khác vừa thêm 1 ảnh vào chính ghi chép này — ghi thẳng, trang chưa kịp đọc lại.
    const elsewhere = storedNote({ id: 1, title: "Đi xem nhà", images: [cloudPhoto(1), cloudPhoto(9)] })
    window.localStorage.setItem(LIFE_PLAN_STORAGE_KEY, JSON.stringify({ notes: [elsewhere], plans: [] }))

    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(getStoredLifePlan().notes).toEqual([{ ...elsewhere, title: "Đi xem nhà lần 2" }])
    expect(deleteLifePlanImage).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/life-plan/use-life-plan.test.ts src/features/life-plan/__tests__/components/life-plan-view.test.tsx`
Expected: FAIL đúng 4 test mới — `expected { id: 1, day: '2026-10-29', …(3) } to match object { title: 'Đi xem nhà', …(1) }` (ảnh tab khác thêm bị mất), `expected [ { …(4) }, { …(4) }, { …(4) } ] to deeply equal [ { …(4) }, { …(4) } ]` (ảnh b bị ghi trả lại), `expected true to be false` (gộp quá 10 ảnh vẫn ghi), và test trang `expected [ { id: 1, day: '2026-10-01', …(3) } ] to deeply equal [ { day: '2026-10-01', …(4) } ]` (chỉ còn ảnh 1). Các test khác xanh.

- [ ] **Step 3: Gộp ảnh trong `updateNote`, trang truyền ảnh lúc mở form**

Trong `src/lib/life-plan/use-life-plan.ts`, thay dòng:

```ts
import type { LifeNote, LifeNoteInput, LifePlan, LifePlanInput, LifePlanStatus } from "@/lib/life-plan/types"
```

bằng:

```ts
import type {
  LifeNote,
  LifeNoteInput,
  LifePlan,
  LifePlanImage,
  LifePlanInput,
  LifePlanStatus,
} from "@/lib/life-plan/types"
```

thay đoạn (cuối `noteRecord`, đầu comment của `doneDayFor`):

```ts
  return { id, day, title, content: input.content.trim(), images, ...(linked ? { planId } : {}) }
}

```

bằng:

```ts
  return { id, day, title, content: input.content.trim(), images, ...(linked ? { planId } : {}) }
}

// Ảnh của ghi chép sau khi sửa, gộp 3 chiều: `baseIds` = ảnh lúc mở form, `ours` = ảnh form gửi (ảnh giữ lại + ảnh
// vừa tải lên), `theirs` = ảnh trong bản đọc tươi. Trong lúc form mở, nơi khác (tab khác, nhập file) có thể đã thêm
// hay bỏ ảnh của chính ghi chép này: ảnh nơi khác thêm được giữ (ghi đè là gỡ mất 1 ảnh đã nằm trên Cloudinary), ảnh
// nơi khác bỏ (đã bị xoá trên Cloudinary) không được ghi trả lại. Không ai đổi gì thì kết quả đúng bằng `ours`.
function mergeImages(baseIds: string[], ours: LifePlanImage[], theirs: LifePlanImage[]): LifePlanImage[] {
  const base = new Set(baseIds)
  const ourIds = new Set(ours.map((image) => image.id))
  const theirIds = new Set(theirs.map((image) => image.id))
  return [
    ...theirs.filter((image) => !base.has(image.id) || ourIds.has(image.id)),
    ...ours.filter((image) => !base.has(image.id) && !theirIds.has(image.id)),
  ]
}

```

và thay đoạn:

```ts
  const updateNote = useCallback(
    (id: number, input: LifeNoteInput): boolean => {
      const error = noteInputError(input)
      if (error) {
        toast.error(error)
        return false
      }
      const current = getStoredLifePlan()
      // Tab khác vừa xoá ghi chép này: báo lỗi và giữ form mở, thay vì báo "Đã cập nhật" mà không ghi gì.
      if (!current.notes.some((note) => note.id === id)) {
        toast.error("Ghi chép này vừa bị xoá ở nơi khác — không còn gì để cập nhật.")
        return false
      }
      try {
        const updated = noteRecord(id, input, current.plans)
```

bằng:

```ts
  // `baseImageIds`: mã ảnh của ghi chép lúc mở form sửa. Có thì ảnh form gửi được gộp với bản đọc tươi (mergeImages);
  // không có thì `input.images` là toàn bộ ảnh mới của ghi chép.
  const updateNote = useCallback(
    (id: number, input: LifeNoteInput, baseImageIds?: string[]): boolean => {
      const error = noteInputError(input)
      if (error) {
        toast.error(error)
        return false
      }
      const current = getStoredLifePlan()
      const existing = current.notes.find((note) => note.id === id)
      // Tab khác vừa xoá ghi chép này: báo lỗi và giữ form mở, thay vì báo "Đã cập nhật" mà không ghi gì.
      if (!existing) {
        toast.error("Ghi chép này vừa bị xoá ở nơi khác — không còn gì để cập nhật.")
        return false
      }
      const images = baseImageIds ? mergeImages(baseImageIds, input.images, existing.images) : input.images
      if (images.length > MAX_NOTE_IMAGES) {
        toast.error(
          `Ghi chép này vừa có thêm ảnh ở nơi khác — gộp lại là quá ${MAX_NOTE_IMAGES} ảnh. Huỷ, mở lại ghi chép rồi bỏ bớt ảnh.`
        )
        return false
      }
      try {
        const updated = noteRecord(id, { ...input, images }, current.plans)
```

Trong `src/features/life-plan/components/life-plan-view.tsx`, thay dòng:

```tsx
import type { LifeNote, LifePlan, LifePlanImage as LifePlanImageData } from "@/lib/life-plan/types"
```

bằng:

```tsx
import type { LifeNote, LifeNoteInput, LifePlan, LifePlanImage as LifePlanImageData } from "@/lib/life-plan/types"
```

thay đoạn:

```tsx
  function openNoteForm(note: LifeNote | null) {
```

bằng:

```tsx
  // Sửa ghi chép: gửi kèm mã ảnh của ghi chép lúc mở form, để updateNote gộp với ảnh nơi khác vừa thêm/bỏ.
  function submitNote(input: LifeNoteInput): boolean {
    const note = noteForm?.note
    if (!note) return lifePlan.addNote(input)
    const baseImageIds = note.images.map((image) => image.id)
    return lifePlan.updateNote(note.id, input, baseImageIds)
  }

  function openNoteForm(note: LifeNote | null) {
```

và thay dòng:

```tsx
          onSubmit={(input) => (noteForm.note ? lifePlan.updateNote(noteForm.note.id, input) : lifePlan.addNote(input))}
```

bằng:

```tsx
          onSubmit={submitNote}
```

(`noteForm.note` là ghi chép chụp lúc bấm "Sửa" — cùng bản `NoteFormModal` dựng `kept` ban đầu — nên mã ảnh của nó đúng là "ảnh lúc mở form", kể cả khi trang đã đọc lại bản mới từ tab khác.)

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/life-plan src/features/life-plan`
Expected: PASS toàn bộ — gồm "deletes a photo removed while editing on Cloudinary and in the cache, once the note is saved" (không ai đổi gì ở nơi khác → kết quả gộp đúng bằng ảnh form gửi).

- [ ] **Step 5: Commit**

```bash
git add src/lib/life-plan/use-life-plan.ts src/features/life-plan/components/life-plan-view.tsx src/lib/__tests__/life-plan/use-life-plan.test.ts src/features/life-plan/__tests__/components/life-plan-view.test.tsx
git commit -m "fix: keep photos added elsewhere when saving a note edited here"
```

---

### Task 5: Ảnh đang thu nhỏ tính là thay đổi chưa lưu

**Files:**
- Modify: `src/features/life-plan/components/note-form-modal.tsx`, `README.md` (hàng `/life-plan`)
- Test: `src/features/life-plan/__tests__/components/note-form-modal.test.tsx`

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/life-plan/__tests__/components/note-form-modal.test.tsx`, thay đoạn (cuối file):

```tsx
    fireEvent.click(within(dialog).getByRole("button", { name: "Huỷ" }))

    expect(within(dialog).getByRole("alert")).toHaveTextContent("Chữ vừa viết và 2 ảnh mới chọn sẽ mất.")
  })
})
```

bằng:

```tsx
    fireEvent.click(within(dialog).getByRole("button", { name: "Huỷ" }))

    expect(within(dialog).getByRole("alert")).toHaveTextContent("Chữ vừa viết và 2 ảnh mới chọn sẽ mất.")
  })

  it("asks before closing while a picked photo is still being shrunk, and keeps it on Tiếp tục soạn", async () => {
    const shrink = deferred<Blob>()
    vi.mocked(compressImage).mockReturnValueOnce(shrink.promise)
    const { dialog, onClose } = renderForm()
    pickPhotos(dialog, "a.jpg")
    expect(await within(dialog).findByText("Đang thu nhỏ ảnh…")).toBeInTheDocument()

    fireEvent.keyDown(window, { key: "Escape" })

    expect(onClose).not.toHaveBeenCalled()
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Chữ vừa viết và các ảnh mới chọn sẽ mất.")
    fireEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục soạn" }))
    shrink.resolve(new Blob(["small a.jpg"], { type: "image/webp" }))
    await waitForPreviews(dialog, 1)
    expect(onClose).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/life-plan/__tests__/components/note-form-modal.test.tsx`
Expected: FAIL đúng test mới — `expected "spy" to not be called at all, but actually been called 1 times` (`onClose` chạy ngay khi Esc, form đóng không hỏi); các test khác xanh.

- [ ] **Step 3: Tính `compressing` vào `dirty`**

Trong `src/features/life-plan/components/note-form-modal.tsx`, thay đoạn:

```tsx
  const dirty =
    dayText !== initial.dayText ||
    title !== initial.title ||
    content !== initial.content ||
    planId !== initial.planId ||
    kept.map((image) => image.id).join(",") !== initial.imageIds ||
    picked.length > 0
```

bằng:

```tsx
  // Ảnh vừa chọn còn đang thu nhỏ (chưa hiện trong form) cũng là thay đổi chưa lưu — đóng lúc này là mất ảnh đó.
  const dirty =
    dayText !== initial.dayText ||
    title !== initial.title ||
    content !== initial.content ||
    planId !== initial.planId ||
    kept.map((image) => image.id).join(",") !== initial.imageIds ||
    picked.length > 0 ||
    compressing
```

và thay đoạn:

```tsx
              detail={
                picked.length
                  ? `Chữ vừa viết và ${picked.length} ảnh mới chọn sẽ mất.`
                  : note
                    ? "Những gì vừa sửa sẽ mất, ghi chép giữ như trước."
                    : "Chữ vừa viết sẽ mất."
              }
```

bằng:

```tsx
              detail={
                compressing
                  ? "Chữ vừa viết và các ảnh mới chọn sẽ mất."
                  : picked.length
                    ? `Chữ vừa viết và ${picked.length} ảnh mới chọn sẽ mất.`
                    : note
                      ? "Những gì vừa sửa sẽ mất, ghi chép giữ như trước."
                      : "Chữ vừa viết sẽ mất."
              }
```

Trong `README.md`, hàng `/life-plan`, thay đoạn:

```
(chữ, ngày, kế hoạch gắn, ảnh thêm/bỏ)
```

bằng:

```
(chữ, ngày, kế hoạch gắn, ảnh thêm/bỏ — kể cả ảnh vừa chọn còn đang thu nhỏ)
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/life-plan`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

```bash
git add src/features/life-plan/components/note-form-modal.tsx src/features/life-plan/__tests__/components/note-form-modal.test.tsx README.md
git commit -m "fix: ask before closing the note form while a picked photo is still shrinking"
```

---

### Task 6: Checkpoint — kiểm tra toàn bộ nhánh

**Files:** không sửa file nào (chỉ sửa nếu 1 bước dưới đây báo lỗi — khi đó quay về đúng task gây lỗi, sửa, chạy lại test của task đó, commit `fix: ...` riêng).

- [ ] **Step 1: Kiểm kiểu**

Run: `npx tsc --noEmit`
Expected: không in lỗi nào (exit 0).

- [ ] **Step 2: Lint và định dạng**

Run: `npm run lint` rồi `npm run format:check`
Expected: 0 error, 0 warning mới; "All matched files use Prettier code style!".

- [ ] **Step 3: Toàn bộ test**

Run: `npm run test`
Expected: PASS toàn bộ suite — gồm 13 test mới của plan: 3 `life-plan-calculations`, 2 `note-photos`, 4 `life-plan-view`, 3 `use-life-plan`, 1 `note-form-modal`.

- [ ] **Step 4: Tự review diff**

Run: `git diff developer --stat` rồi `git diff developer -- src/ README.md`
Kiểm: không chỗ nào ghi `life-plan-data` ngoài `setStoredLifePlan`; `note-photos.ts` chỉ đọc storage; `removePhotos` chỉ còn dùng để xoá lại ảnh vừa tải lên khi lưu hỏng; `addNote`, `removeNote`, `local-only.ts` không đổi.

### Kiểm tra tay

Chạy `npm run dev`, đăng nhập như thường. **`.env.local` mang khoá Cloudinary thật** — ảnh tải lên khi bấm thử vào thư mục `life-plan/development` của tài khoản thật; mục 7 xoá hết ảnh thử. Máy phải có khoá đồng bộ (Cài đặt) và nút "Thêm ảnh" không bị khoá. Trước khi bắt đầu, vào **Cài đặt → Xuất file JSON** (file A — sao lưu dữ liệu thật). "Tab A"/"Tab B" = 2 tab cùng trình duyệt, cùng địa chỉ app.

1. **Tạo 2 ghi chép dùng chung ảnh (đúng đường lỗi cũ)**
   - `/life-plan` → "Thêm ghi chép": tiêu đề "Thử ảnh chung", thêm 2 ảnh → Lưu. Ghi lại số "Ảnh đã dùng: … MB" ở đầu trang.
   - Cài đặt → Xuất file JSON (file B). Quay lại `/life-plan`, sửa "Thử ảnh chung" đổi tiêu đề thành "Thử ảnh chung (sửa)" → Lưu.
   - Cài đặt → Nhập từ file → chọn file B → hộp hỏi có nút "Nạp và giữ" (ghi chép "(sửa)" chỉ có trên máy) → bấm "Nạp và giữ".
   - `/life-plan`: có cả "Thử ảnh chung" và "Thử ảnh chung (sửa)", cùng 2 ảnh.
2. **"Ảnh đã dùng"** đúng bằng số đã ghi ở mục 1 (2 ảnh chung tính 1 lần). Lỗi cũ để so: tăng thêm đúng phần của 2 ảnh đó.
3. **Bỏ ảnh khi sửa**
   - Sửa "Thử ảnh chung (sửa)" → "Bỏ ảnh 1" → Lưu: không có toast lỗi; "Thử ảnh chung" vẫn đủ 2 ảnh.
   - Chứng minh ảnh còn trên Cloudinary (không chỉ trong cache): DevTools → Application → IndexedDB → xoá database `life-plan-images`, tải lại trang. "Thử ảnh chung" tải lại đủ 2 ảnh. Lỗi cũ để so: ảnh 1 hiện ô "không tải được".
4. **Xoá ghi chép**
   - Bấm xoá "Thử ảnh chung (sửa)": hộp "Xoá ghi chép?" ghi `Xoá ghi chép "Thử ảnh chung (sửa)" ngày … sẽ không thể hoàn tác.` — không nhắc ảnh (ảnh còn lại của nó "Thử ảnh chung" vẫn dùng). Bấm "Xoá" → toast "Đã xoá ghi chép …".
   - Xoá lại database `life-plan-images`, tải lại: "Thử ảnh chung" vẫn đủ 2 ảnh.
5. **Sửa ở 2 tab**
   - Tab A và Tab B cùng mở `/life-plan`. Tab A: sửa "Thử ảnh chung", đổi tiêu đề thành "Thử ảnh chung 2" (để form mở).
   - Tab B: sửa "Thử ảnh chung" → thêm 1 ảnh → Lưu (3 ảnh).
   - Tab A: bấm Lưu. Cả 2 tab (Tab B tự đọc lại): ghi chép tên "Thử ảnh chung 2" với đủ 3 ảnh. Lỗi cũ để so: ảnh Tab B vừa thêm biến mất khỏi ghi chép.
6. **Esc lúc ảnh đang thu nhỏ**
   - "Thêm ghi chép" → "Thêm ảnh" → chọn 1 ảnh chụp lớn (vài MB; nếu máy thu nhỏ quá nhanh, bật DevTools → Performance → CPU 6× slowdown). Ngay khi hiện "Đang thu nhỏ ảnh…", bấm Esc: form không đóng mà hỏi "Bỏ ghi chép đang soạn?" kèm "Chữ vừa viết và các ảnh mới chọn sẽ mất."
   - "Tiếp tục soạn": ảnh hiện ra khi thu nhỏ xong. Huỷ → "Bỏ ghi chép". Lỗi cũ để so: Esc đóng form ngay, ảnh mất không hỏi.
7. **Dọn và trả dữ liệu thật về như cũ**
   - Xoá "Thử ảnh chung 2": hộp ghi "cùng 3 ảnh của nó trên Cloudinary" → "Xoá" → toast "Đã xoá ghi chép …" (3 ảnh thử rời Cloudinary).
   - **Cài đặt → Nhập từ file** → chọn file A (gốc) → "Thay dữ liệu". Mở `/life-plan`: ghi chép, kế hoạch như trước khi kiểm.

Xong cả 7 mục → báo lại để chủ repo duyệt, merge `fix/life-plan-shared-photos` vào `developer` rồi mới tách nhánh cho Plan 3 (`fix/storage-write-guards`).
