import { describe, it, expect, vi } from "vitest"
import { fireEvent, render, screen, within } from "@testing-library/react"

import { DEFAULT_COLUMNS } from "@/lib/work/board"
import { ColumnManager } from "../../components/column-manager"

function renderManager(columns = DEFAULT_COLUMNS) {
  const props = {
    onOpenChange: vi.fn(),
    onAdd: vi.fn(),
    onRename: vi.fn(),
    onMove: vi.fn(),
    onRemove: vi.fn(),
  }
  render(<ColumnManager open columns={columns} taskCounts={new Map([[2, 4]])} {...props} />)
  return props
}

describe("ColumnManager", () => {
  it("lists the columns, marks the last one as the done column, and renames one on blur", () => {
    const { onRename } = renderManager()

    const dialog = screen.getByRole("dialog", { name: "Quản lý cột" })
    expect(within(dialog).getByText("Cột hoàn thành")).toBeInTheDocument()
    expect(within(dialog).getByText("4 việc")).toBeInTheDocument()

    const name = within(dialog).getByLabelText('Tên cột "Đang làm"')
    fireEvent.change(name, { target: { value: "Đang code" } })
    fireEvent.blur(name)
    expect(onRename).toHaveBeenCalledWith(2, "Đang code")
  })

  it("moves the columns before the done column, but never the done column nor a column into its place", () => {
    const { onMove } = renderManager()

    expect(screen.getByRole("button", { name: 'Đưa cột "Bắt đầu" lên' })).toBeDisabled()
    expect(screen.getByRole("button", { name: 'Đưa cột "Đang làm" xuống' })).toBeDisabled()
    expect(screen.getByRole("button", { name: 'Đưa cột "Hoàn thành" lên' })).toBeDisabled()
    expect(screen.getByRole("button", { name: 'Đưa cột "Hoàn thành" xuống' })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: 'Đưa cột "Bắt đầu" xuống' }))
    fireEvent.click(screen.getByRole("button", { name: 'Đưa cột "Đang làm" lên' }))
    expect(onMove.mock.calls).toEqual([
      [1, 1],
      [2, -1],
    ])
  })

  it("never deletes the done column, and says why", () => {
    renderManager()

    expect(screen.getByRole("button", { name: 'Xoá cột "Hoàn thành"' })).toBeDisabled()
    expect(screen.getByRole("button", { name: 'Xoá cột "Bắt đầu"' })).toBeEnabled()
    expect(screen.getByText(/Cột cuối là cột hoàn thành: luôn nằm cuối và không xoá được/)).toBeInTheDocument()
  })

  it("deletes no column of a board that has only 2", () => {
    renderManager([DEFAULT_COLUMNS[0], DEFAULT_COLUMNS[2]])

    expect(screen.getByRole("button", { name: 'Xoá cột "Bắt đầu"' })).toBeDisabled()
    expect(screen.getByRole("button", { name: 'Xoá cột "Hoàn thành"' })).toBeDisabled()
  })

  it("asks before deleting a column and says where its tasks go", () => {
    const { onRemove } = renderManager()

    fireEvent.click(screen.getByRole("button", { name: 'Xoá cột "Đang làm"' }))
    const confirm = screen.getByRole("alertdialog", { name: "Xoá cột?" })
    expect(confirm).toHaveTextContent('4 việc trong cột sẽ chuyển sang cột "Bắt đầu".')
    fireEvent.click(within(confirm).getByRole("button", { name: "Xoá cột" }))
    expect(onRemove).toHaveBeenCalledWith(2)
  })

  it("adds a column before the done column", () => {
    const { onAdd } = renderManager()

    fireEvent.change(screen.getByLabelText("Tên cột mới"), { target: { value: "Chờ duyệt" } })
    fireEvent.click(screen.getByRole("button", { name: "Thêm cột" }))
    expect(onAdd).toHaveBeenCalledWith("Chờ duyệt")
    expect(screen.getByLabelText("Tên cột mới")).toHaveValue("")
  })

  it("puts the name back when the field is left blank, without renaming", () => {
    const { onRename } = renderManager()

    const name = screen.getByLabelText('Tên cột "Đang làm"')
    fireEvent.change(name, { target: { value: "  " } })
    fireEvent.blur(name)

    expect(onRename).not.toHaveBeenCalled()
    expect(name).toHaveValue("Đang làm")
  })
})
