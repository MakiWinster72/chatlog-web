export const lastChatPage = (total, size) => Math.max(1, Math.ceil(total / size))

// Legacy HTTP responses do not include a total. Probe page boundaries rather
// than walking every page or downloading the entire conversation.
export async function latestChatPage(fetchPage, size, { maxProbeOffset = 100_000 } = {}) {
  const first = await fetchPage(0, size)
  const firstPage = { page: 1, ...first }
  if (first.total != null) {
    const page = lastChatPage(first.total, size)
    return page === 1 ? firstPage : { page, ...await fetchPage((page - 1) * size, size) }
  }
  if (first.data.length < size) return { ...firstPage, total: first.data.length }

  try {
    const limit = Math.floor(maxProbeOffset / size)
    if (limit > 0) {
      let low = 0, high = 1
      while ((await fetchPage(high * size, 1)).data.length) {
        if (high === limit) return { ...firstPage, latestUnavailable: true }
        low = high
        high = Math.min(high * 2, limit)
      }
      while (high - low > 1) {
        const mid = low + Math.floor((high - low) / 2)
        if ((await fetchPage(mid * size, 1)).data.length) low = mid
        else high = mid
      }
      const last = low ? await fetchPage(low * size, size) : first
      if (last.data.length) return { page: low + 1, ...last, total: last.total ?? low * size + last.data.length }
    }
  } catch (error) {
    if (error.name === 'AbortError') throw error
  }
  return { ...firstPage, latestUnavailable: true }
}
