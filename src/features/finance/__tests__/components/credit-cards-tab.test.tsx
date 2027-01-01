import { describe, it, expect, vi } from "vitest"
import { fireEvent, render, screen, within } from "@testing-library/react"

import { groupVN } from "@/components/ui/field"
import { formatMoney } from "@/lib/format"
import { AddCreditCardForm } from "../../components/add-credit-card-form"
import { CreditCardsTab } from "../../components/credit-cards-tab"
import type { CreditCard } from "@/lib/finance/types"

const CARD: CreditCard = {
  id: "legacy:Techcombank Visa",
  name: "Techcombank Visa",
  balance: 5_000_000,
  min: 500_000,
  limit: 20_000_000,
  due: "15 hàng tháng",
}

describe("CreditCardsTab", () => {
  it("shows the empty state when there are no cards", () => {
    render(
      <CreditCardsTab
        cards={[]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    expect(
      screen.getByText("Chưa có thẻ tín dụng nào. Thêm thẻ đầu tiên để theo dõi dư nợ và hạn trả.")
    ).toBeInTheDocument()
  })

  it("renders a card's balance, due date, minimum payment and limit", () => {
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    expect(screen.getByText(CARD.name)).toBeInTheDocument()
    expect(screen.getByText(formatMoney(CARD.balance))).toBeInTheDocument()
    expect(screen.getByText(CARD.due)).toBeInTheDocument()
    expect(screen.getByText(formatMoney(CARD.min))).toBeInTheDocument()
    expect(screen.getByText(formatMoney(CARD.limit))).toBeInTheDocument()
  })

  it("shows a warning-tone progress bar when the balance exceeds the limit", () => {
    const overLimitCard: CreditCard = {
      id: "legacy:Vietcombank Visa",
      name: "Vietcombank Visa",
      balance: 40_000_000,
      min: 1_000_000,
      limit: 15_000_000,
      due: "10 hàng tháng",
    }
    const { container } = render(
      <CreditCardsTab
        cards={[overLimitCard]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    const indicator = container.querySelector('[data-slot="progress-indicator"]')
    expect(indicator).toHaveClass("bg-[var(--ob-color-expense)]")
    expect(indicator).not.toHaveClass("bg-[var(--ob-color-action)]")
  })

  it("shows the normal-tone progress bar when the balance is within the limit", () => {
    const withinLimitCard: CreditCard = {
      id: "legacy:Sacombank Visa",
      name: "Sacombank Visa",
      balance: 7_500_000,
      min: 500_000,
      limit: 15_000_000,
      due: "10 hàng tháng",
    }
    const { container } = render(
      <CreditCardsTab
        cards={[withinLimitCard]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    const indicator = container.querySelector('[data-slot="progress-indicator"]')
    expect(indicator).toHaveClass("bg-[var(--ob-color-action)]")
    expect(indicator).not.toHaveClass("bg-[var(--ob-color-expense)]")
  })

  it("records a one-off payment via the Ghi một lần trả form", () => {
    const onPayCard = vi.fn()
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={onPayCard}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Ghi một lần trả" }))

    const amountInput = screen.getByLabelText("Số tiền trả", { exact: false })
    fireEvent.change(amountInput, { target: { value: "1000000" } })

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onPayCard).toHaveBeenCalledWith(CARD.id, 1_000_000)
  })

  it("keeps the payment form open when the payment is refused", () => {
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn(() => false)}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Ghi một lần trả" }))
    fireEvent.change(screen.getByLabelText("Số tiền trả", { exact: false }), { target: { value: "9000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(screen.getByLabelText("Số tiền trả", { exact: false })).toBeInTheDocument()
  })

  it("closes the payment form without calling onPayCard when Huỷ is clicked", () => {
    const onPayCard = vi.fn()
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={onPayCard}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Ghi một lần trả" }))
    fireEvent.change(screen.getByLabelText("Số tiền trả", { exact: false }), {
      target: { value: "1000000" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }))

    expect(onPayCard).not.toHaveBeenCalled()
    expect(screen.queryByLabelText("Số tiền trả", { exact: false })).not.toBeInTheDocument()
  })

  it("stagger-animates its stacked cards in via the shared ob-card-grid wrapper", () => {
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    const cardSection = screen.getByText(CARD.name).closest("section") as HTMLElement
    expect(cardSection.parentElement).toHaveClass("ob-card-grid")
  })

  it("shows an edit button per card, opens a prefilled form on click, and reports the update on Lưu", () => {
    const onUpdateCard = vi.fn()
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={onUpdateCard}
        onRemoveCard={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: `Sửa thẻ ${CARD.name}` }))

    expect(screen.getByLabelText("Tên thẻ", { exact: false })).toHaveValue(CARD.name)
    expect(screen.getByLabelText("Dư nợ hiện tại", { exact: false })).toHaveValue(groupVN(CARD.balance))
    expect(screen.getByLabelText("Số tiền tối thiểu", { exact: false })).toHaveValue(groupVN(CARD.min))
    expect(screen.getByLabelText("Hạn mức", { exact: false })).toHaveValue(groupVN(CARD.limit))
    expect(screen.getByLabelText("Ngày đến hạn", { exact: false })).toHaveValue(CARD.due)

    fireEvent.change(screen.getByLabelText("Hạn mức", { exact: false }), {
      target: { value: "25000000" },
    })

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onUpdateCard).toHaveBeenCalledWith(
      CARD.id,
      {
        name: CARD.name,
        balance: CARD.balance,
        min: CARD.min,
        limit: 25_000_000,
        due: CARD.due,
      },
      false
    )
  })

  it("closes the edit form without saving when Huỷ is clicked", () => {
    const onUpdateCard = vi.fn()
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={onUpdateCard}
        onRemoveCard={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: `Sửa thẻ ${CARD.name}` }))
    fireEvent.change(screen.getByLabelText("Hạn mức", { exact: false }), {
      target: { value: "25000000" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }))

    expect(onUpdateCard).not.toHaveBeenCalled()
    expect(screen.queryByLabelText("Tên thẻ", { exact: false })).not.toBeInTheDocument()
  })

  it("opens a confirm dialog without calling onRemoveCard when the delete button is clicked", () => {
    const onRemoveCard = vi.fn()
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={onRemoveCard}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: `Xoá thẻ ${CARD.name}` }))

    expect(screen.getByText("Xoá thẻ tín dụng?")).toBeInTheDocument()
    const boldName = screen.getByText(CARD.name, { selector: "strong" })
    expect(boldName).toBeInTheDocument()
    expect(boldName.closest("p")).toHaveTextContent(`Xoá thẻ "${CARD.name}" sẽ không thể hoàn tác.`)
    expect(onRemoveCard).not.toHaveBeenCalled()
  })

  it("calls onRemoveCard with the card's id when the confirm dialog's Xoá button is clicked", () => {
    const onRemoveCard = vi.fn()
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={onRemoveCard}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: `Xoá thẻ ${CARD.name}` }))
    fireEvent.click(screen.getByRole("button", { name: "Xoá" }))

    expect(onRemoveCard).toHaveBeenCalledWith(CARD.id)
  })

  it("closes the confirm dialog without calling onRemoveCard when Huỷ is clicked", () => {
    const onRemoveCard = vi.fn()
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={onRemoveCard}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: `Xoá thẻ ${CARD.name}` }))
    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }))

    expect(onRemoveCard).not.toHaveBeenCalled()
    expect(screen.queryByText("Xoá thẻ tín dụng?")).not.toBeInTheDocument()
  })

  it("keeps Sửa, Ghi một lần trả and Xoá on the same card when another tab renames it", () => {
    const onUpdateCard = vi.fn()
    const onPayCard = vi.fn(() => true)
    const onRemoveCard = vi.fn()
    const renamed = { ...CARD, name: "Thẻ mới" }
    const tab = (cards: CreditCard[]) => (
      <CreditCardsTab
        cards={cards}
        onAddCard={vi.fn()}
        onPayCard={onPayCard}
        onUpdateCard={onUpdateCard}
        onRemoveCard={onRemoveCard}
      />
    )
    const { rerender } = render(tab([CARD]))

    fireEvent.click(screen.getByRole("button", { name: `Sửa thẻ ${CARD.name}` }))
    rerender(tab([renamed]))
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))
    expect(onUpdateCard).toHaveBeenCalledWith(CARD.id, expect.objectContaining({ name: CARD.name }), false)

    rerender(tab([CARD]))
    fireEvent.click(screen.getByRole("button", { name: "Ghi một lần trả" }))
    rerender(tab([renamed]))
    fireEvent.change(screen.getByLabelText("Số tiền trả", { exact: false }), { target: { value: "500000" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))
    expect(onPayCard).toHaveBeenCalledWith(CARD.id, 500_000)

    rerender(tab([CARD]))
    fireEvent.click(screen.getByRole("button", { name: `Xoá thẻ ${CARD.name}` }))
    rerender(tab([renamed]))
    expect(screen.getByRole("alertdialog")).toHaveTextContent(CARD.name)
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Xoá" }))
    expect(onRemoveCard).toHaveBeenCalledWith(CARD.id)
  })

  it("opening Sửa closes an already-open Ghi một lần trả form, and vice versa", () => {
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Ghi một lần trả" }))
    expect(screen.getByLabelText("Số tiền trả", { exact: false })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: `Sửa thẻ ${CARD.name}` }))
    expect(screen.queryByLabelText("Số tiền trả", { exact: false })).not.toBeInTheDocument()
    expect(screen.getByLabelText("Tên thẻ", { exact: false })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Ghi một lần trả" }))
    expect(screen.queryByLabelText("Tên thẻ", { exact: false })).not.toBeInTheDocument()
    expect(screen.getByLabelText("Số tiền trả", { exact: false })).toBeInTheDocument()
  })

  it("renders a card's name in its set color", () => {
    const coloredCard: CreditCard = { ...CARD, color: "#7c3aed" }
    render(
      <CreditCardsTab
        cards={[coloredCard]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    expect(screen.getByText(CARD.name)).toHaveStyle({ color: "#7c3aed" })
  })

  it("renders a card's name with no inline color when none is set", () => {
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    expect(screen.getByText(CARD.name).style.color).toBeFalsy()
  })

  it("prefills the edit form's color input and includes the color when Lưu is clicked", () => {
    const onUpdateCard = vi.fn()
    const coloredCard: CreditCard = { ...CARD, color: "#7c3aed" }
    render(
      <CreditCardsTab
        cards={[coloredCard]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={onUpdateCard}
        onRemoveCard={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: `Sửa thẻ ${CARD.name}` }))

    expect(screen.getByLabelText("Chọn màu cho thẻ")).toHaveValue("#7c3aed")

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onUpdateCard).toHaveBeenCalledWith(
      CARD.id,
      {
        name: CARD.name,
        balance: CARD.balance,
        min: CARD.min,
        limit: CARD.limit,
        due: CARD.due,
        color: "#7c3aed",
      },
      false
    )
  })
})

