# Đồng bộ đám mây không lẫn bản, kết quả về muộn không ghi đè, Hoàn tác và "máy trống" đúng (Plan 5) Implementation Plan

> **Cho agent thực thi:** làm lần lượt từng task theo thứ tự, mỗi step là 1 checkbox (`- [ ]`); có skill superpowers:subagent-driven-development hay superpowers:executing-plans thì dùng.

**Nhánh:** `fix/sync-races` (tách từ `developer` sau khi Plan 4 `fix/study-game-grading` đã merge — chuỗi: 1 `fix/work-done-dates` → 2 `fix/life-plan-shared-photos` → 3 `fix/storage-write-guards` → 4 `fix/study-game-grading` → **5 plan này** → 6 `fix/finance-budget-integrity`).

**Goal:** "Bản cũ" trên đám mây luôn cất đúng bản vừa bị thay (không bao giờ cất nhầm bản mới vào mã của bản cũ); lần tải lên đầu tiên không âm thầm thay bản máy khác vừa tải lên; tải lên / tải xuống / danh sách bản cũ về sau "Xoá toàn bộ dữ liệu" (hay sau khi đóng bảng "Bản cũ") bị bỏ, để máy vừa trống không thể ghi đè đám mây mà không được hỏi; "Hoàn tác" không biến mất chỉ vì tab Tổng quan tự ghi lịch sử tài sản; máy chỉ có tiến độ ôn từ / điểm mini-game không còn bị coi là "chưa có dữ liệu".

**Architecture:** `POST /api/sync` thôi dùng `copy()` (chép bản ĐANG có lúc chép): đọc nội dung bản hiện tại bằng `get(..., { useCache: false })`, `head` lại để chắc ETag chưa đổi, rồi mới `put` đúng nội dung đó vào `sync/history/<mốc ms>.json`; lần tải lên đầu dùng `allowOverwrite: false` và khi `put` lỗi thì `head` lại để biến "máy khác vừa tải lên" thành 409 (không đoán theo lớp lỗi). `GET /api/sync` giữ thứ tự head → get (đã an toàn theo hợp đồng `useCache: false`), thêm test ghim điều kiện đó. Trong `useDataManagement`: 1 bộ đếm `wipesRef` (tăng ở `wipeData`) và 1 bộ đếm `versionsRequestRef` (tăng ở mỗi lần mở / đóng "Bản cũ" và ở `wipeData`) — kết quả mạng của thế hệ cũ bị bỏ; điều kiện hết hạn "Hoàn tác" so trên `UNDO_WATCHED_KEYS` (mọi key trừ `net-worth-history`) nhưng hoàn tác vẫn trả cả key đó về. `isSnapshotEmpty` đếm thêm từ đã chấm ôn thật, điểm cao và chuỗi ngày chơi mini-game.

**Tech Stack:** Next.js 16.3 App Router (route handler), React 19.2, TypeScript, `@vercel/blob` 2.8.0, Vitest + React Testing Library (jsdom) — không thêm dependency nào.

**Spec:** Không có spec riêng — nguồn là các phát hiện của lần đọc toàn bộ source ngày 2026-12-26, liệt kê ở `## Phạm vi`.

## Global Constraints

- Nhánh `fix/sync-races` tách từ `developer` **sau khi** Plan 4 đã merge. 1 commit/task, message theo CLAUDE.md (`fix:` / `test:` / `refactor:`) cộng dòng attribution mà phiên thực thi yêu cầu. Tự review `git diff` của task trước mỗi commit. Không commit thẳng lên `developer`/`main`, không `git push` khi chủ repo chưa yêu cầu.
- Không thêm dependency. Không đổi định dạng bản sao (`EXPORT_VERSION` giữ `1`), không đổi giao thức client ↔ `/api/sync` (header `X-Sync-Base-Etag`, `X-Sync-Force`, `X-Sync-Etag`, body 409 `{ error, conflict: true, cloudUploadedAt }` giữ nguyên). Không đụng `src/features/settings/local-only.ts`.
- Tên file/biến/test tiếng Anh; chữ hiển thị tiếng Việt đúng nguyên văn trong plan.
- **Mọi chỗ sửa neo bằng đoạn code hiện có được trích nguyên văn ("Tìm đoạn … thay bằng …"), không bao giờ theo số dòng.** Số dòng ở `## Phạm vi` chỉ để định hướng, đúng tại `docs/data-integrity-plans` ngày 2026-12-26 — trước khi Plan 1–4 merge. Trước khi sửa 1 file, đọc lại TOÀN BỘ file đó; đoạn neo không còn khớp từng ký tự (vì plan trước đã sửa) thì tìm đúng chỗ tương đương, giữ nguyên logic plan trước đã thêm, rồi mới áp thay đổi — không dán đè.
- Lúc viết, toàn bộ đoạn neo + code + test của Task 1–6 đã được áp thử lên 1 bản sao của code hiện tại (trước Plan 1–4, ngoài repo): mỗi Step 2 fail đúng các test ghi trong plan, mỗi Step 4 pass, cả suite xanh (199 file / 2593 test), `eslint` và `prettier --check` sạch trên 6 file sửa. Sau khi Plan 1–4 merge thì các con số đó có thể khác — tin vào kết quả chạy thật.
- Next.js 16 có breaking changes. Plan này không dùng API Next mới — route handler giữ nguyên `NextRequest`/`NextResponse` như hiện có. Nếu buộc phải dùng API route handler khác, đọc `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` trước (route handler không cache mặc định — đã đọc).
- Mọi option `@vercel/blob` phải đối chiếu `node_modules/@vercel/blob` (2.8.0) — xem `## Ghi chú SDK` bên dưới, có trích file/type. Không dùng option nào ngoài danh sách đó mà chưa tự đọc lại.
- Test đặt trong `__tests__/` mirror cấu trúc, theo đúng pattern file bên cạnh:
  - `src/app/api/sync/__tests__/route.test.ts`: `vi.mock("@vercel/blob", …)` sẵn có (mỗi hàm là `vi.fn()`, `afterEach` gọi `mockReset()` cho `copy, del, get, head, list, put`).
  - `src/features/settings/__tests__/hooks/use-data-management.test.ts`: `vi.mock("../../api")`, `renderHook` + `act`, `window.localStorage.clear()` trong `beforeEach`. File này **không** reset mock giữa các test → test mới luôn dùng `mockReturnValueOnce` / `mockResolvedValueOnce`. "Tab khác" = ghi thẳng `window.localStorage` rồi `window.dispatchEvent(new StorageEvent("storage", { key }))` trong `act`.
- Chạy từng file test bằng `npx vitest run <path>`; toàn bộ test, lint, `format:check`, `tsc` chỉ chạy ở task checkpoint (Task 7). Husky pre-commit chạy `npm run lint` + `npm run format:check`: lỗi định dạng thì `npx prettier --write <file>` rồi `git add` lại — không bao giờ `--no-verify`.
- Mọi task commit ngay khi test của task xanh và đã tự review `git diff` — **không dừng giữa plan** chờ chủ repo. Mọi thứ chủ repo phải tự bấm nằm ở "Kiểm tra tay" (cuối plan). Nhánh chỉ merge vào `developer` sau khi chủ repo chạy xong "Kiểm tra tay" và duyệt.
- **⚠️ CẢNH BÁO — `.env.local` mang `SYNC_SECRET` và `BLOB_READ_WRITE_TOKEN` THẬT.** `npm run dev` thường đọc `.env.local`, nên bấm "Tải lên" từ máy dev là GHI ĐÈ bản đồng bộ thật trên đám mây (bản thật bị đẩy vào "Bản cũ", điện thoại thì bị hỏi xung đột ở lần tải lên sau). Khi kiểm tra tay:
  - phần có gọi `/api/sync` (Tải lên, Tải xuống, Bản cũ) chỉ chạy trên **1 Blob store riêng để thử**, dev server chạy với biến môi trường của phiên trỏ vào store đó (Next đọc `process.env` trước `.env.local` — `node_modules/next/dist/docs/01-app/02-guides/environment-variables.md`), trong **cửa sổ ẩn danh** với secret thử;
  - phần còn lại chỉ dùng **xuất/nhập file trong cửa sổ ẩn danh, không dán secret** (3 nút đồng bộ bị khoá khi chưa có secret).
  - Không sửa `.env.local`, không chạy `vercel env pull` (lệnh đó ghi đè `.env.local`), không gắn store thử vào project đang deploy.
  - Agent thực thi không tự chạy phần cần store riêng — chỉ chủ repo có token đó.

## Ghi chú SDK (`@vercel/blob` 2.8.0 — đã đọc trong `node_modules/@vercel/blob`)

1. `get(pathname, { access: "private", useCache: false })` (`dist/index.js`, hàm `get`): với `access: "private"` và `useCache === false` thì thêm `?cache=0` vào link blob rồi `fetch` thẳng. Doc `GetCommandOptions.useCache` (`dist/index.d.ts`): "When false, fetches directly from origin storage, guaranteeing the latest content at the cost of slower reads." Trả `null` khi 404; 200 → `{ statusCode: 200, stream, headers, blob }` (`GetBlobResult`); lỗi khác → ném `BlobError`.
2. `GetBlobResultBlobBase.etag` (`dist/index.d.ts`) **không có doc**, và được đọc từ header HTTP của chính response (`etag: response.headers.get("etag") || ""`); `blob.uploadedAt` lấy từ header `last-modified` (chỉ tới giây).
3. `head(pathname)` (`dist/index.js`, hàm `head`) gọi Blob API (`requestApi`), trả `uploadedAt: new Date(response.uploadedAt)` (tới mili giây — là mã bản cũ hiện tại) và `etag: response.etag`. Doc `HeadBlobResult.etag`: "The ETag of the blob. Can be used with `ifMatch` for conditional writes." (cùng câu cho kết quả của `list`/`copy`/`put`). Không chỗ nào trong SDK nói ETag của `get` (mục 2) là cùng chuỗi với ETag này.
4. `put` (`dist/index.js`: `createPutMethod({ allowedOptions: ["cacheControlMaxAge", "addRandomSuffix", "allowOverwrite", "contentType", "ifMatch"] })`; options là `CommonCreateBlobOptions` trong `dist/create-folder-BM6BTlko.d.ts`):
   - `allowOverwrite`: "Allow overwriting an existing blob. By default this is set to false and will throw an error if the blob already exists." (`@defaultvalue false`)
   - `ifMatch`: "Only perform the operation if the blob's current ETag matches this value. … If the ETag doesn't match, a `BlobPreconditionFailedError` will be thrown."
   - `createPutHeaders` (`dist/chunk-YYMLUMXS.js`): `ifMatch` → header `x-if-match`, kèm `x-allow-overwrite: 1` nếu `allowOverwrite` không truyền; `ifMatch` + `allowOverwrite: false` → ném `BlobError("ifMatch and allowOverwrite: false are contradictory…")`; `allowOverwrite: false` → `x-allow-overwrite: 0`.
   - `PutBlobResult` có `etag`, **không** có `uploadedAt`.
5. Lỗi (`getBlobError` trong `dist/chunk-YYMLUMXS.js`): `precondition_failed` → `BlobPreconditionFailedError`; `not_found` → `BlobNotFoundError`; `bad_request` → `BlobError(message)`; mã lạ → `BlobUnknownError`. **Không có lớp lỗi / mã riêng cho "đường dẫn đã có blob"** (tìm "already exist" trong `dist/*.js` không ra gì) → route không được dựa vào lớp lỗi hay chữ của message. `requestApi` thử lại (async-retry, `VERCEL_BLOB_RETRIES`, mặc định 10) chỉ khi mã là `unknown_error` / `service_unavailable` / `internal_server_error`; mã khác ném ngay.
6. `copy(from, to, options)` (`dist/index.js`, hàm `copy`; `CopyCommandOptions = CommonCreateBlobOptions` trong `dist/index.d.ts`): `PUT ?pathname=<to>&fromUrl=<from>`, gửi `x-if-match` khi có `ifMatch`. Doc `ifMatch` dùng chung với `put` ("the blob's current ETag"; ở `putImage`/`putFromUrl` còn ghi "Implies allowOverwrite") — tức là điều kiện trên blob **đích**, không ghim được phiên bản **nguồn** đang được chép. `copy` chép bản nguồn như nó đang là lúc chép.

## Quyết định cần duyệt

