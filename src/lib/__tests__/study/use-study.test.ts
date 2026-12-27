import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"
import { toast } from "sonner"

import { useStudy } from "@/lib/study/use-study"
import { DEFAULT_STUDY_STATE, STUDY_STORAGE_KEY, getStoredStudy } from "@/lib/study/study-storage"
import { dayKey, shiftDay } from "@/lib/date"
import type { WordReviewState } from "@/lib/study/types"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe("useStudy", () => {
  beforeEach(() => {
    window.localStorage.clear()
    // Ghim đồng hồ: hook và câu assert cùng gọi dayKey() — dùng giờ thật thì chạy qua nửa đêm là 2 lần
    // gọi ra 2 ngày khác nhau. shouldAdvanceTime để waitFor vẫn chạy được.
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 0, 1, 9, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("seeds from defaults when localStorage is empty", async () => {
    const { result } = renderHook(() => useStudy())

    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))
    expect(result.current.learned).toEqual([])
  })

  it("toggles a task and persists it", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    act(() => {
      result.current.toggleTask(0)
    })

    expect(result.current.tasks[0].done).toBe(true)
    expect(getStoredStudy().tasks[0].done).toBe(true)

    act(() => {
      result.current.toggleTask(0)
    })
    expect(result.current.tasks[0].done).toBe(false)
  })

  it("adds an id to learned when marked, and removes it when unmarked", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    act(() => {
      result.current.toggleLearned("v-0001")
    })
    expect(result.current.learned).toEqual(["v-0001"])
    expect(getStoredStudy().learned).toEqual(["v-0001"])

    act(() => {
      result.current.toggleLearned("v-0002")
    })
    expect(result.current.learned).toEqual(["v-0001", "v-0002"])

    act(() => {
      result.current.toggleLearned("v-0001")
    })
    expect(result.current.learned).toEqual(["v-0002"])
  })

  it("replaceStudy overwrites the whole state and persists it, e.g. after restoring a backup", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    const restored = {
      tasks: [{ label: "Việc mới", done: true }],
      tasksDay: "2026-01-01",
      learned: ["v-0009"],
      gameHighScores: { quiz: 0, match: 0, spelling: 0 },
      gameStreak: { count: 0, lastPlayedDayKey: null },
      wordReviews: {},
    }
    act(() => {
      result.current.replaceStudy(restored)
    })

    expect(result.current.tasks).toEqual(restored.tasks)
    expect(getStoredStudy().learned).toEqual(["v-0009"])
  })

  it("getStoredStudy falls back to defaults when localStorage has corrupted JSON", () => {
    window.localStorage.setItem(STUDY_STORAGE_KEY, "{not valid json")

    expect(getStoredStudy()).toEqual(DEFAULT_STUDY_STATE)
  })

  it("records a game result, returns isNewHighScore, and only raises the stored high score when beaten", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    let outcome: { isNewHighScore: boolean } | undefined
    act(() => {
      outcome = result.current.recordGameResult("quiz", 7)
    })
    expect(outcome).toEqual({ isNewHighScore: true })
    expect(result.current.gameHighScores.quiz).toBe(7)
    expect(getStoredStudy().gameHighScores.quiz).toBe(7)

    act(() => {
      outcome = result.current.recordGameResult("quiz", 5)
    })
    expect(outcome).toEqual({ isNewHighScore: false })
    expect(result.current.gameHighScores.quiz).toBe(7)
  })

  it("does not write to storage again when recording an unchanged result on the same day", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    act(() => {
      result.current.recordGameResult("quiz", 7)
    })

    const setItemSpy = vi.spyOn(Storage.prototype, "setItem")
    act(() => {
      // Cùng ngày, không phá kỷ lục (7) → cả gameHighScores lẫn gameStreak đều không đổi.
      result.current.recordGameResult("quiz", 5)
    })

    expect(setItemSpy).not.toHaveBeenCalled()
    setItemSpy.mockRestore()
  })

  it("advances the play streak via nextStreak when recording a game result", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    act(() => {
      result.current.recordGameResult("spelling", 3)
    })

    expect(result.current.gameStreak).toEqual({ count: 1, lastPlayedDayKey: dayKey() })
    expect(getStoredStudy().gameStreak).toEqual({ count: 1, lastPlayedDayKey: dayKey() })
  })

  it("wordReviews starts empty and gradeWord creates a fresh entry for a never-graded word", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    expect(result.current.wordReviews).toEqual({})

    act(() => {
      result.current.gradeWord("v-0001", "good")
    })

    expect(result.current.wordReviews["v-0001"]).toBeDefined()
    expect(result.current.wordReviews["v-0001"].repetitions).toBe(1)
    expect(getStoredStudy().wordReviews["v-0001"].repetitions).toBe(1)
  })

  it("seeds an already-learned word with a 6-day head start before grading it", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    act(() => {
      result.current.toggleLearned("v-0002")
    })
    act(() => {
      result.current.gradeWord("v-0002", "good")
    })

    // Từ "learned" bắt đầu từ repetitions=2 (seedLearnedReviewState), chấm "good" 1 lần nữa → 3.
    expect(result.current.wordReviews["v-0002"].repetitions).toBe(3)
  })

  it("updates an existing wordReviews entry via applyGrade instead of re-seeding it", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    act(() => {
      result.current.gradeWord("v-0001", "good")
    })

    // Giới hạn 1 lần chấm/ngày — phải sang ngày khác mới được chấm lại cùng 1 từ.
    vi.setSystemTime(new Date(2026, 0, 2, 9, 0))
    act(() => {
      result.current.gradeWord("v-0001", "good")
    })

    expect(result.current.wordReviews["v-0001"].repetitions).toBe(2)
    expect(result.current.wordReviews["v-0001"].intervalDays).toBe(6)
  })

  it("does not apply a second grade to the same word again on the same day", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    act(() => {
      result.current.gradeWord("v-0001", "good")
    })
    const afterFirst = result.current.wordReviews["v-0001"]
    expect(afterFirst.repetitions).toBe(1)

    act(() => {
      // Trúng lại đúng từ này lần 2 trong CÙNG ngày (vd. chơi 2 mini-game liên tiếp, hoặc chơi
      // lại) — không được cộng dồn thêm 1 lần chấm nữa.
      result.current.gradeWord("v-0001", "good")
    })

    expect(result.current.wordReviews["v-0001"]).toEqual(afterFirst)
    expect(getStoredStudy().wordReviews["v-0001"]).toEqual(afterFirst)
  })

  describe("gradeWord from the review card (markLearned)", () => {
    it.each(["good", "easy"] as const)("adds the word to learned when graded %s on the review card", async (grade) => {
      const { result } = renderHook(() => useStudy())
      await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

      act(() => {
        result.current.gradeWord("v-0001", grade, { markLearned: true })
      })

      expect(result.current.learned).toEqual(["v-0001"])
      // Ghi xuống storage — "Tải lên" ở Cài đặt đọc thẳng từ đây (readLocalSnapshot → getStoredStudy).
      expect(getStoredStudy().learned).toEqual(["v-0001"])
      expect(getStoredStudy().wordReviews["v-0001"].repetitions).toBe(1)
    })

    it.each(["again", "hard"] as const)("leaves learned alone when graded %s on the review card", async (grade) => {
      const { result } = renderHook(() => useStudy())
      await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

      act(() => {
        result.current.gradeWord("v-0001", grade, { markLearned: true })
      })

      expect(result.current.learned).toEqual([])
      expect(result.current.wordReviews["v-0001"]).toBeDefined()
    })

    it("never marks a word learned from a mini-game answer (no markLearned)", async () => {
      const { result } = renderHook(() => useStudy())
      await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

      act(() => {
        result.current.gradeWord("v-0001", "good")
      })

      expect(result.current.learned).toEqual([])
      expect(getStoredStudy().learned).toEqual([])
    })

    it("does not list a word twice when it was already marked learned", async () => {
      const { result } = renderHook(() => useStudy())
      await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

      act(() => {
        result.current.toggleLearned("v-0001")
      })
      act(() => {
        result.current.gradeWord("v-0001", "easy", { markLearned: true })
      })

      expect(getStoredStudy().learned).toEqual(["v-0001"])
    })

    it("still marks the word learned when a mini-game already graded it today, without grading it twice", async () => {
      const { result } = renderHook(() => useStudy())
      await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

      act(() => {
        result.current.gradeWord("v-0001", "good")
      })
      const afterGame = result.current.wordReviews["v-0001"]
      act(() => {
        result.current.gradeWord("v-0001", "good", { markLearned: true })
      })

      expect(getStoredStudy().learned).toEqual(["v-0001"])
      // Vẫn giữ giới hạn 1 lần chấm/từ/ngày — lịch ôn không bị cộng dồn.
      expect(getStoredStudy().wordReviews["v-0001"]).toEqual(afterGame)
    })
  })

  it("does not lose a grade when gradeWord and recordGameResult are called in the same tick", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    act(() => {
      result.current.gradeWord("v-9", "good")
      result.current.recordGameResult("quiz", 10)
    })

    expect(result.current.wordReviews["v-9"]).toBeDefined()
    expect(result.current.wordReviews["v-9"].repetitions).toBe(1)
    expect(result.current.gameHighScores.quiz).toBe(10)
    expect(getStoredStudy().wordReviews["v-9"]).toBeDefined()
    expect(getStoredStudy().gameHighScores.quiz).toBe(10)
  })

  it("still defers a word's schedule when marked learned even after seedReviews already cold-seeded it (regression: seedReviews must not make toggleLearned inert)", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    // Mô phỏng seedReviews đã chạy trước đó (vd. StudyView mount) — v-0003 đã có 1 entry cold-seed
    // (due hôm nay, chưa từng ôn thật — lastReviewedAt: null).
    act(() => {
      result.current.seedReviews([{ id: "v-0003", word: "test", meaning: "test", addedAt: "2026-01-01" }])
    })
    expect(result.current.wordReviews["v-0003"].lastReviewedAt).toBeNull()
    expect(result.current.wordReviews["v-0003"].dueAt).toBe(dayKey())

    // Đánh dấu "đã học" SAU KHI entry cold-seed đã tồn tại — vẫn phải đẩy lịch ôn ra xa (6 ngày),
    // không được giữ nguyên "due hôm nay" của lượt cold-seed trước đó.
    act(() => {
      result.current.toggleLearned("v-0003")
    })

    expect(result.current.wordReviews["v-0003"].repetitions).toBe(2)
    expect(result.current.wordReviews["v-0003"].dueAt).not.toBe(dayKey())
  })

  it("does not reset an already-graded word's real progress when marked learned", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.tasks).toEqual(DEFAULT_STUDY_STATE.tasks))

    act(() => {
      result.current.gradeWord("v-0005", "good")
    })
    const before = result.current.wordReviews["v-0005"]
    expect(before.lastReviewedAt).not.toBeNull()

    act(() => {
      result.current.toggleLearned("v-0005")
    })

    expect(result.current.wordReviews["v-0005"]).toEqual(before)
  })

  it("keeps a word another tab marked as learned when grading a word here", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    act(() => {
      window.localStorage.setItem(STUDY_STORAGE_KEY, JSON.stringify({ ...DEFAULT_STUDY_STATE, learned: ["v-0007"] }))
      window.dispatchEvent(new StorageEvent("storage", { key: STUDY_STORAGE_KEY }))
    })
    expect(result.current.learned).toEqual(["v-0007"])

    act(() => {
      result.current.gradeWord("v-0001", "good")
    })

    expect(getStoredStudy().learned).toEqual(["v-0007"])
    expect(getStoredStudy().wordReviews["v-0001"]).toBeDefined()
  })

  it("starts a new day with every task unticked, instead of carrying yesterday's ticks", async () => {
    const { result, unmount } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    act(() => {
      result.current.toggleTask(0)
    })
    expect(result.current.tasks[0].done).toBe(true)
    unmount()

    vi.setSystemTime(new Date(2026, 0, 2, 9, 0))
    const { result: nextDay } = renderHook(() => useStudy())
    await waitFor(() => expect(nextDay.current.hydrated).toBe(true))

    expect(nextDay.current.tasks.map((task) => task.done)).toEqual([false, false, false])
  })

  it("keeps today's ticks when the page is reopened later the same day", async () => {
    const { result, unmount } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    act(() => {
      result.current.toggleTask(0)
    })
    unmount()

    vi.setSystemTime(new Date(2026, 0, 1, 21, 0))
    const { result: sameDay } = renderHook(() => useStudy())
    await waitFor(() => expect(sameDay.current.hydrated).toBe(true))

    expect(sameDay.current.tasks.map((task) => task.done)).toEqual([true, false, false])
  })

  it("does not bring yesterday's other ticks back when ticking a task in a page left open overnight", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    act(() => {
      result.current.toggleTask(0)
      result.current.toggleTask(1)
    })

    vi.setSystemTime(new Date(2026, 0, 2, 9, 0))
    act(() => {
      result.current.toggleTask(2)
    })

    expect(result.current.tasks.map((task) => task.done)).toEqual([false, false, true])
    expect(getStoredStudy().tasks.map((task) => task.done)).toEqual([false, false, true])
    expect(getStoredStudy().tasksDay).toBe("2026-01-02")
  })

  it("undoing an accidental 'đã học' tap puts a never-reviewed word back on today's schedule", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    act(() => {
      result.current.seedReviews([{ id: "v-0005", word: "test", meaning: "test", addedAt: "2026-01-01" }])
    })
    const coldSeed = result.current.wordReviews["v-0005"]
    expect(coldSeed.dueAt).toBe("2026-01-01")

    act(() => {
      result.current.toggleLearned("v-0005")
    })
    expect(result.current.wordReviews["v-0005"].dueAt).toBe("2026-01-07")

    act(() => {
      result.current.toggleLearned("v-0005")
    })

    expect(result.current.learned).toEqual([])
    expect(result.current.wordReviews["v-0005"]).toEqual(coldSeed)
    expect(getStoredStudy().wordReviews["v-0005"]).toEqual(coldSeed)
  })

  it("keeps real review progress when a word is un-marked as learned", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    act(() => {
      result.current.gradeWord("v-0006", "good")
    })
    act(() => {
      result.current.toggleLearned("v-0006")
    })
    const graded = result.current.wordReviews["v-0006"]

    act(() => {
      result.current.toggleLearned("v-0006")
    })

    expect(result.current.learned).toEqual([])
    expect(result.current.wordReviews["v-0006"]).toEqual(graded)
  })

  it("keeps a word's review history when it is graded after being marked and then un-marked", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    act(() => {
      result.current.toggleLearned("v-0007")
    })
    act(() => {
      result.current.gradeWord("v-0007", "good")
    })
    const graded = result.current.wordReviews["v-0007"]
    expect(graded.lastReviewedAt).not.toBeNull()

    act(() => {
      result.current.toggleLearned("v-0007")
    })

    expect(result.current.learned).toEqual([])
    expect(result.current.wordReviews["v-0007"]).toEqual(graded)
  })

  describe("gradeFromGame (mini-game answers)", () => {
    // Đã chấm "Nhớ" 1 lần hôm qua → tới hạn ôn đúng hôm nay (vi.setSystemTime ở beforeEach).
    function review(wordId: string, overrides: Partial<WordReviewState> = {}): WordReviewState {
      return {
        wordId,
        easeFactor: 2.5,
        intervalDays: 1,
        repetitions: 1,
        dueAt: dayKey(),
        lastReviewedAt: "2025-12-31T09:00:00.000Z",
        ...overrides,
      }
    }

    async function renderWithReviews(wordReviews: Record<string, WordReviewState>) {
      window.localStorage.setItem(STUDY_STORAGE_KEY, JSON.stringify({ ...DEFAULT_STUDY_STATE, wordReviews }))
      const view = renderHook(() => useStudy())
      await waitFor(() => expect(view.result.current.hydrated).toBe(true))
      return view
    }

    it("grades a word due for review today: a right answer as Nhớ, a wrong one as Quên", async () => {
      const { result } = await renderWithReviews({ "v-0001": review("v-0001"), "v-0002": review("v-0002") })

      act(() => {
        result.current.gradeFromGame("v-0001", true)
        result.current.gradeFromGame("v-0002", false)
      })

      expect(getStoredStudy().wordReviews["v-0001"]).toMatchObject({ repetitions: 2, intervalDays: 6 })
      expect(getStoredStudy().wordReviews["v-0002"]).toMatchObject({ repetitions: 0, intervalDays: 1 })
    })

    it("leaves a new word alone, so a game never uses up the day's new words (regression: one quiz introduced 10 random new words)", async () => {
      const fresh = review("v-0003", { repetitions: 0, intervalDays: 0, lastReviewedAt: null })
      const { result } = await renderWithReviews({ "v-0003": fresh })

      act(() => {
        result.current.gradeFromGame("v-0003", true)
      })

      expect(getStoredStudy().wordReviews["v-0003"]).toEqual(fresh)
    })

    it("leaves a word that is not due yet alone, right or wrong", async () => {
      const later = review("v-0014", { repetitions: 3, intervalDays: 15, dueAt: shiftDay(dayKey(), 3) })
      const { result } = await renderWithReviews({ "v-0014": later })

      act(() => {
        result.current.gradeFromGame("v-0014", false)
      })
      act(() => {
        result.current.gradeFromGame("v-0014", true)
      })

      expect(getStoredStudy().wordReviews["v-0014"]).toEqual(later)
    })

    it("ignores a word that has no review entry yet", async () => {
      const { result } = await renderWithReviews({})

      act(() => {
        result.current.gradeFromGame("v-0005", true)
      })

      expect(getStoredStudy().wordReviews["v-0005"]).toBeUndefined()
    })
  })
})