describe("AddCreditCardForm", () => {
  it("opens, fills in fields and submits a new credit card", () => {
    const onAdd = vi.fn()
    render(<AddCreditCardForm onAdd={onAdd} />)

    fireEvent.click(screen.getByRole("button", { name: "Thêm thẻ tín dụng" }))

    fireEvent.change(screen.getByLabelText("Tên thẻ", { exact: false }), {
      target: { value: "VPBank Mastercard" },
    })
    fireEvent.change(screen.getByLabelText("Dư nợ hiện tại", { exact: false }), {
      target: { value: "2000000" },
    })
    fireEvent.change(screen.getByLabelText("Số tiền tối thiểu", { exact: false }), {
      target: { value: "200000" },
    })
    fireEvent.change(screen.getByLabelText("Hạn mức", { exact: false }), {
      target: { value: "15000000" },
    })
    fireEvent.change(screen.getByLabelText("Ngày đến hạn", { exact: false }), {
      target: { value: "20 hàng tháng" },
    })

    fireEvent.click(screen.getByRole("button", { name: "Thêm" }))

    expect(onAdd).toHaveBeenCalledWith({
      name: "VPBank Mastercard",
      balance: 2_000_000,
      min: 200_000,
      limit: 15_000_000,
      due: "20 hàng tháng",
    })
  })

  it("keeps Thêm disabled until name, balance, limit and due are all filled in", () => {
    render(<AddCreditCardForm onAdd={vi.fn()} />)

    fireEvent.click(screen.getByRole("button", { name: "Thêm thẻ tín dụng" }))
    expect(screen.getByRole("button", { name: "Thêm" })).toBeDisabled()

    fireEvent.change(screen.getByLabelText("Tên thẻ", { exact: false }), {
      target: { value: "VPBank Mastercard" },
    })
    fireEvent.change(screen.getByLabelText("Dư nợ hiện tại", { exact: false }), {
      target: { value: "2000000" },
    })
    fireEvent.change(screen.getByLabelText("Hạn mức", { exact: false }), {
      target: { value: "15000000" },
    })
    expect(screen.getByRole("button", { name: "Thêm" })).toBeDisabled()

    fireEvent.change(screen.getByLabelText("Ngày đến hạn", { exact: false }), {
      target: { value: "20 hàng tháng" },
    })
    expect(screen.getByRole("button", { name: "Thêm" })).not.toBeDisabled()
  })

  it("includes the chosen color when the color swatch is changed before submitting", () => {
    const onAdd = vi.fn()
    render(<AddCreditCardForm onAdd={onAdd} />)

    fireEvent.click(screen.getByRole("button", { name: "Thêm thẻ tín dụng" }))

    fireEvent.change(screen.getByLabelText("Tên thẻ", { exact: false }), {
      target: { value: "VPBank Mastercard" },
    })
    fireEvent.change(screen.getByLabelText("Dư nợ hiện tại", { exact: false }), {
      target: { value: "2000000" },
    })
    fireEvent.change(screen.getByLabelText("Hạn mức", { exact: false }), {
      target: { value: "15000000" },
    })
    fireEvent.change(screen.getByLabelText("Ngày đến hạn", { exact: false }), {
      target: { value: "20 hàng tháng" },
    })
    fireEvent.change(screen.getByLabelText("Chọn màu cho thẻ"), {
      target: { value: "#7c3aed" },
    })

    fireEvent.click(screen.getByRole("button", { name: "Thêm" }))

    expect(onAdd).toHaveBeenCalledWith({
      name: "VPBank Mastercard",
      balance: 2_000_000,
      min: 0,
      limit: 15_000_000,
      due: "20 hàng tháng",
      color: "#7c3aed",
    })
  })
})

