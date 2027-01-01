import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"

import { EditSavingsFundModal } from "../../components/edit-savings-fund-modal"
import type { SavingsFund } from "@/lib/finance/types"

const FUND: SavingsFund = {
  id: "legacy:Quỹ du lịch",
  name: "Quỹ du lịch",
  amount: 2_000_000,
  target: 10_000_000,
  note: "Đi Đà Lạt cuối năm",
}

describe("EditSavingsFundModal", () => {
  it("renders nothing when fund is null", () => {
    render(<EditSavingsFundModal fund={null} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.queryByText("Sửa quỹ tiết kiệm")).not.toBeInTheDocument()
  })

  it("prefills every field from the given fund", () => {
    render(<EditSavingsFundModal fund={FUND} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByText("Sửa quỹ tiết kiệm")).toBeInTheDocument()
    expect(screen.getByLabelText("Tên quỹ")).toHaveValue("Quỹ du lịch")
    expect(screen.getByLabelText("Số tiền hiện có", { exact: false })).toHaveValue("2.000.000")
    expect(screen.getByLabelText("Mục tiêu", { exact: false })).toHaveValue("10.000.000")
    expect(screen.getByLabelText("Ghi chú", { exact: false })).toHaveValue("Đi Đà Lạt cuối năm")
  })

  it("saves the edited fund and closes on Lưu", () => {
    const onSave = vi.fn()
    const onOpenChange = vi.fn()
    render(<EditSavingsFundModal fund={FUND} onOpenChange={onOpenChange} onSave={onSave} />)

    fireEvent.change(screen.getByLabelText("Số tiền hiện có", { exact: false }), {
      target: { value: "3000000" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(
      {
        name: "Quỹ du lịch",
        amount: 3_000_000,
        target: 10_000_000,
        note: "Đi Đà Lạt cuối năm",
      },
      true
    )
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("says the amount was left alone, compared with what the form showed when it opened", () => {
    const onSave = vi.fn()
    const { rerender } = render(<EditSavingsFundModal fund={FUND} onOpenChange={vi.fn()} onSave={onSave} />)
    // Trang vừa đọc lại số dư mới (tab khác bán vàng vào quỹ) — ô vẫn giữ số lúc mở, người dùng chưa sửa.
    rerender(<EditSavingsFundModal fund={{ ...FUND, amount: 3_900_000 }} onOpenChange={vi.fn()} onSave={onSave} />)

    fireEvent.change(screen.getByLabelText("Mục tiêu", { exact: false }), { target: { value: "12000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(
      { name: "Quỹ du lịch", amount: 2_000_000, target: 12_000_000, note: "Đi Đà Lạt cuối năm" },
      false
    )
  })

  it("closes without saving on Huỷ", () => {
    const onSave = vi.fn()
    const onOpenChange = vi.fn()
    render(<EditSavingsFundModal fund={FUND} onOpenChange={onOpenChange} onSave={onSave} />)

    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }))

    expect(onSave).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  // Mỗi ô bắt buộc 1 test riêng: trước đây chỉ xoá ô tên, nên bỏ kiểm số tiền/mục tiêu đi thì test vẫn xanh
  // — và lưu với số tiền trống sẽ ghi 0 (Number("") || 0), xoá mất số dư của quỹ.
  it.each(["Tên quỹ", "Số tiền hiện có", "Mục tiêu"])("disables Lưu while %s is empty", (label) => {
    render(<EditSavingsFundModal fund={FUND} onOpenChange={vi.fn()} onSave={vi.fn()} />)
    expect(screen.getByRole("button", { name: "Lưu" })).toBeEnabled()

    fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value: "" } })

    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })

  it("still saves when the optional Ghi chú is cleared", () => {
    const onSave = vi.fn()
    render(<EditSavingsFundModal fund={FUND} onOpenChange={vi.fn()} onSave={onSave} />)

    fireEvent.change(screen.getByLabelText("Ghi chú", { exact: false }), { target: { value: "" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith({ name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000 }, false)
  })

  it("reseeds fields when switching to a different fund while already open", () => {
    const OTHER: SavingsFund = {
      id: "legacy:Quỹ khẩn cấp",
      name: "Quỹ khẩn cấp",
      amount: 5_000_000,
      target: 20_000_000,
    }
    const { rerender } = render(<EditSavingsFundModal fund={FUND} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    rerender(<EditSavingsFundModal fund={OTHER} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByLabelText("Tên quỹ")).toHaveValue("Quỹ khẩn cấp")
    expect(screen.getByLabelText("Số tiền hiện có", { exact: false })).toHaveValue("5.000.000")
    expect(screen.getByLabelText("Ghi chú", { exact: false })).toHaveValue("")
  })
})

describe("EditSavingsFundModal — quỹ đổi tên ở nơi khác", () => {
  it("keeps what was typed when the open fund is renamed elsewhere, since it is still the same fund", () => {
    const { rerender } = render(<EditSavingsFundModal fund={FUND} onOpenChange={vi.fn()} onSave={vi.fn()} />)
    fireEvent.change(screen.getByLabelText("Mục tiêu", { exact: false }), { target: { value: "15000000" } })

    rerender(<EditSavingsFundModal fund={{ ...FUND, name: "Quỹ du lịch 2" }} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByLabelText("Tên quỹ")).toHaveValue("Quỹ du lịch")
    expect(screen.getByLabelText("Mục tiêu", { exact: false })).toHaveValue("15.000.000")
  })
})

describe("EditSavingsFundModal — tên quỹ trùng", () => {
  it("disables Lưu and explains why when renaming to another fund's name", () => {
    render(
      <EditSavingsFundModal
        fund={FUND}
        existingNames={["Quỹ du lịch", "Quỹ khẩn cấp"]}
        onOpenChange={vi.fn()}
        onSave={vi.fn()}
      />
    )

    fireEvent.change(screen.getByLabelText("Tên quỹ"), { target: { value: "Quỹ khẩn cấp" } })

    expect(screen.getByText("Đã có quỹ tên này — chọn tên khác")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })

  it("still allows saving under the fund's own current name", () => {
    render(
      <EditSavingsFundModal
        fund={FUND}
        existingNames={["Quỹ du lịch", "Quỹ khẩn cấp"]}
        onOpenChange={vi.fn()}
        onSave={vi.fn()}
      />
    )

    expect(screen.getByRole("button", { name: "Lưu" })).toBeEnabled()
    expect(screen.queryByText("Đã có quỹ tên này — chọn tên khác")).not.toBeInTheDocument()
  })
})

describe("EditSavingsFundModal — hạn mục tiêu", () => {
  it("shows the fund's deadline as mm/yyyy and keeps it on save", () => {
    const onSave = vi.fn()
    render(<EditSavingsFundModal fund={{ ...FUND, deadline: "2027-06" }} onOpenChange={vi.fn()} onSave={onSave} />)

    expect(screen.getByLabelText("Hạn chót", { exact: false })).toHaveValue("06/2027")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(
      { name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000, note: "Đi Đà Lạt cuối năm", deadline: "2027-06" },
      false
    )
  })

  it("saves a deadline typed as m/yyyy as a month key", () => {
    const onSave = vi.fn()
    render(<EditSavingsFundModal fund={FUND} onOpenChange={vi.fn()} onSave={onSave} />)

    expect(screen.getByLabelText("Hạn chót", { exact: false })).toHaveValue("")
    fireEvent.change(screen.getByLabelText("Hạn chót", { exact: false }), { target: { value: " 12/2027 " } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(
      { name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000, note: "Đi Đà Lạt cuối năm", deadline: "2027-12" },
      false
    )
  })

  it("drops the deadline when the field is cleared", () => {
    const onSave = vi.fn()
    render(<EditSavingsFundModal fund={{ ...FUND, deadline: "2027-06" }} onOpenChange={vi.fn()} onSave={onSave} />)

    fireEvent.change(screen.getByLabelText("Hạn chót", { exact: false }), { target: { value: "" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(
      { name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000, note: "Đi Đà Lạt cuối năm" },
      false
    )
  })

  it("disables Lưu and explains the format while the deadline cannot be read", () => {
    render(<EditSavingsFundModal fund={FUND} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    fireEvent.change(screen.getByLabelText("Hạn chót", { exact: false }), { target: { value: "13/2027" } })

    expect(screen.getByText("Nhập tháng dạng mm/yyyy, vd: 12/2027")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })
})
