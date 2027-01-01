import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"
import type { SavingsFund } from "@/lib/finance/types"
import { SavingsTab } from "../../components/savings-tab"

describe("SavingsTab", () => {
  it("renders the empty-state message when there are no funds", () => {
    render(
      <SavingsTab
        savings={[]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    expect(screen.getByText(/Chưa có quỹ tiết kiệm nào/)).toBeInTheDocument()
  })

  it("renders each fund's name, progress amounts and note", () => {
    render(
      <SavingsTab
        savings={[
          { id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 },
          {
            id: "legacy:Quỹ du lịch",
            name: "Quỹ du lịch",
            amount: 2_000_000,
            target: 10_000_000,
            note: "Đi Đà Lạt cuối năm",
          },
        ]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    expect(screen.getByText("Quỹ khẩn cấp")).toBeInTheDocument()
    expect(screen.getByText("Quỹ du lịch")).toBeInTheDocument()
    expect(screen.getByText(formatMoney(5_000_000))).toBeInTheDocument()
    expect(screen.getByText(`trên ${formatMoney(20_000_000)}`)).toBeInTheDocument()
    expect(screen.getByText(formatMoney(2_000_000))).toBeInTheDocument()
    expect(screen.getByText(`trên ${formatMoney(10_000_000)}`)).toBeInTheDocument()
    expect(screen.getByText("Đi Đà Lạt cuối năm")).toBeInTheDocument()
    expect(screen.getByText(`Tiết kiệm · ${formatMoney(7_000_000)}`)).toBeInTheDocument()
  })

  it("opens the add-fund form and reports the new fund on submit", () => {
    const onAddSavingsFund = vi.fn()
    render(
      <SavingsTab
        savings={[]}
        onAddSavingsFund={onAddSavingsFund}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Thêm quỹ tiết kiệm" }))

    fireEvent.change(screen.getByLabelText("Tên quỹ"), {
      target: { value: "Quỹ hưu trí" },
    })
    fireEvent.change(screen.getByLabelText("Số tiền hiện có", { exact: false }), {
      target: { value: "500000" },
    })
    fireEvent.change(screen.getByLabelText("Mục tiêu", { exact: false }), {
      target: { value: "2000000" },
    })

    fireEvent.click(screen.getByRole("button", { name: "Thêm" }))

    expect(onAddSavingsFund).toHaveBeenCalledWith({
      name: "Quỹ hưu trí",
      amount: 500_000,
      target: 2_000_000,
    })
  })

  it("shows an edit button per fund, opens a prefilled form on click, and reports the update on Lưu", () => {
    const onUpdateSavingsFund = vi.fn()
    render(
      <SavingsTab
        savings={[
          { id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 },
          {
            id: "legacy:Quỹ du lịch",
            name: "Quỹ du lịch",
            amount: 2_000_000,
            target: 10_000_000,
            note: "Đi Đà Lạt cuối năm",
          },
        ]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={onUpdateSavingsFund}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    expect(screen.getByRole("button", { name: "Sửa Quỹ khẩn cấp" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Sửa Quỹ du lịch" }))

    expect(screen.getByLabelText("Tên quỹ")).toHaveValue("Quỹ du lịch")
    expect(screen.getByLabelText("Số tiền hiện có", { exact: false })).toHaveValue("2.000.000")
    expect(screen.getByLabelText("Mục tiêu", { exact: false })).toHaveValue("10.000.000")
    expect(screen.getByLabelText("Ghi chú", { exact: false })).toHaveValue("Đi Đà Lạt cuối năm")

    fireEvent.change(screen.getByLabelText("Số tiền hiện có", { exact: false }), {
      target: { value: "3000000" },
    })

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onUpdateSavingsFund).toHaveBeenCalledWith(
      "legacy:Quỹ du lịch",
      {
        name: "Quỹ du lịch",
        amount: 3_000_000,
        target: 10_000_000,
        note: "Đi Đà Lạt cuối năm",
      },
      true
    )
  })

  it("closes the edit form without saving when Huỷ is clicked", () => {
    const onUpdateSavingsFund = vi.fn()
    render(
      <SavingsTab
        savings={[{ id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 }]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={onUpdateSavingsFund}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Sửa Quỹ khẩn cấp" }))
    expect(screen.getByLabelText("Tên quỹ")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }))

    expect(onUpdateSavingsFund).not.toHaveBeenCalled()
    expect(screen.queryByLabelText("Tên quỹ")).not.toBeInTheDocument()
  })

  it("shows a confirm dialog instead of deleting immediately when the delete button is clicked", () => {
    const onRemoveSavingsFund = vi.fn()
    render(
      <SavingsTab
        savings={[
          { id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 },
          { id: "legacy:Quỹ du lịch", name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000 },
        ]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={onRemoveSavingsFund}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Xoá Quỹ khẩn cấp" }))

    expect(screen.getByText("Xoá quỹ tiết kiệm?")).toBeInTheDocument()
    const boldName = screen.getByText("Quỹ khẩn cấp", { selector: "strong" })
    expect(boldName).toBeInTheDocument()
    expect(boldName.closest("p")).toHaveTextContent('Xoá "Quỹ khẩn cấp" sẽ không thể hoàn tác.')
    expect(onRemoveSavingsFund).not.toHaveBeenCalled()
  })

  it("calls onRemoveSavingsFund with the fund's id when confirming the delete dialog", () => {
    const onRemoveSavingsFund = vi.fn()
    render(
      <SavingsTab
        savings={[
          { id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 },
          { id: "legacy:Quỹ du lịch", name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000 },
        ]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={onRemoveSavingsFund}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Xoá Quỹ khẩn cấp" }))
    fireEvent.click(screen.getByRole("button", { name: "Xoá" }))

    expect(onRemoveSavingsFund).toHaveBeenCalledWith("legacy:Quỹ khẩn cấp")
    expect(screen.queryByText("Xoá quỹ tiết kiệm?")).not.toBeInTheDocument()
  })

  it("closes the confirm dialog without deleting when Huỷ is clicked", () => {
    const onRemoveSavingsFund = vi.fn()
    render(
      <SavingsTab
        savings={[{ id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 }]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={onRemoveSavingsFund}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Xoá Quỹ khẩn cấp" }))
    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }))

    expect(onRemoveSavingsFund).not.toHaveBeenCalled()
    expect(screen.queryByText("Xoá quỹ tiết kiệm?")).not.toBeInTheDocument()
  })

  it("shows an adjust button per fund and opens the quick add/subtract modal on click", () => {
    render(
      <SavingsTab
        savings={[
          { id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 },
          { id: "legacy:Quỹ du lịch", name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000 },
        ]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    expect(screen.getByRole("button", { name: "Điều chỉnh số dư Quỹ khẩn cấp" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Điều chỉnh số dư Quỹ du lịch" }))

    expect(document.getElementById("adjust-savings-fund-title")).toHaveTextContent(
      'Điều chỉnh số tiền quỹ "Quỹ du lịch"'
    )
  })

  it("confirming the quick adjust modal reports the fund's id, direction and amount, not a new balance", () => {
    const onUpdateSavingsFund = vi.fn()
    const onAdjustSavingsFund = vi.fn(() => true)
    render(
      <SavingsTab
        savings={[{ id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 }]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={onUpdateSavingsFund}
        onAdjustSavingsFund={onAdjustSavingsFund}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Điều chỉnh số dư Quỹ khẩn cấp" }))
    fireEvent.change(screen.getByLabelText(/^Số tiền/), { target: { value: "1000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onAdjustSavingsFund).toHaveBeenCalledWith("legacy:Quỹ khẩn cấp", "deposit", 1_000_000, undefined)
    expect(onUpdateSavingsFund).not.toHaveBeenCalled()
    expect(screen.queryByText(/Điều chỉnh số tiền quỹ/)).not.toBeInTheDocument()
  })

  it("opening the adjust modal for a different fund does not carry over previously entered amount/direction", () => {
    render(
      <SavingsTab
        savings={[
          { id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 },
          { id: "legacy:Quỹ du lịch", name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000 },
        ]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Điều chỉnh số dư Quỹ khẩn cấp" }))
    fireEvent.click(screen.getByRole("button", { name: "Trừ tiền" }))
    fireEvent.change(screen.getByLabelText(/^Số tiền/), { target: { value: "500000" } })
    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }))

    fireEvent.click(screen.getByRole("button", { name: "Điều chỉnh số dư Quỹ du lịch" }))

    expect(screen.getByLabelText(/^Số tiền/)).toHaveValue("")
    expect(screen.getByRole("button", { name: "Cộng tiền" })).toHaveClass("border-[var(--ob-color-income)]")
  })

  it("opening Sửa on a different fund closes the previously open edit form", () => {
    render(
      <SavingsTab
        savings={[
          { id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 },
          { id: "legacy:Quỹ du lịch", name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000 },
        ]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Sửa Quỹ khẩn cấp" }))
    expect(screen.getByLabelText("Tên quỹ")).toHaveValue("Quỹ khẩn cấp")

    fireEvent.click(screen.getByRole("button", { name: "Sửa Quỹ du lịch" }))
    expect(screen.getAllByLabelText("Tên quỹ")).toHaveLength(1)
    expect(screen.getByLabelText("Tên quỹ")).toHaveValue("Quỹ du lịch")
  })
})

describe("SavingsTab — tên quỹ trùng", () => {
  it("blocks adding a fund whose name is already taken and keeps what was typed", () => {
    const onAddSavingsFund = vi.fn()
    render(
      <SavingsTab
        savings={[{ id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 }]}
        onAddSavingsFund={onAddSavingsFund}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Thêm quỹ tiết kiệm" }))
    fireEvent.change(screen.getByLabelText("Tên quỹ"), { target: { value: "  Quỹ khẩn cấp " } })
    fireEvent.change(screen.getByLabelText("Số tiền hiện có", { exact: false }), { target: { value: "500000" } })
    fireEvent.change(screen.getByLabelText("Mục tiêu", { exact: false }), { target: { value: "2000000" } })

    expect(screen.getByText("Đã có quỹ tên này — chọn tên khác")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Thêm" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "Thêm" }))
    expect(onAddSavingsFund).not.toHaveBeenCalled()
    // Label giờ kèm cả dòng hint nên phải khớp không-chính-xác.
    expect(screen.getByLabelText("Tên quỹ", { exact: false })).toHaveValue("  Quỹ khẩn cấp ")
  })

  it("blocks renaming a fund to another fund's name from the Sửa form", () => {
    render(
      <SavingsTab
        savings={[
          { id: "legacy:Quỹ du lịch", name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000 },
          { id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 },
        ]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Sửa Quỹ du lịch" }))
    fireEvent.change(screen.getByLabelText("Tên quỹ"), { target: { value: "Quỹ khẩn cấp" } })

    expect(screen.getByText("Đã có quỹ tên này — chọn tên khác")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })
})

describe("SavingsTab — quỹ có mục tiêu 0", () => {
  it("shows an empty (0%) bar for a fund with 0 ₫ toward a 0 ₫ target, not a full indeterminate one", () => {
    render(
      <SavingsTab
        savings={[{ id: "legacy:Quỹ trống", name: "Quỹ trống", amount: 0, target: 0 }]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    const bar = screen.getByRole("progressbar")
    expect(bar).toHaveAttribute("aria-valuenow", "0")
    expect(bar).not.toHaveAttribute("data-indeterminate")
  })
})

describe("SavingsTab — quỹ đã nhận tiền bán vàng/bạc", () => {
  const SAVINGS = [
    { id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 },
    { id: "legacy:Quỹ du lịch", name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000 },
    { id: "legacy:Quỹ mới", name: "Quỹ mới", amount: 0, target: 1_000_000 },
  ]
  // 2 lần bán vào "Quỹ khẩn cấp", 1 lần của 1 quỹ đã xoá (không tính), 1 lần vào "Quỹ du lịch".
  const SALES = [
    { fundId: "legacy:Quỹ khẩn cấp" },
    { fundId: "legacy:Quỹ khẩn cấp" },
    { fundId: null },
    { fundId: "legacy:Quỹ du lịch" },
  ]

  function renderTab() {
    render(
      <SavingsTab
        savings={SAVINGS}
        sales={SALES}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )
  }

  it("warns before deleting a fund that its sales can no longer be undone", () => {
    renderTab()

    fireEvent.click(screen.getByRole("button", { name: "Xoá Quỹ khẩn cấp" }))

    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      'Xoá "Quỹ khẩn cấp" sẽ không thể hoàn tác. Quỹ này đã nhận tiền từ 2 lần bán vàng/bạc — xoá quỹ thì không huỷ được các lần bán đó nữa.'
    )
  })

  it("says nothing about sales for a fund that never received any", () => {
    renderTab()

    fireEvent.click(screen.getByRole("button", { name: "Xoá Quỹ mới" }))

    expect(screen.getByRole("alertdialog")).toHaveTextContent('Xoá "Quỹ mới" sẽ không thể hoàn tác.')
    expect(screen.getByRole("alertdialog")).not.toHaveTextContent("lần bán")
  })
})

describe("SavingsTab — ghi chú khi điều chỉnh số dư", () => {
  it("passes the note typed in the adjust modal along with the amount", () => {
    const onAdjustSavingsFund = vi.fn(() => true)
    render(
      <SavingsTab
        savings={[{ id: "f1", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 }]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={onAdjustSavingsFund}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Điều chỉnh số dư Quỹ khẩn cấp" }))
    fireEvent.change(screen.getByLabelText(/^Số tiền/), { target: { value: "300000" } })
    fireEvent.change(screen.getByLabelText("Ghi chú", { exact: false }), { target: { value: "Thưởng Tết" } })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onAdjustSavingsFund).toHaveBeenCalledWith("f1", "deposit", 300_000, "Thưởng Tết")
  })
})

describe("SavingsTab — hạn mục tiêu", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function renderFunds(savings: SavingsFund[], onAddSavingsFund = vi.fn()) {
    render(
      <SavingsTab
        savings={savings}
        onAddSavingsFund={onAddSavingsFund}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )
  }

  it("says how much to put in each month to reach the target by the deadline", () => {
    // Tháng 12/2026 → tháng 6/2027: 7 tháng, còn thiếu 7.000.000.
    renderFunds([{ id: "f1", name: "Quỹ du lịch", amount: 3_000_000, target: 10_000_000, deadline: "2027-06" }])

    expect(screen.getByText(`Cần gửi thêm ${formatMoney(1_000_000)} mỗi tháng để kịp 06/2027`)).toBeInTheDocument()
  })

  it("says the deadline has passed when the target was not reached in time", () => {
    renderFunds([{ id: "f1", name: "Quỹ du lịch", amount: 3_000_000, target: 10_000_000, deadline: "2026-11" }])

    expect(screen.getByText("Đã quá hạn 11/2026")).toHaveClass("text-[var(--ob-color-expense)]")
    expect(screen.queryByText(/Cần gửi thêm/)).not.toBeInTheDocument()
  })

  it("adds no deadline line once the target is reached, or when there is no deadline", () => {
    renderFunds([
      { id: "f1", name: "Quỹ đạt", amount: 10_000_000, target: 10_000_000, deadline: "2026-11" },
      { id: "f2", name: "Quỹ không hạn", amount: 0, target: 10_000_000 },
    ])

    expect(screen.queryByText(/Cần gửi thêm|Đã quá hạn/)).not.toBeInTheDocument()
  })

  it("masks the monthly amount while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <SavingsTab
          savings={[{ id: "f1", name: "Quỹ du lịch", amount: 3_000_000, target: 10_000_000, deadline: "2027-06" }]}
          onAddSavingsFund={vi.fn()}
          onUpdateSavingsFund={vi.fn()}
          onAdjustSavingsFund={vi.fn()}
          onRemoveSavingsFund={vi.fn()}
        />
      </MoneyVisibilityProvider>
    )

    await waitFor(() =>
      expect(
        screen.getByText(`Cần gửi thêm ${formatMoney(1_000_000, true)} mỗi tháng để kịp 06/2027`)
      ).toBeInTheDocument()
    )
    window.localStorage.removeItem("hide-money")
  })

  it("adds a fund with a deadline typed in the add form", () => {
    const onAddSavingsFund = vi.fn()
    renderFunds([], onAddSavingsFund)

    fireEvent.click(screen.getByRole("button", { name: "Thêm quỹ tiết kiệm" }))
    fireEvent.change(screen.getByLabelText("Tên quỹ"), { target: { value: "Quỹ cưới" } })
    fireEvent.change(screen.getByLabelText("Số tiền hiện có", { exact: false }), { target: { value: "0" } })
    fireEvent.change(screen.getByLabelText("Mục tiêu", { exact: false }), { target: { value: "50000000" } })
    fireEvent.change(screen.getByLabelText("Hạn chót", { exact: false }), { target: { value: "9/2028" } })
    fireEvent.click(screen.getByRole("button", { name: "Thêm" }))

    expect(onAddSavingsFund).toHaveBeenCalledWith({
      name: "Quỹ cưới",
      amount: 0,
      target: 50_000_000,
      deadline: "2028-09",
    })
  })

  it("blocks adding while the deadline cannot be read", () => {
    const onAddSavingsFund = vi.fn()
    renderFunds([], onAddSavingsFund)

    fireEvent.click(screen.getByRole("button", { name: "Thêm quỹ tiết kiệm" }))
    fireEvent.change(screen.getByLabelText("Tên quỹ"), { target: { value: "Quỹ cưới" } })
    fireEvent.change(screen.getByLabelText("Số tiền hiện có", { exact: false }), { target: { value: "0" } })
    fireEvent.change(screen.getByLabelText("Mục tiêu", { exact: false }), { target: { value: "50000000" } })
    fireEvent.change(screen.getByLabelText("Hạn chót", { exact: false }), { target: { value: "tháng 9" } })

    expect(screen.getByText("Nhập tháng dạng mm/yyyy, vd: 12/2027")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Thêm" })).toBeDisabled()
  })
})

describe("SavingsTab — lịch sử quỹ", () => {
  const SAVINGS: SavingsFund[] = [
    { id: "f1", name: "Quỹ khẩn cấp", amount: 700_000, target: 20_000_000 },
    { id: "f2", name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000 },
  ]
  const HISTORY = {
    moves: [
      { id: "m1", fundId: "f1", at: new Date(2026, 11, 1, 9).toISOString(), kind: "open" as const, amount: 500_000 },
      { id: "m2", fundId: "f2", at: new Date(2026, 11, 2, 9).toISOString(), kind: "open" as const, amount: 2_000_000 },
    ],
    settlements: [
      {
        id: 1,
        month: "2026-11",
        at: new Date(2026, 11, 3, 9).toISOString(),
        direction: "deposit" as const,
        amount: 200_000,
        fundId: "f1",
      },
    ],
    goldSales: [],
    silverSales: [],
  }

  function renderTab() {
    render(
      <SavingsTab
        savings={SAVINGS}
        history={HISTORY}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )
  }

  it("opens the history of the fund whose Lịch sử button was pressed, and only that fund's", () => {
    renderTab()

    expect(screen.getByRole("button", { name: "Lịch sử Quỹ du lịch" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Lịch sử Quỹ khẩn cấp" }))

    const dialog = screen.getByRole("dialog", { name: 'Lịch sử quỹ "Quỹ khẩn cấp"' })
    expect(
      within(dialog)
        .getAllByTestId("fund-history-label")
        .map((label) => label.textContent)
    ).toEqual(["Tất toán tháng 11/2026", "Mở quỹ"])
  })

  it("closes the history with Đóng", () => {
    renderTab()

    fireEvent.click(screen.getByRole("button", { name: "Lịch sử Quỹ du lịch" }))
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }))

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("shows a fund without any record as its balance before history", () => {
    render(
      <SavingsTab
        savings={SAVINGS}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Lịch sử Quỹ du lịch" }))

    const row = screen.getByTestId("fund-history-row")
    expect(within(row).getByText("Số dư trước khi có lịch sử")).toBeInTheDocument()
    expect(within(row).getByText(formatMoney(2_000_000))).toBeInTheDocument()
  })
})
