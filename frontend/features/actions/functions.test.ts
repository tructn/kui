import { describe, expect, test } from "bun:test";

import { folderName } from "./functions";

describe("folderName", () => {
  test("takes the last part of Unix and Windows paths", () => {
    expect(folderName("/work/orders/src/OrderLambda")).toBe("OrderLambda");
    expect(folderName("C:\\work\\orders\\")).toBe("orders");
  });
});