### 1. Lấy ETag (và nội dung bản hiện tại) từ đâu ở `POST` / `GET /api/sync`?

Phân tích (mỗi bản tải lên mang `exportedAt` riêng nên mỗi lần ghi ra ETag khác):

- `POST` hiện tại: `head` → so ETag → `copy` bản hiện tại vào lịch sử → `put` kèm `ifMatch`. Máy khác ghi chen giữa `head` và `copy` thì `copy` chép bản **mới** vào mã của bản **cũ** (`allowOverwrite: true`), rồi `put` của máy này bị 409 — bản cũ mất hẳn khỏi lịch sử. Đó đúng là bản hộp xung đột hứa "vẫn lấy lại được ở "Bản cũ"" (vd. khi máy kia vừa "Vẫn tải lên" đè nó). **Nguy hiểm, cần sửa.**
- `GET` hiện tại: `head` (ETag) → `get` (nội dung, `useCache: false`). Máy khác ghi chen giữa thì nội dung **mới hơn** ETag → máy này nạp bản mới mà nhớ ETag cũ → lần tải lên sau bị hỏi thừa 1 lần (409 giả); chọn "Tải xuống trước" hay "Vẫn tải lên" đều không mất phần của máy kia (máy này đã có nó). **Không nguy hiểm.** Nguy hiểm là chiều ngược lại — nội dung **cũ hơn** ETag (đọc `get` trước `head`, hay `get` trả bản cache cũ): máy này nạp bản cũ mà nhớ ETag mới → lần tải lên sau qua được kiểm ETag và âm thầm thay phần máy kia vừa thêm. Hiện chặn được nhờ đúng 2 điều: `head` trước `get`, và `useCache: false` (Ghi chú SDK 1). Thứ tự đã có test ghim; `useCache: false` thì chưa.

- **A. Dùng ETag mà `get` trả kèm nội dung ở cả 2 route** — `POST`: `get` bản hiện tại (nội dung + `blob.etag`), so `blob.etag` với ETag gốc, `put` nội dung đó vào lịch sử, rồi `put` bản mới kèm `ifMatch: blob.etag`; `GET`: gửi `blob.etag` làm `X-Sync-Etag`, bỏ `head`. Ít lệnh gọi nhất, ETag luôn đi cùng đúng nội dung. Nhưng ETag của `get` là header HTTP của link blob (Ghi chú SDK 2), còn `ifMatch` và ETag gốc máy đang giữ (từ `put` / `head`) là ETag của Blob API (Ghi chú SDK 3) — SDK không nói 2 thứ là cùng chuỗi. Khác dạng (ngoài ngoặc kép / `W/` mà `sameEtag` đã bỏ) thì: mọi lần tải lên sau 1 lần tải lên đều bị 409, và `put` kèm `ifMatch` có thể luôn bị từ chối — kể cả khi bấm "Vẫn tải lên" → đồng bộ hỏng hẳn. Thêm nữa, mã bản cũ phải lấy từ `blob.uploadedAt` (tới giây) → 2 lần tải lên trong cùng 1 giây cho 2 bản cũ trùng mã, bản sau đè bản trước trong lịch sử — vẫn cần thêm `head` để lấy mốc mili giây. Chỉ kiểm được trên store thật (Kiểm tra tay A.6).
- **B. Giữ ETag của Blob API; `POST` đọc nội dung rồi `head` lại để kiểm; `GET` giữ head → get và ghim `useCache: false` bằng test** — `POST`: `head` → so ETag → `get` (`useCache: false`) → `head` lại: ETag vẫn như cũ thì nội dung vừa đọc đúng là bản đó → `put` vào `sync/history/<mốc ms của head>.json` → `put` bản mới kèm `ifMatch` (ETag của `head`, có doc "Can be used with `ifMatch`"). ETag đổi giữa chừng → 409, chưa đụng lịch sử. Không dựa vào điều gì SDK không ghi. Thêm 1 `get` + 1 `head` mỗi lần tải lên (khi đám mây đã có bản). `GET` không đổi hành vi (vẫn có thể hỏi thừa 1 lần trong cuộc đua hiếm hoi kể trên).
- **C. Như B, và `GET` thêm head → get → head, đọc lại 1 lần khi 2 lần head khác nhau** — bớt hầu hết 409 giả của `GET`; thêm 1 `head` mỗi lần tải xuống; không thêm an toàn gì (chiều nguy hiểm vẫn chỉ dựa vào `useCache: false`).
- **Khuyên dùng: B** — vì sửa đúng chỗ mất dữ liệu (lịch sử cất nhầm bản) chỉ bằng những gì SDK 2.8.0 có ghi; A đổi 1 bảo đảm có trong doc lấy 1 giả định không có trong doc, và nếu giả định sai thì hỏng cả đồng bộ; C chỉ bớt 1 lần hỏi thừa cần 2 máy thao tác cách nhau dưới ~1 giây. Plan làm B (Task 1 cho `POST`, Task 3 cho `GET`).
  - Nếu chọn A: trước tiên chạy Kiểm tra tay A.6 trên store riêng — `put` / `head` / `get` phải in ra cùng 1 chuỗi ETag (sau khi bỏ ngoặc kép và `W/`); không khớp thì quay về B. Khớp thì: ở Task 1 Step 3.2–3.3, thay `head` đầu tiên của `POST` bằng `get` (giữ `currentSnapshot()` chỉ để lấy `uploadedAt` mili giây cho mã bản cũ), so `sameEtag(read.blob.etag, baseEtag)`, `put` lịch sử bằng chính nội dung đã đọc, `put` bản mới kèm `ifMatch: read.blob.etag`; test ở Task 1 đổi theo (mock `get` trả `blob.etag` = ETag gốc, `ifMatch` mong đợi = ETag đó, bỏ test "refuses with 409 and leaves the history alone when another device uploads while the old copy is being read" — thay bằng test `put` lịch sử xong mà `put` bản mới ném `BlobPreconditionFailedError` vẫn ra 409). Ở Task 3 thay bằng: `GET` bản hiện tại gọi thẳng `get`, `X-Sync-Etag` = `result.blob.etag` (bỏ qua khi là chuỗi rỗng), bỏ `head`; test "returns the stored snapshot text with the ETag read before the content" đổi thành mong đợi `X-Sync-Etag` = `"from-get"` và `head` không được gọi; test "returns 404 when no snapshot has been pushed yet" đổi thành mock `get` trả `null` (bỏ `expect(get).not.toHaveBeenCalled()`).
  - Nếu chọn C: làm Task 1 như plan; ở Task 3 Step 3, khối đọc bản hiện tại của `GET` lặp tối đa 2 lần `meta = await currentSnapshot()` + `readSnapshotText(meta.etag)` (hàm của Task 1); lần nào `text !== null` thì trả nội dung đó kèm `meta.etag`; cả 2 lần đều lệch thì đọc như hiện tại (head trước get). Thêm test: `head` trả lần lượt E1, E2, E2, E2 → `X-Sync-Etag` là E2.

### 2. Lần tải lên đầu tiên (đám mây chưa có bản nào): có chặn ghi đè không?

Hiện `put(..., { allowOverwrite: true })` vô điều kiện khi `head` thấy trống. 2 máy cùng bấm "Tải lên" lần đầu (cả 2 `head` thấy trống) → máy sau âm thầm thay bản của máy trước; bản đó không bao giờ vào "Bản cũ". Máy trước vẫn còn dữ liệu trên máy và lần tải lên sau của nó sẽ bị hỏi (ETag đã khác), nhưng bản đám mây của nó mất.

- **A. `allowOverwrite: false`, `put` lỗi thì `head` lại** — có bản rồi → 409 như mọi xung đột (máy sau thấy "Đám mây đang có 1 bản khác"); chưa có → ném lỗi như cũ. Không đoán theo lớp lỗi (Ghi chú SDK 5). Rủi ro chưa kiểm được trong SDK: nếu máy chủ trả mã `unknown_error` cho trường hợp "đã có blob", SDK thử lại tới 10 lần trước khi ném → riêng lần tải lên bị trùng đó chậm rồi báo "Đồng bộ không thành công" (không mất gì). Kiểm bằng script ở Kiểm tra tay A.5 trên store riêng.
- **B. Giữ nguyên** — chấp nhận rủi ro (cần 2 máy cùng tải lên lần đầu trong cùng khoảng ~1 giây).
- **Khuyên dùng: A** — vì giữ đúng lời hứa của route ("chặn ghi đè bản máy chưa thấy") cả ở lần đầu, chỉ tốn thêm 1 `head` khi `put` đã lỗi; lần tải lên đầu bình thường không đổi gì. Plan làm A (Task 2). Nếu chọn B thì bỏ Task 2 và mục A.5 ở Kiểm tra tay.

### 3. Tải lên / tải xuống / danh sách "Bản cũ" về sau "Xoá toàn bộ dữ liệu"

Hiện: bấm "Tải lên" rồi "Xoá toàn bộ" trước khi máy chủ trả lời → `clearBackupStatus()` chạy trước, rồi kết quả tải lên về và `markBackedUp(...)` ghi lại `cloudEtag` của bản vừa tải lên (chứa dữ liệu trước khi xoá). Lần "Tải lên" kế tiếp từ máy vừa trống khớp ETag đó → **ghi đè đám mây bằng dữ liệu trống mà không hỏi** (bản cũ chỉ còn trong "Bản cũ"). Cùng cơ chế: tải lên bị 409 về muộn mở hộp "Vẫn tải lên" trên máy vừa trống (bấm là ghi đè bằng dữ liệu trống); tải xuống về muộn mở hộp "Thay dữ liệu trên máy này?"; danh sách bản cũ về muộn mở lại bảng "Bản cũ" vừa đóng.

- **A. Bỏ kết quả về muộn** — `wipeData` tăng bộ đếm `wipesRef`; tải lên / tải xuống chụp bộ đếm lúc bắt đầu, về sau mà nó đã đổi thì chỉ tắt "Đang đồng bộ…", bỏ mọi thứ khác. Mỗi lần mở / đóng "Bản cũ" (và `wipeData`) tăng bộ đếm `versionsRequestRef`; chỉ lần mở mới nhất còn đợi mới được hiện danh sách. Lần tải lên đã tới máy chủ vẫn nằm trên đám mây (không thu hồi được) — máy vừa trống chỉ không "nhớ" nó, nên lần tải lên kế tiếp được hỏi trước khi ghi đè. Rời Cài đặt **không** tính: tải lên xong sau khi rời trang vẫn nhớ ETag mới (như hiện nay).
- **B. Khoá "Xoá vĩnh viễn" khi đang đồng bộ** — chặn từ giao diện; phải chờ request xong (không có timeout, mạng treo là chờ lâu); phải truyền `syncing` vào `ResetCard` / `ConfirmWipeModal`; không xử lý được bảng "Bản cũ" mở lại sau khi đóng (vẫn cần phần `versionsRequestRef` của A).
- **C. Huỷ request bằng `AbortController`** — huỷ phía trình duyệt không chặn được lần ghi đã tới máy chủ, nên vẫn phải bỏ kết quả như A; thêm tham số `signal` cho cả 3 hàm của `src/features/settings/api.ts`.
- **Khuyên dùng: A** — vì chặn đúng chỗ gây hại (ghi lại ETag / mở hộp thoại trên máy vừa trống), không đổi giao diện, phủ cả 3 loại kết quả về muộn. Plan làm A (Task 4). Nếu chọn B thì ở Task 4 bỏ `wipesRef` và 3 test "…after the wipe…", thay bằng prop `syncing` cho `ResetCard` (truyền từ `SettingsView`), nút "Xoá vĩnh viễn" `disabled={syncing}`, test ở `src/features/settings/__tests__/components/reset-card.test.tsx`; phần `versionsRequestRef` giữ nguyên.

### 4. "Hoàn tác" và key do app tự ghi

Hiện "Hoàn tác" mất ngay khi bất kỳ key nào trong `UNDO_KEYS` đổi. Có tab Tổng quan đang mở thì tab đó thấy tài chính vừa nạp và tự ghi mốc hôm nay vào `net-worth-history` → "Hoàn tác" biến mất ngay sau khi nạp, dù không ai nhập gì. (Dấu vân tay sao lưu đã cố ý bỏ key này — `FINGERPRINT_KEYS` trong `src/lib/backup/backup-status-storage.ts`.)

