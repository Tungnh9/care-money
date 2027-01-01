import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"

import { EditMetalStoreModal } from "../../components/edit-metal-store-modal"
import type { GoldStore } from "@/lib/finance/types"

const STORE: GoldStore = { id: "legacy:PNJ", name: "PNJ", price: "7.550.000" }

describe("EditMetalStoreModal", () => {
  it("renders nothing when store is null", () => {
    render(<EditMetalStoreModal store={null} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.queryByText("Sửa cửa hàng")).not.toBeInTheDocument()
  })

  it("prefills the name field from the given store", () => {
    render(<EditMetalStoreModal store={STORE} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByLabelText("Tên cửa hàng")).toHaveValue("PNJ")
  })

  it("saves the edited store (keeping its price) and closes on Lưu", () => {
    const onSave = vi.fn()
    const onOpenChange = vi.fn()
    render(<EditMetalStoreModal store={STORE} onOpenChange={onOpenChange} onSave={onSave} />)

    fireEvent.change(screen.getByLabelText("Tên cửa hàng"), { target: { value: "PNJ Quận 1" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith({ name: "PNJ Quận 1", price: "7.550.000" })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("closes without saving on Huỷ", () => {
    const onSave = vi.fn()
    render(<EditMetalStoreModal store={STORE} onOpenChange={vi.fn()} onSave={onSave} />)

    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }))

    expect(onSave).not.toHaveBeenCalled()
  })

  it("disables Lưu while the name is empty", () => {
    render(<EditMetalStoreModal store={STORE} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    fireEvent.change(screen.getByLabelText("Tên cửa hàng"), { target: { value: "" } })

    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })

  it("reseeds the field when switching to a different store while already open", () => {
    const OTHER: GoldStore = { id: "legacy:SJC", name: "SJC", price: "7.600.000" }
    const { rerender } = render(<EditMetalStoreModal store={STORE} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    rerender(<EditMetalStoreModal store={OTHER} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByLabelText("Tên cửa hàng")).toHaveValue("SJC")
  })

  it("keeps the typed name when the open store is renamed elsewhere, since it is still the same store", () => {
    const { rerender } = render(<EditMetalStoreModal store={STORE} onOpenChange={vi.fn()} onSave={vi.fn()} />)
    fireEvent.change(screen.getByLabelText("Tên cửa hàng"), { target: { value: "PNJ Quận 1" } })

    rerender(<EditMetalStoreModal store={{ ...STORE, name: "PNJ HN" }} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByLabelText("Tên cửa hàng")).toHaveValue("PNJ Quận 1")
  })
})

describe("EditMetalStoreModal — tên cửa hàng trùng", () => {
  it("disables Lưu and explains why when renaming to another store's name", () => {
    render(<EditMetalStoreModal store={STORE} existingNames={["PNJ", "SJC"]} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    fireEvent.change(screen.getByLabelText("Tên cửa hàng", { exact: false }), { target: { value: "SJC" } })

    expect(screen.getByText("Đã có cửa hàng tên này — chọn tên khác")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })

  it("still allows saving under the store's own current name", () => {
    render(<EditMetalStoreModal store={STORE} existingNames={["PNJ", "SJC"]} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByRole("button", { name: "Lưu" })).toBeEnabled()
    expect(screen.queryByText("Đã có cửa hàng tên này — chọn tên khác")).not.toBeInTheDocument()
  })
})
