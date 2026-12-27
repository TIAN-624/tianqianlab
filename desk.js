(() => {
  const engines = {
    baidu: ['https://www.baidu.com/s', 'wd'],
    google: ['https://www.google.com/search', 'q'],
    bing: ['https://www.bing.com/search', 'q'],
    scholar: ['https://scholar.google.com/scholar', 'q'],
    ieee: ['https://ieeexplore.ieee.org/search/searchresult.jsp', 'queryText'],
    lcsc: ['https://so.szlcsc.com/global.html', 'k']
  }
  const form = document.querySelector('#search')
  const engine = form.querySelector('select')
  const field = form.querySelector('input')
  const submit = form.querySelector('button span')
  const menu = document.querySelector('#menu')
  const choice = document.querySelector('#choice')
  const aliases = { vpn: 'campus', wos: 'clarivate', zotero: 'zotero', lc: 'chip', carsi: 'carsi', 校外: 'carsi' }
  const narrow = window.matchMedia('(max-width: 420px)')
  let composing = false
  const preference = 'tql.engine.v1'
  const prefix = 'tql.pin.v1.'

  function read(key) {
    try { return localStorage.getItem(key) } catch { return null }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, value)
      return true
    } catch {
      alert('当前浏览器无法保存设置，请检查存储权限。')
      return false
    }
  }

  // Only clean citation boundaries. Ordinary searches keep their original text.
  function citationStart(value) {
    return value.replace(/^[\s\u200B-\u200D\u2060“‘"'《【「『（(<\[]+/, '')
  }

  // Trim citation punctuation without removing balanced suffixes such as (2024).
  function citation(value) {
    const pairs = { ')': '(', ']': '[', '}': '{', '）': '（', '】': '【', '>': '<' }
    let text = citationStart(value)
    while (text) {
      text = text.replace(/[\s\u200B-\u200D\u2060。，、；：！？,.;:!?”’"'》」』]+$/, '')
      const close = text.at(-1)
      const open = pairs[close]
      if (!open || text.split(close).length <= text.split(open).length) break
      text = text.slice(0, -1).trimEnd()
    }
    return text
  }

  // Only a complete DOI or an exact resolver address can override the engine.
  function destination(text) {
    // Match width variants only in the label, never normalize the DOI suffix.
    const start = citationStart(text)
    const label = start.match(/^[dｄ][oｏ][iｉ][\s\u200B-\u200D\u2060]*(?:[:：]|(?=10\.))/i)
    const value = citation(start.slice(label?.[0].length ?? 0))
    const match = value.match(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\/([^?#]+)(?:[?#].*)?$/i)
    let doi = value
    if (match) {
      try { doi = citation(decodeURIComponent(match[1])) } catch { return null }
    }
    if (/^10\.\d{4,9}\/[^/\s\\\x00-\x1f][^\s\\\x00-\x1f]*$/i.test(doi) &&
        !doi.split('/').some(part => part === '.' || part === '..')) {
      return 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/')
    }
    if (label || match || /^(?:(?:https?:\/\/)?(?:dx\.)?doi\.org|10[.．](?:\d{4,}$|\d+[/／]|[a-z]+[/／]))/i.test(value) ||
        /^(?:javascript|data|file|vbscript|blob|ftp|mailto):|^(?!https?:)[a-z][\w+.-]*:\/\//i.test(text)) return null
    if (/^https?:/i.test(text)) {
      try {
        const address = new URL(text)
        if (!/^https?:\/\/[^/\s]/i.test(text) || address.username || address.password) return null
      } catch { return null }
    }
    return searchUrl(engine.value, text)
  }

  function searchUrl(name, text) {
    const [base, param] = engines[name]
    const url = new URL(base)
    url.searchParams.set(param, text)
    return url.href
  }

  function preview() {
    const text = field.value.trim()
    const target = destination(text)
    field.setCustomValidity(!target ? '请检查 DOI 或输入搜索关键词' : text ? '' : '请输入搜索内容')
    submit.textContent = !target ? '请检查' : target.startsWith('https://doi.org/') ? '打开 DOI' : '搜索'
    field.placeholder = narrow.matches ? '关键词或型号' :
      engine.value === 'lcsc' ? '元件型号或关键词' : '搜索关键词或元件型号'
  }
  narrow.addEventListener('change', preview)

  function restoreEngine() {
    const saved = read(preference)
    if (Object.hasOwn(engines, saved)) engine.value = saved
    preview()
  }
  engine.onchange = () => {
    write(preference, engine.value)
    preview()
  }
  // A shortcut is a suggestion. Only a click or an explicit selection overrides search.
  function selectChoice(selected) {
    choice.setAttribute('aria-selected', String(selected))
    if (selected) field.setAttribute('aria-activedescendant', choice.id)
    else field.removeAttribute('aria-activedescendant')
  }

  function closeMenu() {
    menu.hidden = true
    field.setAttribute('aria-expanded', 'false')
    selectChoice(false)
  }

  function suggest() {
    closeMenu()
    preview()
    const key = field.value.trim().toLowerCase()
    if (composing || !Object.hasOwn(aliases, key)) return
    const link = document.getElementById(aliases[key])
    choice.href = link.href
    choice.querySelector('img').src = link.querySelector('img').src
    choice.querySelector('span').textContent = link.textContent
    menu.hidden = false
    field.setAttribute('aria-expanded', 'true')
  }

  field.oninput = field.onfocus = suggest
  field.addEventListener('compositionstart', () => { composing = true; closeMenu() })
  field.addEventListener('compositionend', () => { composing = false; suggest() })
  choice.onclick = closeMenu
  function dismissOutside(event) {
    if (!menu.hidden && event.target !== field && !menu.contains(event.target)) closeMenu()
  }
  document.addEventListener('focusin', dismissOutside)
  document.addEventListener('pointerdown', dismissOutside)
  document.addEventListener('keydown', event => {
    if (composing || event.isComposing || event.keyCode === 229 ||
        event.metaKey || event.altKey || event.ctrlKey || event.defaultPrevented) return
    if (event.key === '/' && !document.querySelector('dialog[open]') &&
        !event.target.matches('input, textarea, select') && !event.target.isContentEditable) {
      event.preventDefault()
      field.focus()
      field.select()
    }
    if (event.target !== field || menu.hidden) return
    if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      selectChoice(event.key === 'ArrowDown')
    } else if (event.key === 'Enter' && choice.getAttribute('aria-selected') === 'true') {
      event.preventDefault()
      choice.click()
    }
  })

  form.onsubmit = event => {
    event.preventDefault()
    if (composing) return
    closeMenu()
    preview()
    if (field.reportValidity()) window.open(destination(field.value.trim()), '_blank', 'noopener,noreferrer')
  }

  function lookupPart(datasheet) {
    const query = field.value.trim()
    if (!query) {
      field.focus()
      field.setCustomValidity('请先输入元件型号')
      field.reportValidity()
      return
    }
    const url = datasheet ? searchUrl('bing', query + ' datasheet filetype:pdf') : searchUrl('lcsc', query)
    window.open(url, '_blank', 'noopener,noreferrer')
  }
  document.querySelector('#lc').onclick = () => lookupPart(false)
  document.querySelector('#sheet').onclick = () => lookupPart(true)
  document.querySelector('.actions').hidden = false

  const quick = document.querySelector('#quick')
  const choices = document.querySelector('#choices')
  const manage = document.querySelector('#manage')
  const groups = [...document.querySelectorAll('#groups > div')]
  const tools = [...document.querySelectorAll('#groups a')].map(link => {
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    const box = document.createElement('input')
    box.type = 'checkbox'
    const label = document.createElement('label')
    label.append(box, link.textContent)
    choices.append(label)
    const key = prefix + link.id
    box.onchange = () => {
      write(key, String(box.checked))
      arrange()
    }
    return { link, box, key, group: link.parentElement }
  })

  function arrange() {
    const pins = []
    for (const { link, box, key, group } of tools) {
      const saved = read(key)
      box.checked = saved === null ? link.hasAttribute('data-rank') : saved === 'true'
      if (box.checked) pins.push(link)
      else group.append(link)
    }
    pins.sort((a, b) => (a.dataset.rank ?? 99) - (b.dataset.rank ?? 99))
    quick.replaceChildren(...pins)
    quick.hidden = !pins.length
    for (const group of groups) group.hidden = !group.querySelector('a')
    document.querySelector('#groups').hidden = groups.every(group => group.hidden)
  }

  manage.onclick = () => {
    choices.hidden = !choices.hidden
    manage.setAttribute('aria-expanded', String(!choices.hidden))
    manage.textContent = choices.hidden ? '调整常用' : '完成'
  }
  window.addEventListener('storage', event => {
    if (!event.key || event.key.startsWith(prefix)) arrange()
    if (!field.value && (!event.key || event.key === preference)) restoreEngine()
  })
  window.addEventListener('pageshow', () => {
    restoreEngine()
    arrange()
  })
  restoreEngine()
  arrange()
})()
