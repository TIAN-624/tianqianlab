const $ = selector => document.querySelector(selector)
const dateFormat = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })
function updateClock() {
  const now = new Date()
  $('time').textContent = now.toTimeString().slice(0, 5)
  $('#date').textContent = dateFormat.format(now)
}
updateClock()
setInterval(updateClock, 1000)

const key = 'tql.favorites.v1'
const dialog = $('dialog')
const editor = $('#editor')
const { label, url } = editor.elements
let editing
let favorites = []

function validUrl(value) {
  try {
    const target = new URL(value)
    return ['https:', 'http:'].includes(target.protocol) && !target.username && !target.password
  } catch {
    return false
  }
}

function openEditor(item) {
  editing = item
  $('#title').textContent = item ? '编辑收藏' : '添加收藏'
  $('#remove').hidden = !item
  label.value = item?.label || ''
  url.value = item?.url || ''
  url.setCustomValidity('')
  updateEditor()
  dialog.showModal()
  label.focus()
}

function render() {
  const list = $('#favorites')
  list.replaceChildren($('#add'))
  favorites.forEach(item => {
    const card = document.createElement('div')
    const link = document.createElement('a')
    link.href = item.url
    link.textContent = item.label
    link.title = item.label
    const edit = document.createElement('button')
    edit.textContent = '编辑'
    edit.setAttribute('aria-label', '编辑 ' + item.label)
    edit.onclick = () => openEditor(item)
    card.append(link, edit)
    list.insertBefore(card, $('#add'))
  })
}

const help = $('#status').textContent
let busy = false

// A new revision identifies each saved version, even after deletion and re-creation.
function readFavorites() {
  const saved = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(saved)) throw new Error('Invalid bookmarks')
  const seen = new Set()
  return saved.map((item, index) => {
    const revision = item?.revision ?? 'legacy-' + index
    if (typeof item?.label !== 'string' || typeof item.url !== 'string' ||
        !validUrl(item.url) || typeof revision !== 'string' || seen.has(revision)) {
      throw new Error('Invalid bookmark')
    }
    seen.add(revision)
    return { label: item.label, url: item.url, revision }
  })
}

function findOriginal(items) {
  return items.findIndex(item => item.revision === editing.revision &&
    item.label === editing.label && item.url === editing.url)
}

function updateEditor() {
  const stale = editing && findOriginal(favorites) < 0
  $('#warning').hidden = !stale
  $('#warning').textContent = stale ? '这条收藏已在其他标签页更改或删除，请取消后重新选择。' : ''
  $('#remove').disabled = $('.primary').disabled = busy || !!stale
  $('#cancel').disabled = busy
}

function refresh() {
  try {
    favorites = readFavorites()
    $('#status').textContent = help
    $('#add').disabled = false
  } catch {
    favorites = []
    $('#add').disabled = true
    $('#status').textContent = '无法读取本地收藏，请检查浏览器权限或网站数据。'
  }
  render()
  if (dialog.open) updateEditor()
}

// A lock alone can be released before another renderer sees localStorage.
// Keep only revision IDs in IndexedDB and retry a stale read before writing.
function writeOnce(write) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(key + '.lock', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('lock')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('lock', 'readwrite')
      db.close()
      let stale = false
      tx.onabort = () => reject(tx.error)
      tx.oncomplete = () => resolve(!stale)
      const store = tx.objectStore('lock')
      store.get(0).onsuccess = event => {
        const last = event.target.result
        const latest = readFavorites()
        const revisions = JSON.stringify(latest.map(item => item.revision))
        // Allow a later manual reset or import without restoring any old data.
        if (last?.before === revisions && Date.now() - last.time < 5000) {
          stale = true
          return
        }
        if (write(latest)) {
          store.put({ before: revisions, time: Date.now() }, 0)
          localStorage.setItem(key, JSON.stringify(latest))
        }
      }
    }
  })
}

async function withWriteLock(write) {
  for (let attempt = 0; attempt < 8; attempt++) {
    if (await writeOnce(write)) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error('Stale bookmark data')
}

async function save(replacement) {
  if (busy) return
  busy = true
  updateEditor()
  let committed = false
  try {
    await withWriteLock(latest => {
      const index = editing ? findOriginal(latest) : latest.length
      if (index < 0) return
      if (replacement) {
        replacement.revision = crypto.getRandomValues(new Uint32Array(4)).join('-')
        latest[index] = replacement
      } else {
        latest.splice(index, 1)
      }
      committed = true
      return true
    })
  } catch {
    committed = false
    alert('保存失败，请检查浏览器的存储权限和可用空间。')
  } finally {
    busy = false
    if (committed) dialog.close()
    refresh()
  }
}

$('#add').onclick = () => openEditor()
$('#cancel').onclick = () => dialog.close()
dialog.oncancel = event => { if (busy) event.preventDefault() }
$('#remove').onclick = () => {
  if (editing && confirm('确定删除这条收藏吗？')) save(null)
}
url.oninput = () => url.setCustomValidity('')
editor.onsubmit = event => {
  event.preventDefault()
  if (!/^https?:\/\/[^/\s\\]/i.test(url.value) || !validUrl(url.value)) {
    url.setCustomValidity('请输入不含账号和密码的 HTTP 或 HTTPS 网址')
    url.reportValidity()
    return
  }
  save({ label: label.value.trim(), url: url.value })
}

window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) refresh()
})
window.addEventListener('pageshow', refresh)
refresh()
