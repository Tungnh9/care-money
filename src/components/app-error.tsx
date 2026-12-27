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
