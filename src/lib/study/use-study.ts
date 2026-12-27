"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { toast } from "sonner"
import { dayKey } from "@/lib/date"
import { useStorageSync } from "@/lib/use-storage-sync"
import { nextStreak } from "@/lib/study/game-calculations"
import {
  applyGrade,
  ensureReviewStates,
  initialReviewState,
  isDueReview,
  seedLearnedReviewState,
} from "@/lib/study/srs-calculations"
import {
  DEFAULT_STUDY_STATE,
  STUDY_STORAGE_KEY,
  getStoredStudy,
  setStoredStudy,
  tasksForDay,
  type StudyState,
} from "@/lib/study/study-storage"
import type { GameType, ReviewGrade, VocabEntry } from "@/lib/study/types"

// Cùng 1 id: mini-game chấm từng từ một, cả ván không lưu được thì sonner chỉ cập nhật 1 toast, không chồng hàng
// chục cái.
const SAVE_ERROR =
  "Không lưu được tiến độ học (bộ nhớ trình duyệt có thể đã đầy). Xem dung lượng ở thẻ Dữ liệu trong Cài đặt."
const SAVE_ERROR_TOAST_ID = "study-save-error"

function useStudy() {
  const [state, setState] = useState<StudyState>(DEFAULT_STUDY_STATE)
  const [hydrated, setHydrated] = useState(false)
  // Bản sao "mới nhất" của state, cập nhật ĐỒNG BỘ ngay trong persist() — khác setState (bất
  // đồng bộ, gộp theo batch). Nhiều action gọi liên tiếp trong cùng 1 tick (vd. onWordReviewed
  // rồi onFinish khi 1 ván game kết thúc) đều phải đọc state MỚI NHẤT qua ref này, không phải
  // qua closure `state` của lần render hiện tại — nếu không, action gọi sau sẽ tính "next" từ
  // state CŨ (chưa thấy thay đổi của action gọi trước), ghi đè mất thay đổi đó.
  const stateRef = useRef(state)

  useEffect(() => {
    // localStorage không có lúc SSR, chỉ đọc được thật sau khi mount trên client.
    const loaded = getStoredStudy()
    stateRef.current = loaded
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(loaded)
    setHydrated(true)
  }, [])

  // Tab khác (hay 1 lần nhập file/tải xuống) ghi study-progress → đọc lại. Cập nhật stateRef TRƯỚC
  // setState, cùng lý do stateRef tồn tại: action gọi ngay sau đó phải thấy dữ liệu mới nhất.
  const reload = useCallback(() => {
    const loaded = getStoredStudy()
    stateRef.current = loaded
    setState(loaded)
  }, [])
  useStorageSync(STUDY_STORAGE_KEY, reload)

  // Ghi storage TRƯỚC rồi mới đổi ref/state: ghi lỗi (bộ nhớ đầy) thì stateRef và màn hình vẫn khớp đúng thứ đang
  // lưu, thao tác kế tiếp không dựng tiếp từ 1 thay đổi chưa lưu được. Lỗi văng ra cho nơi gọi — khôi phục bản sao ở
  // Cài đặt (replaceStudy) cần đúng lỗi này để trả mọi key về như cũ.
  const persist = useCallback((next: StudyState) => {
    setStoredStudy(next)
    stateRef.current = next
    setState(next)
  }, [])

  // Thao tác của trang Học tập ghi qua đây chứ không gọi thẳng persist: mini-game chấm từ và chốt ván ngay trong
  // effect (hết giờ, từ rơi chạm đáy), lỗi ghi văng ra effect là sập cả trang. Nuốt lỗi, báo 1 toast.
  const save = useCallback(
    (next: StudyState) => {
      try {
        persist(next)
      } catch {
        toast.error(SAVE_ERROR, { id: SAVE_ERROR_TOAST_ID })
      }
    },
    [persist]
  )

  const toggleTask = useCallback(
    (index: number) => {
      const current = stateRef.current
      const today = dayKey()
      // Dựng từ danh sách của HÔM NAY (tick của hôm qua đã về chưa làm) rồi đóng dấu ngày — nếu không,
      // trang để mở qua đêm tick 1 việc sáng nay sẽ lưu luôn các tick sót lại từ hôm qua thành của hôm nay.
      const tasks = tasksForDay(current.tasks, current.tasksDay, today).map((task, i) =>
        i === index ? { ...task, done: !task.done } : task
      )
      save({ ...current, tasks, tasksDay: today })
    },
    [save]
  )

  const toggleLearned = useCallback(
    (id: string) => {
      const current = stateRef.current
      const today = dayKey()
      const wasLearned = current.learned.includes(id)
      const learned = wasLearned ? current.learned.filter((entryId) => entryId !== id) : [...current.learned, id]

      // Chỉ đụng lịch ôn của từ CHƯA từng được chấm thật (lastReviewedAt null: entry cold-seed tự động
      // của seedReviews, entry seed "đã học", hoặc chưa có entry nào):
      // - đánh dấu MỚI "đã học" → đẩy lịch ra xa theo seed "learned" (6 ngày), thay vì để nguyên "due
      //   hôm nay" của lượt cold-seed ban đầu;
      // - BỎ đánh dấu (vd. bấm nhầm rồi bấm lại ngay) → trả về seed từ mới, tới hạn hôm nay — nếu không,
      //   từ đó vẫn bị đẩy 6 ngày và lần "Nhớ" đầu tiên nhảy thẳng lên ~15 ngày dù chưa từng học.
      // Từ ĐÃ có tiến trình ôn thật (lastReviewedAt khác null) thì giữ nguyên ở cả 2 chiều.
      const existing = current.wordReviews[id]
      const neverReviewed = !existing || existing.lastReviewedAt === null
      const wordReviews = neverReviewed
        ? {
            ...current.wordReviews,
            [id]: wasLearned ? initialReviewState(id, today) : seedLearnedReviewState(id, today),
          }
        : current.wordReviews

      save({ ...current, learned, wordReviews })
    },
    [save]
  )

  const recordGameResult = useCallback(
    (type: GameType, score: number): { isNewHighScore: boolean } => {
      const current = stateRef.current
      const isNewHighScore = score > current.gameHighScores[type]
      const gameHighScores = {
        ...current.gameHighScores,
        [type]: Math.max(current.gameHighScores[type], score),
      }
      // nextStreak trả về chính current.gameStreak (cùng reference) khi chơi lại trong cùng
      // ngày — nhờ đó so sánh === dưới đây phát hiện đúng lúc không có gì thật sự đổi.
      const gameStreak = nextStreak(current.gameStreak, dayKey())
      const unchanged = gameHighScores[type] === current.gameHighScores[type] && gameStreak === current.gameStreak
      if (!unchanged) {
        save({ ...current, gameHighScores, gameStreak })
      }
      return { isNewHighScore }
    },
    [save]
  )

  const gradeWord = useCallback(
    (wordId: string, grade: ReviewGrade, { markLearned = false }: { markLearned?: boolean } = {}) => {
      const current = stateRef.current
      const today = dayKey()
      // Từ chưa từng có entry được tạo ngay tại đây theo đúng loại seed (cold/learned) rồi chấm
      // luôn trong 1 bước.
      const existing =
        current.wordReviews[wordId] ??
        (current.learned.includes(wordId) ? seedLearnedReviewState(wordId, today) : initialReviewState(wordId, today))

      // Giới hạn 1 lần chấm/từ/ngày, áp dụng chung cho cả chấm tay lẫn tín hiệu tự động từ
      // mini-game — nếu không, trúng lại đúng 1 từ nhiều lần trong cùng ngày (chơi nhiều ván liên
      // tiếp) sẽ dồn khoảng cách ôn tăng vọt (1→6→15→...) chỉ trong vài phút, thay vì đúng nhịp
      // 1 lần/ngày mà SM-2 giả định.
      const alreadyGradedToday = existing.lastReviewedAt !== null && dayKey(new Date(existing.lastReviewedAt)) === today

      // Bấm tay "Nhớ"/"Dễ" ở thẻ ôn = đã học thật → vào learned (nếu không, từ học qua thẻ ôn không bao
      // giờ có trong learned, kể cả bản "Tải lên"). Mini-game không truyền markLearned: đoán trúng chưa
      // chắc là đã học. "Quên"/"Khó" không thêm cũng không bỏ đánh dấu.
      const addToLearned = markLearned && (grade === "good" || grade === "easy") && !current.learned.includes(wordId)
      if (alreadyGradedToday && !addToLearned) return

      const wordReviews = alreadyGradedToday
        ? current.wordReviews
        : { ...current.wordReviews, [wordId]: applyGrade(existing, grade, today, new Date().toISOString()) }
      const learned = addToLearned ? [...current.learned, wordId] : current.learned
      save({ ...current, learned, wordReviews })
    },
    [save]
  )

  // Đáp án từ mini-game (Trắc nghiệm, Gõ từ): chỉ chấm từ đang tới hạn ôn hôm nay — đúng → "Nhớ", sai → "Quên".
  // Từ mới và từ chưa tới hạn chỉ là luyện thêm, lịch ôn giữ nguyên: trước đây 1 ván 10 câu đưa luôn 10 từ mới ngẫu
  // nhiên vào lịch (hết phần từ mới cả ngày của thẻ ôn) và đẩy lịch của từ chưa tới hạn đi xa.
  const gradeFromGame = useCallback(
    (wordId: string, correct: boolean) => {
      if (!isDueReview(stateRef.current.wordReviews[wordId], dayKey())) return
      gradeWord(wordId, correct ? "good" : "again")
    },
    [gradeWord]
  )

  // Ghi lại 1 lần các entry SRS còn thiếu (từ mới, hoặc lần đầu bật tính năng) ngay khi dữ liệu
  // thật đã tải xong — nếu không, entry "learned" sẽ bị tính lại dueAt = hôm nay + 6 mỗi lần
  // render (không bao giờ tới hạn thật) thay vì cố định đúng 1 lần tại thời điểm seed.
  const seedReviews = useCallback(
    (vocab: VocabEntry[]) => {
      const current = stateRef.current
      const wordReviews = ensureReviewStates(current.wordReviews, vocab, current.learned, dayKey())
      if (wordReviews !== current.wordReviews) {
        try {
          persist({ ...current, wordReviews })
        } catch {
          // Gọi từ effect lúc mở trang, không do bấm — văng lỗi ra là sập cả trang Học tập. Không báo gì: lịch ôn vẫn
          // tính được ngay trong render (ensureReviewStates), lần mở trang sau ghi lại.
        }
      }
    },
    [persist]
  )

  return {
    // Luôn là nhiệm vụ của hôm nay — StudyView, OverviewView, SettingsView đều đọc từ đây.
    tasks: tasksForDay(state.tasks, state.tasksDay, dayKey()),
    learned: state.learned,
    gameHighScores: state.gameHighScores,
    gameStreak: state.gameStreak,
    wordReviews: state.wordReviews,
    hydrated,
    toggleTask,
    toggleLearned,
    recordGameResult,
    gradeWord,
    gradeFromGame,
    seedReviews,
    replaceStudy: persist,
  }
}

export { useStudy }
