import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"

import { formatMoney } from "@/lib/format"
import type { Goal } from "@/lib/goals/types"
import { GoalsSummarySection } from "../../components/goals-summary-section"

function makeGoal(overrides: Partial<Goal> & Pick<Goal, "key" | "name" | "icon" | "percent">): Goal {
  return {
    now: 0,
    target: 1,
    done: false,
    format: (n: number) => String(n),
    note: "",
    tone: "action",
    linked: true,
    ...overrides,
  }
}

const GOALS: Goal[] = [
  makeGoal({ key: "savings", name: "Tiết kiệm 100 triệu", icon: "pig", percent: 50 }),
  makeGoal({ key: "gold", name: "10 chỉ vàng", icon: "gold", percent: 20 }),
  makeGoal({ key: "car", name: "Mua xe ô tô", icon: "car", percent: 0, linked: false }),
]

describe("GoalsSummarySection", () => {
  it("renders every mini goal's name and percent", () => {
    render(<GoalsSummarySection goals={GOALS} savings={[]} />)

    for (const goal of GOALS) {
      expect(screen.getByText(goal.name)).toBeInTheDocument()
      expect(screen.getByText(`${goal.percent}%`)).toBeInTheDocument()
    }
  })

  it("labels the card with the current goal count", () => {
    render(<GoalsSummarySection goals={GOALS} savings={[]} />)

    expect(screen.getByText(`${GOALS.length} mục tiêu đang chạy`)).toBeInTheDocument()
  })

  it("lays out mini goals with an auto-fit grid so they share one row when there's room", () => {
    const { container } = render(<GoalsSummarySection goals={GOALS} savings={[]} />)

    const grid = container.querySelector(".grid")
    expect(grid).toHaveClass("grid-cols-1")
    expect(grid).toHaveClass("md:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]")
  })

  it("shows the empty-state message when there are no savings funds", () => {
    render(<GoalsSummarySection goals={GOALS} savings={[]} />)

    expect(screen.getByText("Chưa có quỹ tiết kiệm nào. Thêm ở màn Tài chính.")).toBeInTheDocument()
  })

  it("lists real savings funds with their progress toward target", () => {
    render(
      <GoalsSummarySection
        goals={GOALS}
        savings={[{ id: "legacy:Quỹ dự phòng", name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 }]}
      />
    )

    expect(screen.getByText("Quỹ dự phòng")).toBeInTheDocument()
    expect(screen.getByText(`${formatMoney(5_000_000)} / ${formatMoney(20_000_000)}`)).toBeInTheDocument()
  })
})
