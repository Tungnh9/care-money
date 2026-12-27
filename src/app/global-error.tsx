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