describe("useStudy — không ghi được (bộ nhớ đầy)", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 0, 1, 9, 0))
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function failEveryWrite() {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })
  }

  it("seedReviews (run from StudyView's mount effect) skips the write silently instead of throwing", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    failEveryWrite()

    act(() => {
      result.current.seedReviews([{ id: "v-0001", word: "apple", meaning: "quả táo", addedAt: "2026-01-01" }])
    })

    expect(result.current.wordReviews).toEqual({})
    expect(getStoredStudy().wordReviews).toEqual({})
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("grades and game results that cannot be saved show one shared error toast instead of throwing", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    failEveryWrite()

    let outcome: { isNewHighScore: boolean } | undefined
    act(() => {
      result.current.gradeWord("v-0001", "good")
      result.current.gradeWord("v-0002", "again")
      outcome = result.current.recordGameResult("quiz", 7)
    })

    expect(outcome).toEqual({ isNewHighScore: true })
    expect(result.current.wordReviews).toEqual({})
    expect(result.current.gameHighScores.quiz).toBe(0)
    expect(getStoredStudy()).toEqual(DEFAULT_STUDY_STATE)
    expect(toast.error).toHaveBeenCalledTimes(3)
    expect(toast.error).toHaveBeenCalledWith(
      "Không lưu được tiến độ học (bộ nhớ trình duyệt có thể đã đầy). Xem dung lượng ở thẻ Dữ liệu trong Cài đặt.",
      { id: "study-save-error" }
    )
  })

  it("builds the next change from what is stored, not from a change that failed to save", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })

    act(() => {
      result.current.toggleTask(0)
    })
    act(() => {
      result.current.toggleTask(1)
    })

    expect(getStoredStudy().tasks.map((task) => task.done)).toEqual([false, true, false])
    expect(result.current.tasks.map((task) => task.done)).toEqual([false, true, false])
  })

  it("replaceStudy lets a failed write throw and leaves the state unchanged, so a restore can roll back", async () => {
    const { result } = renderHook(() => useStudy())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    failEveryWrite()

    act(() => {
      expect(() => result.current.replaceStudy({ ...DEFAULT_STUDY_STATE, learned: ["v-0009"] })).toThrow()
    })

    expect(result.current.learned).toEqual([])
    expect(toast.error).not.toHaveBeenCalled()
  })
})