- **A. Không xét `net-worth-history` khi quyết định hết hạn, nhưng hoàn tác vẫn trả nó về** — hoàn tác trả lịch sử tài sản về trước lần nạp (bỏ mốc hôm nay vừa tự ghi theo dữ liệu đang được hoàn tác); Tổng quan tự ghi lại mốc hôm nay theo tài chính cũ. Không mất gì người dùng nhập: key này chỉ chứa mốc tự ghi. Mọi key chứa dữ liệu người dùng và `backup-status` vẫn được theo dõi → sửa gì thật thì "Hoàn tác" vẫn mất như cũ.
- **B. Không xét và cũng không trả key này về** — sau hoàn tác, lịch sử tài sản là của bản sao vừa nạp (cộng mốc hôm nay), trái với "trả đúng dữ liệu trước khi nạp".
- **C. Giữ nguyên** — an toàn, nhưng "Hoàn tác" gần như vô dụng khi để tab Tổng quan mở.
- **Khuyên dùng: A** — vì giữ được nút Hoàn tác trong cách dùng thường gặp mà không mở đường xoá nhầm dữ liệu người dùng. Plan làm A (Task 5). Nếu chọn B thì thêm vào Task 5: `undoRestore` xoá `NET_WORTH_HISTORY_KEY` khỏi bản sao của `undo.before` trước khi `restoreRawBackup`, và test mong đợi lịch sử tài sản giữ mốc Tổng quan vừa ghi. Nếu chọn C thì bỏ Task 5.

### 5. Thế nào là "máy có dữ liệu" (`isSnapshotEmpty`)?

Hiện học tập chỉ xét `study.learned`. Máy chỉ có tiến độ ôn từ (vd. chỉ bấm "Quên" / "Khó" — không thêm vào "đã học") hay điểm mini-game bị coi là trống → Tổng quan hiện "Máy này chưa có dữ liệu" / "Khôi phục dữ liệu", nạp vào là mất tiến độ đó; Cài đặt không hiện dòng "Có thay đổi chưa nằm trong bản sao nào.".

- **A. Thêm từ đã chấm ôn thật** (`wordReviews` có `lastReviewedAt !== null`).
- **B. A + điểm cao mini-game > 0 + chuỗi ngày chơi > 0** — đúng những gì ô "Xoá toàn bộ" ở Cài đặt đếm là dữ liệu học tập (`settings-view.tsx`), trừ tick nhiệm vụ.
- **C. B + nhiệm vụ hằng ngày đã tick** — tick tự về "chưa làm" mỗi ngày (`tasksForDay`), nên thẻ Tổng quan đổi qua lại "Sao lưu ngay" ↔ "Khôi phục dữ liệu" theo ngày.
- Mọi phương án đều KHÔNG tính lịch ôn trang Học tự tạo cho từ chưa chấm (`lastReviewedAt: null`, ghi ngay lần đầu mở trang Học).
- **Khuyên dùng: B** — vì điểm / chuỗi mini-game là kết quả người dùng chơi ra, nạp đè là mất; và "dữ liệu học tập" thống nhất với ô xoá dữ liệu. Plan làm B (Task 6). Nếu chọn A thì bỏ 2 dòng `gameHighScores` / `gameStreak` ở Step 3 và 2 `expect` tương ứng ở Step 1; nếu chọn C thì thêm `!study.tasks.some((task) => task.done) &&` và đổi `expect` của trường hợp tick trong test "still reads…" thành `false`.

## Phạm vi

| Phát hiện | Mô tả | Sửa ở |
|---|---|---|
| `sync#1` (lịch sử) | `POST /api/sync` cất bản cũ bằng `copy(SYNC_PATHNAME, …, { allowOverwrite: true })` (`src/app/api/sync/route.ts:119-125`) — chép bản đang có **lúc chép**, không phải bản `head` vừa thấy (`:116`). Máy khác tải lên chen giữa → `sync/history/<mốc bản cũ>.json` chứa nội dung bản mới, bản cũ mất hẳn | Task 1 (Quyết định 1) |
| `sync#1` (lần đầu) | Lần tải lên đầu `put(..., { allowOverwrite: true })` vô điều kiện (`route.ts:132`): 2 máy cùng tải lên lần đầu → máy sau âm thầm thay bản máy trước, bản đó không vào lịch sử | Task 2 (Quyết định 2) |
| `sync#2` | `GET /api/sync` lấy ETag (`head`, `route.ts:44`) và nội dung (`get`, `route.ts:45-48`) bằng 2 lệnh riêng → `X-Sync-Etag` có thể không khớp nội dung. Chiều xảy ra được (nội dung mới hơn ETag) chỉ gây 1 lần hỏi thừa; chiều nguy hiểm bị chặn nhờ `useCache: false` — chưa có test ghim | Task 3 (Quyết định 1) |
| `sync#3` | `pushToCloud` ghi `markBackedUp(... cloudEtag)` (`src/features/settings/hooks/use-data-management.ts:225-227`) cả khi "Xoá toàn bộ" đã `clearBackupStatus()` (`:391`) trong lúc chờ → lần "Tải lên" kế tiếp từ máy vừa trống ghi đè đám mây không hỏi; 409 về muộn mở hộp "Vẫn tải lên" (`:229-230`); tải xuống về muộn mở hộp nạp (`:253`); danh sách bản cũ về muộn mở lại bảng vừa đóng (`:272-280`) | Task 4 (Quyết định 3) |
| `sync#4` | "Hoàn tác" mất ngay sau khi nạp nếu có tab Tổng quan đang mở: Tổng quan tự ghi `net-worth-history` (`src/features/overview/components/overview-view.tsx:116`) mà điều kiện hết hạn so cả key này (`use-data-management.ts:94,175,353`) | Task 5 (Quyết định 4) |
| `sync#5` | `isSnapshotEmpty` chỉ xét `study.learned` (`src/lib/data-transfer.ts:105`): máy chỉ có tiến độ ôn từ / điểm mini-game bị coi là trống → Tổng quan mời "Khôi phục dữ liệu", nạp vào là mất tiến độ; Cài đặt không báo thay đổi chưa sao lưu | Task 6 (Quyết định 5) |

### Ngoài phạm vi (chỉ ghi nhận, không sửa ở plan này)

- "Xuất file JSON" đánh dấu đã sao lưu ngay khi bấm (`use-data-management.ts:297`, `markBackedUp("file", …)` sau `link.click()`), kể cả khi hộp lưu file bị huỷ — `<a download>` không cho biết người dùng có lưu hay không.
- So secret không theo thời gian hằng (`src/lib/sync-auth.ts:10`, so chuỗi bằng `!==`).
- Hộp "Thay dữ liệu trên máy này?" không đếm tiến độ ôn từ / điểm mini-game (`restoreCounts`, `src/lib/data-transfer.ts:217-229`) — nạp vẫn thay chúng mà không hiện con số. Sau Task 6 thì ít nhất Tổng quan không còn mời nạp lên máy đang có tiến độ.
- Mở trang Học lần đầu ở tab khác ngay sau khi nạp (app tự tạo lịch ôn cho từ còn thiếu → ghi `study-progress`) vẫn làm mất "Hoàn tác" — đúng chiều an toàn (mất nút, không mất dữ liệu), vì key đó cũng chứa dữ liệu người dùng.

## Thay đổi ảnh hưởng tới các phần sau

Hợp đồng mới sau plan này (plan sau và mọi lần sửa sau không được làm mất):

1. `POST /api/sync`: bản cũ chỉ vào `sync/history/` từ nội dung đã đọc bằng `get(..., { useCache: false })` rồi kiểm lại bằng `head` (`readSnapshotText`) — không dùng `copy`. Mã bản cũ vẫn là mốc ms của `head`. Lần tải lên đầu dùng `allowOverwrite: false`; `put` lỗi → `head` lại, có bản → 409.
2. `GET /api/sync`: vẫn `head` trước `get`, `get` luôn `useCache: false` (có test ghim).
3. `useDataManagement`: `wipesRef` (tăng ở `wipeData`) và `versionsRequestRef` (tăng ở mỗi lần mở / đóng "Bản cũ" và ở `wipeData`). Thao tác mạng mới thêm vào hook phải chụp `wipesRef.current` trước `await` và bỏ kết quả nếu nó đổi — riêng việc tắt `syncing` luôn chạy. Rời Cài đặt không được làm bỏ kết quả tải lên.
4. `UNDO_WATCHED_KEYS` = `UNDO_KEYS` trừ `NET_WORTH_HISTORY_KEY`. Thêm vào `RESTORE_KEYS` 1 key mà app tự ghi (không do người dùng nhập) thì cân nhắc loại khỏi danh sách theo dõi; key chứa dữ liệu người dùng thì luôn theo dõi.
5. `isSnapshotEmpty` tính cả tiến độ học. Field dữ liệu người dùng mới (Plan 6 hay sau này) phải thêm vào đây kèm test.

Liên quan các plan merge trước (đọc lại file trước khi sửa — xem Global Constraints):

- **Plan 3 `fix/storage-write-guards`** đổi `replaceHistory` / `replaceStudy` thành ghi trước rồi mới setState và vẫn ném lỗi, bọc try/catch các lần ghi tự động (mốc tài sản hằng ngày của Tổng quan, lịch ôn seed). Plan đó ghi rõ không đụng `use-data-management.ts` và `data-transfer.ts`, nên đoạn neo của Task 4–6 không bị nó đổi. Mốc tài sản Tổng quan vẫn ghi khi ghi được → kịch bản của Task 5 vẫn y nguyên. Nếu đọc lại thấy Plan 3 đã sửa đường ghi `backup-status` (`markBackedUp` / `setBackupStatus`), Task 4 vẫn đặt lần kiểm `wipesRef` ngay sau `await pushSnapshot(...)`, **trước** mọi lần ghi. Task 5 không phụ thuộc thứ tự ghi trong `replace*`: Hoàn tác dùng chuỗi thô.
- **Plan 1 `fix/work-done-dates`** sửa `parseWorkState` (luôn ≥ 2 cột) và hàng `/work` của README — không chạm `isSnapshotEmpty` (vẫn đếm `work.tasks` / `work.standups`) hay 2 hàng README mà Task 5, 6 sửa.
- **Plan 2 `fix/life-plan-shared-photos`**: plan này không đụng xoá ảnh hay `local-only.ts`; `wipeData` chỉ thêm 2 dòng tăng bộ đếm ở đầu hàm.
- **Plan 4 `fix/study-game-grading`**: nếu Plan 4 đổi cách mini-game ghi `wordReviews` / `learned`, điều kiện của Task 6 (`lastReviewedAt !== null`, điểm cao > 0, chuỗi > 0) vẫn đúng miễn "đã chấm" vẫn đặt `lastReviewedAt` — đọc lại `applyGrade` trong `src/lib/study/srs-calculations.ts` trước Task 6.
- **Plan 6 `fix/finance-budget-integrity`** (sau plan này): field tài chính / chi tiêu mới do người dùng nhập → thêm vào `isSnapshotEmpty` (+ test "is not empty once anything the user enters is there").

## Cấu trúc file

```
src/app/api/sync/route.ts                                          # Task 1, 2, 3
src/app/api/sync/__tests__/route.test.ts                           # Task 1, 2, 3
src/features/settings/hooks/use-data-management.ts                # Task 4, 5
src/features/settings/__tests__/hooks/use-data-management.test.ts  # Task 4, 5
src/lib/data-transfer.ts                                           # Task 6
src/lib/__tests__/data-transfer.test.ts                            # Task 6
README.md                                                          # Task 5, 6
```

Không tạo file mới.

---

### Task 1: `POST /api/sync` cất đúng bản sắp bị thay vào lịch sử

**Files:**
- Modify: `src/app/api/sync/route.ts` (dòng import `@vercel/blob`; hàm mới `readSnapshotText` ngay dưới `sameEtag`; khối `if (current) { await copy(...) }` trong `POST`; 1 dòng comment trên `POST`)
- Test: `src/app/api/sync/__tests__/route.test.ts`

**Interfaces:**
- Consumes: `currentSnapshot()`, `sameEtag()`, `conflict()` sẵn có trong route.
- Produces: `readSnapshotText(etag: string): Promise<{ text: string | null; now: HeadBlobResult | null }>` (nội bộ route; kiểu trả về để TypeScript tự suy). Trong test: hằng `PREVIOUS_TEXT`, và `cloudHas()` giờ mock cả `get` (mỗi lần gọi 1 stream mới) — Task 2, 3 dùng lại.

