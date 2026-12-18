import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { parse } from 'smol-toml'
import { plan, url } from '../config.js'
import { clients, preview, commit } from '../profiles.js'
import { run } from '../wizard.js'

const ids = ['claude', 'codex', 'cursor', 'vscode']
function profile(t) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'prediction-test-')))
  t.after(() => fs.rmSync(home, { recursive: true, force: true }))
  const all = clients(home, {})
  const output = []
  const ctx = {
    all,
    print: (line) => output.push(line),
    interactive: false,
    ask: () => assert.fail('unexpected prompt'),
    spawn: () => assert.fail('unexpected login'),
  }
  return { home, all, output, ctx }
}

for (const id of ids)
  test(id + ' clean install, repeat, status and removal', (t) => {
    const client = profile(t).all.find((c) => c.id === id)
    assert.equal(preview(client, 'status').state, 'absent')
    commit(preview(client, 'add'))
    const original = fs.readFileSync(client.file, 'utf8')
    const server =
      id === 'codex'
        ? parse(original).mcp_servers.prediction
        : JSON.parse(original).mcpServers.prediction
    assert.deepEqual({ ...server }, ['cursor', 'codex'].includes(id) ? { url } : { type: 'http', url })
    assert.equal(preview(client, 'status').state, 'configured')
    assert.equal(preview(client, 'add').next, undefined)
    commit(preview(client, 'remove'))
    assert.equal(preview(client, 'remove').next, undefined)
    assert.equal(preview(client, 'status').state, 'absent')
  })

test('keeps existing JSONC, large numbers, line endings, comments and unrelated keys verbatim', () => {
  const text =
    '{\r\n  "mcpServers": { // keep this\r\n "other": {"id":9007199254740993},\r\n }, "theme":"dark",\r\n}'
  const added = plan('vscode', text, 'add').next
  assert.equal(plan('vscode', added, 'remove').next, text)
  const last = '{"mcpServers":{"a":{} /* keep */, "prediction":{"url":"' + url + '"}}}'
  assert.match(plan('cursor', last, 'remove').next, /keep/)
  assert.throws(() => plan('claude', text, 'add'))
})

test('keeps Codex comments, credentials, adjacent tables and unrelated settings intact', () => {
  const before =
    '# hello\n[mcp_servers.other]\nurl = "https://example.org"\n[model_providers.custom]\nname = "custom"\n'
  const more = '[features]\nexample = true\n'
  const added = plan('codex', before, 'add').next
  assert.equal(plan('codex', added + more, 'remove').next, before + more)
  assert.throws(() => plan('codex', added + 'enabled = false\n', 'remove'))
  assert.throws(() => plan('codex', '[mcp_servers.prediction]\nurl="https://example.org"', 'add'))
  assert.throws(() => plan('codex', '[broken', 'add'))
})

test('rejects collisions, invalid JSON, duplicate keys and customized registrations', () => {
  for (const text of [
    '',
    '[]',
    '{',
    '{"mcpServers":null}',
    '{"mcpServers":{},"mcpServers":{}}',
    '{"mcpServers":{"prediction":{},"prediction":{}}}',
    '{"mcpServers":{"Prediction":{}}}',
    '{"mcpServers":{"prediction":{"command":"local"}}}',
    JSON.stringify({ mcpServers: { other: { url } } }),
    JSON.stringify({ mcpServers: { prediction: { url, headers: {} } } }),
  ]) {
    for (const action of ['add', 'remove']) assert.throws(() => plan('cursor', text, action))
  }
})

test('preserves permissions and refuses concurrent edits, including newly created files', (t) => {
  const {
    all: [c],
  } = profile(t)
  const empty = preview(c, 'add')
  fs.writeFileSync(c.file, '{}', { mode: 0o640 })
  assert.throws(() => commit(empty))
  const edit = preview(c, 'add')
  fs.writeFileSync(c.file, '{"x":1}')
  assert.throws(() => commit(edit))
  assert.equal(fs.readFileSync(c.file, 'utf8'), '{"x":1}')
  commit(preview(c, 'add'))
  if (process.platform !== 'win32') assert.equal(fs.statSync(c.file).mode & 0o777, 0o640)
  fs.chmodSync(c.file, 0o400)
  assert.throws(() => preview(c, 'remove'))
  fs.chmodSync(c.file, 0o600)
})

