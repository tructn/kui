// What the "Local function" panel says about each language. Rust decides what runs; this is only copy.
import type { Language } from "./types";

interface LanguageInfo {
  title: string;
  /** Where Set up's file is read. */
  ide: string;
  handlerPlaceholder: string;
}

export const LANGUAGES: Record<Language, LanguageInfo> = {
  dotnet: {
    title: ".NET",
    ide: "Visual Studio and Rider",
    handlerPlaceholder: "OrderLambda::OrderLambda.OrderProcessor::FunctionHandler",
  },
  node: { title: "Node.js", ide: "VS Code", handlerPlaceholder: "index.handler" },
  python: { title: "Python", ide: "VS Code", handlerPlaceholder: "lambda_function.lambda_handler" },
  go: { title: "Go", ide: "VS Code", handlerPlaceholder: "" },
  rust: { title: "Rust", ide: "VS Code (CodeLLDB)", handlerPlaceholder: "" },
};

/** The folder's last part, for a compact label; the full path goes in the tooltip. */
export function folderName(dir: string): string {
  const parts = dir.split(/[\\/]/).filter(Boolean);
  return parts.at(-1) ?? dir;
}
