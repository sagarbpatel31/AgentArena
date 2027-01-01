import { getLlama, LlamaChatSession } from 'node-llama-cpp'
import { execFileSync } from 'node:child_process'
import { realpathSync, openSync, readSync, closeSync } from 'node:fs'
import { isAbsolute } from 'node:path'

export async function local(model, schema) {
  // Use a locally installed GGUF. Never pull or copy the model for a benchmark.
  const file = execFileSync('ollama', ['show', model, '--modelfile'], {
    encoding: 'utf8',
  }).match(/^FROM (.+)$/m)?.[1]
  if (!file || !isAbsolute(file))
    throw Error('Install the local Ollama model first')
  const modelPath = realpathSync(file)
  const fd = openSync(modelPath, 'r'),
    magic = Buffer.alloc(4)
  try {
    readSync(fd, magic, 0, 4, 0)
  } finally {
    closeSync(fd)
  }
  if (magic.toString() !== 'GGUF') throw Error('Expected GGUF weights')
  const engine = await getLlama({
    build: 'never',
    gpu: process.env.ARENA_CPU === '1' ? false : 'auto',
    progressLogs: false,
    logLevel: 'error',
  })
  const loaded = await engine.loadModel({ modelPath })
  const context = await loaded.createContext({ contextSize: 2048 })
  const grammar = await engine.createGrammarForJsonSchema(schema)
  const sequence = context.getSequence()
  return {
    async decide(prompt) {
      const chat = new LlamaChatSession({
        contextSequence: sequence,
        autoDisposeSequence: false,
      })
      try {
        const answer = await chat.prompt(prompt, {
          grammar,
          maxTokens: 48,
          temperature: 0,
          signal: AbortSignal.timeout(90000),
        })
        return JSON.parse(answer).action
      } finally {
        chat.dispose({ disposeSequence: false })
        await sequence.clearHistory()
      }
    },
    close: () => engine.dispose(),
  }
}
