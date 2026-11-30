// The .NET Lambda Test Tool: it serves the Lambda Invoke API and queues each event until the function, which the
// user runs themselves (e.g. under the Visual Studio debugger), asks for it.
import type { LambdaTarget } from "./types";

export const TEST_TOOL = {
  endpoint: "http://localhost:5050",
  /** A new Action's timeout: a function under a debugger may sit at a breakpoint for minutes. */
  timeoutSecs: 900,
  readyText: "The Lambda Test Tool is running",
} as const;

export type HostOs = "windows" | "unix";

export function hostOs(userAgent: string): HostOs {
  return userAgent.includes("Windows") ? "windows" : "unix";
}

/** The IDE that reads the profile: Visual Studio on Windows, Rider elsewhere. */
export function launchProfileIde(os: HostOs): string {
  return os === "windows" ? "Visual Studio" : "Rider";
}

/**
 * A launch profile that runs the function against the Test Tool. A class-library handler
 * (`Assembly::Type::Method`) runs under the Test Tool's runtime shim; an executable project just needs the variable.
 * Rider on macOS and Linux expands `%HOME%` but has no `%USERPROFILE%`, and needs `/` separators.
 */
export function launchProfile(target: LambdaTarget, handlerText: string, os: HostOs): string {
  const name = target.functionName || "{FUNCTION_NAME}";
  const environmentVariables = { AWS_LAMBDA_RUNTIME_API: `${hostOf(target.endpoint)}/${name}` };
  const handler = handlerText.trim();
  const assembly = handler.includes("::") ? handler.split("::")[0] : null;
  const framework = "{TARGET_FRAMEWORK}";
  const profile =
    assembly
      ? {
          commandName: "Executable",
          executablePath: "dotnet",
          workingDirectory: os === "windows" ? `.\\bin\\$(Configuration)\\${framework}` : `bin/$(Configuration)/${framework}`,
          commandLineArgs: [
            "exec",
            `--depsfile ./${assembly}.deps.json`,
            `--runtimeconfig ./${assembly}.runtimeconfig.json`,
            shimPath(framework, os),
            handler,
          ].join(" "),
          environmentVariables,
        }
      : { commandName: "Project", environmentVariables };
  return JSON.stringify({ profiles: { [`KUI ${name}`]: profile } }, null, 2);
}

function shimPath(framework: string, os: HostOs): string {
  const home = os === "windows" ? "%USERPROFILE%" : "%HOME%";
  const store = `${home}/.dotnet/tools/.store/amazon.lambda.testtool/{TEST_TOOL_VERSION}/amazon.lambda.testtool`;
  return `${store}/{TEST_TOOL_VERSION}/content/Amazon.Lambda.RuntimeSupport/${framework}/Amazon.Lambda.RuntimeSupport.TestTool.dll`;
}

/** `AWS_LAMBDA_RUNTIME_API` takes `host:port` without a scheme; the Test Tool fails to connect with one. */
function hostOf(endpoint: string): string {
  try {
    return new URL(endpoint.trim()).host;
  } catch {
    return "localhost:5050";
  }
}