- [ ] **Step 1: Viết test thất bại**

Trong `src/app/api/sync/__tests__/route.test.ts`:

1.1. Tìm đoạn

```ts
const CURRENT_UPLOADED_AT = new Date("2026-11-06T14:05:00.000Z")
```

thay bằng

```ts
const CURRENT_UPLOADED_AT = new Date("2026-11-06T14:05:00.000Z")

// Nội dung bản đang có trên đám mây — bản mà lần tải lên kế tiếp thay và cất vào lịch sử.
const PREVIOUS_TEXT = JSON.stringify({ ...VALID_PAYLOAD, exportedAt: "2026-11-06T14:04:59.000Z" })
```

1.2. Tìm đoạn

```ts
function cloudHas(etag: string) {
  vi.mocked(head).mockResolvedValue({ etag, uploadedAt: CURRENT_UPLOADED_AT } as never)
}
```

thay bằng

```ts
function cloudHas(etag: string) {
  vi.mocked(head).mockResolvedValue({ etag, uploadedAt: CURRENT_UPLOADED_AT } as never)
  // Mỗi lần get 1 stream mới — 1 stream chỉ đọc được 1 lần.
  vi.mocked(get).mockImplementation(async () => {
    return { statusCode: 200, stream: new Response(PREVIOUS_TEXT).body, blob: { etag: "from-get" } } as never
  })
}
```

1.3. Thay TOÀN BỘ test `it("replaces the snapshot this device was based on, keeping the old one in the history first", …)` — tìm đoạn

```ts
  it("replaces the snapshot this device was based on, keeping the old one in the history first", async () => {
    cloudHas('"etag-current"')
    const order: string[] = []
    vi.mocked(copy).mockImplementation(async () => {
      order.push("copy")
      return {} as never
    })
    vi.mocked(put).mockImplementation(async () => {
      order.push("put")
      return { etag: "etag-new" } as never
    })
    vi.mocked(list).mockResolvedValue({ blobs: [], hasMore: false } as never)

    const response = await POST(
      requestWith("POST", {
        auth: `Bearer ${SECRET}`,
        body: VALID_PAYLOAD,
        // Cùng 1 ETag dù có ngoặc kép hay không.
        headers: { "x-sync-base-etag": "etag-current" },
      })
    )

    expect(response.status).toBe(200)
    expect(order).toEqual(["copy", "put"])
    expect(copy).toHaveBeenCalledWith(
      "sync/snapshot.json",
      `sync/history/${CURRENT_UPLOADED_AT.getTime()}.json`,
      expect.objectContaining({ access: "private" })
    )
    // Máy khác tải lên chen giữa lúc đọc và lúc ghi cũng không ghi đè được.
    expect(put).toHaveBeenCalledWith(
      "sync/snapshot.json",
      JSON.stringify(VALID_PAYLOAD),
      expect.objectContaining({ ifMatch: '"etag-current"' })
    )
  })
```

thay bằng (2 test)

```ts
  it("replaces the snapshot this device was based on, keeping exactly that version in the history first", async () => {
    cloudHas('"etag-current"')
    const order: string[] = []
    vi.mocked(put).mockImplementation(async (pathname) => {
      order.push(`put ${pathname}`)
      return { etag: "etag-new" } as never
    })
    vi.mocked(list).mockResolvedValue({ blobs: [], hasMore: false } as never)

    const response = await POST(
      requestWith("POST", {
        auth: `Bearer ${SECRET}`,
        body: VALID_PAYLOAD,
        // Cùng 1 ETag dù có ngoặc kép hay không.
        headers: { "x-sync-base-etag": "etag-current" },
      })
    )

    expect(response.status).toBe(200)
    const historyPathname = `sync/history/${CURRENT_UPLOADED_AT.getTime()}.json`
    expect(order).toEqual([`put ${historyPathname}`, "put sync/snapshot.json"])
    // Cất đúng nội dung bản sắp bị thay, đọc thẳng từ gốc — không chép mù bản đang có lúc chép.
    expect(get).toHaveBeenCalledWith("sync/snapshot.json", { access: "private", useCache: false })
    expect(put).toHaveBeenCalledWith(historyPathname, PREVIOUS_TEXT, expect.objectContaining({ access: "private" }))
    expect(copy).not.toHaveBeenCalled()
    // Máy khác tải lên chen giữa lúc đọc và lúc ghi cũng không ghi đè được.
    expect(put).toHaveBeenCalledWith(
      "sync/snapshot.json",
      JSON.stringify(VALID_PAYLOAD),
      expect.objectContaining({ ifMatch: '"etag-current"' })
    )
  })

  it("refuses with 409 and leaves the history alone when another device uploads while the old copy is being read", async () => {
    const otherUploadedAt = new Date("2026-11-06T14:05:02.000Z")
    cloudHas("etag-current")
    // head đầu thấy bản máy này dựa trên; head sau khi đọc nội dung đã thấy bản của máy khác.
    vi.mocked(head)
      .mockResolvedValueOnce({ etag: "etag-current", uploadedAt: CURRENT_UPLOADED_AT } as never)
      .mockResolvedValueOnce({ etag: "etag-from-other-device", uploadedAt: otherUploadedAt } as never)
    vi.mocked(put).mockResolvedValue({ etag: "etag-new" } as never)
    vi.mocked(list).mockResolvedValue({ blobs: [], hasMore: false } as never)

    const response = await POST(
      requestWith("POST", {
        auth: `Bearer ${SECRET}`,
        body: VALID_PAYLOAD,
        headers: { "x-sync-base-etag": "etag-current" },
      })
    )

    expect(response.status).toBe(409)
    expect((await response.json()).cloudUploadedAt).toBe(otherUploadedAt.toISOString())
    expect(put).not.toHaveBeenCalled()
    expect(copy).not.toHaveBeenCalled()
  })
```

1.4. Trong test `it("overwrites anyway when the user chose to, still keeping the old copy", …)`, tìm đoạn

```ts
    expect(response.status).toBe(200)
    expect(copy).toHaveBeenCalled()
```

thay bằng

```ts
    expect(response.status).toBe(200)
    expect(put).toHaveBeenCalledWith(
      `sync/history/${CURRENT_UPLOADED_AT.getTime()}.json`,
      PREVIOUS_TEXT,
      expect.objectContaining({ access: "private" })
    )
```

1.5. Trong test `it("turns a write raced by another device into a 409 instead of an error", …)`, tìm đoạn

```ts
    cloudHas("etag-current")
    vi.mocked(put).mockRejectedValue(new BlobPreconditionFailedError())
```

thay bằng

```ts
    cloudHas("etag-current")
    // Bản cũ đã cất xong; chỉ lần ghi bản mới (kèm ifMatch) bị máy chủ từ chối.
    vi.mocked(put).mockImplementation(async (pathname) => {
      if (pathname === "sync/snapshot.json") throw new BlobPreconditionFailedError()
      return {} as never
    })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/app/api/sync/__tests__/route.test.ts`
Expected: FAIL đúng 3 test —
- "replaces the snapshot this device was based on, keeping exactly that version in the history first" (`order` chỉ có `"put sync/snapshot.json"`; `get` không được gọi),
- "refuses with 409 and leaves the history alone when another device uploads while the old copy is being read" (`expected 200 to be 409`),
- "overwrites anyway when the user chose to, still keeping the old copy" (không có `put` vào `sync/history/…`).

Các test khác PASS (kể cả "turns a write raced by another device into a 409 instead of an error" — đổi ở 1.5 chỉ để test còn đúng sau Step 3).

- [ ] **Step 3: Sửa `src/app/api/sync/route.ts`**

3.1. Tìm đoạn

```ts
import { BlobNotFoundError, BlobPreconditionFailedError, copy, del, get, head, list, put } from "@vercel/blob"
```

thay bằng

```ts
import { BlobNotFoundError, BlobPreconditionFailedError, del, get, head, list, put } from "@vercel/blob"
```

3.2. Tìm đoạn

```ts
// ETag từ head/put có thể có ngoặc kép hay tiền tố W/ tuỳ nguồn — so ở dạng trần.
function sameEtag(a: string | null, b: string | null): boolean {
  const bare = (etag: string) => etag.replace(/^W\//, "").replaceAll('"', "")
  return a !== null && b !== null && bare(a) === bare(b)
}
```

thay bằng

```ts
// ETag từ head/put có thể có ngoặc kép hay tiền tố W/ tuỳ nguồn — so ở dạng trần.
function sameEtag(a: string | null, b: string | null): boolean {
  const bare = (etag: string) => etag.replace(/^W\//, "").replaceAll('"', "")
  return a !== null && b !== null && bare(a) === bare(b)
}

// Nội dung của đúng bản mang ETag `etag` (bản head vừa thấy) — text null nếu trong lúc đọc đã có lần ghi khác.
// Không dùng copy(): copy chép bản ĐANG có lúc chép chứ không phải bản đã head, nên máy khác tải lên chen giữa thì
// lịch sử cất nhầm bản mới vào mã của bản cũ, và bản cũ mất hẳn (ifMatch của copy xét blob đích, không ghim được
// nguồn). Đọc thẳng từ gốc (useCache: false — SDK hứa luôn là bản mới nhất) rồi head lại: ETag vẫn như lúc đầu thì
// không có lần ghi nào xen giữa (mỗi bản tải lên mang exportedAt riêng nên ETag luôn khác), nội dung vừa đọc đúng là
// bản đó. Không so với ETag get trả kèm: nó lấy từ header HTTP của link blob, SDK không nói nó cùng dạng ETag head/put.
async function readSnapshotText(etag: string) {
  const result = await get(SYNC_PATHNAME, { access: "private", useCache: false })
  const text = result?.statusCode === 200 && result.stream ? await new Response(result.stream).text() : null
  const now = await currentSnapshot()
  return { text: text !== null && now && sameEtag(now.etag, etag) ? text : null, now }
}
```

3.3. Tìm đoạn

```ts
  if (current) {
    await copy(SYNC_PATHNAME, syncVersionPathname(String(current.uploadedAt.getTime())), {
      access: "private",
      allowOverwrite: true,
      contentType: "application/json",
    })
  }
```

thay bằng

```ts
  if (current) {
    const previous = await readSnapshotText(current.etag)
    // Có lần ghi chen giữa: lần ghi kèm ifMatch bên dưới cũng sẽ bị từ chối — dừng luôn, chưa đụng tới lịch sử.
    if (previous.text === null) return conflict(previous.now?.uploadedAt ?? null)
    // Mã bản cũ = mốc ms head trả (put không trả uploadedAt, get chỉ có last-modified tới giây). Ai ghi vào mã này cũng
    // mang đúng nội dung đã kiểm ở trên của cùng 1 bản — ghi lại không đổi gì, nên cho ghi đè.
    await put(syncVersionPathname(String(current.uploadedAt.getTime())), previous.text, {
      access: "private",
      contentType: "application/json",
      allowOverwrite: true,
    })
  }
```

3.4. Tìm đoạn (comment ngay trên `async function POST`)

```ts
// - Trước khi thay, cất bản đang có vào sync/history/ để còn lấy lại được nếu ghi đè nhầm.
```

thay bằng

```ts
// - Trước khi thay, cất đúng bản sắp bị thay (đọc rồi kiểm lại ETag — readSnapshotText) vào sync/history/ để còn lấy
//   lại được nếu ghi đè nhầm.
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/app/api/sync/__tests__/route.test.ts`
Expected: PASS toàn bộ. Test cũ khẳng định hành vi cũ đã đổi ở Step 1: "replaces the snapshot this device was based on, keeping the old one in the history first" (bỏ, thay bằng 2 test mới), "overwrites anyway when the user chose to, still keeping the old copy" (từ `copy` sang `put` lịch sử), "turns a write raced by another device into a 409 instead of an error" (mock `put` theo đường dẫn). "keeps only the 10 newest versions in the history" và "still reports a successful upload when tidying the history fails" không đổi chữ nào, vẫn PASS nhờ `cloudHas` mock thêm `get`.

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **A** ở "Kiểm tra tay" kiểm lại trên store riêng trước khi merge):

```bash
git add src/app/api/sync/route.ts src/app/api/sync/__tests__/route.test.ts
git commit -m "fix: keep exactly the replaced cloud copy in the sync history"
```

