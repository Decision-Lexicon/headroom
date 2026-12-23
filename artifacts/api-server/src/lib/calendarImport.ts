import crypto from "node:crypto";

export function normalizeCalendarTitle(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const title = value.trim();
  return title || null;
}

export function calendarDateParts(date: Date, timeZone = "UTC") {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
  };
}

export function calendarDateKey(date: Date, timeZone = "UTC") {
  const parts = calendarDateParts(date, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function calendarStartHour(date: Date, timeZone = "UTC") {
  const parts = calendarDateParts(date, timeZone);
  return parts.hour + parts.minute / 60;
}

export function calendarCivilDateToInstant(
  value: string,
  timeZone = "UTC",
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new RangeError(`Invalid calendar date: ${value}`);
  }
  return localWallClockToUtc(`${value}T00:00:00`, timeZone);
}

export function calendarDateTimeToInstant(
  value: string,
  timeZone = "UTC",
) {
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(value)) return new Date(value);
  return localWallClockToUtc(value, timeZone);
}

export function providerCalendarInstant(
  value: unknown,
  timeZone = "UTC",
  civilDate = false,
) {
  if (typeof value !== "string" || !value) return new Date(Number.NaN);
  try {
    return civilDate
      ? calendarCivilDateToInstant(value, timeZone)
      : calendarDateTimeToInstant(value, timeZone);
  } catch {
    return new Date(Number.NaN);
  }
}

export function validateCalendarTimeZone(value: unknown) {
  const timeZone = typeof value === "string" ? value.trim() : "";
  if (!timeZone) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format();
    return timeZone;
  } catch {
    throw new RangeError(`Invalid IANA time zone: ${timeZone}`);
  }
}

function addCalendarDays(dateKey: string, amount: number) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function localWallClockToUtc(value: string, timeZone: string) {
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/,
  );
  if (!match) throw new RangeError(`Invalid calendar timestamp: ${value}`);
  const [, year, month, day, hour, minute, second = "0"] = match;
  const targetLocalAsUtc = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  );
  let candidate = new Date(targetLocalAsUtc);
  // Iteratively account for the zone's offset (including DST) until the
  // instant formats back to the requested local midnight.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = calendarDateParts(candidate, timeZone);
    const formattedLocalAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const corrected = new Date(
      candidate.getTime() + targetLocalAsUtc - formattedLocalAsUtc,
    );
    if (corrected.getTime() === candidate.getTime()) return candidate;
    candidate = corrected;
  }
  return candidate;
}

export interface ImportedCalendarEvent {
  externalId: string;
  title: string | null;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
  attendeeCount: number;
  isRecurring: boolean;
  location: string | null;
}

type IcsField = { value: string; params: Record<string, string> };

function isIcsAllDayField(field: IcsField | undefined) {
  if (!field) return false;
  const raw = field.value.trim();
  return field.params.VALUE?.toUpperCase() === "DATE" || /^\d{8}$/.test(raw);
}

function icsCivilDate(field: IcsField) {
  const raw = field.value.trim();
  return /^\d{8}$/.test(raw)
    ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
    : raw;
}

function parseIcsDurationMs(value: string | undefined) {
  if (!value) return null;
  const match = value.trim().match(
    /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i,
  );
  if (!match) return null;
  const weeks = Number(match[1] ?? 0);
  const days = Number(match[2] ?? 0);
  const hours = Number(match[3] ?? 0);
  const minutes = Number(match[4] ?? 0);
  const seconds = Number(match[5] ?? 0);
  const totalMs =
    (((weeks * 7 + days) * 24 + hours) * 60 + minutes) * 60_000 + seconds * 1000;
  return totalMs > 0 ? totalMs : null;
}

