# Orange Banana

App cá nhân quản lý Tài chính · Chi tiêu · Nhật ký · Học tập · Mục tiêu, port từ bản bàn giao thiết kế sang Next.js 16 (App Router). Đã lên 7 trang chính (xem mục Tính năng) và hỗ trợ đồng bộ dữ liệu qua nhiều máy. Xem `CLAUDE.md` cho quy ước code/git đầy đủ.

## Chạy dự án

```bash
npm run dev            # dev server (Turbopack), http://localhost:3000
npm run build          # build production
npm run start          # chạy bản build
npm run lint            # eslint
npm run test            # vitest run
npm run format          # prettier --write .
npm run format:check    # prettier --check .
```

Repo pin cứng **Node 24.19.0** qua `.nvmrc` — chạy `nvm use` trước khi làm việc.

Tính năng đồng bộ dữ liệu qua nhiều máy (`/api/sync`, backend Vercel Blob) cần 2 biến môi trường trong `.env.local` (mẫu ở `.env.example`) mới hoạt động — không bắt buộc để chạy app ở local:

- `BLOB_READ_WRITE_TOKEN` — token của 1 Vercel Blob private store (`vercel link` + `vercel env pull` sau khi tạo store).
- `SYNC_SECRET` — chuỗi bí mật tự sinh (vd. `openssl rand -hex 32`), đặt cùng giá trị ở đây và ở Vercel dashboard khi deploy thật, dùng để chặn người lạ gọi `/api/sync`.

Ảnh của trang Plan (`/api/life-plan/images`) lưu trên Cloudinary gói miễn phí, tách khỏi Vercel Blob, nên cần thêm 3 biến (mẫu cũng ở `.env.example`). Thiếu biến nào thì ghi chép bằng chữ vẫn chạy, chỉ nút thêm ảnh bị khoá kèm lời giải thích. Tải lên, xem và xoá ảnh còn cần nhập khoá đồng bộ (cùng giá trị `SYNC_SECRET`) ở Cài đặt:

