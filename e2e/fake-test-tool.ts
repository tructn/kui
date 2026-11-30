import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/** The Lambda Invoke API path that the Test Tool serves. */
const INVOKE_PATH = /^\/2015-03-31\/functions\/([^/]+)\/invocations$/;
const HEALTH_PATH = "/lambda-runtime-api/healthcheck";

export interface FakeTestTool {
  endpoint: string;
  /** Event bodies the function received, in arrival order. */
  events: unknown[];
  close: () => Promise<void>;
}

/**
 * A stand-in for the .NET Lambda Test Tool with the user's function already running under `functionName`: it
 * answers KUI's health check, and answers each invocation the way the Test Tool relays the function's result.
 * Records whose key starts with `fail` get an unhandled function error back, as a handler that throws would.
 */
export async function startFakeTestTool(functionName: string, port: number): Promise<FakeTestTool> {
  const events: unknown[] = [];
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      if (req.method === "GET" && req.url === HEALTH_PATH) {
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end("health");
        return;
      }
      const name = INVOKE_PATH.exec(req.url ?? "")?.[1];
      if (req.method !== "POST" || name !== functionName) {
        res.writeHead(404);
        res.end();
        return;
      }
      const event: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      events.push(event);
      const keys = recordKeys(event);
      if (keys.some((k) => k.startsWith("fail"))) {
        res.writeHead(200, { "Content-Type": "application/json", "X-Amz-Function-Error": "Unhandled" });
        res.end(JSON.stringify({ errorType: "OrderRejected", errorMessage: `Rejected ${keys.join(",")}` }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ handled: keys }));
    });
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return {
    endpoint: `http://127.0.0.1:${port}`,
    events,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

/** A port nothing listens on yet, for an endpoint the fake starts serving later. */
export async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

/** The decoded record keys of an MSK event: `{ records: { "<topic>-<partition>": [{ key }] } }`. */
export function recordKeys(event: unknown): string[] {
  if (!isObject(event) || !isObject(event.records)) return [];
  return Object.values(event.records)
    .flatMap((entries) => (Array.isArray(entries) ? entries : []))
    .flatMap((entry) => (isObject(entry) && typeof entry.key === "string" ? [entry.key] : []))
    .map((key) => Buffer.from(key, "base64").toString("utf8"));
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
