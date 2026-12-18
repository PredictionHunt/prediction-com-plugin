import { isDeepStrictEqual as equal } from 'node:util'
import { parse as parseToml } from 'smol-toml'
import { parseTree, findNodeAtLocation, createScanner, SyntaxKind } from 'jsonc-parser'

export const url = 'https://mcp.prediction.com/mcp'
const invalid = () => {
  throw Error('Invalid or ambiguous configuration. No change.')
}
const conflict = () => {
  throw Error('Existing or customized entry. Review it in the client.')
}
const object = (v) => v && typeof v === 'object' && !Array.isArray(v)
const field = (obj, key) => (Object.hasOwn(obj, key) ? obj[key] : undefined)

// Read JSONC from the syntax tree so duplicate names cannot be silently lost.
function read(node) {
  if (node.type === 'array') return node.children.map(read)
  if (node.type !== 'object') return node.value
  const result = Object.create(null)
  for (const {
    children: [key, value],
  } of node.children) {
    if (Object.hasOwn(result, key.value)) invalid()
    result[key.value] = read(value)
  }
  return result
}

function decode(text, client) {
  try {
    if (client === 'codex') return { data: parseToml(text) }
    const errors = []
    const strict = client === 'claude'
    const tree = parseTree(text, errors, { disallowComments: strict, allowTrailingComma: !strict })
    if (errors.length || tree?.type !== 'object') invalid()
    return { tree, data: read(tree) }
  } catch {
    invalid()
  }
}

// Only splice the new property or the target property and its separator.
// Formatting the whole object would rewrite unrelated settings and comments.
function jsonEdit(text, tree, entry, remove, newline) {
  const map = findNodeAtLocation(tree, ['mcpServers'])
  const parent = map ?? tree
  const end = (node) => node.offset + node.length
  if (!remove) {
    const key = map ? 'prediction' : 'mcpServers'
    const value = map ? entry : { prediction: entry }
    const pos = parent.offset + 1
    const indent = map ? '    ' : '  '
    const line = JSON.stringify(value, null, 2).replaceAll('\n', newline + indent)
    const comma = parent.children.length ? ',' : ''
    return text.slice(0, pos) + newline + indent + '"' + key + '": ' + line + comma + text.slice(pos)
  }
  const prop = findNodeAtLocation(map, ['prediction']).parent
  const index = map.children.indexOf(prop)
  const scanner = createScanner(text, true)
  scanner.setPosition(end(prop))
  let comma
  if (scanner.scan() === SyntaxKind.CommaToken) comma = scanner.getTokenOffset()
  else if (index > 0) {
    scanner.setPosition(end(map.children[index - 1]))
    if (scanner.scan() !== SyntaxKind.CommaToken) invalid()
    comma = scanner.getTokenOffset()
  }
  const cut = (s, start, stop) => s.slice(0, start) + s.slice(stop)
  const prefix = text.slice(0, prop.offset)
  const padding = prefix.match(/\r?\n[ \t]*$/)?.[0] ?? ''
  const start = prefix.trimEnd().endsWith('{') ? prop.offset - padding.length : prop.offset
  let out = cut(text, start, end(prop))
  if (comma !== undefined) {
    const pos = comma > prop.offset ? comma - (end(prop) - start) : comma
    out = cut(out, pos, pos + 1)
  }
  return out
}

function tomlEdit(text, remove, newline) {
  const header = '[mcp_servers.prediction]'
  const line = 'url = "' + url + '"'
  if (!remove)
    return text + (text && !text.endsWith('\n') ? newline : '') + header + newline + line + newline
  // Only remove our simple two-line form. Never reserialize a user's TOML.
  const block = header + newline + line
  const pos = text.indexOf(block)
  const tail = text.slice(pos + block.length)
  if (
    pos < 0 ||
    pos !== text.lastIndexOf(block) ||
    (pos && text[pos - 1] !== '\n') ||
    (tail && !tail.startsWith(newline))
  )
    conflict()
  return text.slice(0, pos) + tail.slice(newline.length)
}

export function plan(client, original, action) {
  const toml = client === 'codex'
  const key = toml ? 'mcp_servers' : 'mcpServers'
  const entry = toml || client === 'cursor' ? { url } : { type: 'http', url }
  const text = original ?? (toml ? '' : '{\n}\n')
  const { data, tree } = decode(text, client)
  const map = field(data, key)
  if (map !== undefined && !object(map)) invalid()
  const servers = map ?? {}
  const found = field(servers, 'prediction')
  if (
    Object.entries(servers).some(
      ([name, v]) => name !== 'prediction' && (name.toLowerCase() === 'prediction' || v?.url === url),
    )
  )
    conflict()
  if (found !== undefined && !equal({ ...found }, entry)) conflict()
  const state = found ? 'configured' : 'absent'
  if (action === 'status' || (action === 'add') === Boolean(found)) return { state }
  const remove = action === 'remove'
  const newline = text.includes('\r\n') ? '\r\n' : '\n'
  const next = toml ? tomlEdit(text, remove, newline) : jsonEdit(text, tree, entry, remove, newline)
  // Independently verify the full result, including any adjacent TOML sections.
  const after = decode(next, client).data
  if (!remove && !equal({ ...after[key]?.prediction }, entry)) invalid()
  if (remove && Object.hasOwn(after[key] ?? {}, 'prediction')) invalid()
  delete servers.prediction
  if (after[key]) delete after[key].prediction
  for (const obj of [data, after]) {
    if (obj[key] && Object.keys(obj[key]).length === 0) delete obj[key]
  }
  if (!equal(data, after)) invalid()
  return { state, next }
}
