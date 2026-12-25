// What the pane says of a register's files, read without mounting the plugin (shown-pane.ts).
import { expect, test } from 'claude-code/testing'
import { showPane, webFiles } from './shown-pane'

test('the all view lists every owner, a waiting task saying why', async () => {
  const pane = await showPane(webFiles(), { columns: 200 })

  expect((await pane.lines()).join('\n')).not.toMatch(/Rotate the local URI/)
  await pane.press('all')
  const drawn = (await pane.lines()).join('\n')
  expect(drawn).toMatch(/Rotate the local URI/)
  expect(drawn).toMatch(/p1 · waiting since 14:00 UTC: needs owner paste/)
})
