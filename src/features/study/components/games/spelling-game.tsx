"use client"

import { useEffect, useRef, useState } from "react"
import { Heart } from "lucide-react"

import { Card } from "@/components/ui/card"
import { Empty } from "@/components/ob/empty"
import { cn } from "@/lib/utils"
import { speakWord } from "@/lib/speak"
import { TINT_PALETTE } from "@/lib/settings/settings-storage"
import { SPELLING_WORD_COUNT } from "../../game-config"
import { isTypableWord, pickRandomSet } from "@/lib/study/game-calculations"
import type { VocabEntry } from "@/lib/study/types"

const MAX_LIVES = 5
const FALL_DURATION_MS = 15000 // thời gian 1 từ rơi từ đỉnh xuống đáy khu chơi
const SPAWN_GAP_MS = 2200 // khoảng cách tối thiểu giữa 2 lần xuất hiện từ mới
const MAX_CONCURRENT_WORDS = 3 // tối đa bao nhiêu từ cùng rơi 1 lúc
const TICK_MS = 50
const MAX_TICK_STEP_MS = 250 // 1 nhịp cộng tối đa chừng này vào đồng hồ ván, dù Date.now() đã trôi xa hơn
const DANGER_PROGRESS = 0.8 // rơi quá 80% quãng đường thì cảnh báo sắp mất mạng

interface SpellingGameProps {
  vocab: VocabEntry[]
  onFinish: (score: number, total: number) => void
  onWordReviewed?: (wordId: string, correct: boolean) => void
}

interface QueuedWord {
  entry: VocabEntry
  xPercent: number
}

interface FallingWord extends QueuedWord {
  id: number
  startedAt: number
}

interface RoundState {
  fallingWords: FallingWord[]
  queueIndex: number
  lastSpawnAt: number
  lives: number
  destroyed: number
  missed: number
  // Các entry.id vừa rơi hết giờ ở tick gần nhất — 1 effect riêng đọc rồi báo onWordReviewed,
  // KHÔNG gọi trực tiếp trong updater setRound (tránh double-invoke dưới Strict Mode).
  lastMissedIds: string[]
}

function initialRound(): RoundState {
  return {
    fallingWords: [],
    queueIndex: 0,
    lastSpawnAt: -SPAWN_GAP_MS,
    lives: MAX_LIVES,
    destroyed: 0,
    missed: 0,
    lastMissedIds: [],
  }
}

