# CLAUDE.md
@AGENTS.md

## 1. Tech Stack

| Technology | Purpose |
| --- | --- |
| Next.js 16.3.0 (App Router, Turbopack) | Framework |
| React 19.2.8 (canary) | UI library |
| TypeScript 5 | Ngôn ngữ |
| Tailwind CSS v4 | Styling |
| react-hook-form + Zod (`@hookform/resolvers`) | Form & validation |
| Zustand | State |
| ESLint 9 + Prettier | Lint & format (`src/` đúng định dạng Prettier: không chấm phẩy, dòng 120 ký tự; `endOfLine: auto` vì Git trên Windows bật `core.autocrlf` checkout ra CRLF — repo vẫn lưu LF) |
| Husky | Git hooks (pre-commit chạy lint + kiểm định dạng, pre-push chạy toàn bộ test) |

## 2. Cấu trúc thư mục

Toàn bộ source code nằm trong `src/`, tách khỏi file config ở gốc repo (`tsconfig.json`, `next.config.ts`, `package.json`...). `public/` (asset tĩnh) và `content/` (dữ liệu JSONL, không phải code) vẫn ở gốc — Next.js bắt buộc `public/` ở gốc, `content/` là dữ liệu nên tách khỏi `src/`.

```
src/
├── app/         # routing thuần — không business logic, mỗi page.tsx là shell mỏng
├── features/    # business logic thật của từng feature (xem mục 3)
├── components/  # UI dùng chung ≥ 2 feature (xem mục 4)
├── lib/         # helper + data layer dùng chung ≥ 2 feature (vd. cn(), lib/finance/) — xem mục 3
└── test/        # setup file cho Vitest
```

`@/*` trong `tsconfig.json` trỏ vào `./src/*`.

## 3. Feature Rules (feature-sliced)

- Mỗi feature = 1 folder trong `src/features/[feature-name]/`, tên khớp route segment gọi nó (`src/features/login/` ↔ `src/app/login/`).
- **Tên folder/file/component trong code luôn tiếng Anh** — kể cả route segment trong `src/app/` (URL tiếng Anh, vd. `/login`, không phải `/dang-nhap`). Nội dung hiển thị cho người dùng (label, message lỗi, `metadata.title`, copy...) vẫn viết tiếng Việt bình thường — quy tắc này chỉ áp dụng cho tên định danh, không áp dụng cho text.
- `src/app/[route]/page.tsx` **chỉ là shell mỏng**: import component từ `src/features/[feature-name]/` (qua barrel `index.ts`) và render, cộng metadata/layout tĩnh riêng của route đó. Không viết business logic (state, validate, gọi API) trực tiếp trong `page.tsx`.
- `src/app/(app)/error.tsx` (1 trang văng lỗi — sidebar vẫn còn) và `src/app/global-error.tsx` (lỗi ở chính root layout — tự có `<html>`/`<body>`, tự nạp `globals.css`) cũng là shell mỏng: chỉ render `AppError` từ `src/components/app-error.tsx` và chuyển prop `retry` của Next 16.3 (xem `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md`).
- Khung file chuẩn trong 1 feature — **chỉ tạo file nào thực sự cần**, không tạo file rỗng cho đủ bộ:
  ```
  src/features/[feature-name]/
  ├── index.ts        # barrel — export những gì route/feature khác cần dùng
  ├── types.ts          # kiểu dữ liệu domain viết tay, không gắn 1 form cụ thể (vd. entity, enum trạng thái)
  ├── schemas.ts         # Zod schema + type suy ra từ schema (vd. giá trị form, input tạo/sửa)
  ├── api.ts               # gọi API (khi có backend thật)
  ├── actions.ts            # Server Actions (khi có backend thật)
  ├── hooks/
  │   └── use-[name].ts
  ├── components/
  │   └── [name]-form.tsx
  └── __tests__/             # mirror cấu trúc bên trong, không colocate cạnh file nguồn
      └── components/
          └── [name]-form.test.tsx
  ```
