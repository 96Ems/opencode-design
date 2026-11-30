import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

/** Repository root of the plugin (…/opencode-design). */
export const PLUGIN_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")

/** Vendored OpenDesign content: craft/, skills/, design-systems/. */
export const CONTENT_DIR = join(PLUGIN_ROOT, "content")
