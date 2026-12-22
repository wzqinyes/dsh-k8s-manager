/**
 * dsh-k8s-manager Host entry.
 *
 * Registers kubectl-backed tools with the Agent tool registry and, when the
 * Web connection is available, the read-only routes used by the sidebar page.
 * The Host half has no build step and imports no DSH runtime package.
 */
import { Config } from './src/config.js'
import { registerRoutes } from './src/routes.js'
import { createTools } from './src/tools.js'

export { Config }
export const name = 'dsh-k8s-manager'
export const inject = ['tools']

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {object} config - validated live Config (Volatile fields)
 */
export function apply(ctx, config) {
  ctx.effect(() => {
    const disposers = createTools(config).map(tool => ctx.tools.register(tool))
    return () => {
      for (const dispose of disposers.reverse()) {
        try { dispose() } catch { /* plugin context teardown may already own it */ }
      }
    }
  }, 'k8s-manager: tools')

  // Keep the configuration page ours: DSH should not try to synthesize a
  // second generic settings page for the same entry. This service is optional.
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })

  // Read-only page routes exist only when a browser connection is composed.
  ctx.inject(['connection'], (child) => {
    child.effect(() => {
      const disposers = registerRoutes(child.connection, config)
      return async () => {
        for (const dispose of disposers.reverse()) {
          try { await dispose() } catch { /* another teardown may have removed it */ }
        }
      }
    }, 'k8s-manager: page routes')
  })
}