- `CLOUDINARY_CLOUD_NAME` · `CLOUDINARY_API_KEY` · `CLOUDINARY_API_SECRET` — đăng ký tài khoản Free ở [cloudinary.com](https://cloudinary.com), mở Console, trang **API Keys** có đủ Cloud name, API Key và API Secret; đặt cả 3 vào `.env.local` và Vercel dashboard (Production). Chỉ server đọc 3 biến này (không có tiền tố `NEXT_PUBLIC_`), link ảnh có chữ ký không bao giờ tới trình duyệt.
- Ảnh lưu dạng `authenticated` (riêng tư) trong thư mục `life-plan/production` khi `VERCEL_ENV=production`, mọi môi trường khác (máy dev, preview) vào `life-plan/development` — `.env.local` mang khoá thật nên ảnh tải lên từ `npm run dev` vào thẳng tài khoản thật, chỉ khác thư mục. Gói Free có 25 credit/tháng dùng chung (1 credit = 1GB lưu trữ, hoặc 1GB tải về, hoặc 1.000 lần xử lý ảnh); đầu trang Plan hiện tổng dung lượng ảnh đã dùng để tự theo dõi.

## Stack chính

| Nhóm | Công nghệ |
| --- | --- |
| Framework | Next.js 16.3.0 (App Router, Turbopack), React 19.2.8 |
| Ngôn ngữ / style | TypeScript 5, Tailwind CSS v4 |
| Form & validate | react-hook-form + Zod (qua `@hookform/resolvers`) |
| State | Zustand (`useSettings`) + `useState` đọc/ghi localStorage riêng từng feature (finance, budget, journal, study, goals) |
| UI primitive | `@base-ui/react`, custom qua CVA (`class-variance-authority`) để khớp token `--ob-*` |
| Biểu đồ | ApexCharts (`apexcharts` + `react-apexcharts`) — dùng ở trang Chi tiêu |
| Rich text / an toàn | `dompurify` — sanitize nội dung nhật ký (HTML do người dùng nhập) |
| Thông báo / icon | `sonner` (toast), `lucide-react` (icon) |
| Backend đồng bộ | `@vercel/blob` — lưu 1 file snapshot JSON cho `/api/sync`, cộng 10 bản cũ gần nhất ở `sync/history/` |
| Lưu ảnh | Cloudinary (gói Free) — ảnh trang Plan, gọi thẳng REST API bằng `fetch` + chữ ký SHA-1 (`node:crypto`), không thêm thư viện |
| Test | Vitest 3 + React Testing Library + jsdom (không dùng Jest) |
| Lint / format / git hook | ESLint 9 + Prettier, Husky (script `prepare`) chạy lint ở pre-commit |

## Cấu trúc thư mục

```
src/
├── app/
│   ├── layout.tsx             # root layout: nạp 3 font (display/text/num), metadata, bọc <AuthGuard>
│   ├── global-error.tsx        # lỗi ở chính root layout — thay cả trang, tự có <html>/<body>, render AppError
│   ├── page.tsx                # "/" → redirect sang /overview
│   ├── login/page.tsx          # "/login" — ngoài route group (app), không có sidebar
│   ├── sandbox/page.tsx        # "/sandbox" — xem trực quan component ui/ob, không phải feature
│   ├── api/sync/route.ts       # "/api/sync" — GET/POST, backup/restore qua Vercel Blob (bearer SYNC_SECRET); POST chặn ghi đè bản máy chưa thấy (409), cất bản cũ trước khi thay
│   ├── api/sync/history/       # "/api/sync/history" — GET danh sách bản cũ trên đám mây (GET /api/sync?version=<mã> lấy 1 bản)
│   ├── api/life-plan/images/   # "/api/life-plan/images" — POST/GET/DELETE ảnh trang Plan qua Cloudinary (bearer SYNC_SECRET); status/ báo server đã cấu hình Cloudinary chưa
│   └── (app)/                  # route group — shell cho user đã đăng nhập
│       ├── layout.tsx          # bọc <MoneyVisibilityProvider>, render Sidebar + <Toaster>
│       ├── error.tsx           # 1 trang văng lỗi → AppError thay phần nội dung, sidebar vẫn dùng được
│       ├── _components/sidebar.tsx   # topbar mobile + sidebar desktop, nav lọc theo module bật/tắt trong Cài đặt
│       ├── overview/page.tsx   # "/overview" — Tổng quan
│       ├── finance/page.tsx    # "/finance"  — Tài chính
│       ├── budget/page.tsx     # "/budget"   — Chi tiêu
│       ├── journal/page.tsx    # "/journal"  — Nhật ký
│       ├── study/page.tsx      # "/study"    — Học tập
│       ├── goals/page.tsx      # "/goals"    — Mục tiêu
│       ├── life-plan/page.tsx  # "/life-plan" — Plan (ghi chép, kế hoạch và ảnh trên 1 dòng thời gian)
│       ├── work/page.tsx       # "/work"     — Làm việc (màn Bento: hôm nay, standup, tuần này, ô theo cột)
│       └── settings/page.tsx   # "/settings" — Cài đặt
├── features/             # business logic theo feature — xem CLAUDE.md mục Feature Rules
│                          # 11 feature hiện có: overview, finance, budget, journal, study, goals, life-plan, work, settings, login, calc
│                          # (xem mục Tính năng dưới để biết mỗi feature làm gì)
├── components/
│   ├── ui/                # 14 component nền shadcn/ui + @base-ui/react, custom theo token --ob-*
│   ├── ob/                 # 15 component riêng Orange Banana (mascot Snake, Streak, FundPicker, GrammarHighlightCard...)
│   ├── app-error.tsx       # màn báo lỗi dùng chung cho (app)/error.tsx và global-error.tsx
│   ├── auth-guard.tsx      # bọc root layout, check localStorage, đẩy về /login nếu chưa đăng nhập
│   └── money-visibility-provider.tsx  # context "ẩn số tiền", bọc trong layout (app)
├── lib/                   # helper + data layer dùng chung ≥ 2 feature (finance/, budget/, goals/, journal/, study/, net-worth/, settings/) — xem bảng ở mục Component hiện có
└── test/                  # setup file cho Vitest

content/                   # vocabulary.jsonl (422 từ, mỗi từ đã có ảnh minh hoạ, chủ đề và cấp độ CEFR), grammar.jsonl — dữ liệu học tập, không phải code
public/assets/             # logo, app-icon, avatar, icons/ (13 icon module dùng ở goals/overview...), vocab/ (422 ảnh minh hoạ từ vựng)
```

## Tính năng

| Route | Feature | Mô tả |
| --- | --- | --- |
| `/overview` | `overview` | Tổng quan — tổng hợp số liệu từ finance/budget/goals/journal/study, không có state riêng, mỗi phần bị ẩn nếu module tương ứng đang tắt ở Cài đặt. Đầu trang có thẻ nhắc sao lưu (dẫn tới `/settings#data`): máy chưa có dữ liệu (từ đã chấm ôn, điểm hay chuỗi ngày chơi mini-game cũng tính là dữ liệu; lịch ôn trang Học tự tạo thì không) → "Khôi phục dữ liệu"; có dữ liệu chưa sao lưu lần nào, hoặc đã đổi mà bản sao gần nhất (file hay đám mây) cũ từ 7 ngày → "Sao lưu ngay"; tự ẩn ngay khi xuất file / tải lên / nạp xong |
| `/finance` | `finance` | Tài chính — thẻ "Tài sản ròng theo thời gian" ngay dưới thẻ Tài sản ròng và 5 trụ (1 hàng riêng): đường tài sản ròng theo từng ngày (ApexCharts, trục thời gian thật — ngày không mở app thì đoạn thẳng nối qua; tới 31 ngày thì chấm từng ngày có số), chọn 3 tháng / 6 tháng (mặc định) / 1 năm / Tất cả, dòng "Tăng/Giảm X so với dd/mm/yyyy" (tăng xanh, giảm đỏ đậm; ẩn số tiền thì nhãn trục, tooltip và số này thành dấu chấm); bỏ các ngày 0 lúc app chưa có số nào và ngày sau hôm nay; chưa đủ 2 ngày có số thì hiện lời nhắc. Điểm của 1 ngày được ghi mỗi lần mở Tổng quan hay Tài chính, và cập nhật ngay khi số liệu tài chính đổi lúc trang Tài chính đang mở (đọc tươi `finance-data`). 5 tab: Tiết kiệm · Nợ thẻ tín dụng (có màu tuỳ chỉnh) · Tích lũy vàng (nhiều cửa hàng, mỗi cửa hàng 1 giá riêng) · Tích lũy bạc (tính theo lượng nguyên, không quy đổi; danh sách cửa hàng và giá riêng; giá trị bạc cộng vào Tài sản ròng) · Đầu tư. Tab vàng và tab bạc dùng chung bộ component `metal-*` + `MetalTab`, chỉ khác cấu hình trong `metal-config.ts`. Mỗi lần mua vàng/bạc có nút "Tặng": lấy ra 1 số nguyên phân/lượng (ghi ngày, ghi chú), lần mua chỉ còn tính phần chưa tặng (số đang giữ, giá vốn, Tài sản ròng giảm theo), trị giá lần tặng theo giá mua lúc đó; mục "Lịch sử tặng" xem/sửa/huỷ (huỷ thì số lượng về lại lần mua). Nút "Bán" cạnh nút Tặng: bán 1 số nguyên phân/lượng, tổng tiền thực nhận cộng vào 1 sổ tiết kiệm (chọn bằng nút chọn quỹ) trong cùng 1 lần ghi, lần mua còn lại = đã mua − đã tặng − đã bán, lãi/lỗ đã chốt = tiền nhận − số bán × giá mua; mục "Lịch sử bán" ghi tổng lãi/lỗ đã chốt và huỷ được (số lượng về lại lần mua, tiền rút lại khỏi đúng sổ đã nhận — không huỷ được khi sổ đã xoá hoặc không đủ tiền); đổi tên sổ thì lần bán đổi theo, xoá sổ thì lần bán đã gửi vào đó bị đánh dấu "(đã xoá)". Tab Tiết kiệm: mỗi quỹ có nút "Lịch sử" (chỉ để xem, không sửa/xoá dòng nào — nhầm thì điều chỉnh bù) gộp, mới nhất trước, các dòng tự ghi (Mở quỹ với số tiền ban đầu khác 0 · Nạp thêm / Rút ra qua "Điều chỉnh số dư", có ô Ghi chú · Sửa số dư qua "Sửa quỹ") với lần tất toán tháng và lần bán vàng/bạc vào quỹ đó, kèm số dư sau mỗi dòng; dòng cuối "Số dư trước khi có lịch sử" = số dư hiện tại − tổng mọi dòng (ẩn khi bằng 0). Xoá quỹ xoá luôn các dòng tự ghi của nó (tất toán, lần bán giữ nguyên). Quỹ có ô "Hạn chót" (mm/yyyy, không bắt buộc): chưa đạt mục tiêu thì dòng quỹ ghi "Cần gửi thêm X mỗi tháng để kịp mm/yyyy" (phần còn thiếu chia cho số tháng từ tháng này tới tháng hạn, tính cả 2 đầu, làm tròn lên), qua hạn thì "Đã quá hạn mm/yyyy". Tab vàng và tab bạc có thẻ "Giá theo ngày": mỗi cửa hàng 1 đường giá (₫/phân hay ₫/lượng) trên trục ngày thật, chip 3 tháng · 6 tháng · 1 năm · Tất cả, ẩn số tiền thì trục và tooltip thành dấu chấm; mỗi cửa hàng giữ tối đa 1 giá mỗi ngày (`history` trong cửa hàng) — giá gõ cuối cùng trong ngày, ghi ngay trong lần ghi giá hôm nay (thêm cửa hàng có giá cũng ghi điểm đầu; xoá trống ô giá thì bỏ điểm hôm nay, các ngày trước giữ nguyên); cửa hàng chưa có điểm hôm nay thì biểu đồ tạm hiện giá đang nhập làm điểm hôm nay (chỉ để vẽ, không lưu); đổi tên cửa hàng giữ lịch sử giá, xoá cửa hàng thì mất theo |
| `/budget` | `budget` | Chi tiêu — nhập lương hàng tháng và các khoản thu khác (thưởng, làm thêm, được cho, khác — ghi vào hôm nay ở thẻ "Thu nhập khác tháng này" (nút "Thêm" mở hộp ghi), đứng cạnh thẻ "Khoản chi định kỳ" và trước ô "Ghi khoản chi", chỉ ghi và xoá; cộng với lương khi tính dư/thiếu và tất toán, kể cả thẻ "Chi tiêu tháng này" ở Tổng quan; tháng vẫn phải có lương, kể cả 0 đ, mới tất toán được; không vào biểu đồ chi tiêu), ghi từng khoản chi kèm tag tuỳ biến (cấu hình ở Cài đặt), lưu các khoản chi định kỳ (tiền nhà, internet, gói đăng ký…) thành mẫu ở thẻ "Khoản chi định kỳ" (mỗi tháng bấm "Ghi" ở mẫu — số tiền điền sẵn, sửa được — là thành 1 khoản chi hôm nay; mẫu đã ghi tháng này hiện "Đã ghi dd/mm", qua ngày hạn mà chưa ghi hiện "Đến hạn"; mỗi mẫu chỉ ghi được 1 lần mỗi tháng; xoá khoản chi đã ghi thì mẫu về "chưa ghi"; xoá mẫu không xoá các khoản chi đã ghi từ nó; mẫu không gắn thẻ tín dụng), xem biểu đồ theo tag (vòng tròn xếp nhãn lớn trước, ghi tên tối đa 6 nhãn từ 3% trở lên, các nhãn nhỏ còn lại gom thành "Khác") và biểu đồ 6 tháng gần nhất (ApexCharts) — thẻ "Tổng hợp chi tiêu tháng" (ngay sau "Khoản chi tháng này") hiện chi tiêu theo nhãn của riêng 1 tháng, mặc định là tháng này — chọn tháng ở icon lịch ngay sau tiêu đề thẻ (lịch theo năm, lưới 12 tháng, tháng có khoản chi có chấm, lùi được tới năm của khoản chi đầu tiên), hay bấm 1 cột hoặc nhãn tháng ở biểu đồ 6 tháng, "tất toán" tháng: dư thì cộng vào 1 quỹ tiết kiệm, thiếu thì rút từ 1 quỹ (nút chọn quỹ hiện số dư rút gọn) — số tiền còn phải tất toán luôn tính lại từ dữ liệu gốc; mọi tháng cũ có lương mà còn lệch đều được nhắc cho tới khi tất toán xong; tháng đang chạy phải có lương (kể cả 0 đ) mới tất toán được; các lần tất toán bấm trong tháng hiện ở khối "Chốt sổ" đầu danh sách "Khoản chi tháng này" (không cộng vào số đã chi; lần tất toán vào/rút từ 1 quỹ đã xoá ghi "(đã xoá)", kể cả khi sau đó có quỹ mới trùng tên); nhãn "Quẹt thẻ" gắn khoản chi với 1 thẻ tín dụng (tính 0 đ vào chi tiêu, cộng vào nợ thẻ), nhãn "Trả nợ thẻ" mới ghi tự trừ nợ thẻ; các lần tặng và bán vàng/bạc trong tháng hiện ở khối "Vàng/bạc tháng này" ngay dưới khối "Chốt sổ" (chỉ để xem: lần tặng ghi trị giá theo giá mua, lần bán ghi tiền thực nhận và sổ nhận tiền; không cộng vào số đã chi hay tất toán); thẻ "Khoản chi tháng này" có thanh lọc: tìm theo ghi chú/nhãn/thẻ (không cần gõ dấu), chọn mốc thời gian (tháng này, tháng trước, 3 tháng gần nhất, năm nay, tất cả — khoản chi của tháng đã qua chỉ để xem, không sửa/xoá), lọc 1 hay nhiều nhãn, và "Xuất CSV" đúng các khoản đang khớp (UTF-8 có BOM, dấu phẩy, số tiền thật kể cả khi đang ẩn số tiền — mở bằng Excel/Google Sheets); bộ lọc không lưu, mở lại trang là về tháng này |
| `/journal` | `journal` | Nhật ký — ghi chú rich-text hàng ngày (sanitize qua `dompurify`) kèm mood (danh sách mood tuỳ biến ở Cài đặt), có card "On this day" gợi lại bài viết cùng ngày các năm trước; bài mới đang viết dở (chữ + mood) tự lưu nháp trên máy (key `journal-draft`, ~0,6 giây sau khi ngừng gõ và ngay khi ẩn tab/rời trang), mở lại trang thì khôi phục kèm dòng "Đã khôi phục bản nháp lúc …" và nút "Bỏ nháp"; nháp không xuất file, không đồng bộ, bị dọn khi lưu bài hay "Bắt đầu lại" |
| `/study` | `study` | Học tập — 4 tab: **Hôm nay** (task hàng ngày + Pomodoro + thẻ "Từ cần ôn hôm nay": lượt ôn lại tới hạn theo lịch SM-2 trước, rồi tối đa 10 từ mới mỗi ngày gắn nhãn "Mới" — đếm theo ngày từ mới được chấm lần đầu ở thẻ ôn, `introducedOn` (mini-game không bao giờ chấm từ mới) — 5 thẻ mỗi lượt; đầu trang và Tổng quan đếm riêng "N từ cần ôn · M từ mới" + 1 điểm ngữ pháp cố định theo ngày) · **Từ vựng** (lưới 13 chủ đề kèm tiến độ đã học; mở 1 chủ đề thì thấy từ chia theo cấp độ CEFR A1 → C2; dải nút lọc theo cấp dùng ở cả 2 màn; trong 1 chủ đề, nút **Ghi nhớ** luôn đứng cuối dải lọc: thay lưới từ bằng bài gõ lại từng từ — hiện ảnh + nghĩa tiếng Việt, gõ từ tiếng Anh rồi "Xác nhận" để chấm, "Trước"/"Sau" chuyển từ, sai thì gõ lại hay "Xem đáp án"; chấm không phân biệt hoa thường/khoảng trắng/gạch nối; chỗ trống "..." để trống hay điền 1–3 từ đều được, phần trong ngoặc là tuỳ chọn (tên viết tắt trong ngoặc như "the UK" gõ riêng cũng đúng), "a/b" là 1 trong 2, sau dấu "+" chỉ mẫu ngữ pháp ("+ adj.") là tuỳ chọn; gõ 1 từ khác cùng nghĩa tiếng Việt trong kho cũng tính đúng ("Cũng đúng!" kèm từ của thẻ); chỉ luyện các từ của cấp đang lọc, không lưu kết quả; chuyển tab rồi quay lại vẫn ở chế độ Ghi nhớ nhưng lượt bắt đầu lại) · **Ngữ pháp** (2 tab sau đọc từ `content/*.jsonl`) · **Trò chơi** (3 mini-game ôn từ vựng — xem chi tiết bên dưới) |
| `/goals` | `goals` | Mục tiêu — 3 mục tiêu tính từ dữ liệu Tài chính thật, riêng mục "mua xe" có thể gắn thủ công vào 1 quỹ tiết kiệm cụ thể |
| `/life-plan` | `life-plan` | Plan — 1 dòng thời gian (mới nhất ở trên, vạch "Hôm nay" chia phần sắp tới và phần đã qua, hiện dần 20 mục mỗi đợt) gồm **ghi chép** (ngày, tiêu đề, nội dung giữ xuống dòng, tối đa 10 ảnh, gắn hoặc không gắn 1 kế hoạch) và **kế hoạch** (tên, năm muốn đạt — tháng tuỳ chọn, trạng thái Dự định/Đang làm/Đã đạt, nhãn "Quá hạn" khi chưa đạt mà trễ hạn); bấm 1 kế hoạch ở dải nút đầu trang để chỉ xem kế hoạch đó và các ghi chép đã gắn, xoá kế hoạch thì ghi chép chỉ bị bỏ gắn. Ảnh thu nhỏ ngay trên trình duyệt (cạnh dài ≤ 1600px, WebP 0,8) rồi lưu riêng tư trên Cloudinary qua `/api/life-plan/images`, mỗi máy chỉ tải về 1 lần rồi giữ trong IndexedDB; xoá ghi chép hay bỏ ảnh khi sửa thì ảnh rời cả Cloudinary lẫn IndexedDB, trừ ảnh 1 ghi chép khác trên máy vẫn dùng (2 bản của 1 ghi chép sau "Nạp và giữ" mang chung ảnh); đầu trang hiện tổng dung lượng ảnh đã dùng (ảnh nhiều ghi chép cùng dùng tính 1 lần). Chữ nằm trong localStorage `life-plan-data` và đi cùng sao lưu/đồng bộ (bản sao chỉ mang mã ảnh). Form ghi chép và form kế hoạch có thay đổi chưa lưu (chữ, ngày, kế hoạch gắn, ảnh thêm/bỏ — kể cả ảnh vừa chọn còn đang thu nhỏ) thì Huỷ, Esc hay chạm ra ngoài không đóng ngay mà hỏi lại ngay trong form ("Tiếp tục soạn" / "Bỏ ghi chép"), không chồng thêm hộp thoại |
| `/work` | `work` | Làm việc — một màn **Bento** (lưới ô to nhỏ như Tổng quan, không tab): ô thêm việc nhanh (tên + chip Hôm nay / Ngày mai / Cao, vào cột đầu) · ô tối **Hôm nay** (việc trễ hạn + đến hạn hôm nay, tick là xong, thanh "x/y xong hôm nay") · ô **Standup** (xem trước Hôm qua / Hôm nay / Vướng mắc — gợi ý mang theo vướng mắc của bản trước; "Viết standup" mở khung trượt soạn/lưu/copy) · ô **Tuần này** (số việc xong từng ngày, "Báo cáo" mở báo cáo tuần trong khung trượt) · ô **Sắp tới** (hạn trong 7 ngày) · mỗi cột của bảng 1 ô (cột tuỳ biến — mặc định Bắt đầu / Đang làm / Hoàn thành; cột cuối luôn là cột "đã xong", ô của nó chỉ hiện 5 việc vừa xong; "Xem tất cả" mở cả cột trong khung trượt). Thẻ việc: tick, bấm tên để sửa (tên, trạng thái, hạn, ưu tiên), menu "…" (Sửa / Chuyển sang… / Xoá), chip "Trễ N ngày" / "Hôm nay" / "T5 · 05/11", cờ cam cho ưu tiên cao. Nút "Quản lý cột" cạnh tiêu đề: đổi tên, thêm, xoá cột, đổi thứ tự các cột trước cột cuối — cột cuối luôn nằm cuối và không xoá được (đổi cột "đã xong" là mất ngày xong của việc), bảng có ít nhất 2 cột (bảng cũ chỉ còn 1 cột được thêm cột "Bắt đầu" phía trước). Thẻ "Việc hôm nay" ở Tổng quan |
| `/settings` | `settings` | Cài đặt — hồ sơ, danh sách mood, danh sách tag chi tiêu (2 thẻ này như danh sách lần mua vàng: hiện nửa đầu, "Xem thêm" để hiện hết, thêm mood mới thì tự mở hết), bật/tắt module (điều khiển sidebar + Tổng quan), dòng "Dữ liệu đang dùng X / 5 MB" đầu thẻ Dữ liệu (thanh đo cả localStorage, tính như Safari/iPhone — 2 byte/ký tự, chặt nhất, Chrome chứa gấp đôi; từ 80% chuyển đỏ và nhắc xuất file), dòng "Sao lưu gần nhất: file … · đám mây …" kèm còn thay đổi chưa sao lưu hay không (máy này tự nhớ ở key `backup-status`, không đi vào bản sao), xuất/nhập dữ liệu (JSON), đồng bộ 2 chiều qua cloud (bấm tay "Tải lên"/"Tải xuống"), xoá toàn bộ dữ liệu. Nạp bản sao (file hay đám mây): hộp xác nhận liệt kê bài nhật ký, ghi chép / kế hoạch Plan chỉ có trên máy này và cho "Nạp và giữ" để gộp chúng vào; nạp xong có nút "Hoàn tác" (trả đúng dữ liệu trước khi nạp, mất khi có gì khác ghi xuống — trừ mốc lịch sử tài sản Tổng quan và Tài chính tự ghi — hay rời Cài đặt). Tải lên kèm ETag bản đám mây máy này dựa trên: máy khác đã tải lên sau đó (hay máy này chưa tải xuống lần nào) thì hỏi "Tải xuống trước" / "Vẫn tải lên" thay vì ghi đè; mỗi lần tải lên cất bản đang có vào "Bản cũ" (10 bản gần nhất, nạp lại được) |
| _(modal, không có route)_ | `calc` | Máy tính bỏ túi — mở từ sidebar, gõ biểu thức trực tiếp (sanitize trước khi `Function()` eval), xem trước kết quả, lưu 4 phép tính gần nhất |
| `/login` | `login` | Đăng nhập mock (so khớp tài khoản hardcode trong `src/lib/mock-account.ts`, không có backend thật) — khoá 10 phút sau 5 lần sai (`useAttemptLockout`), bảo vệ toàn app qua `AuthGuard` |

### Mini-game trong Học tập (`src/features/study/components/games/`)

Tab "Trò chơi" gồm 3 mini-game ôn từ vựng, dùng chung 1 khung điều phối `GameTab` (state máy `{ kind: "menu" } | { kind: "playing" } | { kind: "result" }`) bao quanh bởi `GameMenuCard` (menu chọn game + streak chơi hàng ngày) và `GameResultCard` (màn kết quả):

| Game | Cơ chế | File |
| --- | --- | --- |
| Trắc nghiệm (`quiz`) | Chọn đúng nghĩa trong 4 lựa chọn, 10 câu, mỗi câu giới hạn 10 giây (đồng hồ đứng khi chuyển tab hay khoá màn hình) | `quiz-game.tsx` |
| Ghép cặp (`match`) | Lật thẻ tìm đúng cặp từ ↔ nghĩa, 6 cặp, nổ pháo hoa (`Fireworks`) mỗi lần ghép đúng; chỉ để luyện, không chấm lịch ôn | `match-game.tsx` |
| Gõ từ (`spelling`) | "Falling words" — từ rơi dần xuống, gõ đúng từ trước khi chạm đáy, 5 mạng, 10 từ/lượt; chỉ rút từ gõ lại được nguyên văn (chữ, số, khoảng trắng, gạch nối — bỏ mục có "...", ngoặc, "/", "+"); từ đứng yên khi chuyển tab hay khoá màn hình | `spelling-game.tsx` |

`game-registry.ts` là nguồn sự thật duy nhất ánh xạ mỗi `GameType` (`"quiz" | "match" | "spelling"`) sang icon/nhãn/điểm tối đa/component (đọc từ hằng số dùng chung trong `game-config.ts`), tránh lặp lại danh sách 3 game này ở nhiều nơi. Kết quả mỗi ván ghi qua `useStudy().recordGameResult(type, score)` — lưu điểm cao nhất riêng từng game (`GameHighScores`) và 1 streak chơi hàng ngày dùng chung cho cả 3 game (`GameStreak`).

Trắc nghiệm và Gõ từ báo từng từ trả lời đúng/sai qua `onWordReviewed` → `useStudy().gradeFromGame`: chỉ từ **đang tới hạn ôn hôm nay** (đã chấm ít nhất 1 lần hay seed "đã học", `dueAt` đã tới — `isDueReview` trong `srs-calculations.ts`) mới được chấm, đúng → "Nhớ", sai → "Quên", vẫn tối đa 1 lần chấm/từ/ngày như thẻ ôn; từ mới và từ chưa tới hạn chỉ là luyện thêm, lịch ôn giữ nguyên. Câu hết giờ khi chưa trả lời câu nào, hay từ rơi chạm đáy khi chưa gõ chữ nào, không bị chấm "Quên". Ghép cặp không báo gì.

## Component hiện có

### `components/ui/` (16 file) — nền shadcn/ui + `@base-ui/react`, custom theo token `--ob-*`

| Component | Props chính |
| --- | --- |
| `AlertDialog` | `open` · `onOpenChange` · `title` · `description` · `confirmLabel` · `cancelLabel` · `onConfirm` · `destructive` |
| `Button` | `variant` primary/secondary/reward/ghost/**outline** · `size` sm/md/lg · `fullWidth` |
| `Card` | `tone` plain/invert/reward/soft · `label` · `action` · `elevated` |
| `DropdownMenu` | `DropdownMenuTrigger` · `DropdownMenuContent` (`align`, `side` — portal, không bị khung cuộn cắt) · `DropdownMenuLabel` · `DropdownMenuItem` · `DropdownMenuRadioGroup` (`value`, `onValueChange`) + `DropdownMenuRadioItem` (`closeOnClick`) — menu `@base-ui/react`, dùng cho menu "…" (Sửa / Chuyển sang / Xoá) trên thẻ việc ở trang Làm việc |
| `Field` | `label` · `hint` · `prefix` · `suffix` · `numeric` · `group` (format số kiểu `vi-VN`) · `invalid` |
| `Modal` | `open` · `onOpenChange` · `role` dialog/alertdialog · `ariaLabelledBy`/`ariaLabel` · `panelClassName` · `variant` center/sheet (khung trượt mép phải, điện thoại trượt từ dưới) · `keepMounted` (đóng vẫn giữ nội dung, vd. chữ đang gõ) — portal, focus trap, khoá scroll, Esc chỉ đóng hộp trên cùng; nền cho `AlertDialog` và mọi modal chỉnh sửa trong các feature |
| `Popover` | `PopoverTrigger` (`render`) · `PopoverContent` (`align`, `side`, `sideOffset` — portal, z-50 dưới tooltip) — popup `@base-ui/react`, dùng cho lịch chọn tháng ở thẻ "Tổng hợp chi tiêu tháng" |
| `Progress` | `value` · `track` · `tone` reward/action/expense · `label` · `hint` |
| `Switch` | `label` · `hint` · `checked` · `onCheckedChange` · `disabled` |
| `Tag` | `module` taichinh/hoctap/ghichu/tamtrang/muctieu/kehoach |
| `Textarea` | `label` · `hint` (nối bằng `aria-describedby`) · `rows` · props của `<textarea>` — ô nhiều dòng cùng khung với `Field` |
| `Tooltip` | `TooltipProvider` (delay 300, đặt ở root layout) · `TooltipTrigger` (`render`) · `TooltipContent` — z-[70], trên lớp phủ máy tính; nút icon dùng qua `ActionTooltip` |
| `Toaster` (sonner) | wrapper `sonner`, theme + icon + màu đã khớp token `--ob-*` |
| `Checkbox`, `Input`, `Label` | primitive gốc shadcn/`@base-ui/react` — dùng làm nền cho các component trên, ít khi gọi trực tiếp |

### `components/ob/` (15 file) — không có primitive shadcn tương ứng, viết riêng

| Component | Props chính |
| --- | --- |
| `Snake` | `pose` wave/cheer/banana/book/sleep/focus/calc · `size` · `dark` — mascot chính của app (rắn chuối), xem chi tiết dưới |
| `Figure` | `value` · `unit` · `delta` · `direction` up/down · `caption` · `size` lg/sm |
| `CountMoney` | như `Figure` (trừ `value`/`unit`) + animation đếm số tiền tăng dần, tự mask khi bật "ẩn số tiền" |
| `Empty` | `pose` (dùng lại `Snake`, mặc định `sleep`) · `title` · `hint` · `size` — trạng thái rỗng chung |
| `NetWorthCard` | `summary` (`FinanceSummary`) — card tài sản ròng, ghép từ `Card` + `CountMoney` |
| `Streak` | `days` · `done` · `icon` — dùng cả cho streak học tập lẫn streak chơi mini-game |
| `Tabs` | `tabs` · `active` · `onChange` |
| `TaskItem` | `label` · `done` · `onToggle` |
| `Confetti` | `n` (số lượng mảnh confetti) |
| `Fireworks` | `sparksPerBurst` — hiệu ứng pháo hoa CSS, dùng khi ghép đúng cặp thẻ trong mini-game Ghép cặp |
| `FundPicker` | `savings` · `selected` · `onSelect` — chọn 1 quỹ tiết kiệm, dùng chung ở Mục tiêu (gắn quỹ mua xe) và Chi tiêu (tất toán tháng); mỗi nút hiện số dư rút gọn cạnh tên quỹ (`formatMoneyCompact`: 8k · 50xu · 500k · 1,5tr · 2 tỷ), số dư đầy đủ đọc qua `aria-describedby`, tự che khi bật "ẩn số tiền" |
| `ImageWithFallback` | `src` · `alt` · `iconSize` · `imageSizes` — wrapper `next/image` tự rơi về icon khi thiếu ảnh hoặc load lỗi (dùng cho ảnh minh hoạ từ vựng) |
| `SpeakButton` | `word` · `size` sm/md — phát âm 1 từ tiếng Anh qua Web Speech API (`speakWord`) |
| `GrammarHighlightCard` · `GrammarListCard` | `entry` / `entries` · `vocab` — thẻ "Ngữ pháp hôm nay" (dùng ở Học tập và Tổng quan) và danh sách ngữ pháp, tô sáng từ vựng trong câu ví dụ, có nút dịch từng câu |
| `HighlightedSentence` | `sentence` · `vocabIndex` — 1 câu ví dụ với các từ có trong kho từ vựng được tô sáng (dùng trong 2 thẻ trên) |

**Mascot `Snake`** là rắn chuối (chủ app tuổi Tân Tỵ): rắn con vàng như chuối chín có chấm nâu, cuộn 2 vòng, cuống chuối kèm lá non trên đầu, chóp đuôi nâu như đầu quả chuối — không có tay nên đuôi làm thay. Xuất hiện lặp lại nhiều nơi (trạng thái rỗng, trang chủ...) qua 7 giá trị `pose`: `wave` (mặc định, vẫy đuôi có animation), `cheer` (ăn mừng, đuôi giơ cao + lấp lánh), `banana` (dựng quả chuối trên chóp đuôi), `book` (đọc sách), `sleep` (ngủ, dùng trong `Empty`), `focus` (đeo tai nghe tập trung), `calc` (đuôi bấm máy tính). `dark` cho nền tối: bóng dưới chân, chữ z, tai nghe và cuống chuối đổi sang màu sáng hơn. Nền vàng (`--ob-color-reward`) trùng màu thân rắn nên vòng cuộn và đuôi biến mất — chỗ nào đặt rắn trên nền vàng thì lót đĩa kem như thẻ nghỉ của Pomodoro. Tâm của animation vẫy đuôi, chớp mắt, chữ z (`.ob-wave-tail`, `.ob-blink`, `.ob-z1`–`.ob-z3` trong `globals.css`) đặt theo toạ độ viewBox 64×64 của `Snake` — vẽ lại linh vật thì dời theo.

### Khác

| Component | Vị trí | Vai trò |
| --- | --- | --- |
| `AppError` | `src/components/app-error.tsx` | `retry` — màn "Trang này vừa gặp lỗi" (nút "Thử lại" gọi `retry` của Next, link "Mở thẻ Dữ liệu" tới `/settings#data`), render bởi `src/app/(app)/error.tsx` và `src/app/global-error.tsx` |
| `AuthGuard` | `src/components/auth-guard.tsx` | Bọc `children` trong root layout, check user trong `localStorage` (qua `src/lib/auth.ts`), đẩy về `/login` nếu chưa đăng nhập; hiện spinner trong lúc chờ check |
| `MoneyVisibilityProvider` | `src/components/money-visibility-provider.tsx` | Context "ẩn số tiền" toàn app (`useMoneyVisibility()`), bọc trong `src/app/(app)/layout.tsx`, lưu trạng thái qua `src/lib/money-visibility-storage.ts` |

### `src/lib/` — helper và data layer dùng chung ≥ 2 feature

| File | Vai trò |
| --- | --- |
| `finance/` · `budget/` · `goals/` · `journal/` · `study/` · `net-worth/` · `settings/` · `work/` · `life-plan/` | Data layer của từng domain mà ≥ 2 feature cùng đọc/ghi: `types.ts`, `*-storage.ts` (đọc/ghi localStorage + hàm `parse*`), `*-calculations.ts` (hàm thuần), hook `use-*.ts`. `finance/` có thêm `metal-calculations.ts` (giá, lãi/lỗ, tổng hợp theo cửa hàng dùng chung cho vàng và bạc) và `fund-ref.ts` (`resolveFundRef` — tên quỹ để hiện cạnh 1 lần tất toán / lần bán: quỹ còn → tên hiện tại, quỹ đã xoá → tên chụp lúc ghi kèm cờ `fundDeleted`), `fund-history.ts` (`buildFundHistory` — lịch sử 1 quỹ gộp dòng nạp/rút tự ghi `fundMoves` ở finance-data, lần tất toán ở budget-data và lần bán vàng/bạc, kèm số dư sau mỗi dòng và dòng "Số dư trước khi có lịch sử") và `fund-deadline.ts` (`fundDeadlinePlan` — số cần gửi mỗi tháng để kịp hạn chót của quỹ, hay đã quá hạn). `budget/` có thêm `card-link.ts` (nhãn "Quẹt thẻ" / "Trả nợ thẻ", chiều nợ thẻ của 1 khoản chi, `linkedCard` · `cardLinkLabel` — thẻ mà khoản chi gắn thẻ trỏ tới theo id, "Thẻ đã xoá" khi không còn). `life-plan/` có thêm `cloudinary.ts` (gọi REST API Cloudinary, chỉ server import) và `image-cache.ts` (cache ảnh trong IndexedDB, "Bắt đầu lại" dọn sạch). `settings/` gồm `settings-storage.ts` (`AppSettings` + default `DEFAULT_SETTINGS`/`DEFAULT_MODULES`/`DEFAULT_TAGS`, `TINT_PALETTE`/`EMOJI_PICKER`), `use-settings.ts`, `greeting.ts` (`splitGreeting`); `study/` có thêm `content-loader.ts` (đọc `content/*.jsonl`, chỉ dùng phía server) |
| `auth.ts` | Auth mock qua localStorage: `getStoredUser` · `setStoredUser` · `clearStoredUser` |
| `data-change-bus.ts` | Pub/sub nhỏ (`notifyDataChanged` · `onDataChanged`) báo hiệu dữ liệu vừa đổi giữa các component không liên quan trực tiếp |
| `backup/` | Trạng thái sao lưu của máy này (key `backup-status`): `backup-status-storage.ts` (lần xuất file / đám mây gần nhất, dấu vân tay dữ liệu lúc đó, ETag bản đám mây đang dựa trên — `markBackedUp` · `markRestored` · `dataFingerprint`), `backup-reminder.ts` (hàm thuần `backupReminder` · `formatBackupAge`), hook `use-backup-status.ts` (chỉ đọc, đọc lại ở mọi lần ghi) — dùng bởi Cài đặt và Tổng quan |
| `data-transfer.ts` | Định dạng bản sao xuất/nhập/đồng bộ: `buildExportPayload` · `parseImportPayload` · `exportFileName` · `uploadedSummary` · `EXPORT_VERSION`, cộng `RESTORE_KEYS` (mọi key 1 lần nạp ghi đè) · `readLocalSnapshot` · `isSnapshotEmpty` — dùng bởi Cài đặt, `backup/` và route `/api/sync` |
| `date.ts` | Helper ngày/tháng tiếng Việt: `longDate` · `dayKey` · `dayKeyFromIso` (chuỗi ISO → ngày theo giờ máy) · `formatDayKey` · `monthKey` · `monthKeyFromDayKey` · `isMonthKey` (key tháng đúng dạng YYYY-MM, tháng 01–12) · `isDayKey` (dayKey đúng dạng yyyy-mm-dd của 1 ngày có thật) · `monthsFrom` · `shiftMonth` · `shiftDay` · `formatMonthKey` · `parseMonthInput` / `formatMonthInput` (tháng gõ tay mm/yyyy ↔ key tháng YYYY-MM) |
| `download-file.ts` | `downloadBlob(name, blob)` — tải 1 Blob xuống máy qua link tạm (thu hồi object URL sau 1 giây), dùng chung cho file sao lưu JSON ở Cài đặt và file CSV khoản chi ở Chi tiêu |
| `entity-id.ts` | `EntityId` — id của quỹ tiết kiệm, thẻ tín dụng, cửa hàng vàng/bạc: `newEntityId()` (ngẫu nhiên, không bao giờ dùng lại) · `legacyEntityId(name)` (`legacy:<tên>` cho mục lưu trước khi có id) · `withEntityIds(items)` (gắn id lúc đọc) |
| `format.ts` | `formatMoney(n, hidden)` (VNĐ, ẩn bằng dấu chấm khi bật "ẩn số tiền") · `groupVN(value)` (nhóm số hàng nghìn cho input) · `formatMoneyCompact(n, hidden)` (rút gọn, cắt xuống: 8k · 50xu · 500k · 1,5tr · 2 tỷ; ẩn → `•••`) · `pastedMoneyDigits(text)` (lấy chữ số từ số tiền dán vào) |
| `mock-account.ts` | `MOCK_ACCOUNT` — tài khoản demo hardcode cho `login` |
| `money-visibility-storage.ts` | Đọc/ghi localStorage cờ "ẩn số tiền": `getHideMoney` · `setHideMoney` |
| `next-id.ts` | `nextId(existing)` — sinh id số nguyên tiếp theo (`max(id hiện có) + 1`), dùng chung bởi `use-finance.ts` và `use-budget.ts` cho lần mua/tặng/bán, khoản đầu tư, khoản chi… — không dùng cho quỹ, thẻ, cửa hàng (xem `entity-id.ts`) |
| `safe-array.ts` | `safeArray(schema, value)` — parse mảng theo từng phần tử bằng zod, phần tử hỏng chỉ bị bỏ riêng nó |
| `speak.ts` | `speakWord(word)` — phát âm tiếng Anh qua Web Speech API |
| `sync-auth.ts` | `checkSyncSecret(request)` — so header `Authorization: Bearer` với `SYNC_SECRET`, dùng chung cho `/api/sync` và `/api/life-plan/images` |
| `sync-blob.ts` | Đường dẫn Vercel Blob của bản đồng bộ và lịch sử bản cũ (`SYNC_PATHNAME` · `SYNC_HISTORY_PREFIX` · `SYNC_HISTORY_KEEP`, kiểm mã bản cũ) — dùng chung cho `/api/sync` và `/api/sync/history` |
| `sync-secret-storage.ts` | Đọc/ghi/xoá localStorage "sync secret": `getSyncSecret` · `setSyncSecret` · `clearSyncSecret` |
| `use-attempt-lockout.ts` | `useAttemptLockout(storageKey)` — khoá sau N lần thao tác sai liên tiếp (mặc định 5 lần / khoá 10 phút), dùng cho cả login và các thao tác phá huỷ cần xác nhận |
| `use-storage-sync.ts` | `useStorageSync(key, reload)` — hook domain tự đọc lại khi tab khác hoặc nơi khác trong app ghi cùng key |
| `utils.ts` | `cn(...)` — gộp class kiểu shadcn (`clsx` + `tailwind-merge`) |
