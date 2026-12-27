/** Grafiki udawanego salonu: tydzień, wyjątki dzienne i nieobecności. Godziny są w strefie salonu, chwile w UTC. */
import { randomUUID } from "node:crypto";
import { SimError, type Json } from "./errors.ts";

type Hours = { start_time: string | null; end_time: string | null; is_day_off: boolean };
type DayInput = { start_time?: string | null; end_time?: string | null; is_day_off: boolean };
type TimeOff = { id: string; specialist_id: string; kind: string; starts_at: string; ends_at: string };
type Person = { display_name: string; weekly: Hours[]; overrides: Map<string, Hours> };

const DAY_MS = 86_400_000;
const SCHEDULE_MAX_DAYS = 62;
const TIME_OFF_MAX_DAYS = 366;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const nextDate = (date: string) => new Date(Date.parse(date) + DAY_MS).toISOString().slice(0, 10);

/** Okno dni z parametrów `from` i `to`, wspólne dla kalendarza i grafików. */
export function dateWindow(query: URLSearchParams, maxDays: number): { from: string; to: string } {
  const from = query.get("from") ?? "";
  const to = query.get("to") ?? "";
  if (from > to) throw new SimError("invalid_request", { field: "to", reason: "to_before_from" });
  if ((Date.parse(to) - Date.parse(from)) / DAY_MS >= maxDays) throw new SimError("invalid_request", { field: "to", max_days: maxDays });
  return { from, to };
}

/** Dzień i godzina na zegarze w salonie. */
export function localClock(instant: string | number, timeZone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "short" }).format(new Date(instant)).split(" ");
  return { date: parts[0] ?? "", time: parts[1] ?? "" };
}

/** Chwila, w której zegar w salonie pokazuje podany dzień i godzinę. */
function toInstant(date: string, time: string, timeZone: string): number {
  const wanted = Date.parse(`${date}T${time}:00.000Z`);
  let guess = wanted;
  // Druga runda poprawia przesunięcie przy zmianie czasu.
  for (let round = 0; round < 2; round += 1) {
    const shown = localClock(guess, timeZone);
    guess += wanted - Date.parse(`${shown.date}T${shown.time}:00.000Z`);
  }
  return guess;
}

function hours(day: DayInput): Hours {
  const { start_time = null, end_time = null, is_day_off } = day;
  const valid = is_day_off ? !start_time && !end_time : start_time && end_time && start_time < end_time;
  if (!valid) throw new SimError("invalid_request", { issues: ["dzień pracy ma obie godziny, koniec po początku, a dzień wolny nie ma żadnej"] });
  return { start_time, end_time, is_day_off };
}

export class ScheduleBook {
  readonly #timeZone: string;
  people: Map<string, Person>;
  timeOff: TimeOff[];

  constructor(initial: Json[], timeZone: string) {
    this.#timeZone = timeZone;
    this.people = new Map(initial.map((row) => {
      const week = row.weekly_schedule as Array<Hours & { day_of_week: number }>;
      return [String(row.specialist_id), {
        display_name: String(row.display_name),
        weekly: week.map(({ start_time, end_time, is_day_off }) => ({ start_time, end_time, is_day_off })),
        overrides: new Map<string, Hours>(),
      }];
    }));
    this.timeOff = initial.flatMap((row) => (row.time_off as Array<Omit<TimeOff, "specialist_id">>).map((item) => ({ ...item, specialist_id: String(row.specialist_id) })));
  }

