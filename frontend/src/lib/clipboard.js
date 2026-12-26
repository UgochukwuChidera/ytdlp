export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // The async clipboard needs a secure context, which http://ytdlp.local is not.
    const area = document.createElement('textarea')
    area.value = text
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}
