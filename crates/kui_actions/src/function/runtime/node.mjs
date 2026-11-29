// KUI's runtime client for Node.js functions, run as `node --input-type=module --eval <this file> <handler>`
// from the function's folder. AWS's aws-lambda-ric can't stand in: it refuses an AWS_LAMBDA_RUNTIME_API with
// a path, which the Lambda Test Tool's `host:port/<function>` has, and its native client doesn't build on macOS.
import { existsSync } from "node:fs";
import { request } from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";

const address = process.env.AWS_LAMBDA_RUNTIME_API ?? "";
const slash = address.indexOf("/");
const authority = slash < 0 ? address : address.slice(0, slash);
const prefix = slash < 0 ? "" : address.slice(slash);
const colon = authority.lastIndexOf(":");
const host = authority.slice(0, colon);
const port = Number(authority.slice(colon + 1));

function call(method, route, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host, port, method, path: `${prefix}/2018-06-01/runtime${route}`, headers }, (res) => {
      const chunks = [];
      res
        .on("data", (chunk) => chunks.push(chunk))
        .on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
        .on("error", reject);
    });
    req.on("error", reject);
    req.end(body);
  });
}

function errorBody(thrown) {
  const error = thrown instanceof Error ? thrown : new Error(String(thrown));
  const stackTrace = (error.stack ?? "").split("\n").slice(1).map((line) => line.trim());
  return JSON.stringify({ errorType: error.name, errorMessage: error.message, stackTrace });
}

async function load(spec) {
  const dot = spec.lastIndexOf(".");
  if (dot <= 0) throw new Error(`The handler "${spec}" isn't module.function, like index.handler`);
  const base = path.resolve(spec.slice(0, dot));
  const name = spec.slice(dot + 1);
  const file = [".mjs", ".js", ".cjs"].map((ext) => base + ext).find((f) => existsSync(f));
  if (!file) throw new Error(`There is no ${spec.slice(0, dot)}.mjs, .js or .cjs in ${process.cwd()}`);
  const module = await import(pathToFileURL(file).href);
  const handler = module[name] ?? module.default?.[name];
  if (typeof handler !== "function") throw new Error(`${path.basename(file)} exports no function named ${name}`);
  return handler;
}

let handler;
try {
  handler = await load(process.argv[1] ?? "");
} catch (error) {
  console.error(error);
  const type = { "Lambda-Runtime-Function-Error-Type": "Runtime.ImportModuleError" };
  await call("POST", "/init/error", errorBody(error), type).catch(() => { });
  process.exit(1);
}

for (; ;) {
  const next = await call("GET", "/invocation/next");
  if (next.status !== 200) throw new Error(`Asked for the next event, the runtime API answered ${next.status}`);
  const id = String(next.headers["lambda-runtime-aws-request-id"]);
  const deadline = Number(next.headers["lambda-runtime-deadline-ms"]);
  const context = {
    awsRequestId: id,
    functionName: process.env.AWS_LAMBDA_FUNCTION_NAME ?? "",
    invokedFunctionArn: next.headers["lambda-runtime-invoked-function-arn"] ?? "",
    getRemainingTimeInMillis: () => Math.max(0, deadline - Date.now()),
  };
  const route = `/invocation/${encodeURIComponent(id)}`;
  try {
    const result = await handler(JSON.parse(next.body.toString("utf8")), context);
    await call("POST", `${route}/response`, JSON.stringify(result ?? null), { "Content-Type": "application/json" });
  } catch (error) {
    console.error(error);
    await call("POST", `${route}/error`, errorBody(error), { "Lambda-Runtime-Function-Error-Type": "Unhandled" });
  }
}