function SpellingGame({ vocab, onFinish, onWordReviewed }: SpellingGameProps) {
  // Vị trí ngang (xPercent) rút ngẫu nhiên 1 lần duy nhất lúc khởi tạo, qua lazy initializer của
  // useState — đây là chỗ duy nhất được phép gọi hàm impure (Math.random) trong component, React
  // đảm bảo chỉ chạy đúng 1 lần bất kể re-render.
  const [queue] = useState<QueuedWord[]>(() =>
    pickRandomSet(vocab.filter(isTypableWord), SPELLING_WORD_COUNT).map((entry) => ({
      entry,
      xPercent: 8 + Math.random() * 84,
    }))
  )
  const [round, setRound] = useState<RoundState>(initialRound)
  const [nowMs, setNowMs] = useState(0)
  const [typed, setTyped] = useState("")
  // Chữ vào game qua 1 <input> thật: điện thoại chỉ bật bàn phím ảo khi 1 ô nhập liệu thật có focus —
  // khu chơi kiểu <div tabIndex> nghe keydown như trước không bao giờ nhận được chữ trên điện thoại.
  const inputRef = useRef<HTMLInputElement>(null)
  // Ván này đã nhận được ít nhất 1 lần gõ chưa — xem chốt an toàn ở effect báo từ rơi hết giờ.
  const hasTypedRef = useRef(false)
  const finishedRef = useRef(false)
  // Đồng hồ ván (ms) — chỉ chạy khi khu chơi đang hiện, xem vòng lặp chính bên dưới.
  const gameClockRef = useRef(0)

  useEffect(() => {
    // Máy tính: gõ được ngay khi vào ván. Điện thoại thường phải chạm vào khu chơi/ô nhập mới bật bàn phím.
    inputRef.current?.focus()
  }, [])

  // 1 vòng lặp duy nhất (setInterval) cập nhật đồng thời: đồng hồ ván, từ nào rơi chạm đáy (trừ mạng), và có nên
  // bắn thêm từ mới hay không — gộp vào 1 updater để tránh 2 effect riêng đọc/ghi cùng 1 state theo thứ tự khó đoán.
  // Đồng hồ ván (gameClockRef) không lấy thẳng Date.now(): tab ẩn (chuyển tab, khoá màn hình) thì đứng hẳn, và mỗi
  // nhịp chỉ cộng tối đa MAX_TICK_STEP_MS — trình duyệt hoãn timer lúc khoá máy rồi bắn bù 1 nhịp khi mở lại, lúc
  // đó Date.now() đã nhảy cả phút. Trước đây cả 2 trường hợp làm mọi từ đang rơi chạm đáy (mất mạng, chấm "Quên").
  useEffect(() => {
    let lastTickAt = Date.now()
    const id = setInterval(() => {
      const now = Date.now()
      const step = Math.min(Math.max(0, now - lastTickAt), MAX_TICK_STEP_MS)
      lastTickAt = now
      if (finishedRef.current || document.visibilityState === "hidden") return
      gameClockRef.current += step
      const elapsed = gameClockRef.current
      setNowMs(elapsed)
      setRound((prev) => {
        const missedNow = prev.fallingWords.filter((w) => elapsed - w.startedAt >= FALL_DURATION_MS)
        const canSpawn =
          prev.queueIndex < queue.length &&
          prev.fallingWords.length < MAX_CONCURRENT_WORDS &&
          elapsed - prev.lastSpawnAt >= SPAWN_GAP_MS

        // Không có từ nào rơi hết giờ và cũng chưa tới lúc bắn từ mới — trả nguyên `prev` (cùng
        // reference) thay vì dựng object/mảng mới mỗi 50ms, để các effect/tính toán phụ thuộc
        // round.fallingWords (vd. effect xoá buffer gõ dở) không chạy lại một cách vô ích.
        if (!missedNow.length && !canSpawn) return prev

        let fallingWords = missedNow.length
          ? prev.fallingWords.filter((w) => !missedNow.includes(w))
          : prev.fallingWords
        let queueIndex = prev.queueIndex
        let lastSpawnAt = prev.lastSpawnAt

        if (canSpawn) {
          fallingWords = [...fallingWords, { ...queue[queueIndex], id: queueIndex, startedAt: elapsed }]
          lastSpawnAt = elapsed
          queueIndex += 1
        }

        if (!missedNow.length) return { ...prev, fallingWords, queueIndex, lastSpawnAt }

        return {
          ...prev,
          fallingWords,
          queueIndex,
          lastSpawnAt,
          lives: Math.max(0, prev.lives - missedNow.length),
          destroyed: prev.destroyed,
          missed: prev.missed + missedNow.length,
          lastMissedIds: [...prev.lastMissedIds, ...missedNow.map((w) => w.entry.id)],
        }
      })
    }, TICK_MS)
    return () => clearInterval(id)
  }, [queue])

  // Side effect thật sự (báo SRS từ nào vừa bị rơi/quên) tách hẳn khỏi updater ở effect trên,
  // đặt trong effect riêng theo dõi round.lastMissedIds — đúng pattern đã dùng cho onFinish bên
  // dưới (effect riêng phản ứng với state kết quả, không side-effect ngay trong updater).
  // onWordReviewed CỐ Ý không nằm trong deps: StudyView hiện truyền useStudy().gradeFromGame (ổn
  // định), nhưng nơi gọi nào truyền 1 arrow function inline (tạo mới mỗi lần cha re-render) thì
  // liệt kê đủ deps sẽ làm effect chạy lại và báo lại đúng các id cũ mỗi khi cha re-render, gây
  // chấm điểm trùng. Closure vẫn luôn dùng đúng onWordReviewed mới nhất lúc lastMissedIds đổi.
  useEffect(() => {
    if (round.lastMissedIds.length > 0) {
      // Chốt an toàn: ván chưa nhận được lần gõ nào (bàn phím không đưa được chữ vào game) thì từ rơi
      // hết giờ không có nghĩa là đã quên từ — vẫn trừ mạng như thường nhưng KHÔNG chấm "Quên" vào lịch
      // ôn SRS (1 lần "Quên" kéo từ đang giãn 40 ngày về lại 1 ngày).
      if (hasTypedRef.current) round.lastMissedIds.forEach((id) => onWordReviewed?.(id, false))
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đặt setState ở đây để xoá danh sách vừa báo, tránh báo lại khi component cha re-render
      setRound((prev) => ({
        ...prev,
        lastMissedIds: [],
      }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round.lastMissedIds])

  // Từ đang gõ dở bị rơi mất (chạm đáy) trước khi gõ xong — buffer đang gõ không còn khớp từ
  // nào trên màn nữa thì xoá, tránh giữ lại 1 chuỗi không còn ý nghĩa gì.
  useEffect(() => {
    if (typed && !round.fallingWords.some((w) => w.entry.word.toLowerCase().startsWith(typed))) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- chỉ chạy đúng lúc buffer hết khớp, không phải mỗi lần effect chạy
      setTyped("")
    }
  }, [round.fallingWords, typed])

  useEffect(() => {
    // queue.length === 0 (không đủ từ vựng) không tính là "hết vòng" — nếu không, biểu thức dưới
    // đây (0 + 0 >= 0) đúng ngay từ lần render đầu và gọi onFinish(0) trước khi người chơi kịp
    // thấy màn hình rỗng bên dưới.
    if (finishedRef.current || !queue.length) return
    const roundOver = round.lives <= 0 || round.destroyed + round.missed >= queue.length
    if (!roundOver) return
    finishedRef.current = true
    onFinish(round.destroyed, queue.length)
  }, [round, queue.length, onFinish])

  // Từ còn đang rơi theo đồng hồ ván. Nhịp vừa đưa 1 từ chạm đáy đã cập nhật gameClockRef nhưng React có thể chưa
  // kịp vẽ lại (round ở đây vẫn còn từ đó) — gõ nốt chữ cuối đúng lúc ấy không được tính từ đó vừa "gõ trúng" vừa
  // "rơi mất" (đếm 2 lần, chấm cả "Nhớ" lẫn "Quên").
  function liveFallingWords(): FallingWord[] {
    return round.fallingWords.filter((w) => gameClockRef.current - w.startedAt < FALL_DURATION_MS)
  }

  function isPrefixOfFallingWord(text: string): boolean {
    return liveFallingWords().some((w) => w.entry.word.toLowerCase().startsWith(text))
  }

  // Ô nhập controlled theo `typed`: không gọi setTyped thì React tự trả ô về chữ cũ — đó là cách 1 ký
  // tự gõ sai bị bỏ qua, giống hệt lúc còn nghe keydown. onChange (không phải keydown) vì bàn phím ảo
  // Android báo phím "Unidentified" cho keydown.
  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    hasTypedRef.current = true
    const value = e.target.value.toLowerCase()

    // Xoá bớt chữ (Backspace) hoặc bàn phím thay cả cụm: nhận nguyên chuỗi mới nếu nó rỗng hoặc vẫn là
    // phần đầu của 1 từ đang rơi.
    if (!value.startsWith(typed)) {
      if (!value || isPrefixOfFallingWord(value)) setTyped(value)
      return
    }

    // Gõ thêm — 1 ký tự, hoặc cả cụm 1 lần (chọn từ trên thanh gợi ý của bàn phím điện thoại, dán):
    // xét lần lượt từng ký tự như 1 lần bấm phím; ký tự không khớp phần đầu từ nào thì bỏ qua.
    let buffer = typed
    for (const ch of value.slice(typed.length)) {
      const next = buffer + ch
      if (!isPrefixOfFallingWord(next)) continue

      const exact = liveFallingWords().find((w) => w.entry.word.toLowerCase() === next)
      if (exact) {
        setRound((prev) => ({
          ...prev,
          fallingWords: prev.fallingWords.filter((w) => w.id !== exact.id),
          destroyed: prev.destroyed + 1,
        }))
        setTyped("")
        speakWord(exact.entry.word)
        onWordReviewed?.(exact.entry.id, true)
        return
      }

      buffer = next
    }
    setTyped(buffer)
  }

  if (!queue.length) {
    return <Empty pose="sleep" title="Chưa đủ từ vựng để chơi" hint="Cần thêm từ vựng trong ngân hàng từ." />
  }

  const resolved = round.destroyed + round.missed

  return (
    <div>
      <Card label={`Từ ${resolved}/${queue.length}`} className="mb-4">
        <div className="flex items-center justify-end">
          <div className="flex flex-none gap-1" data-testid="lives">
            {Array.from({ length: MAX_LIVES }, (_, i) => (
              <Heart
                key={i}
                size={18}
                data-testid={i < round.lives ? "heart-full" : "heart-empty"}
                className={
                  i < round.lives
                    ? "fill-[var(--ob-color-expense)] text-[var(--ob-color-expense)]"
                    : "text-[var(--ob-color-border)]"
                }
              />
            ))}
          </div>
        </div>
      </Card>

      <div
        data-testid="spelling-area"
        // Chạm vào khu chơi cũng đưa focus về ô nhập bên dưới — trên điện thoại đó là lúc bàn phím ảo bật.
        onClick={() => inputRef.current?.focus()}
        // Màn < 640px thấp lại để khi bàn phím ảo bật vẫn thấy khu chơi lẫn ô nhập.
        className="relative h-[300px] overflow-hidden rounded-[var(--ob-radius-lg)] border-[1.5px] border-[var(--ob-color-border)] bg-[var(--ob-color-surface-sunken)] sm:h-[460px]"
      >
        {round.fallingWords.map((word) => {
          const progress = Math.min(1, (nowMs - word.startedAt) / FALL_DURATION_MS)
          const isMatching = typed.length > 0 && word.entry.word.toLowerCase().startsWith(typed)
          const isDanger = progress >= DANGER_PROGRESS
          const typedLen = isMatching ? typed.length : 0
          const tint = TINT_PALETTE[word.id % TINT_PALETTE.length]
          return (
            <span
              key={word.id}
              data-testid="falling-word"
              style={{
                // Đặt tại xPercent% khu chơi rồi lùi đúng xPercent% bề rộng của chính từ: mép trái từ =
                // xPercent% × (khu chơi − từ), nên cụm từ dài sinh sát mép vẫn nằm trọn trong khu chơi
                // (căn giữa bằng -translate-x-1/2 làm từ dài ở mép trái mất mấy chữ đầu).
                left: `${word.xPercent}%`,
                transform: `translateX(-${word.xPercent}%)`,
                top: `${progress * 95}%`,
                backgroundColor: isDanger ? undefined : tint,
              }}
              className={cn(
                "absolute w-max max-w-full rounded-[var(--ob-radius-sm)] border-[1.5px] px-2.5 py-1 [font-family:var(--ob-font-num)] text-sm font-bold shadow-[var(--ob-shadow-sm)] transition-colors duration-[var(--ob-dur-base)]",
                isDanger
                  ? "border-[var(--ob-color-expense)] bg-[var(--ob-color-expense-soft)]"
                  : isMatching
                    ? "border-[var(--ob-color-action)]"
                    : "border-[var(--ob-color-border)]"
              )}
            >
              <span className="text-[var(--ob-color-action)]">{word.entry.word.slice(0, typedLen)}</span>
              <span className="text-[var(--ob-color-text)]">{word.entry.word.slice(typedLen)}</span>
            </span>
          )
        })}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[var(--ob-color-expense)]/12 to-transparent" />
      </div>
      <input
        ref={inputRef}
        type="text"
        aria-label="Gõ từ đang rơi"
        placeholder="Gõ từ tiếng Anh đang rơi..."
        value={typed}
        onChange={handleChange}
        // Tắt tự hoàn thành/tự viết hoa/tự sửa/kiểm tra chính tả của bàn phím — từ phải gõ đúng từng chữ.
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        // text-base (16px): iPhone tự phóng to cả trang khi focus 1 ô nhập có chữ nhỏ hơn 16px.
        className="mt-3 h-11 w-full rounded-[var(--ob-radius-md)] border-[1.5px] border-[var(--ob-color-border)] bg-[var(--ob-color-surface)] px-3 [font-family:var(--ob-font-num)] text-base font-bold text-[var(--ob-color-text)] outline-none placeholder:font-normal placeholder:text-[var(--ob-color-text-subtle)] focus:border-[var(--ob-color-focus)]"
      />
    </div>
  )
}

export { SpellingGame }