---

### Task 2: Lần tải lên đầu tiên không thay bản máy khác vừa tải lên

**Files:**
- Modify: `src/app/api/sync/route.ts` (khối `let saved … try { put … } catch` trong `POST`)
- Test: `src/app/api/sync/__tests__/route.test.ts`

**Interfaces:**
- Consumes: `currentSnapshot()`, `conflict()`; `cloudIsEmpty()` sẵn có trong test.
- Produces: không có gì mới cho task sau.

- [ ] **Step 1: Viết test thất bại**

Trong `src/app/api/sync/__tests__/route.test.ts`:

1.1. Trong test `it("stores the first snapshot, reports the summary and the new ETag", …)`, tìm đoạn

```ts
      expect.objectContaining({ access: "private", allowOverwrite: true })
```

thay bằng

```ts
      expect.objectContaining({ access: "private", allowOverwrite: false })
```

1.2. Thêm 2 test ngay trước dòng `  it("replaces the snapshot this device was based on, keeping exactly that version in the history first", async () => {` (test do Task 1 thêm):

```ts
  it("asks instead of overwriting when another device's first upload lands at the same moment", async () => {
    const otherFirstAt = new Date("2026-11-06T14:05:01.000Z")
    vi.mocked(head)
      .mockRejectedValueOnce(new BlobNotFoundError())
      .mockResolvedValueOnce({ etag: "etag-other-first", uploadedAt: otherFirstAt } as never)
    // SDK không có lớp lỗi riêng cho "đường dẫn đã có blob" — route không được dựa vào lớp lỗi hay chữ của lỗi.
    vi.mocked(put).mockRejectedValue(new Error("This blob already exists"))

    const response = await POST(requestWith("POST", { auth: `Bearer ${SECRET}`, body: VALID_PAYLOAD }))
    const json = await response.json()

    expect(response.status).toBe(409)
    expect(json.conflict).toBe(true)
    expect(json.cloudUploadedAt).toBe(otherFirstAt.toISOString())
    expect(list).not.toHaveBeenCalled()
  })

  it("still reports a first upload that failed for another reason as an error", async () => {
    cloudIsEmpty()
    vi.mocked(put).mockRejectedValue(new Error("blob down"))

    await expect(POST(requestWith("POST", { auth: `Bearer ${SECRET}`, body: VALID_PAYLOAD }))).rejects.toThrow(
      "blob down"
    )
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/app/api/sync/__tests__/route.test.ts`
Expected: FAIL 2 test — "stores the first snapshot, reports the summary and the new ETag" (`put` nhận `allowOverwrite: true`) và "asks instead of overwriting when another device's first upload lands at the same moment" (`POST` ném `Error: This blob already exists` thay vì trả 409). "still reports a first upload that failed for another reason as an error" PASS ngay (canh để bản sửa không nuốt lỗi thật).

- [ ] **Step 3: Sửa `src/app/api/sync/route.ts`**

Tìm đoạn

```ts
  let saved
  try {
    saved = await put(SYNC_PATHNAME, JSON.stringify(body), {
      access: "private",
      contentType: "application/json",
      ...(current ? { ifMatch: current.etag } : { allowOverwrite: true }),
    })
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError) return conflict(null)
    throw error
  }
```

thay bằng

```ts
  let saved
  try {
    saved = await put(SYNC_PATHNAME, JSON.stringify(body), {
      access: "private",
      contentType: "application/json",
      // Lần tải lên đầu tiên cũng không ghi đè: 2 máy cùng tải lên lần đầu thì máy sau bị từ chối, thay vì âm thầm thay
      // bản của máy trước (bản đó chưa từng vào lịch sử).
      ...(current ? { ifMatch: current.etag } : { allowOverwrite: false }),
    })
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError) return conflict(null)
    // SDK 2.8.0 không có lớp lỗi riêng cho "đường dẫn đã có blob" — không đoán theo lớp lỗi mà head lại: giờ đã có bản
    // trên đám mây thì là xung đột như mọi lần khác; chưa có thì là lỗi thật.
    if (!current) {
      const now = await currentSnapshot().catch(() => null)
      if (now) return conflict(now.uploadedAt)
    }
    throw error
  }
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/app/api/sync/__tests__/route.test.ts`
Expected: PASS toàn bộ. Test cũ khẳng định hành vi cũ: "stores the first snapshot, reports the summary and the new ETag" (đã đổi `allowOverwrite: true` → `false` ở Step 1.1).

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **A.5** ở "Kiểm tra tay" kiểm phản hồi thật của máy chủ trên store riêng):

```bash
git add src/app/api/sync/route.ts src/app/api/sync/__tests__/route.test.ts
git commit -m "fix: refuse to overwrite another device's first cloud upload"
```

---

### Task 3: `GET /api/sync` — ghim điều kiện an toàn của thứ tự ETag (Quyết định 1 = B)

**Files:**
- Modify: `src/app/api/sync/route.ts` (chỉ comment trên `async function GET`)
- Test: `src/app/api/sync/__tests__/route.test.ts`

**Interfaces:**
- Consumes: `cloudHas()` và `PREVIOUS_TEXT` của Task 1.
- Produces: không có gì mới. Task này không đổi hành vi — nó ghim điều kiện (`useCache: false`) mà sự an toàn của thứ tự head → get dựa vào, để không ai bỏ nó đi mà không thấy test đỏ.

- [ ] **Step 1: Viết test ghim**

Trong `src/app/api/sync/__tests__/route.test.ts`, thêm test ngay trước dòng `  it("returns an older version from the history without an ETag", async () => {`:

```ts
  it("reads the current snapshot straight from storage, so the content is never older than the ETag sent with it", async () => {
    cloudHas("etag-current")

    const response = await GET(requestWith("GET", { auth: `Bearer ${SECRET}` }))

    expect(response.status).toBe(200)
    expect(await response.text()).toBe(PREVIOUS_TEXT)
    expect(response.headers.get("X-Sync-Etag")).toBe("etag-current")
    // Đọc qua CDN có thể ra bản cũ hơn ETag vừa head — máy tải xuống sẽ nạp bản cũ mà nhớ ETag mới.
    expect(get).toHaveBeenCalledWith("sync/snapshot.json", { access: "private", useCache: false })
  })
```

- [ ] **Step 2: Chạy test — PASS ngay, rồi thử bỏ điều kiện để thấy test bắt được**

Run: `npx vitest run src/app/api/sync/__tests__/route.test.ts`
Expected: PASS toàn bộ (test này canh 1 điều kiện đang đúng, không sửa lỗi).

Kiểm test có "cắn": trong `GET` của `src/app/api/sync/route.ts`, tạm sửa dòng

```ts
      ? await get(version ? syncVersionPathname(version) : SYNC_PATHNAME, { access: "private", useCache: false })
```

thành

```ts
      ? await get(version ? syncVersionPathname(version) : SYNC_PATHNAME, { access: "private" })
```

→ chạy lại lệnh trên → Expected: FAIL đúng test "reads the current snapshot straight from storage, so the content is never older than the ETag sent with it". Hoàn tác bằng `git checkout -- src/app/api/sync/route.ts` (Task 1, 2 đã commit nên chỉ mất đúng dòng sửa tạm) → chạy lại → PASS.

- [ ] **Step 3: Ghi phân tích vào comment của `GET`**

Tìm đoạn

```ts
// ETag đọc bằng head TRƯỚC khi đọc nội dung: máy khác tải lên chen giữa thì ETag cũ hơn nội dung, lần tải lên sau
// của máy này chỉ bị hỏi lại thừa 1 lần — đọc ngược thứ tự thì ETag mới hơn nội dung, và lần tải lên đó sẽ âm thầm
// ghi đè phần máy kia vừa thêm.
```

thay bằng

```ts
// ETag đọc bằng head TRƯỚC khi đọc nội dung: máy khác tải lên chen giữa thì ETag cũ hơn nội dung, lần tải lên sau
// của máy này chỉ bị hỏi lại thừa 1 lần — đọc ngược thứ tự thì ETag mới hơn nội dung, và lần tải lên đó sẽ âm thầm
// ghi đè phần máy kia vừa thêm. Điều đó chỉ đúng khi get đọc thẳng từ gốc (useCache: false — SDK hứa "guaranteeing
// the latest content"): đọc qua CDN có thể ra bản cũ hơn ETag, nguy hiểm y như đọc ngược thứ tự. Không gửi ETag get
// trả kèm nội dung: nó lấy từ header HTTP của link blob, SDK không nói nó cùng dạng ETag head/put mà POST so.
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/app/api/sync/__tests__/route.test.ts`
Expected: PASS toàn bộ, kể cả "returns the stored snapshot text with the ETag read before the content" sẵn có (ghim thứ tự head → get — giữ nguyên).

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **A.4** ở "Kiểm tra tay"):

```bash
git add src/app/api/sync/route.ts src/app/api/sync/__tests__/route.test.ts
git commit -m "test: pin the uncached read behind the sync download ETag"
```

---

### Task 4: Kết quả mạng về sau "Xoá toàn bộ dữ liệu" hay sau khi đóng "Bản cũ" bị bỏ

**Files:**
- Modify: `src/features/settings/hooks/use-data-management.ts` (import React; 2 ref mới sau các `useState`; `pushToCloud`; `pull`; `loadCloudVersions` + `closeCloudVersions`; đầu `wipeData`)
- Test: `src/features/settings/__tests__/hooks/use-data-management.test.ts`

