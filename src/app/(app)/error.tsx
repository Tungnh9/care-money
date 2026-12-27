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
