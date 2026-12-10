import { runApp } from 'tui'
import { createTui, resolveInitialCurrency } from './tui-app.ts'

/** Runs the live quotes terminal until the user quits; resolves with the exit code. */
export async function runTui(argv: string[]): Promise<number> {
  let quit = () => {}
  let redraw = () => {}
  const tui = createTui({
    initialCurrency: resolveInitialCurrency(argv),
    redraw: () => redraw(),
    quit: () => quit(),
  })

  const app = runApp({
    view: tui.view,
    keys: (key) => tui.keys(key),
    surfaces: false,
    // Clicks and the wheel only; Shift+drag still selects text in most terminals.
    mouse: { motion: false },
  })
  quit = () => app.stop()
  redraw = () => app.redraw()

  tui.start()
  try {
    return await app.done()
  } finally {
    tui.dispose()
  }
}
