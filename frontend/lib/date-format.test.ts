import { describe, expect, test } from "bun:test";

import {
  DATE_FORMAT_PRESETS,
  DEFAULT_DATE_FORMAT,
  formatEpoch as format,
  fromWallClock,
  isValidDateFormat,
  toWallClock,
  type TimeZone,
} from "./date-format";

const utc = (pattern: string) => ({ pattern, timeZone: "UTC" as const });
const uk = (pattern: string) => ({
  pattern,
  timeZone: "Europe/London" as const,
});
const formatEpoch = (ms: number, pattern: string, millis = false) =>
  format(ms, utc(pattern), millis);

const at = Date.UTC(2026, 9, 5, 15, 4, 2, 7);

describe("formatEpoch", () => {
  test("the default is dd/MM/yyyy HH:mm:ss UTC", () => {
    expect(formatEpoch(at, DEFAULT_DATE_FORMAT)).toBe(
      "05/10/2026 15:04:02 UTC"
    );
  });

  test("MM is the month and mm the minutes", () => {
    expect(formatEpoch(at, "MM mm")).toBe("10 04");
  });

  test("12-hour clock with AM/PM", () => {
    expect(formatEpoch(at, "hh:mm a")).toBe("03:04 PM");
    expect(formatEpoch(Date.UTC(2026, 0, 1, 0, 0), "hh:mm a")).toBe("12:00 AM");
  });

  test("two-digit year and literals", () => {
    expect(formatEpoch(at, "yy-MM-dd 'at' HH")).toBe("26-10-05 at 15");
    expect(formatEpoch(at, "''yy")).toBe("'26");
  });

  test("millis adds .SSS after the seconds once", () => {
    expect(formatEpoch(at, "HH:mm:ss z", true)).toBe("15:04:02.007 UTC");
    expect(formatEpoch(at, "HH:mm:ss.SSS", true)).toBe("15:04:02.007");
    expect(formatEpoch(at, "dd/MM/yyyy", true)).toBe("05/10/2026");
  });

  test("an invalid pattern falls back to the default", () => {
    expect(formatEpoch(at, "")).toBe("05/10/2026 15:04:02 UTC");
    expect(formatEpoch(at, "---")).toBe("05/10/2026 15:04:02 UTC");
  });
});

describe("isValidDateFormat", () => {
  test("needs a date or time field", () => {
    expect(isValidDateFormat("z")).toBe(false);
    expect(isValidDateFormat("'nothing'")).toBe(false);
    expect(isValidDateFormat("yyyy")).toBe(true);
  });

  test("is bounded", () => {
    expect(isValidDateFormat("yyyy".repeat(20))).toBe(false);
  });

  test("every preset is valid", () => {
    for (const preset of DATE_FORMAT_PRESETS)
      expect(isValidDateFormat(preset)).toBe(true);
  });
});

describe("UK time", () => {
  test("is GMT in winter", () => {
    const winter = Date.UTC(2026, 0, 15, 12, 30, 0);
    expect(format(winter, uk(DEFAULT_DATE_FORMAT))).toBe(
      "15/01/2026 12:30:00 GMT"
    );
  });

  test("is BST in summer, an hour ahead of UTC", () => {
    const summer = Date.UTC(2026, 6, 15, 12, 30, 0);
    expect(format(summer, uk(DEFAULT_DATE_FORMAT))).toBe(
      "15/07/2026 13:30:00 BST"
    );
  });

  test("moves the date across midnight", () => {
    expect(format(Date.UTC(2026, 5, 30, 23, 30, 0), uk("dd/MM HH:mm"))).toBe(
      "01/07 00:30"
    );
  });

  test("switches at the clock change", () => {
    const before = Date.UTC(2026, 2, 29, 0, 59, 59);
    const after = Date.UTC(2026, 2, 29, 1, 0, 0);
    expect(format(before, uk("HH:mm:ss z"))).toBe("00:59:59 GMT");
    expect(format(after, uk("HH:mm:ss z"))).toBe("02:00:00 BST");
  });

  test("keeps milliseconds", () => {
    expect(
      format(Date.UTC(2026, 6, 1, 0, 0, 0, 45), uk("HH:mm:ss z"), true)
    ).toBe("01:00:00.045 BST");
  });

  test("an unknown zone falls back to UTC", () => {
    const stale = { pattern: "HH z", timeZone: "Mars/Olympus" as TimeZone };
    expect(format(Date.UTC(2026, 6, 1, 12), stale)).toBe("12 UTC");
  });
});

