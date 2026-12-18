#!/usr/bin/env node
import { createInterface } from 'node:readline/promises'
import { spawnSync } from 'node:child_process'
import { clients } from './profiles.js'
import { run } from './wizard.js'

let rl
try {
  process.exitCode =
    (await run(process.argv.slice(2), {
      all: clients(),
      print: console.log,
      interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      spawn: spawnSync,
      async ask(question) {
        rl ??= createInterface({ input: process.stdin, output: process.stdout })
        return (await rl.question(question)).trim().toLowerCase()
      },
    })) ?? 0
} catch (e) {
  console.error(e.code ? 'Setup interrupted. Run status to check configuration.' : e.message)
  process.exitCode = 1
} finally {
  rl?.close()
}
