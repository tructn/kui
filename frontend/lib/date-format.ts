/**
 * Date-time patterns use the Unicode LDML tokens (the same as date-fns and Java):
 * `yyyy` `yy` year, `MM` month, `dd` day, `HH` 24-hour, `hh` 12-hour, `mm` minutes,
 * `ss` seconds, `SSS` milliseconds, `a` AM/PM, and `z` the zone's short name (`UTC`, `GMT`, `BST`).
 * Text between single quotes is literal; other characters are copied as they are.
 */
export const DEFAULT_DATE_FORMAT = "dd/MM/yyyy HH:mm:ss z";

/** Zones the user can show times in. `Europe/London` follows GMT in winter and BST in summer. */
export const TIME_ZONES = {
  UTC: "UTC",
  "Europe/London": "UK (GMT / BST)",
} as const;

export type TimeZone = keyof typeof TIME_ZONES;

export const DEFAULT_TIME_ZONE: TimeZone = "UTC";

export const isTimeZone = (value: unknown): value is TimeZone =>
  typeof value === "string" && Object.hasOwn(TIME_ZONES, value);

export interface DateFormat {
  pattern: string;
  timeZone: TimeZone;
}

export const DEFAULT_FORMAT: DateFormat = { pattern: DEFAULT_DATE_FORMAT, timeZone: DEFAULT_TIME_ZONE };

export const DATE_FORMAT_PRESETS = [
  DEFAULT_DATE_FORMAT,
  "yyyy-MM-dd HH:mm:ss z",
  "MM/dd/yyyy hh:mm:ss a z",
  "dd.MM.yyyy HH:mm:ss z",
] as const;

const MAX_PATTERN_LENGTH = 64;

type Token = { kind: "field"; field: string } | { kind: "literal"; text: string };

const TOKEN = /'([^']*)'|yyyy|yy|MM|dd|HH|hh|mm|ss|SSS|a|z|[\s\S]/g;
const FIELDS = new Set(["yyyy", "yy", "MM", "dd", "HH", "hh", "mm", "ss", "SSS", "a", "z"]);

function tokenize(pattern: string): Token[] {
  return Array.from(pattern.matchAll(TOKEN), ([text, quoted]): Token => {
    if (quoted !== undefined) return { kind: "literal", text: quoted === "" ? "'" : quoted };
    return FIELDS.has(text) ? { kind: "field", field: text } : { kind: "literal", text };
  });
}

/** A pattern is usable when it is short and shows at least one date or time field. */
export function isValidDateFormat(pattern: string): boolean {
  if (pattern.length === 0 || pattern.length > MAX_PATTERN_LENGTH) return false;
  return tokenize(pattern).some((token) => token.kind === "field" && token.field !== "z");
}

const pad = (value: number, width: number) => String(value).padStart(width, "0");

interface ZoneParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** Offset from UTC in ms. */
  offset: number;
}

const zoneFormatters = new Map<TimeZone, Intl.DateTimeFormat>();

function zoneFormatter(timeZone: TimeZone): Intl.DateTimeFormat {
  let formatter = zoneFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    zoneFormatters.set(timeZone, formatter);
  }
  return formatter;
}

function zoneParts(epochMs: number, timeZone: TimeZone): ZoneParts {
  const read: Record<string, string> = {};
  for (const { type, value } of zoneFormatter(timeZone).formatToParts(epochMs)) read[type] = value;
  const [year, month, day, hour, minute, second] = [
    Number(read.year),
    Number(read.month),
    Number(read.day),
    Number(read.hour) % 24,
    Number(read.minute),
    Number(read.second),
  ];
  const offset = Date.UTC(year, month - 1, day, hour, minute, second) - Math.floor(epochMs / 1000) * 1000;
  return { year, month, day, hour, minute, second, offset };
}

const offsetMs = (epochMs: number, timeZone: TimeZone) => zoneParts(epochMs, timeZone).offset;

/** Named from the offset, not `Intl`, whose short names for UK time vary with the runtime's locale data. */
function zoneName(timeZone: TimeZone, offset: number): string {
  if (timeZone === "UTC") return "UTC";
  return offset === 0 ? "GMT" : "BST";
}

/**
 * The instant shifted so its UTC fields read as the wall clock in `timeZone`, for editing
 * a time in that zone with UTC-based controls. `fromWallClock` undoes it.
 */
export function toWallClock(epochMs: number, timeZone: TimeZone): number {
  return epochMs + offsetMs(epochMs, timeZone);
}

/** A wall-clock time that falls in a daylight-saving gap or repeat resolves to one of its instants. */
export function fromWallClock(wallMs: number, timeZone: TimeZone): number {
  const guess = wallMs - offsetMs(wallMs, timeZone);
  return wallMs - offsetMs(guess, timeZone);
}

function fieldValue(field: string, parts: ZoneParts, epochMs: number, timeZone: TimeZone): string {
  switch (field) {
    case "yyyy":
      return pad(parts.year, 4);
    case "yy":
      return pad(parts.year % 100, 2);
    case "MM":
      return pad(parts.month, 2);
    case "dd":
      return pad(parts.day, 2);
    case "HH":
      return pad(parts.hour, 2);
    case "hh":
      return pad(parts.hour % 12 || 12, 2);
    case "mm":
      return pad(parts.minute, 2);
    case "ss":
      return pad(parts.second, 2);
    case "SSS":
      return pad(((epochMs % 1000) + 1000) % 1000, 3);
    case "a":
      return parts.hour < 12 ? "AM" : "PM";
    default:
      return zoneName(timeZone, parts.offset);
  }
}

/**
 * Formats `epochMs` in the format's zone. With `millis`, a `.SSS` follows the seconds unless the
 * pattern already shows milliseconds, for places where records are told apart by the ms.
 * An invalid pattern or zone falls back to the default.
 */
export function formatEpoch(epochMs: number, format: DateFormat, millis = false): string {
  const timeZone = isTimeZone(format.timeZone) ? format.timeZone : DEFAULT_TIME_ZONE;
  const parts = zoneParts(epochMs, timeZone);
  const tokens = tokenize(isValidDateFormat(format.pattern) ? format.pattern : DEFAULT_DATE_FORMAT);
  const showsMillis = tokens.some((token) => token.kind === "field" && token.field === "SSS");
  return tokens
    .flatMap((token): Token[] =>
      millis && !showsMillis && token.kind === "field" && token.field === "ss"
        ? [token, { kind: "literal", text: "." }, { kind: "field", field: "SSS" }]
        : [token],
    )
    .map((token) => (token.kind === "literal" ? token.text : fieldValue(token.field, parts, epochMs, timeZone)))
    .join("");
}
