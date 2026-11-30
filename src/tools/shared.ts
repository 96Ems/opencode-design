import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import type { Plugin as PluginNamespace } from "@opencode/plugin"

type PluginDefinition = Parameters<typeof PluginNamespace.define>[0]
export type PluginContext = Parameters<PluginDefinition["setup"]>[0]

export interface ExecuteContext {
  sessionID: string
  signal: AbortSignal
  progress: (update: Record<string, unknown>) => Promise<void>
}

export function text(value: string) {
  return { content: [{ type: "text" as const, text: value }] }
}

export function fileContent(path: string, mime: string, name: string, caption?: string) {
  const content: Array<{ type: "text"; text: string } | { type: "file"; uri: string; mime: string; name: string }> = []
  if (caption) content.push({ type: "text", text: caption })
  content.push({ type: "file", uri: pathToFileURL(path).href, mime, name })
  return { content }
}

export function jsonBlock(value: unknown): string {
  const bt = String.fromCharCode(96)
  return [bt + bt + bt + "json", JSON.stringify(value, null, 2), bt + bt + bt].join(String.fromCharCode(10))
}

export function workspaceRoot(): string {
  return process.cwd()
}

export function readFileSafe(path: string): string | undefined {
  try {
    return readFileSync(resolve(path), "utf8")
  } catch {
    return undefined
  }
}
