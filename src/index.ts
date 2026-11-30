import { join } from "node:path"

import { Plugin, Skill } from "@opencode/plugin"

import { readCharter, readSkillWithCraft, SKILLS } from "./content.js"
import { memoryBlock } from "./memory.js"
import { registerCommands } from "./commands.js"
import { PLUGIN_ROOT } from "./paths.js"
import { BINDING_PREFIX, bindingBlock, registerTools } from "./tools.js"

interface DesignPluginOptions {
  /** Primary agent id to register. Default: "design". */
  agent?: string
  /** Set false to keep the agent untouched and only register tools/skills/commands. */
  registerAgent?: boolean
  /** Skill ids to expose. Default: every bundled skill. */
  skills?: string[] | false
  /** Inject the bound design system's tokens into every model call. Default: true. */
  contextInjection?: boolean
}

/**
 * Prompt bodies live in prompts/*.md so they can be edited without a rebuild;
 * vendored OpenDesign content lives in content/ and is refreshed by
 * scripts/sync-content.mjs.
 *
 * Prompt edits apply on the next plugin reload.
 */
export default Plugin.define({
  id: "design",
  async setup(ctx) {
    const options = (ctx.options ?? {}) as DesignPluginOptions
    const agentID = options.agent ?? "design"
    const registrations: Array<{ dispose(): Promise<void> }> = []

    // ── Agent ────────────────────────────────────────────────────────────
    if (options.registerAgent !== false) {
      registrations.push(
        await ctx.agent.transform((editor) => {
          editor.update(agentID, (agent) => {
            agent.description =
              "Senior product designer: turns a brief into a real artifact, then lints and renders it before delivery."
            agent.mode = "primary"
            agent.system = readCharter()
            agent.color = "#c2410c"
          })
        }),
      )
    }

    // ── Skills ───────────────────────────────────────────────────────────
    const wanted = options.skills === false ? [] : (options.skills ?? SKILLS.map((s) => s.id))
    if (wanted.length > 0) {
      const loaded = wanted
        .map((id) => ({ id, body: readSkillWithCraft(id) }))
        .filter((entry): entry is { id: string; body: string } => Boolean(entry.body))
      registrations.push(
        await ctx.skill.transform((editor) => {
          for (const entry of loaded) {
            const meta = SKILLS.find((s) => s.id === entry.id)
            if (!meta) continue
            const definition = {
              id: Skill.ID.make(meta.id),
              name: Skill.Name.make(meta.name),
              description: meta.description,
              path: Skill.Info.fields.path.make(join(PLUGIN_ROOT, meta.path)),
              content: entry.body,
              autoinvoke: false,
            }
            if (editor.get(meta.id)) editor.update(meta.id, (skill) => Object.assign(skill, definition))
            else editor.add(definition)
          }
        }),
      )
    }

    // ── Tools ────────────────────────────────────────────────────────────
    registrations.push(await registerTools(ctx))

    // ── Commands ─────────────────────────────────────────────────────────
    registrations.push(await registerCommands(ctx))

    // ── Bound design system, injected on every model call ────────────────
    if (options.contextInjection !== false) {
      registrations.push(
        await ctx.session.hook("context", async (event) => {
          const value = await ctx.storage.get(BINDING_PREFIX + event.sessionID)
          if (!value || typeof value !== "object") return
          const id = (value as { id?: unknown }).id
          if (typeof id !== "string") return
          const block = bindingBlock(id)
          if (block) event.system.push({ type: "text", text: block })
          const mem = memoryBlock()
          if (mem) event.system.push({ type: "text", text: mem })
        }),
      )
    }

    return () => {
      for (const registration of registrations) {
        void registration.dispose().catch(() => {})
      }
    }
  },
})
