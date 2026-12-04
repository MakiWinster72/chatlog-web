const PAGE_SIZE = 500

export function exportOptions({ start = '', end = '', count = '', http = false }) {
  if ((start && !end) || (end && !start)) throw new Error('请同时填写开始和结束日期，或全部留空。')
  if (start && (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end)) {
    throw new Error('日期范围无效。')
  }
  const maxRows = count === '' ? Infinity : Number(count)
  if (count !== '' && (!Number.isSafeInteger(maxRows) || maxRows < 1)) throw new Error('导出条数须为正整数，留空则不限制。')
  let time = http ? 'all' : ''
  if (start) time = `${start}~${end}`
  return { time, maxRows }
}

// Advance by unfiltered rows, but apply the user's limit to exported matches.
export async function exportQuery({ fetchPage, query, maxRows, keep = rows => rows, append, signal, trustedTotal = false }) {
  let written = 0, offset = 0, previousPage = null
  while (written < maxRows) {
    signal.throwIfAborted()
    const { data, total } = await fetchPage({ ...query, offset, limit: PAGE_SIZE })
    signal.throwIfAborted()
    if (!data.length) break
    if (!trustedTotal) {
      const page = JSON.stringify(data)
      if (page === previousPage) throw new Error('服务返回了重复分页，已停止导出。可尝试缩小日期范围。')
      previousPage = page
    }
    offset += data.length
    const matches = keep(data).slice(0, maxRows - written)
    if (matches.length) {
      append(matches)
      written += matches.length
    }
    if (trustedTotal && Number.isSafeInteger(total) && offset >= total) break
  }
  return written
}