describe("wall clock", () => {
  const zone = "Europe/London";

  test("round-trips an instant in summer and winter", () => {
    for (const at of [
      Date.UTC(2026, 6, 15, 12, 30, 5),
      Date.UTC(2026, 0, 15, 12, 30, 5),
    ]) {
      expect(fromWallClock(toWallClock(at, zone), zone)).toBe(at);
    }
  });

  test("reads as the UK clock", () => {
    expect(
      new Date(toWallClock(Date.UTC(2026, 6, 15, 12, 0, 0), zone)).getUTCHours()
    ).toBe(13);
  });

  test("UTC is unchanged", () => {
    expect(toWallClock(123_000, "UTC")).toBe(123_000);
  });
});

describe("zones across the seasons", () => {
  const pattern = "dd/MM/yyyy HH:mm z";
  const noon = (month: number) => Date.UTC(2026, month, 15, 12, 0, 0);

  test("UTC never shifts and is always named UTC", () => {
    for (let month = 0; month < 12; month++) {
      expect(format(noon(month), utc(pattern))).toMatch(/ 12:00 UTC$/);
    }
  });

  test("UK time is GMT from November to March and BST from April to October", () => {
    const names = Array.from({ length: 12 }, (_, month) =>
      format(noon(month), uk("HH z")).slice(3)
    );
    expect(names).toEqual([
      "GMT",
      "GMT",
      "GMT",
      "BST",
      "BST",
      "BST",
      "BST",
      "BST",
      "BST",
      "BST",
      "GMT",
      "GMT",
    ]);
  });

  test("UK clock reads 12:00 in winter and 13:00 in summer for the same UTC noon", () => {
    expect(format(noon(11), uk("HH:mm z"))).toBe("12:00 GMT");
    expect(format(noon(5), uk("HH:mm z"))).toBe("13:00 BST");
  });

  test("falls back to GMT at the October clock change", () => {
    const before = Date.UTC(2026, 9, 25, 0, 59, 59);
    const after = Date.UTC(2026, 9, 25, 1, 0, 0);
    expect(format(before, uk("HH:mm:ss z"))).toBe("01:59:59 BST");
    expect(format(after, uk("HH:mm:ss z"))).toBe("01:00:00 GMT");
  });

  test("the same local hour happens twice when the clocks go back", () => {
    expect(format(Date.UTC(2026, 9, 25, 0, 30), uk("HH:mm z"))).toBe(
      "01:30 BST"
    );
    expect(format(Date.UTC(2026, 9, 25, 1, 30), uk("HH:mm z"))).toBe(
      "01:30 GMT"
    );
  });

  test("the year changes at UK midnight, not UTC midnight, in winter and summer alike", () => {
    expect(
      format(Date.UTC(2026, 11, 31, 23, 59), uk("yyyy-MM-dd HH:mm z"))
    ).toBe("2026-12-31 23:59 GMT");
    expect(format(Date.UTC(2026, 5, 30, 23, 0), uk("yyyy-MM-dd HH:mm z"))).toBe(
      "2026-07-01 00:00 BST"
    );
  });
});

describe("wall clock across the seasons", () => {
  const zone = "Europe/London";
  const hourOf = (ms: number) => new Date(ms).getUTCHours();

  test("winter wall clock equals UTC, summer is an hour ahead", () => {
    expect(hourOf(toWallClock(Date.UTC(2026, 11, 1, 9), zone))).toBe(9);
    expect(hourOf(toWallClock(Date.UTC(2026, 7, 1, 9), zone))).toBe(10);
  });

  test("a time typed in the UK clock maps back to the right instant in each season", () => {
    expect(fromWallClock(Date.UTC(2026, 11, 1, 9), zone)).toBe(
      Date.UTC(2026, 11, 1, 9)
    );
    expect(fromWallClock(Date.UTC(2026, 7, 1, 9), zone)).toBe(
      Date.UTC(2026, 7, 1, 8)
    );
  });

  test("round-trips every month", () => {
    for (let month = 0; month < 12; month++) {
      const instant = Date.UTC(2026, month, 15, 12, 30, 5);
      expect(fromWallClock(toWallClock(instant, zone), zone)).toBe(instant);
    }
  });

  test("a time skipped by the spring change resolves to a real instant that reads as BST", () => {
    const skipped = fromWallClock(Date.UTC(2026, 2, 29, 1, 30), zone);
    expect(format(skipped, uk("HH:mm z"))).toMatch(/BST$/);
  });

  test("a time repeated by the autumn change resolves to one of its two instants", () => {
    const repeated = fromWallClock(Date.UTC(2026, 9, 25, 1, 30), zone);
    expect([
      Date.UTC(2026, 9, 25, 0, 30),
      Date.UTC(2026, 9, 25, 1, 30),
    ]).toContain(repeated);
  });
});
