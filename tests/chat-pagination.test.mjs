import { test } from 'node:test'
import assert from 'node:assert/strict'
import { latestChatPage } from '../src/lib/chat-pagination.mjs'

function source(count, reportsTotal = false) {
  const calls = []
  const fetchPage = async (offset, limit) => {
    calls.push([offset, limit])
    const data = Array.from({ length: Math.max(0, Math.min(limit, count - offset)) }, (_, i) => offset + i)
    return { data, total: reportsTotal ? count : null }
  }
  return { calls, fetchPage }
}

test('jumps directly to the exact last page when a total is provided', async () => {
  const { calls, fetchPage } = source(43, true)
  assert.deepEqual(await latestChatPage(fetchPage, 20), { page: 3, data: [40, 41, 42], total: 43 })
  assert.deepEqual(calls, [[0, 20], [40, 20]])
})

test('locates a partial last page without a total using sparse probes', async () => {
  const { calls, fetchPage } = source(1037)
  const result = await latestChatPage(fetchPage, 20)
  assert.equal(result.page, 52)
  assert.equal(result.total, 1037)
  assert.equal(result.data.at(-1), 1036)
  assert.ok(calls.length <= 16)
})

test('does not select an empty page for exact multiples or empty results', async () => {
  for (const count of [0, 1, 20, 40]) {
    const { fetchPage } = source(count)
    const result = await latestChatPage(fetchPage, 20)
    assert.equal(result.page, Math.max(1, Math.ceil(count / 20)))
    assert.equal(result.total, count)
  }
})

test('does not guess a last page if a backend keeps returning rows at the probe bound', async () => {
  const { calls, fetchPage } = source(500)
  const result = await latestChatPage(fetchPage, 20, { maxProbeOffset: 80 })
  assert.equal(result.page, 1)
  assert.equal(result.total, null)
  assert.equal(result.latestUnavailable, true)
  assert.ok(calls.every(([offset]) => offset <= 80))
})

test('preserves the first page if legacy probing fails, but propagates superseded requests', async () => {
  const first = { data: [0, 1], total: null }
  const fetch = error => async offset => {
    if (offset > 0) throw error
    return first
  }
  assert.deepEqual(await latestChatPage(fetch(new Error('network')), 2), { page: 1, ...first, latestUnavailable: true })
  await assert.rejects(latestChatPage(fetch(new DOMException('superseded', 'AbortError')), 2), { name: 'AbortError' })
})
