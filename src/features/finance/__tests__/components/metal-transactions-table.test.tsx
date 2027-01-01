import { describe, it, expect, vi, afterEach } from "vitest"
import { act, render, screen, fireEvent } from "@testing-library/react"

import { formatMoney } from "@/lib/format"
import { phanToChi } from "@/lib/finance/finance-calculations"
import { MetalTransactionsTable } from "../../components/metal-transactions-table"
import { GOLD_METAL } from "../../metal-config"
import type { GoldPurchase, GoldStore } from "@/lib/finance/types"
import { TooltipProvider } from "@/components/ui/tooltip"

const STORES: GoldStore[] = [{ id: "legacy:SJC", name: "SJC", price: "850.000" }]

const PURCHASES: GoldPurchase[] = [
  { id: 1, date: "01/08/2026", phan: 10, buy: 800_000, store: "SJC" },
  { id: 2, date: "05/08/2026", phan: 5, buy: 900_000, store: "SJC" },
]

describe("MetalTransactionsTable", () => {
  it("renders the empty-state message when there are no purchases", () => {
    render(
      <MetalTransactionsTable metal={GOLD_METAL} purchases={[]} stores={STORES} onRemove={vi.fn()} onEdit={vi.fn()} />
    )

    expect(screen.getByText(/Chưa có giao dịch vàng nào/)).toBeInTheDocument()
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
  })

  it("renders each purchase's date, store, quantity and money figures, including a losing purchase's Lãi lỗ figure", () => {
    render(
      <MetalTransactionsTable
        metal={GOLD_METAL}
        purchases={PURCHASES}
        stores={STORES}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    expect(screen.getAllByText("SJC").length).toBe(2)

    // Purchase A: 10 phân @ 800.000 -> cost 8.000.000, value 10*850.000 = 8.500.000, pl +500.000
    expect(screen.getByText("01/08/2026")).toBeInTheDocument()
    expect(screen.getByText(phanToChi(10))).toBeInTheDocument()
    expect(screen.getAllByText(formatMoney(800_000)).length).toBeGreaterThan(0)
    expect(screen.getByText(formatMoney(8_000_000))).toBeInTheDocument()
    expect(screen.getByText(formatMoney(8_500_000))).toBeInTheDocument()
    expect(screen.getByText(formatMoney(500_000))).toBeInTheDocument()

    // Purchase B: 5 phân @ 900.000 -> cost 4.500.000, value 5*850.000 = 4.250.000, pl -250.000 (losing)
    expect(screen.getByText("05/08/2026")).toBeInTheDocument()
    expect(screen.getByText(phanToChi(5))).toBeInTheDocument()
    expect(screen.getByText(formatMoney(4_500_000))).toBeInTheDocument()
    expect(screen.getByText(formatMoney(4_250_000))).toBeInTheDocument()
    expect(screen.getByText(formatMoney(250_000))).toBeInTheDocument()
  })

  it("calls onRemove with the matching purchase id when its delete button is clicked", () => {
    const onRemove = vi.fn()
    render(
      <MetalTransactionsTable
        metal={GOLD_METAL}
        purchases={PURCHASES}
        stores={STORES}
        onRemove={onRemove}
        onEdit={vi.fn()}
      />
    )

    // Mỗi nút xoá kèm ngày mua như nút sửa — trình đọc màn hình phân biệt được từng dòng.
    expect(screen.getByRole("button", { name: "Xoá giao dịch vàng 01/08/2026" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Xoá giao dịch vàng 05/08/2026" }))

    expect(onRemove).toHaveBeenCalledWith(2)
    expect(onRemove).not.toHaveBeenCalledWith(1)
  })

  it("calls onEdit with the matching purchase object when its edit button is clicked", () => {
    const onEdit = vi.fn()
    render(
      <MetalTransactionsTable
        metal={GOLD_METAL}
        purchases={PURCHASES}
        stores={STORES}
        onRemove={vi.fn()}
        onEdit={onEdit}
      />
    )

    const editButton = screen.getByRole("button", { name: "Sửa giao dịch vàng 05/08/2026" })
    fireEvent.click(editButton)

    expect(onEdit).toHaveBeenCalledWith(PURCHASES[1])
    expect(onEdit).toHaveBeenCalledTimes(1)
  })

  it("tints the Lãi lỗ badge and the row's left-border accent by gain/loss, and zebra-stripes alternating rows", () => {
    render(
      <MetalTransactionsTable
        metal={GOLD_METAL}
        purchases={PURCHASES}
        stores={STORES}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const winningBadge = screen.getByText(formatMoney(500_000))
    expect(winningBadge).toHaveClass("bg-[var(--ob-color-income)]/10", "text-[var(--ob-color-income)]")
    const winningRow = winningBadge.closest("tr") as HTMLTableRowElement
    const winningFirstCell = winningRow.querySelector("td") as HTMLTableCellElement
    expect(winningFirstCell).toHaveClass("border-l-[var(--ob-color-income)]")

    const losingBadge = screen.getByText(formatMoney(250_000))
    expect(losingBadge).toHaveClass("bg-[var(--ob-color-expense)]/10", "text-[var(--ob-color-expense)]")
    const losingRow = losingBadge.closest("tr") as HTMLTableRowElement
    const losingFirstCell = losingRow.querySelector("td") as HTMLTableCellElement
    expect(losingFirstCell).toHaveClass("border-l-[var(--ob-color-expense)]")

    expect(winningRow).not.toHaveClass("bg-[var(--ob-color-surface-sunken)]")
    expect(losingRow).toHaveClass("bg-[var(--ob-color-surface-sunken)]")
  })

  it("shows a break-even purchase (store has no price yet) in a neutral tone, not as a gain", () => {
    const unpriced: GoldStore[] = [{ id: "legacy:SJC", name: "SJC", price: "" }]
    render(
      <MetalTransactionsTable
        metal={GOLD_METAL}
        purchases={[PURCHASES[0]]}
        stores={unpriced}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const badge = screen.getByText(formatMoney(0)).closest("[data-tone]") as HTMLElement
    expect(badge).toHaveAttribute("data-tone", "even")
    expect(badge).not.toHaveClass("text-[var(--ob-color-income)]")
    const firstCell = badge.closest("tr")?.querySelector("td") as HTMLTableCellElement
    expect(firstCell).toHaveClass("border-l-[var(--ob-color-border)]")
  })

  it("gives purchases on the same date distinct button labels", () => {
    const sameDay: GoldPurchase[] = [
      { id: 1, date: "01/08/2026", phan: 10, buy: 800_000, store: "SJC" },
      { id: 2, date: "01/08/2026", phan: 5, buy: 900_000, store: "SJC" },
    ]
    const onRemove = vi.fn()
    render(
      <MetalTransactionsTable
        metal={GOLD_METAL}
        purchases={sameDay}
        stores={STORES}
        onRemove={onRemove}
        onEdit={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: `Xoá giao dịch vàng 01/08/2026 · SJC · ${phanToChi(5)}` }))

    expect(onRemove).toHaveBeenCalledWith(2)
  })

  it("pushes each row's edit and delete buttons together to the end of the row", () => {
    render(
      <MetalTransactionsTable
        metal={GOLD_METAL}
        purchases={PURCHASES}
        stores={STORES}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const editButton = screen.getByRole("button", { name: "Sửa giao dịch vàng 05/08/2026" })
    const deleteButton = screen.getByRole("button", { name: "Xoá giao dịch vàng 05/08/2026" })

    const container = editButton.parentElement
    expect(container).toBe(deleteButton.parentElement)
    expect(container).toHaveClass("flex", "items-center", "justify-end")
  })

  it("values each purchase against its OWN store's price, not one shared price", () => {
    const purchases: GoldPurchase[] = [
      { id: 1, date: "01/08/2026", phan: 10, buy: 900_000, store: "SJC" },
      { id: 2, date: "02/08/2026", phan: 8, buy: 900_000, store: "PNJ" },
    ]
    const stores: GoldStore[] = [
      { id: "legacy:SJC", name: "SJC", price: "1.000.000" },
      { id: "legacy:PNJ", name: "PNJ", price: "800.000" },
    ]

    render(
      <MetalTransactionsTable
        metal={GOLD_METAL}
        purchases={purchases}
        stores={stores}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    expect(screen.getByText("SJC")).toBeInTheDocument()
    expect(screen.getByText("PNJ")).toBeInTheDocument()
    // SJC: 10*1.000.000 = 10.000.000 giá trị nay, lãi +1.000.000 (10*(1.000.000-900.000))
    expect(screen.getByText(formatMoney(10_000_000))).toBeInTheDocument()
    expect(screen.getByText(formatMoney(1_000_000))).toBeInTheDocument()
    // PNJ: 8*800.000 = 6.400.000 giá trị nay, lỗ −800.000 (8*(900.000-800.000))
    expect(screen.getByText(formatMoney(6_400_000))).toBeInTheDocument()
    expect(screen.getByText(formatMoney(800_000))).toBeInTheDocument()
  })

  describe("hover tooltips on the icon actions", () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    function hover(target: Element) {
      fireEvent.pointerEnter(target, { pointerType: "mouse" })
      fireEvent.mouseEnter(target)
      fireEvent.mouseMove(target)
      act(() => {
        vi.advanceTimersByTime(1000)
      })
    }

    it("names each action of a purchase on hover", () => {
      vi.useFakeTimers()
      render(
        <TooltipProvider>
          <MetalTransactionsTable
            metal={GOLD_METAL}
            purchases={[PURCHASES[0]]}
            stores={STORES}
            onRemove={vi.fn()}
            onEdit={vi.fn()}
            onGift={vi.fn()}
            onSell={vi.fn()}
          />
        </TooltipProvider>
      )

      hover(screen.getByRole("button", { name: /^Tặng từ lần mua vàng/ }))
      expect(screen.getByText("Tặng quà")).toBeInTheDocument()
      hover(screen.getByRole("button", { name: /^Bán từ lần mua vàng/ }))
      expect(screen.getByText("Bán")).toBeInTheDocument()
      hover(screen.getByRole("button", { name: /^Sửa giao dịch vàng/ }))
      expect(screen.getByText("Sửa")).toBeInTheDocument()
    })

    it("explains on hover why deleting a purchase that has a gift is locked", () => {
      vi.useFakeTimers()
      render(
        <TooltipProvider>
          <MetalTransactionsTable
            metal={GOLD_METAL}
            purchases={[PURCHASES[0]]}
            stores={STORES}
            gifted={new Map([[1, 1]])}
            onRemove={vi.fn()}
            onEdit={vi.fn()}
          />
        </TooltipProvider>
      )

      const remove = screen.getByRole("button", { name: /^Xoá giao dịch vàng/ })
      expect(remove).toBeDisabled()
      hover(remove.parentElement as HTMLElement)
      const reason = "Không thể xoá — lần mua này đã có lần tặng. Huỷ các lần tặng trước."
      // 1 bản ẩn (hidden) gắn vào nút + 1 bản trong tooltip đang mở.
      expect(screen.getAllByText(reason)).toHaveLength(2)
    })
  })
})
