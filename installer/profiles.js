import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { plan } from './config.js'

const exists = fs.existsSync
export function clients(home = os.homedir(), env = process.env, platform = process.platform) {
  const mac = platform === 'darwin'
  const win = platform === 'win32'
  const join = path.join
  const homeDir = (variable, fallback) => env[variable] || join(home, fallback)
  const vscode = mac
    ? join(home, 'Library/Application Support/Code')
    : win
      ? join(homeDir('APPDATA', 'AppData/Roaming'), 'Code')
      : join(homeDir('XDG_CONFIG_HOME', '.config'), 'Code')
  const candidates = [
    [
      'claude',
      'Claude Code',
      join(env.CLAUDE_CONFIG_DIR || home, '.claude.json'),
      join(home, '.claude'),
      'claude',
    ],
    [
      'codex',
      'Codex',
      join(homeDir('CODEX_HOME', '.codex'), 'config.toml'),
      join(home, '.codex'),
      'codex',
    ],
    ['cursor', 'Cursor', join(home, '.cursor/mcp.json'), join(home, '.cursor'), 'cursor'],
    [
      'vscode',
      'VS Code / Copilot',
      join(homeDir('COPILOT_HOME', '.copilot'), 'mcp-config.json'),
      vscode,
      'code',
    ],
  ]
  return candidates.map(([id, label, file, marker, command]) => {
    const dirs = (env.PATH || '')
      .split(win ? ';' : ':')
      .filter(
        (d) =>
          path.isAbsolute(d) &&
          !d.split(/[\\/]/).includes('node_modules') &&
          path.resolve(d) !== process.cwd(),
      )
    const binary = dirs
      .map((d) => join(d, command + (win ? '.exe' : '')))
      .find((p) => {
        try {
          fs.accessSync(p, fs.constants.X_OK)
          return fs.statSync(p).isFile()
        } catch {
          return false
        }
      })
    const app = id === 'vscode' ? 'Visual Studio Code' : label
    const detected = Boolean(
      binary ||
        exists(file) ||
        exists(marker) ||
        (mac && exists('/Applications/' + app + '.app')) ||
        (win && dirs.some((d) => exists(join(d, command + '.cmd')))),
    )
    return { id, label, file, detected, binary }
  })
}

function inspect(file) {
  if (!path.isAbsolute(file)) throw Error('Use an absolute profile directory.')
  const parent = path.dirname(file)
  const dirs = []
  for (let d = parent; d !== path.dirname(d); d = path.dirname(d)) dirs.unshift(d)
  for (const d of dirs) {
    const s = fs.lstatSync(d, { throwIfNoEntry: false })
    if (s && !s.isDirectory()) throw Error('Unsafe profile directory or symbolic link.')
  }
  const stat = fs.lstatSync(file, { throwIfNoEntry: false })
  if (!stat) return {}
  if (
    !stat.isFile() ||
    stat.nlink !== 1 ||
    stat.size > 16 * 1024 * 1024 ||
    (process.getuid && stat.uid !== process.getuid())
  )
    throw Error('Unsafe file, owner, link or size.')
  const bytes = fs.readFileSync(file)
  const text = bytes.toString('utf8')
  if (!Buffer.from(text).equals(bytes)) throw Error('Expected a UTF-8 configuration.')
  return { text, mode: stat.mode & 0o777, ino: stat.ino, dev: stat.dev }
}

function unchanged(file, expected) {
  const live = inspect(file)
  if (['text', 'mode', 'ino', 'dev'].some((k) => live[k] !== expected[k])) {
    throw Error('Configuration changed since preview. Review and retry.')
  }
}

export function preview(client, action) {
  const before = inspect(client.file)
  const edit = plan(client.id, before.text, action)
  if (edit.next !== undefined && before.mode !== undefined && !(before.mode & 0o200)) {
    throw Error('Configuration is read-only.')
  }
  return { client, before, ...edit }
}

export function commit({ client: { file }, before, next }) {
  if (next === undefined) return
  unchanged(file, before)
  const dir = path.dirname(file)
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const tmp = path.join(dir, '.prediction-' + randomUUID() + '.tmp')
  const fd = fs.openSync(tmp, 'wx', 0o600)
  try {
    try {
      fs.writeFileSync(fd, next)
      if (before.mode !== undefined) fs.fchmodSync(fd, before.mode)
      fs.fsyncSync(fd)
    } finally {
      fs.closeSync(fd)
    }
    unchanged(file, before)
    if (before.text === undefined) fs.linkSync(tmp, file)
    else fs.renameSync(tmp, file)
  } finally {
    try {
      fs.unlinkSync(tmp)
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
}
