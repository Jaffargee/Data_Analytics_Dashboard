import { useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import Button from "@/components/ui/Button"

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const DAY_BUTTON_CLASSES = "!h-9 !w-9 !min-w-9 !p-0 text-sm"

export default function CalenderCard() {
      const today = new Date()
      const [displayedMonth, setDisplayedMonth] = useState(
            () => new Date(today.getFullYear(), today.getMonth(), 1),
      )
      const [selectedDate, setSelectedDate] = useState(today)

      const year = displayedMonth.getFullYear()
      const month = displayedMonth.getMonth()
      const firstWeekday = new Date(year, month, 1).getDay()
      const calendarStart = new Date(year, month, 1 - firstWeekday)
      const dates = Array.from({ length: 42 }, (_, index) => {
            const date = new Date(calendarStart)
            date.setDate(calendarStart.getDate() + index)
            return date
      })

      const changeMonth = (amount: number) => {
            setDisplayedMonth(new Date(year, month + amount, 1))
      }

      return (
            <section className="xl:col-span-4 rounded-lg border border-slate-200 bg-[#151a24] shadow-sm dark:border-slate-700 dark:bg-bg-[#151a24] max-w-lg">
                  <CardHeader
                        title={displayedMonth.toLocaleDateString(undefined, {
                              month: "long",
                              year: "numeric",
                        })}
                        onPrevious={() => changeMonth(-1)}
                        onNext={() => changeMonth(1)}
                  />

                  <div className="p-4">
                        <div className="mb-2 grid grid-cols-7 gap-2" aria-hidden="true">
                              {WEEKDAYS.map((day) => (
                                    <span
                                          key={day}
                                          className="flex h-9 items-center font-medium justify-center text-xs font-m text-slate-400"
                                    >
                                          {day}
                                    </span>
                              ))}
                        </div>

                        <div className="grid grid-cols-7 justify-items-center gap-2">
                              {dates.map((date) => {
                                    const isCurrentMonth = date.getMonth() === month
                                    const isSelected =
                                          date.getFullYear() === selectedDate.getFullYear() &&
                                          date.getMonth() === selectedDate.getMonth() &&
                                          date.getDate() === selectedDate.getDate()
                                    const isToday =
                                          date.getFullYear() === today.getFullYear() &&
                                          date.getMonth() === today.getMonth() &&
                                          date.getDate() === today.getDate()

                                    return (
                                          <Button
                                                key={date.toISOString()}
                                                radius="full"
                                                variant={isSelected ? "primary" : "accent"}
                                                className={`${DAY_BUTTON_CLASSES} ${
                                                      isCurrentMonth
                                                            ? ""
                                                            : "text-slate-400 dark:text-slate-500"
                                                } ${
                                                      isToday && !isSelected
                                                            ? "ring-1 ring-inset ring-accent-gold/60"
                                                            : ""
                                                }`}
                                                aria-label={`${date.toLocaleDateString(undefined, {
                                                      dateStyle: "full",
                                                })}${isToday ? ", today" : ""}`}
                                                aria-pressed={isSelected}
                                                onClick={() => {
                                                      setSelectedDate(date)
                                                      if (!isCurrentMonth) {
                                                            setDisplayedMonth(
                                                                  new Date(
                                                                        date.getFullYear(),
                                                                        date.getMonth(),
                                                                        1,
                                                                  ),
                                                            )
                                                      }
                                                }}
                                          >
                                                {date.getDate()}
                                          </Button>
                                    )
                              })}
                        </div>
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
            <div className="flex items-center justify-between px-4 py-3 dark:border-slate-700">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
                  <div className="flex items-center gap-1">
                        <Button
                              radius="full"
                              variant="ghost"
                              className={`${DAY_BUTTON_CLASSES} text-slate-500 dark:text-slate-400`}
                              aria-label="Previous month"
                              onClick={onPrevious}
                        >
                              <ChevronLeft size={16} aria-hidden="true" />
                        </Button>
                        <Button
                              radius="full"
                              variant="ghost"
                              className={`${DAY_BUTTON_CLASSES} text-slate-500 dark:text-slate-400`}
                              aria-label="Next month"
                              onClick={onNext}
                        >
                              <ChevronRight size={16} aria-hidden="true" />
                        </Button>
                  </div>
            </div>
      )
}
