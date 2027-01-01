import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"

import { groupVN } from "@/components/ui/field"
import { EditCreditCardModal } from "../../components/edit-credit-card-modal"
import type { CreditCard } from "@/lib/finance/types"

const CARD: CreditCard = {
  id: "legacy:Techcombank Visa",
  name: "Techcombank Visa",
  balance: 5_000_000,
  min: 500_000,
  limit: 20_000_000,
  due: "15 hàng tháng",
}

describe("EditCreditCardModal", () => {
  it("renders nothing when card is null", () => {
    render(<EditCreditCardModal card={null} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.queryByText("Sửa thẻ tín dụng")).not.toBeInTheDocument()
  })

  it("prefills every field from the given card", () => {
    render(<EditCreditCardModal card={CARD} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByLabelText("Tên thẻ", { exact: false })).toHaveValue(CARD.name)
    expect(screen.getByLabelText("Dư nợ hiện tại", { exact: false })).toHaveValue(groupVN(CARD.balance))
    expect(screen.getByLabelText("Số tiền tối thiểu", { exact: false })).toHaveValue(groupVN(CARD.min))
    expect(screen.getByLabelText("Hạn mức", { exact: false })).toHaveValue(groupVN(CARD.limit))
    expect(screen.getByLabelText("Ngày đến hạn", { exact: false })).toHaveValue(CARD.due)
  })

  it("saves the edited card and closes on Lưu", () => {
    const onSave = vi.fn()
    const onOpenChange = vi.fn()
    render(<EditCreditCardModal card={CARD} onOpenChange={onOpenChange} onSave={onSave} />)

    fireEvent.change(screen.getByLabelText("Hạn mức", { exact: false }), { target: { value: "25000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(
      {
        name: CARD.name,
        balance: CARD.balance,
        min: CARD.min,
        limit: 25_000_000,
        due: CARD.due,
      },
      false
    )
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("closes without saving on Huỷ", () => {
    const onSave = vi.fn()
    render(<EditCreditCardModal card={CARD} onOpenChange={vi.fn()} onSave={onSave} />)

    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }))

    expect(onSave).not.toHaveBeenCalled()
  })

  it.each(["Tên thẻ", "Dư nợ hiện tại", "Hạn mức", "Ngày đến hạn"])("disables Lưu while %s is empty", (label) => {
    render(<EditCreditCardModal card={CARD} onOpenChange={vi.fn()} onSave={vi.fn()} />)
    expect(screen.getByRole("button", { name: "Lưu" })).toBeEnabled()

    fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value: "" } })

    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })

  it("still saves when the optional Số tiền tối thiểu is cleared", () => {
    const onSave = vi.fn()
    render(<EditCreditCardModal card={CARD} onOpenChange={vi.fn()} onSave={onSave} />)

    fireEvent.change(screen.getByLabelText("Số tiền tối thiểu", { exact: false }), { target: { value: "" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: CARD.name, min: 0, limit: CARD.limit }), false)
  })

  it("prefills and preserves the card's color", () => {
    const onSave = vi.fn()
    const coloredCard: CreditCard = { ...CARD, color: "#7c3aed" }
    render(<EditCreditCardModal card={coloredCard} onOpenChange={vi.fn()} onSave={onSave} />)

    expect(screen.getByLabelText("Chọn màu cho thẻ")).toHaveValue("#7c3aed")

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ color: "#7c3aed" }), false)
  })

  it("reseeds fields when switching to a different card while already open", () => {
    const OTHER: CreditCard = {
      id: "legacy:Vietcombank Visa",
      name: "Vietcombank Visa",
      balance: 1_000_000,
      min: 100_000,
      limit: 10_000_000,
      due: "5 hàng tháng",
    }
    const { rerender } = render(<EditCreditCardModal card={CARD} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    rerender(<EditCreditCardModal card={OTHER} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByLabelText("Tên thẻ", { exact: false })).toHaveValue("Vietcombank Visa")
  })
})

describe("EditCreditCardModal — thẻ đổi tên ở nơi khác", () => {
  it("keeps what was typed when the open card is renamed elsewhere, since it is still the same card", () => {
    const { rerender } = render(<EditCreditCardModal card={CARD} onOpenChange={vi.fn()} onSave={vi.fn()} />)
    fireEvent.change(screen.getByLabelText("Ngày đến hạn", { exact: false }), { target: { value: "20 hàng tháng" } })

    rerender(<EditCreditCardModal card={{ ...CARD, name: "Thẻ mới" }} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByLabelText("Tên thẻ", { exact: false })).toHaveValue(CARD.name)
    expect(screen.getByLabelText("Ngày đến hạn", { exact: false })).toHaveValue("20 hàng tháng")
  })
})

describe("EditCreditCardModal — ô Dư nợ có được sửa không", () => {
  it("reports the debt as untouched when only the due day changes", () => {
    const onSave = vi.fn()
    render(<EditCreditCardModal card={CARD} onOpenChange={vi.fn()} onSave={onSave} />)

    fireEvent.change(screen.getByLabelText("Ngày đến hạn", { exact: false }), { target: { value: "20 hàng tháng" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ due: "20 hàng tháng" }), false)
  })

  it("reports the debt as edited when the Dư nợ field changes", () => {
    const onSave = vi.fn()
    render(<EditCreditCardModal card={CARD} onOpenChange={vi.fn()} onSave={onSave} />)

    fireEvent.change(screen.getByLabelText("Dư nợ hiện tại", { exact: false }), { target: { value: "6000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ balance: 6_000_000 }), true)
  })

  it("still reports the debt as untouched when the card's debt changes while the dialog is open", () => {
    // Trang đọc lại finance-data (tab khác vừa ghi 1 khoản quẹt) trong lúc hộp đang mở: ô Dư nợ giữ số
    // đã chép lúc mở, người dùng không sửa ô đó nên phải báo "chưa sửa" để updateCard giữ nợ mới.
    const onSave = vi.fn()
    const { rerender } = render(<EditCreditCardModal card={CARD} onOpenChange={vi.fn()} onSave={onSave} />)

    rerender(<EditCreditCardModal card={{ ...CARD, balance: 5_500_000 }} onOpenChange={vi.fn()} onSave={onSave} />)
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ balance: CARD.balance }), false)
  })
})

describe("EditCreditCardModal — tên thẻ trùng", () => {
  it("blocks renaming to another card's name but still allows the card's own name", () => {
    render(
      <EditCreditCardModal card={CARD} existingNames={[CARD.name, "VIB"]} onOpenChange={vi.fn()} onSave={vi.fn()} />
    )
    expect(screen.getByRole("button", { name: "Lưu" })).toBeEnabled()

    fireEvent.change(screen.getByLabelText("Tên thẻ", { exact: false }), { target: { value: "VIB" } })

    expect(screen.getByText("Đã có thẻ tên này — chọn tên khác")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })
})