test('rejects linked files and profile directories', (t) => {
  const {
    home,
    all: [c, , cursor],
  } = profile(t)
  const file = path.join(home, 'original')
  fs.writeFileSync(file, '{}')
  fs.linkSync(file, c.file)
  assert.throws(() => preview(c, 'add'))
  fs.symlinkSync(home, path.dirname(cursor.file), process.platform === 'win32' ? 'junction' : 'dir')
  assert.throws(() => preview(cursor, 'add'))
  if (process.platform !== 'win32') {
    fs.unlinkSync(c.file)
    fs.symlinkSync(file, c.file)
    assert.throws(() => preview(c, 'add'))
  }
})

test('preview, cancellation and unattended guard never write', async (t) => {
  const { ctx, home } = profile(t)
  await run(['add', '--dry-run'], ctx)
  await assert.rejects(run(['add', '--yes'], ctx))
  await assert.rejects(run(['add', '--client', 'cursor'], ctx))
  await assert.rejects(run(['add', '--client', 'bogus', '--yes'], ctx))
  for (const answers of [[''], ['cursor,codex', 'n']]) {
    await run(['add'], { ...ctx, interactive: true, ask: () => answers.shift() })
  }
  assert.deepEqual(fs.readdirSync(home), [])
})

test('a blocked preview prevents partial writes and never prints secrets', async (t) => {
  const { ctx, all, output } = profile(t)
  fs.mkdirSync(path.dirname(all[1].file))
  fs.writeFileSync(all[1].file, 'auth = "PRIVATE_VALUE"\n[broken')
  await assert.rejects(run(['add', '--client', 'claude,codex', '--yes'], ctx))
  assert.equal(fs.existsSync(all[0].file), false)
  assert.ok(!output.join('').includes('PRIVATE_VALUE'))
})

test('OAuth goes through selected client only, including retry after failure', async (t) => {
  const { ctx, all, output } = profile(t)
  for (const c of all.slice(0, 2)) {
    c.binary = c.id
    const args = ['add', '--client', c.id]
    for (const status of [1, 0]) {
      const result = await run(args, {
        ...ctx,
        interactive: true,
        ask: () => 'y',
        spawn: (bin, cmd, opts) => {
          assert.equal(opts.shell, false)
          assert.equal(bin, c.id)
          assert.deepEqual(cmd, ['mcp', 'login', 'prediction'])
          return { status }
        },
      })
      assert.equal(result, status)
      assert.equal(preview(c, 'status').state, 'configured')
    }
    await run([...args, '--no-login'], { ...ctx, interactive: true })
  }
  assert.match(output.join(''), /Sign-in did not finish/)
})

test('respects custom config roots and detects client markers', (t) => {
  const { home } = profile(t)
  for (const platform of ['linux', 'darwin', 'win32']) {
    const root = path.join(home, platform)
    const all = clients(
      home,
      { CLAUDE_CONFIG_DIR: root, CODEX_HOME: root, COPILOT_HOME: root },
      platform,
    )
    assert.deepEqual(
      all.map((c) => path.basename(c.file)),
      ['.claude.json', 'config.toml', 'mcp.json', 'mcp-config.json'],
    )
    for (const i of [0, 1, 3]) assert.equal(path.dirname(all[i].file), root)
  }
  fs.mkdirSync(path.join(home, '.cursor'))
  assert.ok(clients(home, {})[2].detected)
})

test('rollback instructions target only new registrations after a concurrent change', async (t) => {
  const { all, ctx, output } = profile(t)
  commit(preview(all[0], 'add'))
  await assert.rejects(
    run(['add', '--client', 'claude,codex,cursor'], {
      ...ctx,
      interactive: true,
      ask: () => {
        fs.mkdirSync(path.dirname(all[2].file))
        fs.writeFileSync(all[2].file, '{"updated":true}')
        return 'y'
      },
    }),
    /changed since preview/,
  )
  assert.equal(output.find((line) => line.includes('remove --client')).split('--client ')[1], 'codex')
  assert.equal(fs.readFileSync(all[2].file, 'utf8'), '{"updated":true}')
})

test('manual login instructions for editors and a declined login leave config intact', async (t) => {
  const { all, ctx, output } = profile(t)
  all[1].binary = 'codex'
  const answers = ['codex,vscode,cursor', 'y', 'n']
  await run(['add'], { ...ctx, interactive: true, ask: () => answers.shift() })
  assert.match(output.join(''), /MCP: List Servers/)
  assert.match(output.join(''), /choose Connect/)
  assert.equal(preview(all[1], 'status').state, 'configured')
})
