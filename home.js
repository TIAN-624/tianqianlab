const $ = selector => document.querySelector(selector)
const dateFormat = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })
function updateClock() {
  const now = new Date()
  $('time').textContent = now.toTimeString().slice(0, 5)
  $('#date').textContent = dateFormat.format(now)
}
updateClock()
setInterval(updateClock, 1000)

function setEngine() {
  $('#search').action = $('select').value
  $('#search input').name = $('select').value.includes('baidu.com') ? 'wd' : 'q'
}
$('select').onchange = setEngine
window.addEventListener('pageshow', setEngine)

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

function openEditor(index) {
  editing = index
  const item = favorites[index]
  $('#title').textContent = item ? '编辑收藏' : '添加收藏'
  $('#remove').hidden = !item
  label.value = item?.label || ''
  url.value = item?.url || ''
  url.setCustomValidity('')
  dialog.showModal()
  label.focus()
}

function render() {
  const list = $('#favorites')
  list.replaceChildren($('#add'))
  favorites.forEach((item, index) => {
    const card = document.createElement('div')
    const link = document.createElement('a')
    link.href = item.url
    link.textContent = item.label
    link.title = item.label
    const edit = document.createElement('button')
    edit.textContent = '编辑'
    edit.setAttribute('aria-label', '编辑 ' + item.label)
    edit.onclick = () => openEditor(index)
    card.append(link, edit)
    list.insertBefore(card, $('#add'))
  })
}

function save(next) {
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    alert('保存失败，请检查浏览器的存储权限和可用空间。')
    return
  }
  favorites = next
  dialog.close()
  render()
}

$('#add').onclick = () => openEditor(favorites.length)
$('#cancel').onclick = () => dialog.close()
$('#remove').onclick = () => {
  if (confirm('确定删除这条收藏吗？')) save(favorites.filter((_, i) => i !== editing))
}
url.oninput = () => url.setCustomValidity('')
editor.onsubmit = event => {
  event.preventDefault()
  if (!validUrl(url.value)) {
    url.setCustomValidity('请输入不含账号和密码的 HTTP 或 HTTPS 网址')
    url.reportValidity()
    return
  }
  const next = favorites.slice()
  next[editing] = { label: label.value.trim(), url: url.value }
  save(next)
}

try {
  const saved = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(saved) || !saved.every(item =>
    typeof item?.label === 'string' && typeof item.url === 'string' && validUrl(item.url)
  )) throw new Error('Invalid bookmarks')
  favorites = saved
  render()
} catch {
  $('#add').disabled = true
  $('#status').textContent = '无法读取本地收藏，请检查浏览器权限或网站数据。'
}
