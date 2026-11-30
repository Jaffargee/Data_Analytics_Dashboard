import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import Button from "@/components/ui/Button"
import { addDays, formatDay, periodBounds } from "../utils/series"

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const DAY_BUTTON_CLASSES = "!h-9 !w-9 !min-w-9 !p-0 text-sm"

interface CalenderCardProps {
      /** 'YYYY-MM-DD' */
      selected: string
      /** Days that have sales; every other day is disabled. */
      tradingDays: Set<string>
      onSelect: (day: string) => void
}

export default function CalenderCard({ selected, tradingDays, onSelect }: CalenderCardProps) {
      const [month, setMonth] = useState(() => periodBounds(selected, "month").start)

      // Follow the selection when it changes elsewhere (e.g. a click on the chart).
      useEffect(() => {
            setMonth(periodBounds(selected, "month").start)
      }, [selected])

      const firstWeekday = new Date(`${month}T00:00:00Z`).getUTCDay()
      const dates = Array.from({ length: 42 }, (_, index) => addDays(month, index - firstWeekday))
      const changeMonth = (amount: 1 | -1) => {
            const { start, end } = periodBounds(month, "month")
            setMonth(periodBounds(addDays(amount === 1 ? end : start, amount), "month").start)
      }

      return (
            <section className="w-full rounded-lg border border-bg-border bg-bg-card xl:col-span-4">
                  <CardHeader
                        title={formatDay(month, { month: "long", year: "numeric" })}
                        onPrevious={() => changeMonth(-1)}
                        onNext={() => changeMonth(1)}
                  />

                  <div className="px-4 pb-4">
                        <div className="mb-2 grid grid-cols-7 gap-1" aria-hidden="true">
                              {WEEKDAYS.map((day) => (
                                    <span key={day} className="flex h-9 items-center justify-center text-xs font-medium text-slate-400">
                                          {day}
                                    </span>
                              ))}
                        </div>

                        <div className="grid grid-cols-7 justify-items-center gap-1">
                              {dates.map((date) => {
                                    const isCurrentMonth = date.slice(0, 7) === month.slice(0, 7)
                                    const isSelected = date === selected
                                    const hasSales = tradingDays.has(date)

                                    return (
                                          <Button
                                                key={date}
                                                radius="full"
                                                variant={isSelected ? "primary" : hasSales && isCurrentMonth ? "accent" : "ghost"}
                                                disabled={!hasSales}
                                                className={DAY_BUTTON_CLASSES}
                                                aria-label={`${formatDay(date, { dateStyle: "full" })}${hasSales ? "" : ", no sales"}${isSelected ? ", selected" : ""}`}
                                                onClick={() => onSelect(date)}
                                          >
                                                {Number(date.slice(8))}
                                          </Button>
                                    )
                              })}
                        </div>
                        <p className="mt-3 text-xs text-ink-muted">Highlighted days have sales.</p>
                  </div>
            </section>
      )
}

function CardHeader({
      title,
      onPrevious,
      onNext,
}: {
      title: string
      onPrevious: () => void
      onNext: () => void
}) {
      return (
            <div className="flex items-center justify-between px-4 py-3">
                  <h2 className="font-display text-lg font-semibold text-ink-primary">{title}</h2>
                  <div className="flex items-center gap-1">
                        <Button radius="full" variant="ghost" className={DAY_BUTTON_CLASSES} aria-label="Previous month" onClick={onPrevious}>
                              <ChevronLeft size={16} aria-hidden="true" />
                        </Button>
                        <Button radius="full" variant="ghost" className={DAY_BUTTON_CLASSES} aria-label="Next month" onClick={onNext}>
                              <ChevronRight size={16} aria-hidden="true" />
                        </Button>
                  </div>
            </div>
      )
}
