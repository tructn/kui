import { describe, expect, test } from "bun:test";

import { toCsv } from "./csv";

describe("toCsv", () => {
  test("writes a header and one line per row, numbers as they are and gaps empty", () => {
    expect(toCsv(["status", "Messages"], [["paid", 30], ["new", null]])).toBe("status,Messages\npaid,30\nnew,\n");
  });

  test("quotes cells with commas, quotes and line breaks", () => {
    expect(toCsv(["a"], [["x,y"], ['say "hi"'], ["two\nlines"]])).toBe('a\n"x,y"\n"say ""hi"""\n"two\nlines"\n');
  });

  test("keeps a spreadsheet from running text as a formula", () => {
    const csv = toCsv(["a"], [["=HYPERLINK(\"http://x\")"], ["+1"], ["-1+1"], ["@SUM(A1)"], ["fine=1"]]);
    expect(csv.split("\n").slice(1, -1)).toEqual(['"\'=HYPERLINK(""http://x"")"', "'+1", "'-1+1", "'@SUM(A1)", "fine=1"]);
  });

  test("a negative number is a number, not a formula", () => {
    expect(toCsv(["n"], [[-5]])).toBe("n\n-5\n");
  });

  test("numbers that aren't finite are left empty", () => {
    expect(toCsv(["n"], [[Number.NaN], [Number.POSITIVE_INFINITY]])).toBe("n\n\n\n");
  });
});