  #person(id: string): Person {
    const person = this.people.get(id);
    if (!person) throw new SimError("not_found");
    return person;
  }

  #day(person: Person, date: string): Hours & { source: string } {
    const override = person.overrides.get(date);
    if (override) return { ...override, source: "override" };
    const weekly = person.weekly[new Date(date).getUTCDay()];
    return weekly ? { ...weekly, source: "weekly" } : { start_time: null, end_time: null, is_day_off: true, source: "none" };
  }

  list(query: URLSearchParams): Json {
    const { from, to } = dateWindow(query, SCHEDULE_MAX_DAYS);
    const start = toInstant(from, "00:00", this.#timeZone);
    const end = toInstant(nextDate(to), "00:00", this.#timeZone);
    const dates: string[] = [];
    for (let date = from; date <= to; date = nextDate(date)) dates.push(date);
    const data = [...this.people].map(([id, person]) => ({
      specialist_id: id,
      display_name: person.display_name,
      weekly_schedule: this.#week(person),
      days: dates.map((date) => ({ date, ...this.#day(person, date) })),
      time_off: this.timeOff
        .filter((item) => item.specialist_id === id && Date.parse(item.starts_at) < end && Date.parse(item.ends_at) > start)
        .map(({ specialist_id: _owner, ...item }) => item),
    }));
    return { data, next_cursor: null };
  }

  #week(person: Person): Json[] {
    return person.weekly.map((day, index) => ({ day_of_week: index, ...day }));
  }

  setWeek(id: string, body: Json): Json {
    const person = this.#person(id);
    const days = body.days as Array<DayInput & { day_of_week: number }>;
    if (new Set(days.map((day) => day.day_of_week)).size !== 7) throw new SimError("invalid_request", { issues: ["days: siedem różnych dni"] });
    person.weekly = [...days].sort((a, b) => a.day_of_week - b.day_of_week).map(hours);
    const adjustments = this.#adjust(id, person, body, (date) => !person.overrides.has(date));
    return { specialist_id: id, weekly_schedule: this.#week(person), adjustments };
  }

  setDay(id: string, date: string, body: Json): Json {
    if (!DATE.test(date) || Number.isNaN(Date.parse(date))) throw new SimError("invalid_request", { field: "date" });
    const person = this.#person(id);
    const day = hours(body as DayInput);
    person.overrides.set(date, day);
    return { specialist_id: id, date, ...day, adjustments: this.#adjust(id, person, body, (other) => other === date) };
  }

  /** Niedostępności, które wypadły poza nowe godziny. Bez potwierdzenia odmowa cofa całą zmianę. */
  #adjust(id: string, person: Person, body: Json, affected: (date: string) => boolean): Json[] {
    const today = localClock(Date.now(), this.#timeZone).date;
    const adjustments: Json[] = [];
    const kept = this.timeOff.flatMap((item) => {
      const { date } = localClock(item.starts_at, this.#timeZone);
      if (item.specialist_id !== id || item.kind !== "break" || date < today || !affected(date)) return [item];
      const day = this.#day(person, date);
      const start = day.start_time ? Math.max(Date.parse(item.starts_at), toInstant(date, day.start_time, this.#timeZone)) : 0;
      const end = day.end_time ? Math.min(Date.parse(item.ends_at), toInstant(date, day.end_time, this.#timeZone)) : 0;
      if (start < end && start === Date.parse(item.starts_at) && end === Date.parse(item.ends_at)) return [item];
      const next = start < end ? { starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString() } : null;
      adjustments.push({
        action: next ? "trim" : "remove", time_off_id: item.id, date, starts_at: item.starts_at, ends_at: item.ends_at,
        new_starts_at: next?.starts_at ?? null, new_ends_at: next?.ends_at ?? null,
      });
      return next ? [{ ...item, ...next }] : [];
    });
    if (adjustments.length && body.confirm_unavailability_adjustment !== true) throw new SimError("schedule_adjustment_required", { adjustments });
    this.timeOff = kept;
    return adjustments;
  }

  #range(body: Json): { starts_at: string; ends_at: string } {
    const start = Date.parse(String(body.starts_at));
    const end = Date.parse(String(body.ends_at));
    if (end <= start || end - start > TIME_OFF_MAX_DAYS * DAY_MS) throw new SimError("invalid_request", { field: "ends_at", max_days: TIME_OFF_MAX_DAYS });
    return { starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString() };
  }

  /** Czy osoba pracuje przez cały podany czas. Nieobecności sprawdza `isAbsent`. */
  isWorking(id: string, start: number, end: number): boolean {
    const person = this.people.get(id);
    const { date } = localClock(start, this.#timeZone);
    const day = person && this.#day(person, date);
    return Boolean(day?.start_time && day.end_time && toInstant(date, day.start_time, this.#timeZone) <= start && end <= toInstant(date, day.end_time, this.#timeZone));
  }

  isAbsent(id: string, start: number, end: number): boolean {
    return this.timeOff.some((item) => item.specialist_id === id && Date.parse(item.starts_at) < end && Date.parse(item.ends_at) > start);
  }

  addTimeOff(id: string, body: Json): TimeOff {
    this.#person(id);
    const item = { id: randomUUID(), specialist_id: id, kind: String(body.kind), ...this.#range(body) };
    this.#requireWorkingHours(item);
    this.timeOff.push(item);
    return { ...item };
  }

  moveTimeOff(id: string, timeOffId: string, body: Json): TimeOff {
    this.#person(id);
    const range = this.#range(body);
    const item = this.timeOff.find((candidate) => candidate.id === timeOffId && candidate.specialist_id === id);
    if (!item) throw new SimError("not_found");
    if (item.kind !== "break") throw new SimError("schedule_rejected", { reason: "not_a_break" });
    this.#requireWorkingHours({ ...item, ...range });
    return { ...Object.assign(item, range) };
  }

  #requireWorkingHours(item: TimeOff): void {
    if (item.kind === "break" && !this.isWorking(item.specialist_id, Date.parse(item.starts_at), Date.parse(item.ends_at))) {
      throw new SimError("schedule_rejected", { reason: "outside_working_hours" });
    }
  }
}
