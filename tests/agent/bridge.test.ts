import { spawn } from 'node:child_process'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Tool } from '../../src/agent/tools.ts'
import { useAgent } from '../../src/agent/useAgent.ts'

// The bridge as an agent starts it, with the app's end connected to it.
describe('bridge', () => {
  const port = 5290
  let bridge: ChildProcessWithoutNullStreams
  let agent: ReturnType<typeof useAgent>
  let nextId = 0
  // What waits for the bridge's answers, by the ids of the requests:
  const answers = new Map<number, (result: any) => void>()
  let notified: string[]
  const changed = 'notifications/tools/list_changed'

  const tools: Tool[] = [
    {
      name: 'double',
      description: 'Doubles a number.',
      inputSchema: { type: 'object', properties: { value: {} } },
      run: ({ value }) => [{ type: 'text', text: `${value * 2}` }]
    },
    {
      name: 'fail',
      description: 'Fails.',
      inputSchema: { type: 'object', properties: {} },
      run() {
        throw new Error('Unable to do this.')
      }
    }
  ]

  function request(method: string, params?: object) {
    const id = nextId++
    bridge.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`
    )
    return new Promise<any>(resolve => answers.set(id, resolve))
  }

  function callTool(name: string, input = {}) {
    return request('tools/call', { name, arguments: input })
  }

  async function getToolNames() {
    const { tools } = await request('tools/list')
    return tools.map(({ name }: Tool) => name)
  }

  async function getCode() {
    const { content } = await callTool('get_connection')
    return /code (\w{7})/.exec(content[0].text)![1]
  }

  beforeEach(async () => {
    notified = []
    bridge = spawn('node', ['bridge/index.js'], {
      env: { ...process.env, SCRIPTOGRAPHER_PORT: `${port}` }
    })
    createInterface(bridge.stdout).on('line', line => {
      const { id, result, method } = JSON.parse(line)
      if (method) {
        notified.push(method)
      } else {
        answers.get(id)!(result)
        answers.delete(id)
      }
    })
    await request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '0' }
    })
    bridge.stdin.write(
      `${
        JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })
      }\n`
    )
    agent = useAgent(tools, port)
  })

  // Resolves with the code that the bridge exits with, once the agent
  // closed its input.
  function end() {
    bridge.stdin.end()
    return new Promise(resolve => bridge.on('exit', resolve))
  }

  afterEach(async () => {
    agent.disconnect()
    if (bridge.exitCode === null) {
      await end()
    }
  })

  it('offers the tools of the app once it connects with the code', async () => {
    expect(await getToolNames()).toEqual(['get_connection'])
    await agent.connect(await getCode())
    expect(agent.isConnected.value).toBe(true)
    await expect.poll(() => notified).toEqual([changed])
    expect(await getToolNames()).toEqual(['get_connection', 'double', 'fail'])
    const { content } = await callTool('get_connection')
    expect(content[0].text).toMatch(/^Connected to the Scriptographer/)
  })

  it('passes on calls, with what they return or throw', async () => {
    // As a person types it:
    await agent.connect(` ${(await getCode()).toLowerCase()} `)
    expect(await callTool('double', { value: 21 })).toEqual({
      content: [{ type: 'text', text: '42' }]
    })
    expect(await callTool('fail')).toEqual({
      content: [{ type: 'text', text: 'Unable to do this.' }],
      isError: true
    })
    expect(await callTool('none')).toEqual({
      content: [{ type: 'text', text: "Unknown tool: 'none'." }],
      isError: true
    })
  })

  it('refuses a wrong code, and each code after its use', async () => {
    const code = await getCode()
    await expect(agent.connect('AAAAAAA')).rejects.toThrow('Unable to connect')
    expect(agent.isConnected.value).toBe(false)
    expect(await getToolNames()).toEqual(['get_connection'])
    await agent.connect(code)
    await expect(useAgent(tools, port).connect(code)).rejects.toThrow(
      'Unable to connect'
    )
    expect(agent.isConnected.value).toBe(true)
  })

  it('gives each agent a bridge of its own, which its code leads to', async () => {
    // A second agent on this machine, as far as this test needs it:
    const other = spawn('node', ['bridge/index.js'], {
      env: { ...process.env, SCRIPTOGRAPHER_PORT: `${port}` }
    })
    let answer: (result: any) => void
    createInterface(other.stdout).on('line', line => {
      const { result } = JSON.parse(line)
      // Not what it notifies of:
      if (result) {
        answer(result)
      }
    })
    const send = (message: object) =>
      other.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
    const ask = (method: string, params: object) => {
      send({ id: 0, method, params })
      return new Promise<any>(resolve => (answer = resolve))
    }
    await ask('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '0' }
    })
    send({ method: 'notifications/initialized' })
    const getText = async () =>
      (await ask('tools/call', { name: 'get_connection' })).content[0].text
    const otherCode = /code (\w{7})/.exec(await getText())![1]
    const code = await getCode()
    expect(otherCode[0]).not.toBe(code[0])
    await agent.connect(otherCode)
    expect(await getText()).toMatch(/^Connected to the Scriptographer/)
    expect(await getToolNames()).toEqual(['get_connection'])
    await agent.connect(code)
    expect(await getToolNames()).toEqual(['get_connection', 'double', 'fail'])
    other.stdin.end()
    await new Promise(resolve => other.on('exit', resolve))
  })

  it('tells the agent when the app disconnects', async () => {
    await agent.connect(await getCode())
    agent.disconnect()
    await expect.poll(() => notified).toEqual([changed, changed])
    const { content, isError } = await callTool('double', { value: 1 })
    expect(isError).toBe(true)
    expect(content[0].text).toMatch(/^No Scriptographer document is connected/)
    expect(agent.isConnected.value).toBe(false)
    expect(await getToolNames()).toEqual(['get_connection'])
  })

  it('ends with the agent, also while the app is connected', async () => {
    await agent.connect(await getCode())
    expect(await end()).toBe(0)
    await expect.poll(() => agent.isConnected.value).toBe(false)
  })
})
