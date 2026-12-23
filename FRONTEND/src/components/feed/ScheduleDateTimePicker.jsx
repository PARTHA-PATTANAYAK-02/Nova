import { useEffect, useRef, useState } from "react";
import { CalendarDays, Clock3, X } from "lucide-react";

const ROW_HEIGHT = 44;
const pad = (value) => String(value).padStart(2, "0");

const getMinimumMinute = (timestamp) => {
  const date = new Date(timestamp);
  if (date.getSeconds() || date.getMilliseconds()) {
    date.setMinutes(date.getMinutes() + 1);
  }
  date.setSeconds(0, 0);
  return date;
};

const getMaximumMinute = (timestamp) => {
  const date = new Date(timestamp);
  date.setSeconds(0, 0);
  return date;
};

const getInitialDate = (value, minimum, maximum) => {
  const parsed = value ? new Date(value) : null;
  const date =
    parsed &&
    !Number.isNaN(parsed.getTime()) &&
    parsed.getTime() >= minimum &&
    parsed.getTime() <= maximum
      ? parsed
      : getMinimumMinute(minimum);
  date.setSeconds(0, 0);
  return date;
};

function WheelColumn({ label, options, value, onChange }) {
  const wheelRef = useRef(null);
  const scrollTimerRef = useRef(null);
  const selectedIndex = options.findIndex(
    (option) => option.value === String(value)
  );

  useEffect(() => {
    if (wheelRef.current && selectedIndex >= 0) {
      wheelRef.current.scrollTop = selectedIndex * ROW_HEIGHT;
    }
  }, [options, selectedIndex]);

  useEffect(
    () => () => {
      window.clearTimeout(scrollTimerRef.current);
    },
    []
  );

  const selectNearestEnabled = (index) => {
    const nearest = options
      .map((option, optionIndex) => ({ option, optionIndex }))
      .filter(({ option }) => !option.disabled)
      .sort(
        (a, b) =>
          Math.abs(a.optionIndex - index) - Math.abs(b.optionIndex - index)
      )[0];
    if (nearest) onChange(nearest.option.value);
  };

  const handleScroll = () => {
    window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      if (!wheelRef.current) return;
      const index = Math.max(
        0,
        Math.min(
          options.length - 1,
          Math.round(wheelRef.current.scrollTop / ROW_HEIGHT)
        )
      );
      selectNearestEnabled(index);
    }, 100);
  };

  const scrollToOption = (index) => {
    if (!options[index] || options[index].disabled) return;
    wheelRef.current?.scrollTo({
      top: index * ROW_HEIGHT,
      behavior: "smooth",
    });
    onChange(options[index].value);
  };

  return (
    <div className="min-w-0 flex-1">
      <p className="mb-1.5 text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--muted-foreground)]">
        {label}
      </p>
      <div className="relative overflow-hidden rounded-2xl">
        <div
          ref={wheelRef}
          role="listbox"
          aria-label={label}
          onScroll={handleScroll}
          className="h-[220px] overflow-y-auto overscroll-contain scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{
            scrollSnapType: "y mandatory",
            maskImage:
              "linear-gradient(to bottom, transparent, black 24%, black 76%, transparent)",
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent, black 24%, black 76%, transparent)",
          }}
        >
          <div className="py-[88px]">
            {options.map((option, index) => {
              const isSelected = option.value === String(value);
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={option.disabled}
                  onClick={() => scrollToOption(index)}
                  className={`flex h-11 w-full snap-center items-center justify-center text-base font-semibold tabular-nums transition-colors ${
                    isSelected
                      ? "text-[var(--foreground)]"
                      : option.disabled
                        ? "cursor-not-allowed text-[var(--muted-foreground)]/20"
                        : "text-[var(--muted-foreground)]/65 hover:text-[var(--foreground)]"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-1 top-[88px] h-11 border-y border-[var(--primary)]/45 bg-[var(--primary)]/[0.07]" />
      </div>
    </div>
  );
}

const ScheduleDateTimePicker = ({
  value,
  minimumTimestamp,
  maximumTimestamp,
  onCancel,
  onConfirm,
}) => {
  const [draftDate, setDraftDate] = useState(() =>
    getInitialDate(value, minimumTimestamp, maximumTimestamp)
  );

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  const clampDate = (date) => {
    const next = new Date(date);
    if (next.getTime() < minimumTimestamp) {
      const minimum = getMinimumMinute(minimumTimestamp);
      if (next.toDateString() === minimum.toDateString()) {
        next.setHours(minimum.getHours(), minimum.getMinutes(), 0, 0);
      } else {
        next.setTime(minimum.getTime());
      }
    } else if (next.getTime() > maximumTimestamp) {
      const maximum = getMaximumMinute(maximumTimestamp);
      if (next.toDateString() === maximum.toDateString()) {
        next.setHours(maximum.getHours(), maximum.getMinutes(), 0, 0);
      } else {
        next.setTime(maximum.getTime());
      }
    }
    return next;
  };

  useEffect(() => {
    setDraftDate((date) => {
      if (date.getTime() < minimumTimestamp) {
        return getMinimumMinute(minimumTimestamp);
      }
      if (date.getTime() > maximumTimestamp) {
        return getMaximumMinute(maximumTimestamp);
      }
      return date;
    });
  }, [minimumTimestamp, maximumTimestamp]);

  const isAllowedDate = (date) => {
    const dayStart = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    ).getTime();
    const dayEnd = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate() + 1
    ).getTime();
    return dayEnd > minimumTimestamp && dayStart <= maximumTimestamp;
  };

  const isAllowedTime = (hour, minute, period) => {
    const date = new Date(draftDate);
    date.setHours(
      (Number(hour) % 12) + (period === "PM" ? 12 : 0),
      Number(minute),
      0,
      0
    );
    return date.getTime() >= minimumTimestamp && date.getTime() <= maximumTimestamp;
  };

  const updateDatePart = (part, value) => {
    const date = new Date(draftDate);
    const day = date.getDate();
    if (part === "day") {
      date.setDate(Number(value));
    } else {
      date.setDate(1);
      if (part === "month") date.setMonth(Number(value));
      if (part === "year") date.setFullYear(Number(value));
      const lastDay = new Date(
        date.getFullYear(),
        date.getMonth() + 1,
        0
      ).getDate();
      date.setDate(Math.min(day, lastDay));
    }
    setDraftDate(clampDate(date));
  };

  const updateTimePart = (part, value) => {
    const date = new Date(draftDate);
    const hour = date.getHours() % 12 || 12;
    const minute = date.getMinutes();
    const period = date.getHours() >= 12 ? "PM" : "AM";
    const nextHour = part === "hour" ? Number(value) : hour;
    const nextMinute = part === "minute" ? Number(value) : minute;
    const nextPeriod = part === "period" ? value : period;
    date.setHours(
      (nextHour % 12) + (nextPeriod === "PM" ? 12 : 0),
      nextMinute,
      0,
      0
    );
    if (date.getTime() >= minimumTimestamp && date.getTime() <= maximumTimestamp) {
      setDraftDate(date);
    }
  };

  const minimumDate = new Date(minimumTimestamp);
  const maximumDate = new Date(maximumTimestamp);
  const years = Array.from(
    { length: maximumDate.getFullYear() - minimumDate.getFullYear() + 1 },
    (_, index) => minimumDate.getFullYear() + index
  );
  const months = Array.from({ length: 12 }, (_, month) => month)
    .filter((month) => {
      const monthStart = new Date(draftDate.getFullYear(), month, 1).getTime();
      const monthEnd = new Date(draftDate.getFullYear(), month + 1, 1).getTime();
      return monthEnd > minimumTimestamp && monthStart <= maximumTimestamp;
    })
    .map((month) => ({
      value: String(month),
      label: new Date(2000, month, 1).toLocaleString(undefined, {
        month: "short",
      }),
    }));
  const days = Array.from(
    { length: new Date(draftDate.getFullYear(), draftDate.getMonth() + 1, 0).getDate() },
    (_, index) => index + 1
  )
    .filter((day) => {
      const date = new Date(draftDate.getFullYear(), draftDate.getMonth(), day);
      return isAllowedDate(date);
    })
    .map((day) => ({ value: String(day), label: pad(day) }));
  const selectedHour = draftDate.getHours() % 12 || 12;
  const selectedMinute = draftDate.getMinutes();
  const selectedPeriod = draftDate.getHours() >= 12 ? "PM" : "AM";
  const hours = Array.from({ length: 12 }, (_, index) => index + 1).map(
    (hour) => ({
      value: String(hour),
      label: pad(hour),
      disabled: !isAllowedTime(hour, selectedMinute, selectedPeriod),
    })
  );
  const minutes = Array.from({ length: 60 }, (_, minute) => ({
    value: String(minute),
    label: pad(minute),
    disabled: !isAllowedTime(selectedHour, minute, selectedPeriod),
  }));
  const periods = ["AM", "PM"].map((period) => ({
    value: period,
    label: period,
    disabled: !isAllowedTime(selectedHour, selectedMinute, period),
  }));
  const yearOptions = years.map((year) => ({
    value: String(year),
    label: String(year),
  }));
  const monthValue = String(draftDate.getMonth());
  const dayValue = String(draftDate.getDate());
  const yearValue = String(draftDate.getFullYear());
  const hourValue = String(selectedHour);
  const minuteValue = String(selectedMinute);

  const handleConfirm = () => {
    if (
      draftDate.getTime() < minimumTimestamp ||
      draftDate.getTime() > maximumTimestamp
    ) {
      return;
    }
    onConfirm(draftDate);
  };

  return (
    <div
      className="fixed inset-0 z-[12000] flex items-center justify-center bg-black/70 p-3 backdrop-blur-md sm:p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-picker-title"
        className="w-full max-w-2xl overflow-hidden rounded-[28px] border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-[var(--border)]/70 px-5 py-4 sm:px-6">
          <div>
            <h2
              id="schedule-picker-title"
              className="text-lg font-bold tracking-tight sm:text-xl"
            >
              Set date and time
            </h2>
            <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
              Scroll to choose · your local time
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close date and time picker"
            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[var(--muted-foreground)] transition hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
          >
            <X size={16} />
          </button>
        </header>

        <div className="max-h-[calc(90dvh-132px)] overflow-y-auto p-4 sm:p-6">
          <div className="grid gap-5 md:grid-cols-2 md:gap-6">
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/45 p-3 sm:p-4">
              <div className="mb-3 flex items-center gap-2 text-[var(--primary)]">
                <CalendarDays size={15} />
                <h3 className="text-[10px] font-bold uppercase tracking-[0.16em]">
                  Date
                </h3>
              </div>
              <div className="flex gap-2">
                <WheelColumn
                  label="Day"
                  options={days}
                  value={dayValue}
                  onChange={(next) => updateDatePart("day", next)}
                />
                <WheelColumn
                  label="Month"
                  options={months}
                  value={monthValue}
                  onChange={(next) => updateDatePart("month", next)}
                />
                <WheelColumn
                  label="Year"
                  options={yearOptions}
                  value={yearValue}
                  onChange={(next) => updateDatePart("year", next)}
                />
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/45 p-3 sm:p-4">
              <div className="mb-3 flex items-center gap-2 text-[var(--primary)]">
                <Clock3 size={15} />
                <h3 className="text-[10px] font-bold uppercase tracking-[0.16em]">
                  Time
                </h3>
              </div>
              <div className="flex gap-2">
                <WheelColumn
                  label="Hour"
                  options={hours}
                  value={hourValue}
                  onChange={(next) => updateTimePart("hour", next)}
                />
                <WheelColumn
                  label="Minute"
                  options={minutes}
                  value={minuteValue}
                  onChange={(next) => updateTimePart("minute", next)}
                />
                <WheelColumn
                  label="Period"
                  options={periods}
                  value={selectedPeriod}
                  onChange={(next) => updateTimePart("period", next)}
                />
              </div>
            </section>
          </div>
        </div>

        <footer className="flex justify-end gap-2 border-t border-[var(--border)]/70 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl px-4 py-2 text-xs font-semibold text-[var(--muted-foreground)] transition hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={
              draftDate.getTime() < minimumTimestamp ||
              draftDate.getTime() > maximumTimestamp
            }
            className="rounded-xl bg-[var(--primary)] px-5 py-2 text-xs font-bold text-[var(--primary-foreground)] shadow-lg shadow-[var(--primary)]/20 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Set date &amp; time
          </button>
        </footer>
      </section>
    </div>
  );
};

export default ScheduleDateTimePicker;