describe("CreditCardsTab — tên thẻ trùng", () => {
  it("blocks adding a card whose name is already taken", () => {
    const onAddCard = vi.fn()
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={onAddCard}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Thêm thẻ tín dụng" }))
    fireEvent.change(screen.getByLabelText("Tên thẻ", { exact: false }), { target: { value: CARD.name } })

    expect(screen.getByText("Đã có thẻ tên này — chọn tên khác")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Thêm" })).toBeDisabled()
  })

  it("disables Thêm for the duplicate name alone, compared after trim, once every other field is filled in", () => {
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Thêm thẻ tín dụng" }))
    fireEvent.change(screen.getByLabelText("Dư nợ hiện tại", { exact: false }), { target: { value: "2000000" } })
    fireEvent.change(screen.getByLabelText("Hạn mức", { exact: false }), { target: { value: "15000000" } })
    fireEvent.change(screen.getByLabelText("Ngày đến hạn", { exact: false }), { target: { value: "20 hàng tháng" } })

    fireEvent.change(screen.getByLabelText("Tên thẻ", { exact: false }), { target: { value: `  ${CARD.name} ` } })
    expect(screen.getByText("Đã có thẻ tên này — chọn tên khác")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Thêm" })).toBeDisabled()

    fireEvent.change(screen.getByLabelText("Tên thẻ", { exact: false }), { target: { value: "VPBank Mastercard" } })
    expect(screen.queryByText("Đã có thẻ tên này — chọn tên khác")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Thêm" })).toBeEnabled()
  })

  it("blocks renaming a card to another card's name from the Sửa form", () => {
    const OTHER: CreditCard = { ...CARD, name: "Vietcombank Visa" }
    render(
      <CreditCardsTab
        cards={[CARD, OTHER]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn()}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: `Sửa thẻ ${CARD.name}` }))
    fireEvent.change(screen.getByLabelText("Tên thẻ", { exact: false }), { target: { value: OTHER.name } })

    expect(screen.getByText("Đã có thẻ tên này — chọn tên khác")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })
})
