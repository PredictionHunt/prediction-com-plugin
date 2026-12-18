import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { execFileSync } from 'node:child_process'

const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'prediction-packed-')))
const npm = (args, cwd = home, extra = {}) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, npm_config_allow_scripts: undefined, ...extra },
    timeout: 90000,
  })
try {
  const [pkg] = JSON.parse(
    npm(['pack', '--json', '--ignore-scripts', '--pack-destination', home], process.cwd()),
  )
  assert.deepEqual(pkg.files.map((f) => f.path).sort(), [
    'LICENSE',
    'README.md',
    'cli.js',
    'config.js',
    'package.json',
    'profiles.js',
    'wizard.js',
  ])
  fs.writeFileSync(path.join(home, 'package.json'), '{"private":true}')
  npm(['install', '--no-audit', '--no-fund', '--ignore-scripts', './' + pkg.filename])
  const run = (...args) =>
    npm(['exec', '--offline', '--yes=false', '--', '@prediction-com/mcp', ...args], home, {
      HOME: home,
      USERPROFILE: home,
      CLAUDE_CONFIG_DIR: home,
      CODEX_HOME: path.join(home, '.codex'),
      COPILOT_HOME: path.join(home, '.copilot'),
    })
  const opts = ['--client', 'claude,codex,cursor,vscode', '--yes']
  assert.match(run('add', ...opts, '--dry-run'), /No changes/)
  assert.equal(run('add', ...opts).match(/ configured\./g)?.length, 4)
  assert.equal(run('add', ...opts).match(/→ add/g), null)
  assert.equal(run('status').match(/  configured/g)?.length, 4)
  assert.equal(run('remove', ...opts).match(/ removed\./g)?.length, 4)
  assert.equal(run('status').match(/  absent/g)?.length, 4)
  console.log('Verified packed files and offline npm exec lifecycle for all four clients.')
} finally {
  fs.rmSync(home, { recursive: true, force: true })
}