- Dùng ở ≥ 2 feature → đưa lên `src/components/` (UI) hoặc `src/lib/` (helper, data layer) ở gốc `src/`, không để trong 1 feature. Data layer của 1 domain mà ≥ 2 feature đọc/ghi (`types.ts`, `*-storage.ts`, `*-calculations.ts`, hook `use-*.ts`) nằm chung 1 thư mục `src/lib/<domain>/` — hiện có `finance`, `budget`, `goals`, `journal`, `study`, `net-worth`, `settings`, `work`, `life-plan`, `backup` — test ở `src/lib/__tests__/<domain>/`. Feature không import từ feature khác (kể cả qua barrel); `src/components/` và `src/lib/` không import `src/features/`; chỉ code trong `src/app/` import feature, và chỉ qua barrel `index.ts`.
- **Hook đọc/ghi localStorage** (`use-finance`, `use-budget`, `use-journal`, `use-study`, `use-settings`, `use-net-worth-history`, `use-car-goal-fund`, `use-work`, `use-life-plan`...): (1) gọi `useStorageSync(KEY, reload)` từ `@/lib/use-storage-sync` để tự đọc lại khi tab khác hoặc nơi khác trong app ghi cùng key — `reload` phải ổn định (`useCallback(..., [])` hoặc hàm cấp module) và chỉ đọc, không bao giờ ghi; (2) mỗi lần ghi dựng từ bản đọc tươi `getStored*()` (hoặc ref được `reload` cập nhật đồng bộ), không dựng từ `state` trong closure; (3) mọi lần ghi localStorage đi qua `setStored*()` (đã gọi `notifyDataChanged()`) — ghi thẳng `localStorage.setItem` thì phải tự gọi `notifyDataChanged()` ngay sau. (4) mảng đọc từ localStorage hoặc từ 1 bản sao (file/cloud) parse bằng zod theo TỪNG phần tử qua `safeArray` từ `@/lib/safe-array` — phần tử hỏng chỉ bị bỏ riêng nó, không kéo cả mảng về `[]`; mỗi domain có đúng 1 hàm `parse*` dùng chung cho đọc máy lẫn `parseImportPayload`. (5) ghi storage TRƯỚC rồi mới đổi state/ref — ghi lỗi (bộ nhớ đầy) thì màn hình và ref vẫn khớp đúng thứ đang lưu; `replace*` (khôi phục bản sao / xoá dữ liệu ở Cài đặt) để lỗi văng ra cho nơi gọi trả mọi key về như cũ. (6) lần ghi không do người dùng bấm — trong effect, timer, `visibilitychange`/`pagehide`, lúc mở trang, hay trong updater của `setState` — không bao giờ để lỗi văng ra React (lỗi trong effect/render làm sập cả trang): bọc `try/catch`; dữ liệu phụ tự tính lại được (điểm tài sản hằng ngày, lịch ôn seed, đồng hồ Pomodoro, nháp, trạng thái sao lưu) thì bỏ qua im lặng, thao tác của người dùng chạy trong effect (mini-game chấm từ) thì báo `toast.error` với 1 `id` cố định để không chồng toast. Ngoại lệ của (1): bản nháp đang gõ dở (`journal-draft`) cố ý KHÔNG theo dõi qua `useStorageSync` — nháp của tab khác đè lên chữ đang gõ ở tab này là mất chữ; chỉ đọc 1 lần lúc mở trang.
- **Tham chiếu tới quỹ tiết kiệm, thẻ tín dụng, cửa hàng vàng/bạc đi theo id, không theo tên.** Mỗi mục có `id: EntityId` (`src/lib/entity-id.ts`): mục mới lấy `newEntityId()` trong hook (không dùng `nextId` — xoá mục có id lớn nhất rồi tạo mới sẽ lấy lại đúng id đó, mục mới nhận nhầm lịch sử của mục đã xoá); mục lưu trước khi có id nhận `legacyEntityId(tên)` lúc parse qua `withEntityIds`, gọi SAU `dedupeNames`. Bản ghi trỏ tới các mục đó (lần tất toán, lần bán vàng/bạc, khoản chi gắn thẻ, mục tiêu mua xe) lưu id; tham chiếu cũ theo tên đổi sang id ngay trong hàm `parse*` của key chứa nó — không ghi gì lúc mở trang. Đổi tên / xoá chỉ ghi đúng key của mục đó, không ghi chéo sang key khác; "đã xoá" = id `null` hoặc không còn mục nào mang id đó — tên để hiện lấy qua `resolveFundRef` (`src/lib/finance/fund-ref.ts`) và `linkedCard`/`cardLinkLabel` (`src/lib/budget/card-link.ts`), không đọc thẳng tên chụp lúc ghi. Hàm sửa/xoá/trả/đặt giá của hook nhận id; state "đang sửa / đang trả" của component giữ id, hộp xác nhận xoá giữ bản chụp cả mục — mục bị đổi tên ở tab khác trong lúc hộp mở vẫn là mục đó. Tên vẫn không được trùng trong cùng 1 danh sách (form báo đỏ, hook toast). Ngoại lệ: lần mua vàng/bạc vẫn trỏ cửa hàng theo tên (`store`) — cùng key `finance-data` nên đổi tên cửa hàng đổi luôn `store` trong cùng 1 lần ghi, và xoá cửa hàng bị chặn khi còn lần mua.
- Layout/sidebar dùng chung toàn app (route group `(app)`) không phải "feature" — không áp dụng quy tắc này.

