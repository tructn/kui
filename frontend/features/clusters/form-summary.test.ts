import { describe, expect, test } from "bun:test";

import { openByDefault, propertiesSummary, tlsSummary } from "./form-summary";
import { emptyCluster } from "./types";

describe("form summaries", () => {
  test("a default cluster opens no section", () => {
    expect(openByDefault(emptyCluster())).toEqual([]);
  });

  test("saved TLS or property values open their section", () => {
    const tls = { ...emptyCluster(), sslCaLocation: "/ca.pem" };
    const props = { ...emptyCluster(), properties: { "client.id": "kui" } };
    expect(openByDefault(tls)).toEqual(["tls"]);
    expect(openByDefault(props)).toEqual(["properties"]);
  });

  test("a disabled hostname check opens TLS and is named in the summary", () => {
    const cluster = { ...emptyCluster(), sslVerifyHostname: false };
    expect(openByDefault(cluster)).toEqual(["tls"]);
    expect(tlsSummary(cluster)).toBe("System CAs · hostname check off");
  });

  test("blank paths count as unset", () => {
    expect(tlsSummary({ ...emptyCluster(), sslCaLocation: "  ", sslKeyLocation: " " })).toBe("System CAs");
  });

  test("counts advanced properties", () => {
    expect(propertiesSummary("")).toBe("None");
    expect(propertiesSummary("a=1\nb=2")).toBe("2 set");
  });
});
