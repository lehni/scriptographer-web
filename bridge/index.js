#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio'
import { createBridge } from './bridge.js'

const { version } = JSON.parse(
  readFileSync(new URL('package.json', import.meta.url), 'utf8')
)
const { server, close } = createBridge({
  port: Number(process.env.SCRIPTOGRAPHER_PORT) || undefined,
  version
})

// The agent ends the bridge by closing its input:
process.stdin.on('end', close)

await server.connect(new StdioServerTransport())