## 4. Component Rules

- **`src/components/ui/`**: component nền lấy từ shadcn/ui (`npx shadcn add ...`), sở hữu trực tiếp trong repo, custom qua CVA variant để khớp token `--ob-*` (màu, radius, spacing) — không dùng nguyên bản mặc định của shadcn. CLI shadcn 4.x cài thêm package npm `cn` và import `cn` từ đó: bỏ package (hoàn tác `package.json`/`package-lock.json`), đổi import về `@/lib/utils` như các component có sẵn.
- **`src/components/ob/`**: component đặc thù của Orange Banana không có primitive shadcn tương ứng (`Figure`, `Streak`...) — viết từ đầu, style bằng token `--ob-*`.
- Tên file kebab-case khớp tên component PascalCase — ví dụ `button.tsx` export `Button`.
- Mọi `<button>` mặc định có `cursor: pointer` (reset global trong `src/app/globals.css`, đặt trong `@layer base` để `disabled:cursor-not-allowed` ở utilities layer vẫn override đúng) — không cần set `cursor-pointer` tay ở từng component.
- `Card` là container (`[container-type:inline-size]` trong `cardVariants`): bố cục bên trong Card (số cột lưới, cỡ chữ) theo bề rộng của chính Card — biến thể container query `@xs:`/`@md:`/`@xl:` (bề rộng nội dung Card ≥ 320/448/576px) hoặc đơn vị `cqi` — thay vì breakpoint màn hình `sm:`/`md:`/`lg:`, vì cùng 1 màn hình 1 Card có lúc chung hàng với Card khác, có lúc chiếm cả hàng. Phần tử cần đo theo 1 vùng hẹp hơn Card (vd. cột số cạnh icon ở `PillarCard`) thì bọc trong 1 div `[container-type:inline-size]` riêng.
- Server Component là mặc định; chỉ thêm `'use client'` khi thật sự cần state/event/browser API.
- Định nghĩa `interface`/`type` riêng cho props, không dùng `any`.

## 5. Git Workflow

`developer` là branch nền — không commit trực tiếp lên `developer`/`main`, luôn tách branch mới trước khi bắt đầu task mới. Loại branch/commit: `feat`, `fix`, `change`, `chore`, `docs`, `refactor`.

### Branch Naming

```
feat/shadcn-setup
fix/login-redirect
change/sidebar-spacing
chore/update-deps
docs/tech-stack-section
refactor/auth-flow
```

### Commit Messages

```
feat: add shadcn button component
fix: correct login redirect loop
change: adjust sidebar spacing
docs: update tech stack section
```

### PR Requirements

- ✅ Một task một branch/PR, không gộp việc không liên quan
- ✅ `npm run lint` và `npm run format:check` sạch (Husky pre-commit đã tự chặn nếu lỗi; `npm run format` để định dạng lại `src/`)
- ✅ Cập nhật `CLAUDE.md` nếu thay đổi ảnh hưởng tới quy ước hoặc tech stack
- ✅ Báo lại để duyệt trước khi merge vào `developer`

## 6. Testing

- **Test framework: Vitest** + React Testing Library cho component test — đã cài (`npm run test` = `vitest run`), setup file ở `src/test/setup.ts`.
- Test nằm trong `__tests__/` con của feature, mirror cấu trúc bên trong (`src/features/[ten]/__tests__/components/[ten]-form.test.tsx`) — xem mục 3. Code dùng chung đặt test cạnh nhánh thư mục của nó: `src/lib/__tests__/<domain>/`, `src/components/__tests__/ob/` (hoặc `ui/`).
- **Quy trình trước khi commit**: viết test cho phần vừa thêm/sửa → chạy test → tự review lại diff → commit.
- **Trước khi push**: chạy lại toàn bộ test suite — hook `pre-push` (Husky) tự chạy `npm run test` và chặn push nếu có test đỏ.