function parseIcsDateField(
  field: IcsField | undefined,
  defaultTimeZone: string,
) {
  if (!field) return new Date(Number.NaN);
  const raw = field.value.trim();
  if (isIcsAllDayField(field)) {
    return calendarCivilDateToInstant(
      icsCivilDate(field),
      field.params.TZID || defaultTimeZone,
    );
  }
  if (/^\d{8}T\d{6}Z$/i.test(raw)) {
    return new Date(
      `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}T${raw.slice(9, 11)}:${raw.slice(11, 13)}:${raw.slice(13, 15)}Z`,
    );
  }
  if (/^\d{8}T\d{6}$/.test(raw)) {
    return calendarDateTimeToInstant(
      `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}T${raw.slice(9, 11)}:${raw.slice(11, 13)}:${raw.slice(13, 15)}`,
      field.params.TZID || defaultTimeZone,
    );
  }
  return calendarDateTimeToInstant(raw, field.params.TZID || defaultTimeZone);
}

function parseIcsProperty(line: string) {
  const separator = line.indexOf(":");
  if (separator <= 0) return null;
  const [key, ...rawParams] = line.slice(0, separator).split(";");
  const params = Object.fromEntries(
    rawParams.map((parameter) => {
      const equals = parameter.indexOf("=");
      return equals > 0
        ? [parameter.slice(0, equals).toUpperCase(), parameter.slice(equals + 1).replace(/^"|"$/g, "")]
        : [parameter.toUpperCase(), "TRUE"];
    }),
  );
  return {
    key: key!,
    value: line
      .slice(separator + 1)
      .replace(/\\n/g, "\n")
      .replace(/\\,/g, ","),
    params,
  };
}

export function parseIcsEvents(
  input: string,
  defaultTimeZone = "UTC",
): ImportedCalendarEvent[] {
  const events: ImportedCalendarEvent[] = [];
  let current: Record<string, IcsField> | null = null;
  let attendeeIndex = 0;
  for (const line of input.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)) {
    if (line === "BEGIN:VEVENT") {
      current = {};
      attendeeIndex = 0;
    } else if (line === "END:VEVENT" && current) {
      const startsAt = parseIcsDateField(current.DTSTART, defaultTimeZone);
      let endsAt = parseIcsDateField(current.DTEND, defaultTimeZone);
      if (Number.isNaN(endsAt.getTime()) && !Number.isNaN(startsAt.getTime())) {
        const durationMs = parseIcsDurationMs(current.DURATION?.value);
        if (durationMs) {
          endsAt = new Date(startsAt.getTime() + durationMs);
        } else if (isIcsAllDayField(current.DTSTART) && current.DTSTART) {
          endsAt = calendarCivilDateToInstant(
            addCalendarDays(icsCivilDate(current.DTSTART), 1),
            current.DTSTART.params.TZID || defaultTimeZone,
          );
        }
      }
      if (
        !Number.isNaN(startsAt.getTime()) &&
        !Number.isNaN(endsAt.getTime()) &&
        endsAt > startsAt
      ) {
        events.push({
          externalId: current.UID?.value || crypto.randomUUID(),
          title: normalizeCalendarTitle(current.SUMMARY?.value),
          description: current.DESCRIPTION?.value || null,
          startsAt,
          endsAt,
          attendeeCount: Object.keys(current).filter((key) =>
            key.startsWith("ATTENDEE"),
          ).length,
          isRecurring: Boolean(current.RRULE),
          location: current.LOCATION?.value || null,
        });
      }
      current = null;
    } else if (current) {
      const property = parseIcsProperty(line);
      if (property) {
        const key =
          property.key.toUpperCase() === "ATTENDEE"
            ? `ATTENDEE_${attendeeIndex++}`
            : property.key.toUpperCase();
        current[key] = { value: property.value, params: property.params };
      }
    }
  }
  return events;
}

export function displayCalendarTitle(value: unknown) {
  return normalizeCalendarTitle(value) ?? "Untitled";
}

export function googleCalendarWindow(
  referenceDate = new Date(),
  timeZone = "UTC",
) {
  const localToday = calendarDateKey(referenceDate, timeZone);
  const dayOfWeek = new Date(`${localToday}T00:00:00Z`).getUTCDay();
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  const startDate = addCalendarDays(localToday, -daysSinceMonday);
  const endDate = addCalendarDays(startDate, 13);
  const timeMaxDate = addCalendarDays(startDate, 14);
  return {
    timeMin: calendarCivilDateToInstant(startDate, timeZone),
    timeMax: calendarCivilDateToInstant(timeMaxDate, timeZone),
    analysisRange: {
      startDate,
      endDate,
    },
  };
}