**Interfaces:**
- Consumes: `wipeData`, `pushToCloud`, `pullFromCloud`, `loadCloudVersions`, `closeCloudVersions` sẵn có.
- Produces: trong hook — `wipesRef` (`useRef(0)`, tăng ở `wipeData`), `versionsRequestRef` (`useRef(0)`, tăng ở mỗi lần `loadCloudVersions`, ở `closeCloudVersions` và ở `wipeData`). API trả về của hook không đổi. Trong test: `renderDataManagement()` trả thêm `unmount`.

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/settings/__tests__/hooks/use-data-management.test.ts`:

1.1. Trong hàm `renderDataManagement`, tìm đoạn

```ts
  const { result } = renderHook(() =>
    useDataManagement({
```

thay bằng

```ts
  const { result, unmount } = renderHook(() =>
    useDataManagement({
```

và tìm đoạn

```ts
  return {
    result,
    onReplaceJournal,
```

thay bằng

```ts
  return {
    result,
    unmount,
    onReplaceJournal,
```

1.2. Thêm khối `describe` dưới đây ngay trước dòng `})` CUỐI CÙNG của file (dòng đóng `describe("useDataManagement", …)`; hiện ngay trước nó là test "replaces everything on a plain confirm" và `  })` đóng `describe("giữ mục chỉ có trên máy này", …)`). Khối dùng `cloudCopy()` và các import sẵn có trong file.

```ts
  describe("kết quả về sau khi đã xoá toàn bộ hay đóng bảng", () => {
    const OLD_VERSION = { id: "1762437900000", uploadedAt: "2026-11-06T14:05:00.000Z", size: 200 }

    it("forgets an upload that finishes after the wipe, so the next upload from the emptied device still asks first", async () => {
      setBackupStatus({ fileAt: null, cloudAt: null, fingerprint: null, cloudEtag: "etag-base" })
      let resolvePush!: (value: Awaited<ReturnType<typeof pushSnapshot>>) => void
      vi.mocked(pushSnapshot).mockReturnValueOnce(new Promise((resolve) => (resolvePush = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.pushToCloud("my-secret")
      })
      act(() => {
        result.current.wipeData()
      })
      await act(async () => {
        resolvePush({ ok: true, summary: "Đã tải lên", etag: "etag-new" })
        await pending
      })

      // Máy vừa trống không "dựa trên" bản nào — lần tải lên kế tiếp phải được hỏi trước khi ghi đè.
      expect(window.localStorage.getItem(BACKUP_STATUS_KEY)).toBeNull()
      expect(result.current.syncResult).toBeNull()
      expect(result.current.syncing).toBe(false)
    })

    it("does not offer to overwrite the cloud from the emptied device when a late upload was refused", async () => {
      let resolvePush!: (value: Awaited<ReturnType<typeof pushSnapshot>>) => void
      vi.mocked(pushSnapshot).mockReturnValueOnce(new Promise((resolve) => (resolvePush = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.pushToCloud("my-secret")
      })
      act(() => {
        result.current.wipeData()
      })
      await act(async () => {
        resolvePush({ ok: false, error: "Đã đổi.", conflict: true, cloudUploadedAt: "2026-11-06T14:05:00.000Z" })
        await pending
      })

      expect(result.current.pushConflict).toBeNull()
      expect(result.current.syncing).toBe(false)
    })

    it("does not open the restore dialog for a download that finishes after the wipe", async () => {
      let resolvePull!: (value: Awaited<ReturnType<typeof pullSnapshot>>) => void
      vi.mocked(pullSnapshot).mockReturnValueOnce(new Promise((resolve) => (resolvePull = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.pullFromCloud("my-secret")
      })
      act(() => {
        result.current.wipeData()
      })
      await act(async () => {
        resolvePull(cloudCopy())
        await pending
      })

      expect(result.current.pendingRestore).toBeNull()
      expect(result.current.syncResult).toBeNull()
      expect(result.current.syncing).toBe(false)
    })

    it("does not bring back the list of older versions closed while it was loading", async () => {
      let resolveList!: (value: Awaited<ReturnType<typeof listCloudVersions>>) => void
      vi.mocked(listCloudVersions).mockReturnValueOnce(new Promise((resolve) => (resolveList = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.loadCloudVersions("my-secret")
      })
      act(() => {
        result.current.closeCloudVersions()
      })
      await act(async () => {
        resolveList({ ok: true, versions: [OLD_VERSION] })
        await pending
      })

      expect(result.current.cloudVersions).toBeNull()
    })

    it("does not bring back the list of older versions after the wipe", async () => {
      let resolveList!: (value: Awaited<ReturnType<typeof listCloudVersions>>) => void
      vi.mocked(listCloudVersions).mockReturnValueOnce(new Promise((resolve) => (resolveList = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.loadCloudVersions("my-secret")
      })
      act(() => {
        result.current.wipeData()
      })
      await act(async () => {
        resolveList({ ok: true, versions: [OLD_VERSION] })
        await pending
      })

      expect(result.current.cloudVersions).toBeNull()
    })

    it("shows the list from the latest opening when an earlier one answers late", async () => {
      let resolveFirst!: (value: Awaited<ReturnType<typeof listCloudVersions>>) => void
      vi.mocked(listCloudVersions)
        .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
        .mockResolvedValueOnce({ ok: true, versions: [OLD_VERSION] })
      const { result } = renderDataManagement()

      let first!: Promise<void>
      act(() => {
        first = result.current.loadCloudVersions("my-secret")
      })
      act(() => {
        result.current.closeCloudVersions()
      })
      await act(async () => {
        await result.current.loadCloudVersions("my-secret")
      })
      await act(async () => {
        resolveFirst({ ok: false, error: "Sai secret đồng bộ." })
        await first
      })

      expect(result.current.cloudVersions).toEqual({ status: "ready", versions: [OLD_VERSION] })
    })

    it("still remembers the new cloud ETag when the settings page is left before the upload finishes", async () => {
      let resolvePush!: (value: Awaited<ReturnType<typeof pushSnapshot>>) => void
      vi.mocked(pushSnapshot).mockReturnValueOnce(new Promise((resolve) => (resolvePush = resolve)))
      const { result, unmount } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.pushToCloud("my-secret")
      })
      unmount()
      await act(async () => {
        resolvePush({ ok: true, summary: "ok", etag: "etag-new" })
        await pending
      })

      expect(getBackupStatus().cloudEtag).toBe("etag-new")
    })
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/settings/__tests__/hooks/use-data-management.test.ts`
Expected: FAIL đúng 6 test — "forgets an upload that finishes after the wipe, …" (`backup-status` có lại `cloudEtag: "etag-new"`), "does not offer to overwrite the cloud from the emptied device when a late upload was refused" (`pushConflict` khác null), "does not open the restore dialog for a download that finishes after the wipe" (`pendingRestore` khác null), "does not bring back the list of older versions closed while it was loading", "does not bring back the list of older versions after the wipe" (`cloudVersions` là `ready`), "shows the list from the latest opening when an earlier one answers late" (`cloudVersions` là `error`). "still remembers the new cloud ETag when the settings page is left before the upload finishes" PASS ngay (canh để bản sửa không huỷ kết quả khi rời trang).

- [ ] **Step 3: Sửa `src/features/settings/hooks/use-data-management.ts`**

3.1. Tìm đoạn

```ts
import { useCallback, useEffect, useState } from "react"
```

thay bằng

```ts
import { useCallback, useEffect, useRef, useState } from "react"
```

3.2. Tìm đoạn

```ts
  const [cloudVersions, setCloudVersions] = useState<CloudVersionsState | null>(null)
```

thay bằng

```ts
  const [cloudVersions, setCloudVersions] = useState<CloudVersionsState | null>(null)
  // Số lần "Xoá toàn bộ" trên trang này. Tải lên / tải xuống chụp nó lúc bắt đầu; về sau mà nó đã đổi thì bỏ kết quả:
  // không ghi lại ETag đám mây vừa bị quên (lần tải lên kế tiếp từ máy vừa trống sẽ ghi đè đám mây mà không hỏi),
  // không mở hộp nạp hay hộp "Vẫn tải lên" trên máy vừa trống. Rời Cài đặt thì KHÔNG tính: tải lên đã xong vẫn phải nhớ
  // ETag mới, kẻo lần tải lên sau bị hỏi thừa.
  const wipesRef = useRef(0)
  // Tăng ở mỗi lần mở, đóng "Bản cũ" và ở "Xoá toàn bộ" — chỉ lần mở mới nhất còn đợi thì danh sách mới được hiện.
  const versionsRequestRef = useRef(0)
```

3.3. Tìm đoạn

```ts
  const pushToCloud = useCallback(async (secret: string, force = false) => {
    setSyncing(true)
```

thay bằng

```ts
  const pushToCloud = useCallback(async (secret: string, force = false) => {
    const wipes = wipesRef.current
    setSyncing(true)
```

rồi tìm đoạn

```ts
    const result = await pushSnapshot(secret, payload, { baseEtag, force })
    if (result.ok) {
```

thay bằng

```ts
    const result = await pushSnapshot(secret, payload, { baseEtag, force })
    // Đã "Xoá toàn bộ" trong lúc chờ: lần tải lên có thể đã tới đám mây, nhưng máy này không còn dữ liệu đó — không nhớ
    // ETag (lần tải lên kế tiếp phải được hỏi), không báo kết quả, không mở hộp "Vẫn tải lên".
    if (wipesRef.current !== wipes) {
      setSyncing(false)
      return
    }
    if (result.ok) {
```

3.4. Tìm đoạn

```ts
  const pull = useCallback(async (secret: string, version?: CloudVersion) => {
    setSyncing(true)
```

thay bằng

```ts
  const pull = useCallback(async (secret: string, version?: CloudVersion) => {
    const wipes = wipesRef.current
    setSyncing(true)
```

rồi tìm đoạn

```ts
      const result = await pullSnapshot(secret, version?.id)
      if (result.ok) {
```

thay bằng

```ts
      const result = await pullSnapshot(secret, version?.id)
      // Đã "Xoá toàn bộ" trong lúc chờ: không mở hộp nạp trên máy vừa trống (finally vẫn tắt "Đang đồng bộ…").
      if (wipesRef.current !== wipes) return
      if (result.ok) {
```

rồi tìm đoạn

```ts
    } catch {
      setSyncResult({ ok: false, error: NETWORK_ERROR })
    } finally {
```

thay bằng

```ts
    } catch {
      if (wipesRef.current === wipes) setSyncResult({ ok: false, error: NETWORK_ERROR })
    } finally {
```

3.5. Tìm đoạn

```ts
  const loadCloudVersions = useCallback(async (secret: string) => {
    setCloudVersions({ status: "loading" })
    const result = await listCloudVersions(secret)
    setCloudVersions(
      result.ok ? { status: "ready", versions: result.versions } : { status: "error", error: result.error }
    )
  }, [])

  const closeCloudVersions = useCallback(() => setCloudVersions(null), [])
```

thay bằng

```ts
  const loadCloudVersions = useCallback(async (secret: string) => {
    const request = ++versionsRequestRef.current
    setCloudVersions({ status: "loading" })
    const result = await listCloudVersions(secret)
    // Bảng đã đóng, đã mở lại (lần mở mới hơn đang chờ) hay vừa "Xoá toàn bộ" — danh sách này không còn ai đợi.
    if (versionsRequestRef.current !== request) return
    setCloudVersions(
      result.ok ? { status: "ready", versions: result.versions } : { status: "error", error: result.error }
    )
  }, [])

  const closeCloudVersions = useCallback(() => {
    versionsRequestRef.current += 1
    setCloudVersions(null)
  }, [])
```

3.6. Tìm đoạn

```ts
  const wipeData = useCallback(() => {
    // Danh sách cửa hàng vàng/bạc (kèm giá hôm nay) là cấu hình, không phải dữ liệu đã nhập — giữ lại.
```

thay bằng

```ts
  const wipeData = useCallback(() => {
    // Tải lên / tải xuống / danh sách bản cũ còn đang chờ thuộc về dữ liệu sắp xoá — kết quả về sau bị bỏ.
    wipesRef.current += 1
    versionsRequestRef.current += 1
    // Danh sách cửa hàng vàng/bạc (kèm giá hôm nay) là cấu hình, không phải dữ liệu đã nhập — giữ lại.
```

(Mảng deps của `wipeData` không đổi — ref không cần nằm trong deps.)

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/settings/__tests__`
Expected: PASS toàn bộ thư mục test của Cài đặt. Không test cũ nào khẳng định hành vi cũ; các test sẵn có phải còn xanh vì chạm đúng đường đã đổi: "writes nothing when the settings page is left before the cloud answers", "pushToCloud clears an old sync result as soon as a new upload starts", "keeps counting a change made while the upload was on its way as not backed up", "wipeData forgets everything this device knew about its backups", "loads the list of older versions" (đóng bảng sau khi tải xong vẫn về `null`), "stages an older version for confirmation, and restoring it keeps this device's cloud ETag".

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **C** ở "Kiểm tra tay"):

```bash
git add src/features/settings/hooks/use-data-management.ts src/features/settings/__tests__/hooks/use-data-management.test.ts
git commit -m "fix: drop sync results that arrive after a wipe or a closed version list"
```

---

### Task 5: "Hoàn tác" không mất vì lịch sử tài sản Tổng quan tự ghi

**Files:**
- Modify: `src/features/settings/hooks/use-data-management.ts` (import `net-worth-history-storage`; comment `UndoState`; hằng mới `UNDO_WATCHED_KEYS` dưới `UNDO_KEYS`; effect hết hạn hoàn tác; 1 dòng trong `confirmRestore`)
- Modify: `README.md` (hàng `/settings` của bảng route)
- Test: `src/features/settings/__tests__/hooks/use-data-management.test.ts`

**Interfaces:**
- Consumes: `renderWritingDataManagement()`, `importAndConfirm()`, `backupFile()`, `INCOMING_JOURNAL`, `LOCAL_JOURNAL`, `NET_WORTH_HISTORY_KEY` sẵn có trong file test.
- Produces: hằng module `UNDO_WATCHED_KEYS` (nội bộ hook). `UndoState.after` giờ là chuỗi thô của `UNDO_WATCHED_KEYS`; `UndoState.before` vẫn là của `UNDO_KEYS` (đủ mọi key).

- [ ] **Step 1: Viết test thất bại**

Trong `src/features/settings/__tests__/hooks/use-data-management.test.ts`, tìm đoạn (trong `describe("hoàn tác lần nạp", …)`)

```ts
    it("keeps the undo through a change notification that wrote nothing new", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      const { result } = renderWritingDataManagement()
      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))

      act(() => {
        notifyDataChanged()
      })

      expect(result.current.restoreUndo).toEqual({ source: "file", status: "ready" })
    })
```

thay bằng

```ts
    it("keeps the undo through a change notification that wrote nothing new", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      const { result } = renderWritingDataManagement()
      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))

      act(() => {
        notifyDataChanged()
      })

      expect(result.current.restoreUndo).toEqual({ source: "file", status: "ready" })
    })

    it("keeps the undo when the overview in another tab records today's net worth, and undoing still puts that history back", async () => {
      const historyBefore = JSON.stringify([{ date: "2026-12-20", net: 1_000_000, savingsTotal: 0 }])
      window.localStorage.setItem(NET_WORTH_HISTORY_KEY, historyBefore)
      setStoredJournal(LOCAL_JOURNAL)
      const { result } = renderWritingDataManagement()
      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))

      // Tổng quan ở tab khác thấy dữ liệu vừa nạp và tự ghi mốc hôm nay — không ai nhập gì.
      act(() => {
        window.localStorage.setItem(
          NET_WORTH_HISTORY_KEY,
          JSON.stringify([{ date: "2026-12-26", net: 5_000_000, savingsTotal: 0 }])
        )
        window.dispatchEvent(new StorageEvent("storage", { key: NET_WORTH_HISTORY_KEY }))
      })
      expect(result.current.restoreUndo).toEqual({ source: "file", status: "ready" })

      act(() => {
        result.current.undoRestore()
      })
      expect(window.localStorage.getItem(NET_WORTH_HISTORY_KEY)).toBe(historyBefore)
      expect(getStoredJournal()).toEqual(LOCAL_JOURNAL)
    })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/settings/__tests__/hooks/use-data-management.test.ts`
Expected: FAIL đúng test "keeps the undo when the overview in another tab records today's net worth, and undoing still puts that history back" (`restoreUndo` là `null` ngay sau sự kiện `storage`).

- [ ] **Step 3: Sửa `src/features/settings/hooks/use-data-management.ts` và `README.md`**

3.1. Tìm đoạn

```ts
import { DEFAULT_NET_WORTH_HISTORY, type NetWorthHistory } from "@/lib/net-worth/net-worth-history-storage"
```

thay bằng

```ts
import {
  DEFAULT_NET_WORTH_HISTORY,
  NET_WORTH_HISTORY_KEY,
  type NetWorthHistory,
} from "@/lib/net-worth/net-worth-history-storage"
```

3.2. Tìm đoạn

```ts
// Chuỗi thô của UNDO_KEYS ngay trước lần nạp (để trả về) và ngay sau nó (để biết đã có gì ghi thêm chưa).
```

thay bằng

```ts
// Chuỗi thô của UNDO_KEYS ngay trước lần nạp (để trả về), và của UNDO_WATCHED_KEYS ngay sau nó (để biết đã có gì ghi
// thêm chưa).
```

3.3. Tìm đoạn

```ts
// Hoàn tác trả cả trạng thái sao lưu về như trước lần nạp, để "đã sao lưu" và ETag đám mây khớp lại dữ liệu cũ.
const UNDO_KEYS = [...RESTORE_KEYS, BACKUP_STATUS_KEY]
```

thay bằng

```ts
// Hoàn tác trả cả trạng thái sao lưu về như trước lần nạp, để "đã sao lưu" và ETag đám mây khớp lại dữ liệu cũ.
const UNDO_KEYS = [...RESTORE_KEYS, BACKUP_STATUS_KEY]

// Ghi vào key nào thì thôi cho hoàn tác: mọi key trừ lịch sử tài sản. Tổng quan mở ở tab khác tự ghi mốc hôm nay ngay
// khi thấy dữ liệu tài chính vừa nạp — không ai nhập gì, mà Hoàn tác biến mất ngay sau khi nạp. Hoàn tác vẫn trả cả
// lịch sử tài sản về trước lần nạp (chỉ là mốc tự ghi, không có gì người dùng nhập); Tổng quan tự ghi lại mốc hôm nay
// theo dữ liệu tài chính cũ. Cùng lý do dấu vân tay sao lưu không tính key này (FINGERPRINT_KEYS).
const UNDO_WATCHED_KEYS = UNDO_KEYS.filter((key) => key !== NET_WORTH_HISTORY_KEY)
```

3.4. Tìm đoạn

```ts
  // khác lúc vừa nạp xong là thôi cho hoàn tác. Rời Cài đặt (unmount) cũng mất, vì state chỉ sống trong trang này.
  useEffect(() => {
    if (undo?.status !== "ready") return
    const after = undo.after
    function dropUndoIfChanged() {
      if (!sameRawBackup(readRawBackup(UNDO_KEYS), after)) setUndo(null)
    }
```

thay bằng

```ts
  // khác lúc vừa nạp xong là thôi cho hoàn tác — trừ lịch sử tài sản app tự ghi (UNDO_WATCHED_KEYS). Rời Cài đặt
  // (unmount) cũng mất, vì state chỉ sống trong trang này.
  useEffect(() => {
    if (undo?.status !== "ready") return
    const after = undo.after
    function dropUndoIfChanged() {
      if (!sameRawBackup(readRawBackup(UNDO_WATCHED_KEYS), after)) setUndo(null)
    }
```

3.5. Tìm đoạn

```ts
      setUndo({ source: pending.source, status: "ready", before, after: readRawBackup(UNDO_KEYS) })
```

thay bằng

```ts
      setUndo({ source: pending.source, status: "ready", before, after: readRawBackup(UNDO_WATCHED_KEYS) })
```

(`const before = readRawBackup(UNDO_KEYS)` trong `confirmRestore` giữ nguyên — hoàn tác trả đủ mọi key.)

3.6. Trong `README.md`, hàng `| /settings | settings | …`, tìm đoạn

```
nạp xong có nút "Hoàn tác" (trả đúng dữ liệu trước khi nạp, mất khi có gì khác ghi xuống hay rời Cài đặt)
```

thay bằng

```
nạp xong có nút "Hoàn tác" (trả đúng dữ liệu trước khi nạp, mất khi có gì khác ghi xuống — trừ mốc lịch sử tài sản Tổng quan tự ghi — hay rời Cài đặt)
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/settings/__tests__`
Expected: PASS toàn bộ. Không test cũ nào khẳng định hành vi cũ; các test canh an toàn của Hoàn tác phải còn xanh: "stops offering undo as soon as anything else is written, so the undo can't wipe that change" (journal), "also stops when another tab writes" (`work-data`), "puts this device's data and backup status back exactly as before the restore", "tells every open page to reload after undoing".

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **B.1–B.2** ở "Kiểm tra tay"):

```bash
git add src/features/settings/hooks/use-data-management.ts src/features/settings/__tests__/hooks/use-data-management.test.ts README.md
git commit -m "fix: keep the restore undo when the overview records today's net worth"
```

---

### Task 6: Máy chỉ có tiến độ học không còn bị coi là "chưa có dữ liệu"

**Files:**
- Modify: `src/lib/data-transfer.ts` (comment + điều kiện học tập trong `isSnapshotEmpty`)
- Modify: `README.md` (hàng `/overview` của bảng route)
- Test: `src/lib/__tests__/data-transfer.test.ts`

**Interfaces:**
- Consumes: `EMPTY` trong `describe("isSnapshotEmpty", …)` sẵn có; type `WordReviewState` từ `@/lib/study/types`.
- Produces: `isSnapshotEmpty(snapshot)` trả `false` khi có từ đã chấm ôn (`lastReviewedAt !== null`), điểm cao mini-game > 0 hay chuỗi ngày chơi > 0. `useBackupStatus` (Tổng quan, Cài đặt) tự theo, không sửa.

- [ ] **Step 1: Viết test thất bại**

Trong `src/lib/__tests__/data-transfer.test.ts`:

1.1. Tìm đoạn

```ts
import type { LifeNote, LifePlan } from "@/lib/life-plan/types"
```

thay bằng

```ts
import type { LifeNote, LifePlan } from "@/lib/life-plan/types"
import type { WordReviewState } from "@/lib/study/types"
```

1.2. Tìm đoạn

```ts
  it("reads a fresh device as empty", () => {
    window.localStorage.clear()
    setStoredBudget(DEFAULT_BUDGET_STATE)

    expect(isSnapshotEmpty(readLocalSnapshot())).toBe(true)
  })
```

thay bằng

```ts
  it("reads a fresh device as empty", () => {
    window.localStorage.clear()
    setStoredBudget(DEFAULT_BUDGET_STATE)

    expect(isSnapshotEmpty(readLocalSnapshot())).toBe(true)
  })

  it("counts study progress as data: a word actually reviewed, a game high score or a game streak", () => {
    // Chỉ bấm "Quên" — không vào "đã học", nhưng là 1 lượt ôn thật.
    const reviewed: WordReviewState = {
      wordId: "w1",
      easeFactor: 2.3,
      intervalDays: 1,
      repetitions: 0,
      dueAt: "2026-12-27",
      lastReviewedAt: "2026-12-26T08:00:00.000Z",
    }
    expect(isSnapshotEmpty({ ...EMPTY, study: { ...DEFAULT_STUDY_STATE, wordReviews: { w1: reviewed } } })).toBe(false)
    expect(
      isSnapshotEmpty({
        ...EMPTY,
        study: { ...DEFAULT_STUDY_STATE, gameHighScores: { quiz: 0, match: 3, spelling: 0 } },
      })
    ).toBe(false)
    expect(
      isSnapshotEmpty({
        ...EMPTY,
        study: { ...DEFAULT_STUDY_STATE, gameStreak: { count: 1, lastPlayedDayKey: "2026-12-26" } },
      })
    ).toBe(false)
  })

  it("still reads the review schedule the study page seeds on its own, and ticks on the daily tasks, as empty", () => {
    const seeded: WordReviewState = {
      wordId: "w1",
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      dueAt: "2026-12-26",
      lastReviewedAt: null,
    }
    const ticked = DEFAULT_STUDY_STATE.tasks.map((task) => ({ ...task, done: true }))
    expect(isSnapshotEmpty({ ...EMPTY, study: { ...DEFAULT_STUDY_STATE, wordReviews: { w1: seeded } } })).toBe(true)
    expect(
      isSnapshotEmpty({ ...EMPTY, study: { ...DEFAULT_STUDY_STATE, tasks: ticked, tasksDay: "2026-12-26" } })
    ).toBe(true)
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/data-transfer.test.ts`
Expected: FAIL đúng test "counts study progress as data: a word actually reviewed, a game high score or a game streak" (`expected true to be false` ở `expect` đầu). "still reads the review schedule …" PASS ngay (canh để không tính lịch ôn tự tạo và tick hằng ngày).

- [ ] **Step 3: Sửa `src/lib/data-transfer.ts` và `README.md`**

3.1. Tìm đoạn

```ts
// Máy chưa có gì người dùng tự nhập — máy mới, trình duyệt vừa bị xoá dữ liệu, hay vừa "Xoá toàn bộ". Chỉ đếm thứ
// người dùng nhập: cửa hàng vàng/bạc mặc định, cài đặt hay lịch sử tài sản (tự ghi mỗi ngày mở Tổng quan) không tính.
function isSnapshotEmpty(snapshot: ImportedSnapshot): boolean {
```

thay bằng

```ts
// Máy chưa có gì người dùng tự nhập — máy mới, trình duyệt vừa bị xoá dữ liệu, hay vừa "Xoá toàn bộ". Chỉ đếm thứ
// người dùng nhập: cửa hàng vàng/bạc mặc định, cài đặt hay lịch sử tài sản (tự ghi mỗi ngày mở Tổng quan) không tính.
// Tiến độ học có tính (như ô đếm của "Xoá toàn bộ"): từ đã chấm ôn thật (lastReviewedAt), điểm cao và chuỗi ngày chơi
// mini-game — máy chỉ có những thứ này mà bị coi là trống thì Tổng quan mời "Khôi phục dữ liệu", nạp vào là mất hết.
// Lịch ôn trang Học tự tạo cho từ chưa chấm (lastReviewedAt null) và tick nhiệm vụ hằng ngày (tự về chưa làm mỗi ngày)
// thì không.
function isSnapshotEmpty(snapshot: ImportedSnapshot): boolean {
```

3.2. Tìm đoạn

```ts
    study.learned.length === 0 &&
```

thay bằng

```ts
    study.learned.length === 0 &&
    !Object.values(study.wordReviews).some((review) => review.lastReviewedAt !== null) &&
    !Object.values(study.gameHighScores).some((score) => score > 0) &&
    study.gameStreak.count === 0 &&
```

3.3. Trong `README.md`, hàng `| /overview | overview | …`, tìm đoạn

```
máy chưa có dữ liệu → "Khôi phục dữ liệu"
```

thay bằng

```
máy chưa có dữ liệu (từ đã chấm ôn, điểm hay chuỗi ngày chơi mini-game cũng tính là dữ liệu; lịch ôn trang Học tự tạo thì không) → "Khôi phục dữ liệu"
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/data-transfer.test.ts src/lib/__tests__/backup src/features/overview/__tests__/components/backup-reminder-card.test.tsx`
Expected: PASS toàn bộ. Không test cũ nào khẳng định hành vi cũ — "is empty with only defaults, settings or recorded net-worth history" vẫn đúng (`DEFAULT_STUDY_STATE` không có lượt ôn, điểm hay chuỗi).

- [ ] **Step 5: Commit**

Tự review `git diff` của task rồi commit (mục **B.3** ở "Kiểm tra tay"):

```bash
git add src/lib/data-transfer.ts src/lib/__tests__/data-transfer.test.ts README.md
git commit -m "fix: count study progress as data when deciding a device is empty"
```

---

### Task 7: Checkpoint — tsc, lint, định dạng, toàn bộ test, kiểm tra tay

**Files:** không sửa file nào (nếu 1 bước dưới đây fail, sửa ở đúng task gây ra rồi chạy lại từ đầu task này).

**Interfaces:**
- Consumes: toàn bộ Task 1–6.
- Produces: nhánh `fix/sync-races` sẵn sàng để chủ repo duyệt merge vào `developer`.

- [ ] **Step 1: Kiểm tra kiểu**

Run: `npx tsc --noEmit`
Expected: không có lỗi (đặc biệt: `readSnapshotText` thu hẹp đúng `GetBlobResult` qua `result?.statusCode === 200`; mock `put` theo đường dẫn trong test route nhận đúng kiểu)

- [ ] **Step 2: Lint**

Run: `npm run lint`
Expected: sạch (không còn import `copy` thừa trong route; không cảnh báo `react-hooks` cho `wipesRef` / `versionsRequestRef` — chỉ đọc/ghi trong callback, như `stateRef` ở `use-study.ts`)

- [ ] **Step 3: Định dạng**

Run: `npm run format:check`
Expected: sạch

- [ ] **Step 4: Toàn bộ test suite**

Run: `npm run test`
Expected: PASS toàn bộ

- [ ] **Step 5: Kiểm tra tay**

Chủ repo chạy toàn bộ mục "Kiểm tra tay" dưới đây (agent thực thi không có token store thử — chỉ báo lại và chờ).

### Kiểm tra tay

**Chuẩn bị — đọc kỹ trước khi bấm gì**

- ⚠️ `.env.local` mang `SYNC_SECRET` và `BLOB_READ_WRITE_TOKEN` THẬT: `npm run dev` thường + secret thật + "Tải lên" = ghi đè bản đồng bộ thật. Mục A và C **chỉ** chạy trên store thử như dưới đây; mục B không cần mạng.
- Store thử (cho A, C): tạo 1 Vercel Blob store **private** mới chỉ để thử (dashboard Vercel → Storage, hay `vercel blob create-store <tên> --access private` như `.env.example` ghi), **không** gắn vào project đang deploy, **không** chạy `vercel env pull`. Copy token đọc-ghi của store đó.
- Chạy dev trỏ vào store thử bằng biến môi trường của phiên (không sửa file nào; Next đọc `process.env` trước `.env.local`). Git Bash, ở thư mục repo:

  ```bash
  BLOB_READ_WRITE_TOKEN='<token store thử>' SYNC_SECRET='thu-dong-bo' npm run dev
  ```

- Mở app trong **cửa sổ ẩn danh** (Chrome), đăng nhập bằng mock account, Cài đặt → dán `thu-dong-bo` vào "Secret đồng bộ". **Kiểm tra đang trỏ đúng store trước tiên:** bấm "Tải xuống" → phải hiện banner "Đồng bộ không thành công" / "Chưa có bản đồng bộ nào trên máy khác." (store thử còn trống). Hiện "Sai secret đồng bộ." = biến môi trường không ăn; hiện hộp "Thay dữ liệu trên máy này?" = đang đọc store thật → bấm "Huỷ", dừng dev server (Ctrl+C), không bấm gì thêm, kiểm lại lệnh trên.
- "Máy thứ 2" = 1 cửa sổ riêng tư của trình duyệt khác (Edge InPrivate / Firefox private) — bộ nhớ riêng, mở cùng `http://localhost:3000`, cũng đăng nhập và dán `thu-dong-bo`.

**A. Tải lên giữ đúng bản cũ (Task 1–3) — store thử, cửa sổ ẩn danh, secret `thu-dong-bo`**

- [ ] A.1 Máy 1: `/journal` viết bài "bản 1" → Cài đặt → "Tải lên" (lần đầu, store trống) → banner "Đã đồng bộ". "Bản cũ" → "Chưa có bản cũ nào — bản cũ được cất từ lần tải lên kế tiếp." → đóng bảng (nút X "Đóng danh sách bản cũ").
- [ ] A.2 Máy 1: viết thêm bài "bản 2" → "Tải lên" → "Đã đồng bộ" (không hỏi gì). "Bản cũ" → đúng 1 bản (giờ = lần tải lên ở A.1) → "Nạp bản này" → hộp "Thay dữ liệu trên máy này?": bản sắp nạp có 1 bài nhật ký, trên máy này 2 bài → "Huỷ".
- [ ] A.3 Máy 2: "Tải lên" → hộp "Đám mây đang có 1 bản khác" → "Vẫn tải lên" → "Đã đồng bộ". "Bản cũ" → 2 bản; bản mới nhất → "Nạp bản này" → bản sắp nạp có đúng 2 bài nhật ký ("bản 1", "bản 2" của máy 1 — đúng bản vừa bị thay) → "Huỷ".
- [ ] A.4 (Task 3) Máy 1: "Tải lên" → hộp "Máy khác đã tải lên sau lần đồng bộ trước" → "Tải xuống trước" → "Thay dữ liệu" → banner "Đã đồng bộ". Ngay sau đó "Tải lên" lần nữa → "Đã đồng bộ", **không** có hộp xung đột (ETag của lần tải xuống khớp đúng cái POST so).
- [ ] A.5 (Task 2 — phản hồi thật của máy chủ khi ghi vào đường dẫn đã có mà `allowOverwrite: false`). Git Bash, ở thư mục repo:

  ```bash
  BLOB_READ_WRITE_TOKEN='<token store thử>' node --input-type=module <<'EOF'
  import { del, put } from "@vercel/blob"
  const pathname = "kiem-tra/da-co.json"
  await put(pathname, "{}", { access: "private", contentType: "application/json", allowOverwrite: true })
  const started = Date.now()
  try {
    await put(pathname, "{}", { access: "private", contentType: "application/json", allowOverwrite: false })
    console.log("KHONG LOI: may chu van cho ghi de")
  } catch (error) {
    console.log(`${error.constructor.name}: ${error.message} (${Date.now() - started} ms)`)
  }
  await del(pathname)
  EOF
  ```

  Expected: in ra 1 dòng lỗi (lớp lỗi nào cũng được) trong vài giây. In "KHONG LOI…" → Task 2 không chặn được, báo lại; mất hơn ~30 giây → máy chủ trả `unknown_error` và SDK thử lại — Task 2 vẫn đúng nhưng lần tải lên đầu bị trùng sẽ rất chậm, báo lại để cân nhắc.
- [ ] A.6 (CHỈ khi chọn phương án A của Quyết định 1, trước khi sửa code) so ETag 3 nguồn:

  ```bash
  BLOB_READ_WRITE_TOKEN='<token store thử>' node --input-type=module <<'EOF'
  import { del, get, head, put } from "@vercel/blob"
  const pathname = "kiem-tra/etag.json"
  const saved = await put(pathname, JSON.stringify({ at: Date.now() }), { access: "private", contentType: "application/json", allowOverwrite: true })
  const meta = await head(pathname)
  const read = await get(pathname, { access: "private", useCache: false })
  console.log({ put: saved.etag, head: meta.etag, get: read?.blob.etag })
  await del(pathname)
  EOF
  ```

  Expected cho A: 3 giá trị giống hệt nhau sau khi bỏ ngoặc kép và tiền tố `W/`. Khác → giữ phương án B.

**B. Hoàn tác và "máy trống" (Task 5–6) — chỉ xuất/nhập file, cửa sổ ẩn danh, KHÔNG dán secret** (`npm run dev` thường cũng được: không có secret thì 3 nút đồng bộ bị khoá)

- [ ] B.1 (Task 5) Ẩn danh, đăng nhập: `/finance` → thêm 1 quỹ tiết kiệm "Quỹ A" → Cài đặt → "Xuất file JSON". Thêm quỹ "Quỹ B". Mở thêm 1 tab `/overview` trong cùng cửa sổ ẩn danh. Tab Cài đặt: "Nhập từ file" → chọn file vừa xuất → "Thay dữ liệu" → banner "Đã nạp …" kèm nút "Hoàn tác". Chuyển sang tab Tổng quan (nó tự ghi mốc tài sản hôm nay), đợi 2 giây, quay lại tab Cài đặt: nút "Hoàn tác" **vẫn còn** → bấm → "Đã hoàn tác lần nạp" → `/finance` có lại "Quỹ B"; tab Tổng quan tính cả "Quỹ B".
- [ ] B.2 (Task 5, chiều an toàn) Lặp lại phần nạp của B.1 → "Hoàn tác" hiện → ở tab kia vào `/journal` viết 1 bài → quay lại Cài đặt: nút "Hoàn tác" đã mất.
- [ ] B.3 (Task 6) Cửa sổ ẩn danh MỚI (trống), đăng nhập: `/overview` → thẻ "Máy này chưa có dữ liệu" / "Khôi phục dữ liệu". Mở `/study` (app tự tạo lịch ôn) → quay lại `/overview` → vẫn "Máy này chưa có dữ liệu". `/study` → thẻ "Từ cần ôn hôm nay" → "Hiện nghĩa" → "Quên" → `/overview` → thẻ đổi thành "Dữ liệu chưa được sao lưu" / "Sao lưu ngay"; Cài đặt có dòng "Có thay đổi chưa nằm trong bản sao nào.".

**C. Kết quả về muộn sau "Xoá toàn bộ" / đóng "Bản cũ" (Task 4) — store thử, cửa sổ ẩn danh, secret `thu-dong-bo`**

Chuẩn bị: DevTools → Network → menu throttling ("No throttling") → thêm profile tuỳ chỉnh "Chậm 20s" (Latency `20000` ms) → chọn nó. Mỗi request đồng bộ giờ mất ≥ 20 giây.

- [ ] C.1 Viết 1 bài nhật ký → "Tải lên" → trong lúc nút còn "Đang đồng bộ…": cuộn xuống "Bắt đầu lại" → "Xoá toàn bộ dữ liệu" → "Xoá vĩnh viễn" → nhập mật khẩu → "Xác nhận" → toast "Đã xoá toàn bộ dữ liệu.". Đợi request `/api/sync` xong (tab Network): KHÔNG có banner "Đã đồng bộ", không có hộp xung đột; DevTools → Application → Local Storage: không có key `backup-status`. Trả Network về "No throttling", dán lại `thu-dong-bo` → "Tải lên" → hộp "Đám mây đang có 1 bản khác" hiện (máy vừa trống không "nhớ" lần tải lên cũ) → "Huỷ".
- [ ] C.2 Chọn lại "Chậm 20s" → "Tải xuống" → làm lại đủ bước xoá như C.1 → đợi request xong: KHÔNG có hộp "Thay dữ liệu trên máy này?", 2 nút trở lại "Tải lên" / "Tải xuống". Dán lại secret.
- [ ] C.3 Vẫn "Chậm 20s": "Bản cũ" → bảng hiện "Đang tải danh sách…" → bấm X "Đóng danh sách bản cũ" → đợi request `/api/sync/history` xong: bảng KHÔNG tự mở lại. Trả Network về "No throttling" → "Bản cũ" → danh sách hiện bình thường.
- [ ] C.4 Dọn: xoá store thử trên dashboard (tuỳ chọn), đóng các cửa sổ ẩn danh / riêng tư.

- [ ] **Step 6: Báo lại để duyệt**

Báo chủ repo: kết quả Step 1–4, kết quả từng mục Kiểm tra tay (kể cả dòng in ra ở A.5), danh sách commit trên `fix/sync-races`. Chỉ merge vào `developer` khi chủ repo duyệt (CLAUDE.md mục 5). Không `git push` nếu chủ repo chưa yêu cầu.
