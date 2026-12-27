import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"

import { downloadBlob } from "@/lib/download-file"

describe("downloadBlob", () => {
  // jsdom không có URL.createObjectURL/revokeObjectURL — gắn bản giả mỗi test, trả lại như cũ sau đó.
  const originalCreate = URL.createObjectURL
  const originalRevoke = URL.revokeObjectURL

  beforeEach(() => {
    vi.useFakeTimers()
    URL.createObjectURL = vi.fn(() => "blob:mock")
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    URL.createObjectURL = originalCreate
    URL.revokeObjectURL = originalRevoke
  })

  it("clicks a temporary link to the blob, named after the file", () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    const blob = new Blob(["a,b"], { type: "text/csv;charset=utf-8" })

    downloadBlob("chi-tieu-2026-12.csv", blob)

    expect(URL.createObjectURL).toHaveBeenCalledWith(blob)
    expect(click).toHaveBeenCalledTimes(1)
    const link = click.mock.contexts[0] as HTMLAnchorElement
    expect(link.getAttribute("href")).toBe("blob:mock")
    expect(link.download).toBe("chi-tieu-2026-12.csv")
  })

  it("frees the blob URL only a second later, once the browser has started the download", () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})

    downloadBlob("a.json", new Blob(["{}"], { type: "application/json" }))

    vi.advanceTimersByTime(999)
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock")
  })
})
