import test from 'node:test'
import assert from 'node:assert/strict'
import { exportOptions, exportQuery } from '../src/lib/chat-export.mjs'

const options = () => ({ query: { time: '2025-01-01~2025-01-31' }, maxRows: Infinity, signal: new AbortController().signal })
const rows = Array.from({ length: 5277 }, (_, i) => ({ id: i + 1 }))

test('export dates are optional and quantity is either a positive integer or unlimited', () => {
  assert.deepEqual(exportOptions({}), { time: '', maxRows: Infinity })
  assert.deepEqual(exportOptions({ http: true }), { time: 'all', maxRows: Infinity })
  assert.deepEqual(exportOptions({ start: '2025-01-01', end: '2025-01-01', count: '6000', http: true }), { time: '2025-01-01~2025-01-01', maxRows: 6000 })
  assert.throws(() => exportOptions({ start: '2025-01-01' }), /同时填写/)
  assert.throws(() => exportOptions({ start: '2025-02-01', end: '2025-01-01' }), /日期范围/)
  for (const count of ['0', '-1', '1.2', '9007199254740992']) assert.throws(() => exportOptions({ count }), /正整数/)
})

test('unlimited local export traverses beyond 5,000 and stops at the trusted total', async () => {
  const query = options(), exported = [], offsets = []
  const count = await exportQuery({ ...query, trustedTotal: true, fetchPage: async ({ offset, limit, time }) => {
    assert.equal(time, query.query.time)
    assert.ok(limit < 5000)
    offsets.push(offset)
    return { total: rows.length, data: rows.slice(offset, offset + limit) }
  }, append: batch => exported.push(...batch) })
  assert.equal(count, 5277)
  assert.equal(offsets.at(-1), 5000)
  assert.deepEqual(exported, rows)
})

test('HTTP may cap pages or return a page count; raw offsets and limit after filtering remain correct', async () => {
  const exported = [], offsets = []
  const count = await exportQuery({ ...options(), maxRows: 3, fetchPage: async ({ offset }) => {
    offsets.push(offset)
    return { total: 3, data: rows.slice(offset, offset + 3) }
  }, keep: batch => batch.filter(row => row.id % 4 === 0), append: batch => exported.push(...batch) })
  assert.equal(count, 3)
  assert.deepEqual(offsets, [0, 3, 6, 9])
  assert.deepEqual(exported.map(row => row.id), [4, 8, 12])
})

test('empty HTTP page ends export, including an exact page boundary', async () => {
  const offsets = []
  const count = await exportQuery({ ...options(), fetchPage: async ({ offset }) => {
    offsets.push(offset)
    return { data: rows.slice(0, 1000).slice(offset, offset + 500) }
  }, append: () => {} })
  assert.equal(count, 1000)
  assert.deepEqual(offsets, [0, 500, 1000])
})

test('server that ignores offsets fails instead of repeating the same page indefinitely', async () => {
  await assert.rejects(exportQuery({ ...options(), fetchPage: async () => ({ data: rows.slice(0, 2) }), append: () => {} }), /重复分页/)
})

test('cancellation after an in-flight request discards its results', async () => {
  const controller = new AbortController()
  await assert.rejects(exportQuery({ ...options(), signal: controller.signal, fetchPage: async () => {
    controller.abort()
    return { data: rows }
  }, append: () => assert.fail('Cancelled exports must not append further records') }), { name: 'AbortError' })
})
