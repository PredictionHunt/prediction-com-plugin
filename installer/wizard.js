import { commit, preview } from './profiles.js'
import os from 'node:os'
import { url } from './config.js'

const usage = `Prediction.com MCP • ${url}
  npx @prediction-com/mcp add|status|remove [options]
  --client claude,codex,cursor,vscode   Choose one or more clients
  --dry-run                            Preview without writing or signing in
  --yes                                Apply explicit selections without prompts
  --no-login                           Skip browser login
  --help                               Show this help

For Claude Desktop, Claude web or ChatGPT, add the URL as a custom connector.
Guides: https://prediction.com/api/docs/mcp`
const fail = (message) => {
  throw Error(message)
}
const hints = {
  claude: 'Open Claude Code, run /mcp, choose prediction and authenticate.',
  codex: 'Run codex mcp login prediction.',
  cursor: 'Open Cursor MCP settings, enable prediction and choose Connect.',
  vscode: 'In VS Code run MCP: List Servers, select prediction and choose Authenticate.',
}

function login(client, spawn, print) {
  const { id, binary } = client
  // Use the client from a neutral directory, never a project-local npx shim.
  const result = spawn(binary, ['mcp', 'login', 'prediction'], {
    cwd: os.homedir(),
    stdio: 'inherit',
    shell: false,
  })
  if (result.status !== 0) {
    print('Sign-in did not finish. Configuration retained. ' + hints[id])
    return false
  }
  print('Login command finished. Verify access in ' + client.label + '.')
  return true
}

export async function run(argv, { all, ask, print, spawn, interactive }) {
  const [action, ...args] = argv
  if (!action || action === '--help' || args.includes('--help')) return print(usage)
  if (!['add', 'remove', 'status'].includes(action)) fail(usage)
  const flags = new Set()
  const ids = new Set()
  while (args.length) {
    const arg = args.shift()
    if (arg === '--client') {
      for (const id of (args.shift() || '').split(',')) {
        if (!all.some((c) => c.id === id)) fail(usage)
        ids.add(id)
      }
    } else if (['--yes', '--no-login', '--dry-run'].includes(arg)) flags.add(arg)
    else fail(usage)
  }
  const yes = flags.has('--yes')
  const dry = flags.has('--dry-run')
  const write = action !== 'status' && !dry
  if (write && !interactive && (!yes || !ids.size))
    fail('Non-interactive changes require --client and --yes.')
  if (write && yes && !ids.size) fail('Specify --client with --yes.')
  const confirm = async (q) => ['yes', 'y'].includes(await ask(q + ' [y/N] '))
  let failed = false
  print('Prediction.com • user profile • ' + url)
  if (!ids.size && write) {
    for (const c of all)
      print('  ' + c.id + '  ' + c.label + (c.detected ? ' (detected)' : ' (not detected)'))
    const answer = await ask('Choose client IDs separated by commas (Enter cancels): ')
    if (!answer) return print('Cancelled.')
    for (const id of answer.split(/[,\s]+/)) {
      if (!all.some((c) => c.id === id)) fail('Unknown client. Nothing changed.')
      ids.add(id)
    }
  }
  const edits = []
  let blocked = false
  for (const c of all.filter((c) => !ids.size || ids.has(c.id))) {
    print(c.label + ' • ' + JSON.stringify(c.file))
    try {
      const edit = preview(c, action)
      print('  ' + edit.state + (edit.next === undefined ? '' : ' → ' + action + ' prediction'))
      edits.push(edit)
    } catch (e) {
      print('  ' + (e.code ? 'Cannot access configuration.' : e.message))
      blocked = true
    }
  }
  if (blocked) fail('Resolve the errors or select fewer clients. Nothing changed.')
  if (!write) return print('No changes. Reachability and sign-in were not checked.')
  const changes = edits.filter((e) => e.next !== undefined)
  const applied = []
  if (changes.length && !yes && !(await confirm('Apply these changes?'))) return print('Cancelled.')
  for (const edit of changes) {
    try {
      commit(edit)
    } catch (e) {
      if (action === 'add' && applied.length) {
        print(
          'To undo the completed registrations, run npx @prediction-com/mcp remove --client ' +
            applied.join(','),
        )
      }
      fail(
        edit.client.label +
          ': ' +
          (e.code ? 'Could not write safely.' : e.message) +
          ' Run status to review any earlier changes.',
      )
    }
    applied.push(edit.client.id)
    print(edit.client.label + (action === 'add' ? ' configured.' : ' removed.'))
  }
  if (action === 'remove') return print('Local removal does not revoke access at Prediction.com.')
  for (const { client } of edits) {
    print(client.label + ': ' + hints[client.id])
    if (
      !yes &&
      !flags.has('--no-login') &&
      client.binary &&
      ['claude', 'codex'].includes(client.id) &&
      (await confirm('Start sign-in with ' + JSON.stringify(client.binary) + '?'))
    ) {
      if (!login(client, spawn, print)) failed = true
    }
  }
  print(
    'Restart clients if needed. Search for Fed decision markets, then ask for live prices to verify access.',
  )
  if (applied.length)
    print(
      'To undo these registrations, run npx @prediction-com/mcp remove --client ' + applied.join(','),
    )
  return failed ? 1 : 0
}
