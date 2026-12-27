import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"

import { StudyView } from "../../components/study-view"
import { dayKey } from "@/lib/date"
import { pickDaily } from "@/lib/study/daily-pick"
import { STUDY_STORAGE_KEY } from "@/lib/study/study-storage"
import type { GrammarEntry, VocabEntry } from "@/lib/study/types"

const VOCAB: VocabEntry[] = Array.from({ length: 10 }, (_, i) => ({
  id: `v-${i}`,
  word: `word-${i}`,
  pos: "n.",
  phonetic: `/word-${i}/`,
  meaning: `nghĩa ${i}`,
  addedAt: "2026-08-14",
}))

const GRAMMAR: GrammarEntry[] = Array.from({ length: 5 }, (_, i) => ({
  id: `g-${i}`,
  title: `Cấu trúc ${i}`,
  explanation: `Giải thích ${i}`,
  examples: [`Ví dụ ${i}.`],
  addedAt: "2026-08-14",
}))

describe("StudyView", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 7, 14, 9, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("shows up to 5 due words to review and 1 grammar highlight on the Hôm nay tab", async () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    const key = dayKey()
    const dailyGrammar = pickDaily(GRAMMAR, 1, key, "grammar")[0]

    // Toàn bộ 10 từ đều "mới" (chưa từng ôn) nên cả 10 là từ mới hôm nay (đúng DAILY_NEW_WORDS) — cap hiển thị 5,
    // thứ tự ổn định giữ đúng thứ tự gốc trong VOCAB khi cùng hạn ôn (sort ổn định, cùng dueAt).
    for (const word of VOCAB.slice(0, 5)) {
      expect(screen.getByText(word.word)).toBeInTheDocument()
    }
    expect(screen.getByText(dailyGrammar.title)).toBeInTheDocument()
    expect(screen.getByText("0/3 nhiệm vụ · 0 từ cần ôn · 10 từ mới · ngày 14/08")).toBeInTheDocument()
  })

  it("marking a word as learned on the Từ vựng tab updates the progress card", async () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getByRole("button", { name: "Từ vựng" }))
    fireEvent.click(screen.getByRole("button", { name: "Khác" }))
    const markButtons = screen.getAllByRole("button", { name: "Đánh dấu đã học" })
    fireEvent.click(markButtons[0])

    await waitFor(() => expect(screen.getAllByRole("button", { name: "Bỏ đánh dấu đã học" })).toHaveLength(1))
    // LearnedProgressCard chỉ nằm ở tab "Hôm nay" — quay lại đó để đọc số liệu đã cập nhật.
    fireEvent.click(screen.getByRole("button", { name: "Hôm nay" }))
    expect(screen.getByText("Thuộc 10% kho từ")).toBeInTheDocument()
  })

  it("ticking a task updates the header count", async () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getByText("Ôn 20 từ vựng"))

    await waitFor(() =>
      expect(screen.getByText("1/3 nhiệm vụ · 0 từ cần ôn · 10 từ mới · ngày 14/08")).toBeInTheDocument()
    )
  })

  it("stagger-animates the Hôm nay boxes in on mount, like the Tài chính page", () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    const pomodoroSection = screen.getByText("Pomodoro · tập trung").closest("section") as HTMLElement
    expect(pomodoroSection.parentElement?.parentElement).toHaveClass("ob-card-grid")
  })

  it("opens a topic on the Từ vựng tab and lists its words", () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getByRole("button", { name: "Từ vựng" }))
    // Fixture không có chủ đề: cả 10 từ vào ô "Khác".
    expect(screen.getByText("Chủ đề · 1")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Khác" }))

    expect(screen.getByText("Khác · 10 từ")).toBeInTheDocument()
    VOCAB.forEach((v) => expect(screen.getByText(v.word)).toBeInTheDocument())
  })

  it("marking a word learned inside a topic updates that topic's progress", async () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getByRole("button", { name: "Từ vựng" }))
    fireEvent.click(screen.getByRole("button", { name: "Khác" }))
    fireEvent.click(screen.getAllByRole("button", { name: "Đánh dấu đã học" })[0])
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Bỏ đánh dấu đã học" })).toHaveLength(1))
    fireEvent.click(screen.getByRole("button", { name: "Tất cả chủ đề" }))

    expect(screen.getByText("Đã học 1/10", { selector: "button *" })).toBeInTheDocument()
  })

  it("keeps the open topic when switching to another tab and back", () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getByRole("button", { name: "Từ vựng" }))
    fireEvent.click(screen.getByRole("button", { name: "Khác" }))
    fireEvent.click(screen.getByRole("button", { name: "Ngữ pháp" }))
    fireEvent.click(screen.getByRole("button", { name: "Từ vựng" }))

    expect(screen.getByText("Khác · 10 từ")).toBeInTheDocument()
  })

  it("keeps the Ghi nhớ mode of the open topic when switching to another tab and back", () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getByRole("button", { name: "Từ vựng" }))
    fireEvent.click(screen.getByRole("button", { name: "Khác" }))
    fireEvent.click(screen.getByRole("button", { name: "Ghi nhớ" }))
    fireEvent.click(screen.getByRole("button", { name: "Ngữ pháp" }))
    fireEvent.click(screen.getByRole("button", { name: "Từ vựng" }))

    expect(screen.getByRole("button", { name: "Ghi nhớ" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByText("Từ 1/10 · Đúng 0")).toBeInTheDocument()
  })

  it("stagger-animates the Từ vựng tab content in on tab switch", () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getByRole("button", { name: "Từ vựng" }))

    const vocabSection = screen.getByText("Chủ đề · 1").closest("section") as HTMLElement
    expect(vocabSection.parentElement).toHaveClass("ob-card-grid")
  })

  it("lists every grammar entry on the Ngữ pháp tab", () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getByRole("button", { name: "Ngữ pháp" }))

    expect(screen.getByText("Ngữ pháp tiếng Anh · 5 mục")).toBeInTheDocument()
    GRAMMAR.forEach((g) => expect(screen.getByText(g.title)).toBeInTheDocument())
  })

  it("stagger-animates the Ngữ pháp tab content in on tab switch", () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getByRole("button", { name: "Ngữ pháp" }))

    const grammarSection = screen.getByText("Ngữ pháp tiếng Anh · 5 mục").closest("section") as HTMLElement
    expect(grammarSection.parentElement).toHaveClass("ob-card-grid")
  })

  it("renders the game menu when the Trò chơi tab is selected", () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getByRole("button", { name: "Trò chơi" }))

    expect(screen.getByText("Trắc nghiệm")).toBeInTheDocument()
    expect(screen.getByText("Ghép cặp")).toBeInTheDocument()
    expect(screen.getByText("Gõ từ")).toBeInTheDocument()
  })

  it("grading a due word from Hôm nay keeps its card visible but drops it out of the due count", async () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    expect(screen.getByText("0/3 nhiệm vụ · 0 từ cần ôn · 10 từ mới · ngày 14/08")).toBeInTheDocument()

    const revealButtons = screen.getAllByRole("button", { name: /Hiện nghĩa/ })
    fireEvent.click(revealButtons[0])
    fireEvent.click(screen.getByRole("button", { name: "Nhớ" }))

    await waitFor(() =>
      expect(screen.getByText("0/3 nhiệm vụ · 0 từ cần ôn · 9 từ mới · ngày 14/08")).toBeInTheDocument()
    )
    // Thẻ vừa chấm vẫn còn hiển thị (đóng băng theo phiên), không biến mất khỏi lưới.
    expect(screen.getByText(VOCAB[0].word)).toBeInTheDocument()
  })

  it("counts a due word as learned once it is graded Nhớ on Hôm nay, so Tải lên carries it", async () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getAllByRole("button", { name: /Hiện nghĩa/ })[0])
    fireEvent.click(screen.getByRole("button", { name: "Nhớ" }))

    await waitFor(() =>
      expect(JSON.parse(window.localStorage.getItem(STUDY_STORAGE_KEY) ?? "{}").learned).toEqual([VOCAB[0].id])
    )
    // Thẻ tiến độ ở tab Hôm nay cập nhật theo: 1/10 từ.
    expect(screen.getByText("Thuộc 10% kho từ")).toBeInTheDocument()
  })

  it("does not count a due word as learned when it is graded Quên", async () => {
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    fireEvent.click(screen.getAllByRole("button", { name: /Hiện nghĩa/ })[0])
    fireEvent.click(screen.getByRole("button", { name: "Quên" }))

    await waitFor(() => expect(screen.getByText("✓ Đã chấm: Quên")).toBeInTheDocument())
    expect(JSON.parse(window.localStorage.getItem(STUDY_STORAGE_KEY) ?? "{}").learned).toEqual([])
  })

  it("lets a mini-game grade only the words due for review today, never new words (regression: one quiz used up the day's new words)", async () => {
    // v-9: chấm "Nhớ" hôm qua → tới hạn ôn hôm nay. v-0..v-8: từ mới (seedReviews tạo lịch lúc mở trang).
    window.localStorage.setItem(
      STUDY_STORAGE_KEY,
      JSON.stringify({
        wordReviews: {
          "v-9": {
            wordId: "v-9",
            easeFactor: 2.5,
            intervalDays: 1,
            repetitions: 1,
            dueAt: "2026-08-14",
            lastReviewedAt: "2026-08-13T09:00:00.000Z",
          },
        },
      })
    )
    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)
    await waitFor(() =>
      expect(screen.getByText("0/3 nhiệm vụ · 1 từ cần ôn · 9 từ mới · ngày 14/08")).toBeInTheDocument()
    )

    // Kho 10 từ → Trắc nghiệm hỏi đủ cả 10 từ, mỗi từ 1 câu; trả lời đúng hết.
    fireEvent.click(screen.getByRole("button", { name: "Trò chơi" }))
    fireEvent.click(screen.getByText("Trắc nghiệm"))
    for (let i = 0; i < 10; i++) {
      const word = screen.getByRole("heading", { level: 3 }).textContent
      const correct = VOCAB.find((entry) => entry.word === word)!
      fireEvent.click(screen.getByRole("button", { name: correct.meaning }))
    }

    await waitFor(() =>
      expect(screen.getByText("0/3 nhiệm vụ · 0 từ cần ôn · 9 từ mới · ngày 14/08")).toBeInTheDocument()
    )
    const { wordReviews } = JSON.parse(window.localStorage.getItem(STUDY_STORAGE_KEY) ?? "{}")
    expect(wordReviews["v-9"]).toMatchObject({ repetitions: 2, dueAt: "2026-08-20" })
    for (const entry of VOCAB.slice(0, 9)) {
      expect(wordReviews[entry.id].lastReviewedAt).toBeNull()
    }
  })

  it("shows the actually-due words for a returning user, not the cold-seed order (regression: ReviewDueCard must not freeze before hydration)", async () => {
    const wordReviews: Record<string, unknown> = {}
    // v-0..v-4 already reviewed and due far in the future; only v-5..v-9 are actually due today.
    for (let i = 0; i < 5; i++) {
      wordReviews[`v-${i}`] = {
        wordId: `v-${i}`,
        easeFactor: 2.5,
        intervalDays: 999,
        repetitions: 5,
        dueAt: "2099-12-31",
        lastReviewedAt: "2026-01-01T00:00:00.000Z",
      }
    }
    window.localStorage.setItem(
      STUDY_STORAGE_KEY,
      JSON.stringify({
        tasks: [],
        learned: [],
        gameHighScores: { quiz: 0, match: 0, spelling: 0 },
        gameStreak: { count: 0, lastPlayedDayKey: null },
        wordReviews,
      })
    )

    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => {
      for (const word of VOCAB.slice(5, 10)) {
        expect(screen.getByText(word.word)).toBeInTheDocument()
      }
    })
    for (const word of VOCAB.slice(0, 5)) {
      expect(screen.queryByText(word.word)).not.toBeInTheDocument()
    }
  })

  it("shows a word graded yesterday ahead of the never-studied backlog (regression: real reviews were buried behind new words)", async () => {
    const wordReviews: Record<string, unknown> = {}
    // v-0..v-8: cold-seed hôm qua (13/08), chưa từng chấm.
    for (let i = 0; i < 9; i++) {
      wordReviews[`v-${i}`] = {
        wordId: `v-${i}`,
        easeFactor: 2.5,
        intervalDays: 0,
        repetitions: 0,
        dueAt: "2026-08-13",
        lastReviewedAt: null,
      }
    }
    // v-9: chấm "Nhớ" hôm qua → hẹn đúng hôm nay (14/08).
    wordReviews["v-9"] = {
      wordId: "v-9",
      easeFactor: 2.5,
      intervalDays: 1,
      repetitions: 1,
      dueAt: "2026-08-14",
      lastReviewedAt: "2026-08-13T09:00:00.000Z",
    }
    window.localStorage.setItem(
      STUDY_STORAGE_KEY,
      JSON.stringify({
        tasks: [],
        learned: [],
        gameHighScores: { quiz: 0, match: 0, spelling: 0 },
        gameStreak: { count: 0, lastPlayedDayKey: null },
        wordReviews,
      })
    )

    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("word-9")).toBeInTheDocument())
    for (const word of VOCAB.slice(0, 4)) {
      expect(screen.getByText(word.word)).toBeInTheDocument()
    }
    expect(screen.queryByText("word-4")).not.toBeInTheDocument()
  })
})

describe("StudyView — bộ nhớ đầy", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 7, 14, 9, 0))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("still opens when the review schedule seeded on the first visit cannot be saved", async () => {
    const realSetItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      if (key === STUDY_STORAGE_KEY) throw new DOMException("Quota exceeded", "QuotaExceededError")
      realSetItem.call(window.localStorage, key, value)
    })

    render(<StudyView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() =>
      expect(screen.getByText("0/3 nhiệm vụ · 0 từ cần ôn · 10 từ mới · ngày 14/08")).toBeInTheDocument()
    )
  })
})
