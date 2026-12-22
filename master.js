'use strict'
// Режим мастера: Элеонора меняет тексты, фото, каталог и списки и публикует их на сайт.
const MASTER_URL = 'https://script.google.com/macros/s/AKfycbzxWvhdpRs0RUZyOLzS1qlRWhELHaV1mktx2Xclhr_k3tKckqXKUELw9zhvzTd6WQXd/exec'

;(() => {
  const key = 'sweet-ellie-master-v1' + (MASTER_URL ? '' : '-demo')
  const sessionKey = key + '-session'
  let token, db, base, files = {}, busy = false, writingFailed = false
  let pending = Promise.resolve(), messageTimer
  const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')

  // Описание всех списков сайта: какие поля у записи и как она называется в меню.
  const LISTS = {
    items:{title:'Товары каталога',one:'товар',add:'Добавить товар',fields:[
      ['img','Фото','photo'],['name','Название'],['cat','Категория','cat'],
      ['price','Цена, как на сайте','text','Например: от 1 500 ₽ или 1 800 ₽ / кг'],
      ['old','Старая цена, будет зачёркнута (можно оставить пустой)'],['desc','Описание','long'],
      ['hit','Метка «Часто берут» на фото','check'],['top','Показывать в первых карточках, до кнопки «Весь каталог»','check']],
      label:r=>r.name+(r.price?' · '+r.price:''),img:r=>r.img,need:['img','name']},
    cats:{title:'Категории каталога',one:'категорию',add:'Добавить категорию',fields:[['name','Название кнопки']],label:r=>r.name,need:['name']},
    gallery:{title:'Фото работ',one:'фото',add:'Добавить фото',fields:[['img','Фото','photo']],label:(r,i)=>'Фото '+(i+1),img:r=>r.img,need:['img']},
    reviews:{title:'Отзывы',one:'отзыв',add:'Добавить отзыв',fields:[
      ['name','Имя или подпись'],['sub','Строка под именем: повод или дата'],['text','Текст отзыва','long'],
      ['img','Фото к отзыву (необязательно)','photo'],['big','Крупный отзыв на розовом фоне','check']],
      label:r=>[r.name,r.text.slice(0,50)].filter(Boolean).join(' · '),img:r=>r.img,need:['name','text']},
    faq:{title:'Частые вопросы',one:'вопрос',add:'Добавить вопрос',fields:[['q','Вопрос'],['a','Ответ','long']],label:r=>r.q,need:['q','a']},
    fills:{title:'Начинки тортов',one:'начинку',add:'Добавить начинку',fields:[['name','Название'],['text','Описание','long']],label:r=>r.name,need:['name']},
    occ:{title:'Кому дарят',one:'карточку',add:'Добавить карточку',fields:[['name','Заголовок'],['text','Текст','long']],label:r=>r.name,need:['name']},
    stories:{title:'Истории вверху сайта',one:'историю',add:'Добавить историю',fields:[['name','Подпись под кружочком']],
      label:r=>r.name+' · фото: '+r.imgs.split(' ').filter(Boolean).length,img:r=>r.imgs.split(' ')[0],need:['name','imgs']},
    cakes:{title:'Торты в расчёте по гостям',one:'торт',add:'Добавить торт',fields:[
      ['name','Название'],['price','Цена за кг, ₽','price'],['min','Минимальный вес, кг (можно оставить пустым)','price']],
      label:r=>r.name+(r.price?' · '+r.price+' ₽ за кг':''),need:['name','price']}
  }

  function el(tag, text, cls) {
    const node = document.createElement(tag)
    if (text != null) node.textContent = text
    if (cls) node.className = cls
    return node
  }
  function button(label, fn, cls) {
    const b = el('button',label,cls)
    b.type = 'button'
    b.onclick = fn
    return b
  }
  const ui = el('div',null,'master-ui')
  const sheet = el('section',null,'master-sheet')
  sheet.setAttribute('role','dialog')
  sheet.setAttribute('aria-labelledby','master-title')
  const bar = el('div',null,'master-bar')
  const counter = el('span')
  const publish = button('Опубликовать на сайте',save,'master-primary')
  const status = el('div',null,'master-status')
  status.setAttribute('role','status')
  const tools = el('div',null,'master-tools')
  tools.append(button('Меню',menuPage),button('Справка',help),button('Выйти',exit))
  bar.append(tools,counter,publish)
  sheet.hidden = bar.hidden = true
  ui.append(sheet,status,bar)
  document.body.append(ui)

  // При открытой экранной клавиатуре панель остаётся над ней.
  function fitViewport() {
    const view = window.visualViewport
    if (!view || view.scale!==1) return
    ui.style.setProperty('--master-height',view.height+'px')
    ui.style.bottom = Math.max(0,innerHeight-view.height-view.offsetTop)+'px'
  }
  window.visualViewport?.addEventListener('resize',fitViewport)
  window.visualViewport?.addEventListener('scroll',fitViewport)
  fitViewport()

  function message(text,keep=false) {
    clearTimeout(messageTimer)
    status.textContent = text
    if (!keep) messageTimer = setTimeout(()=>status.textContent='',6000)
  }
  function lockPage(locked) {
    for (const child of document.body.children) if (child !== ui) child.inert = locked
    document.documentElement.classList.toggle('master-locked',locked)
  }
  function close() {
    if (busy) return
    sheet.hidden = true
    sheet.replaceChildren()
    lockPage(false)
    if (!editor && location.hash==='#master') history.replaceState(null,'',location.pathname+location.search)
  }
  function page(title,back) {
    const top = el('div',null,'master-top')
    const heading = el('h2',title)
    heading.id = 'master-title'
    heading.tabIndex = -1
    if (back) top.append(button('Назад',back))
    top.append(heading,button('Закрыть',close))
    const body = el('div',null,'master-body')
    sheet.replaceChildren(top,body)
    sheet.hidden = false
    lockPage(true)
    heading.focus({preventScroll:true})
    fitViewport()
    return body
  }
  ui.onclick = e=>{if(e.target===ui)close()}
  document.addEventListener('keydown',e=>{if(e.key==='Escape' && !sheet.hidden)close()})

  // Фото храним отдельно от текста, чтобы при вводе каждой буквы не переписывать мегабайты.
  function openDB() {
    return new Promise((resolve,reject)=>{
      const req = indexedDB.open(key,1)
      req.onupgradeneeded = ()=>req.result.createObjectStore('editor')
      req.onerror = ()=>reject(req.error)
      req.onsuccess = ()=>resolve(req.result)
    })
  }
  function readDraft() {
    return new Promise((resolve,reject)=>{
      const tx = db.transaction('editor'), store = tx.objectStore('editor')
      const meta = store.get('meta'), photos = store.get('photos')
      tx.oncomplete = ()=>resolve({...meta.result,files:photos.result || {}})
      tx.onabort = ()=>reject(tx.error)
    })
  }
  function storeDraft(withPhotos=false) {
    pending = new Promise((resolve,reject)=>{
      const tx = db.transaction('editor','readwrite'), store = tx.objectStore('editor')
      store.put({site,base},'meta')
      if (withPhotos || writingFailed) store.put(files,'photos')
      tx.oncomplete = resolve
      tx.onabort = ()=>reject(tx.error)
    }).then(()=>{writingFailed=false}).catch(()=>{
      writingFailed = true
      message('Мало места или недоступна память браузера. Не закрывайте страницу, правки остались только на экране.',true)
    })
  }
  function referenced(data=site) {
    return new Set([...Object.values(data.photos),...data.items.map(r=>r.img),...data.gallery.map(r=>r.img),
      ...data.reviews.map(r=>r.img),...(data.stories||[]).flatMap(r=>String(r.imgs||'').split(' '))].filter(Boolean))
  }
  function changes() {
    let count = 0
    for (const k of ['texts','contacts','photos','prices','show']) {
      for (const name in site[k]) if (site[k][name] !== base[k][name]) count++
    }
    for (const k in LISTS) {
      const was = new Map(base[k].map(row=>[row.id,row]))
      for (const row of site[k]) {
        if (JSON.stringify(row)!==JSON.stringify(was.get(row.id))) count++
        was.delete(row.id)
      }
      count += was.size
      const ids = site[k].map(row=>row.id)
      if (!was.size && ids.length===base[k].length && ids.some((id,i)=>id!==base[k][i].id)) count++
    }
    return count
  }
  function updateCount() {
    counter.textContent = 'Не опубликовано: '+changes()
  }
  function changed(withPhotos=false) {
    const paths = referenced()
    for (const path in files) if (!paths.has(path)) {
      delete files[path]
      withPhotos = true
    }
    updateCount()
    storeDraft(withPhotos)
  }
  async function api(data) {
    const res = await fetch(MASTER_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify(data),signal:AbortSignal.timeout(120000)})
    if (!res.ok) throw Error()
    return res.json()
  }
  async function enter() {
    db = await openDB()
    const draft = await readDraft()
    // После публикации Pages ещё пару минут может отдавать прошлую версию.
    const restore = draft.site && (draft.site.rev>original.rev ||
      JSON.stringify(draft.site)!==JSON.stringify(draft.base))
    site = restore ? draft.site : structuredClone(original)
    base = restore ? draft.base : original
    files = restore ? draft.files : {}
    for (const obj of [site,base]) if (!Array.isArray(obj.stories)) obj.stories = structuredClone(original.stories || [])
    for (const obj of [site,base]) for (const k of ['texts','contacts']) for (const n in original[k]) if (!(n in obj[k])) obj[k][n] = original[k][n]
    if (site.rev===original.rev) {
      for (const path of referenced(original)) delete files[path]
    }
    sessionStorage.setItem(sessionKey,token)
    photoURL = path=>files[path] ? 'data:image/jpeg;base64,'+files[path] : path
    editor = {preview:id=>window.openStory?.(id),edit:(k,id)=>{const row = site[k].find(r=>r.id===id); if (row) edit(k,row)}}
    document.body.classList.add('master-active')
    renderSite()
    inlineEditing()
    addTools()
    updateCount()
    bar.hidden = false
    close()
    if (site.rev<original.rev) message('Сайт уже обновили с другого устройства. В меню можно сбросить старый черновик.',true)
    else message('Нажмите на любой текст или фото, чтобы изменить. Готово? Кнопка «Опубликовать на сайте».')
  }
  function login() {
    const body = page('Вход для мастера')
    const form = el('form'), label = el('label','Пароль мастера'), input = el('input')
    input.type = 'password'
    input.required = !!MASTER_URL
    input.autocomplete = 'current-password'
    const submit = el('button','Войти','master-primary')
    if (!MASTER_URL) body.append(el('p','Это демо. Нажмите «Войти» без пароля. Правки видны только на этом устройстве.'))
    label.append(input)
    form.append(label,submit)
    body.append(form)
    form.onsubmit = async e=>{
      e.preventDefault()
      submit.disabled = true
      try {
        const res = MASTER_URL ? await api({a:'login',pw:input.value}) : {ok:true,token:'demo'}
        if (!form.isConnected) return
        if (!res.ok) return message(res.err==='locked'?'Слишком много попыток. Повторите через 15 минут.':res.err==='not_configured'?'Вход ещё не настроен.':'Неверный пароль.')
        input.value = ''
        token = res.token
        await enter()
      } catch { message(token?'Разрешите хранение данных в браузере.':'Не удалось войти. Проверьте интернет.') }
      finally { submit.disabled = false }
    }
  }
  async function start() {
    if (editor) return menuPage()
    try {
      token = sessionStorage.getItem(sessionKey)
      if (token && (!MASTER_URL || (await api({a:'check',token})).ok)) return await enter()
    } catch {}
    token = null
    login()
  }
  async function exit() {
    if (busy) return
    await pending
    if (writingFailed && !confirm('Черновик не сохранился. Выйти и потерять правки?')) return
    sessionStorage.removeItem(sessionKey)
    history.replaceState(null,'',location.pathname+location.search)
    location.reload()
  }
  function inlineEditing() {
    for (const node of $$('[data-t],[data-c]')) {
      const contact = node.dataset.c
      const obj = contact ? site.contacts : site.texts
      const name = contact || node.dataset.t
      node.setAttribute('contenteditable','plaintext-only')
      if (node.contentEditable!=='plaintext-only') {
        node.contentEditable = 'true'
        node.onpaste = e=>{
          e.preventDefault()
          document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))
        }
      }
      node.ondrop = e=>e.preventDefault()
      node.onkeydown = e=>{
        if (e.key==='Enter' && !e.isComposing) { e.preventDefault();node.blur() }
      }
      node.oninput = ()=>{
        obj[name] = node.innerText.replace(/[\r\n]+/g,' ')
        if (contact) renderContacts()
        changed()
      }
      node.onblur = ()=>{node.textContent = obj[name]}
    }
    // Ссылки и кнопки на странице в режиме мастера никуда не ведут, а дают править свой текст.
    for (const a of $$('header a,main a,footer a,.hero__btns a')) a.addEventListener('click',e=>{
      if (!editor) return
      e.preventDefault()
      if (a.id==='master-open') return menuPage()
      if (e.target.closest('[contenteditable]')) return
      ;(a.matches('[data-t],[data-c]') ? a : a.querySelector('[data-t],[data-c]'))?.focus()
    })
    for (const img of $$('[data-p]')) img.onclick = e=>{e.preventDefault();photo(site.photos,img.dataset.p)}
  }
  function bar2(where,buttons,cls='') {
    const box = el('div',null,'master-inline '+cls)
    for (const [label,fn,c] of buttons) box.append(button(label,fn,c))
    where.before(box)
  }
  function addTools() {
    bar2($('#stories'),[['Добавить историю',()=>add('stories'),'master-primary'],['Все истории',()=>list('stories')]])
    bar2($('#tabs'),[['Добавить товар',()=>add('items'),'master-primary'],['Все товары',()=>list('items')],['Категории',()=>list('cats')]])
    bar2($('#occ'),[['Карточки «Кому дарят»',()=>list('occ')]])
    bar2($('.kozuli__act'),[['Цены козуль в расчёте',prices]],'master-inline--left')
    bar2($('#fills'),[['Начинки',()=>list('fills')]],'master-inline--left')
    bar2($('#cakeTypes'),[['Торты и цены за кг',()=>list('cakes')]],'master-inline--left')
    bar2($('#gal'),[['Добавить фото',addPhotos,'master-primary'],['Все фото работ',()=>list('gallery')]])
    bar2($('#revs'),[['Добавить отзыв',()=>add('reviews'),'master-primary'],['Все отзывы',()=>list('reviews')]])
    bar2($('#faq'),[['Добавить вопрос',()=>add('faq'),'master-primary'],['Все вопросы',()=>list('faq')]])
  }

  function setBusy(value) {
    busy = value
    sheet.inert = bar.inert = value
    if (sheet.hidden) lockPage(value)
  }
  async function compress(file) {
    const source = new Image()
    const src = URL.createObjectURL(file)
    try {
      source.src = src
      await source.decode()
      const ratio = Math.min(1,1600/Math.max(source.naturalWidth,source.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1,Math.round(source.naturalWidth*ratio))
      canvas.height = Math.max(1,Math.round(source.naturalHeight*ratio))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(source,0,0,canvas.width,canvas.height)
      for (const q of [.86,.76,.62]) {
        const b64 = canvas.toDataURL('image/jpeg',q).split(',')[1]
        if (b64 && b64.length<=3000000) return b64
      }
      throw Error()
    } finally { URL.revokeObjectURL(src) }
  }
  function pickFiles(multiple,fn,done) {
    const input = el('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.multiple = multiple
    input.onchange = async ()=>{
      if (!input.files.length || busy) return
      setBusy(true)
      message('Готовим фото…',true)
      let ok = 0
      try {
        for (const file of [...input.files].slice(0,20)) {
          try {
            const path = 'img/u/'+uid()+'.jpg'
            files[path] = await compress(file)
            fn(path)
            ok++
          } catch {}
        }
        changed(true)
        renderSite()
        message(ok ? (ok>1 ? 'Добавлено фото: '+ok : 'Фото готово') : 'Не удалось открыть фото. Попробуйте JPG или PNG.')
      } finally { setBusy(false); done?.() }
    }
    input.click()
  }
  function photo(row,name,preview) {
    pickFiles(false,path=>{
      row[name] = path
      if (preview) { preview.hidden = false;preview.src = photoURL(path) }
    })
  }
  function addPhotos() {
    pickFiles(true,path=>site.gallery.unshift({id:uid(),img:path}))
  }
  function photoButton(body,row,name,label) {
    const img = el('img')
    img.alt = ''
    img.hidden = !row[name]
    if (row[name]) img.src = photoURL(row[name])
    const b = button(label,()=>photo(row,name,img),'master-row')
    b.prepend(img)
    body.append(b)
    return img
  }
  function field(body,label,row,name,refresh,type='text',hint) {
    if (type==='check') {
      const wrap = el('label',null,'master-check'), input = el('input')
      input.type = 'checkbox'
      input.checked = !!row[name]
      input.onchange = ()=>{row[name] = input.checked;refresh?.();changed()}
      wrap.append(input,label)
      body.append(wrap)
      return input
    }
    const wrap = el('label',label)
    const options = Array.isArray(type)
    const input = el(options?'select':type==='long'?'textarea':'input')
    if (options) for (const item of type) input.add(new Option(item.name,item.id))
    else if (type==='price') {
      input.inputMode = 'numeric'
      input.maxLength = 9
    } else if (type==='long') input.rows = 4
    else input.type = type
    if (hint) input.placeholder = hint
    input.value = row[name] ?? ''
    input[options?'onchange':'oninput'] = ()=>{
      if (type==='price') input.value = input.value.replace(/[^\d.,]/g,'').slice(0,6)
      row[name] = input.value
      refresh?.()
      changed()
    }
    wrap.append(input)
    body.append(wrap)
    return input
  }
  function menuPage() {
    const body = page('Режим мастера')
    body.append(el('p','Тексты и фото меняются прямо на странице: нажмите на них. Здесь всё остальное.'))
    body.append(button('Пригласить друзей',()=>{ close(); openInvite() }))
    const grid = el('div',null,'master-options')
    for (const k of ['stories','items','cats','gallery','reviews','faq','fills','cakes','occ']) grid.append(button(LISTS[k].title,()=>list(k)))
    grid.append(button('Цены козуль',prices),button('Контакты',contacts),button('Все тексты',texts),button('Главные фото',mainPhotos))
    body.append(grid)
    field(body,'Показывать новогодний блок с товарами категории «Новый год»',site.show,'ny',renderCards,'check')
    body.append(button('Как пользоваться',help))
    if (changes()) body.append(button('Отменить все неопубликованные правки',async()=>{
      if (!confirm('Отменить все неопубликованные изменения на этом устройстве?')) return
      const latest = base.rev>original.rev ? base : original
      site = structuredClone(latest)
      base = latest
      changed(true)
      await pending
      if (!writingFailed) location.reload()
    },'master-delete'))
  }
  function help() {
    const body = page('Как пользоваться',menuPage)
    for (const [label,tip] of [
      ['Текст','Нажмите на любой текст на странице (он обведён пунктиром) и напишите свой. Enter — готово.'],
      ['Фото','Нажмите на фото на странице и выберите снимок из галереи телефона. Размер уменьшится сам.'],
      ['Новый товар','В каталоге кнопка «Добавить товар»: фото, название, цена, категория. Новый товар встаёт первым.'],
      ['Истории','Кружочки вверху сайта, как в ВК. Нажмите на кружочек: можно поменять подпись, добавить фото (сразу несколько), поменять порядок или убрать фото. Первое фото видно в кружочке. Новая история: кнопка «Добавить историю».'],
      ['Фото работ','В блоке «Работы» кнопка «Добавить фото», можно выбрать сразу несколько. Новые фото встают первыми.'],
      ['Изменить или удалить','Нажмите на товар, отзыв, вопрос или фото работы. Там же кнопки «Выше», «Ниже» и «Удалить».'],
      ['Публикация','Пока вы не нажали «Опубликовать на сайте», правки видны только вам на этом телефоне. После публикации все увидят их через 1–2 минуты.']
    ]) body.append(el('strong',label),el('p',tip))
    if (!MASTER_URL) body.append(el('p','В демо публикация отключена.'))
  }
  function contacts() {
    const body = page('Контакты',menuPage)
    field(body,'Телефон',site.contacts,'phone',renderContacts,'tel')
    field(body,'Ссылка «Написать в ВК»',site.contacts,'message',renderContacts,'url')
    field(body,'Ссылка на группу ВКонтакте',site.contacts,'vk',renderContacts,'url')
    field(body,'Ссылка на профиль MAX (можно оставить пустой, тогда кнопки не будет)',site.contacts,'max',renderContacts,'url')
  }
  function prices() {
    const body = page('Цены козуль в расчёте',menuPage)
    body.append(el('p','По этим ценам сайт считает сумму, когда выбирают козули на вес. Цифры в карточках блока меняются нажатием на них.'))
    field(body,'Без росписи, ₽ за кг',site.prices,'kozPlain',renderPicked,'price')
    field(body,'Расписные, ₽ за кг',site.prices,'kozPaint',renderPicked,'price')
  }
  function mainPhotos() {
    const body = page('Главные фото',menuPage)
    const names = {hero:'Большое фото наверху',elli:'Круглое фото Элеоноры',about:'Фото в блоке о себе',koz1:'Козули, большое фото',koz2:'Козули, второе фото',koz3:'Козули, третье фото'}
    for (const k in names) photoButton(body,site.photos,k,names[k])
  }
  function texts() {
    const body = page('Все тексты',menuPage)
    body.append(el('p','То же можно менять прямо на странице. Здесь ещё заголовок вкладки браузера и описание для поиска.'))
    const labels = {title:'Заголовок вкладки браузера',desc:'Описание сайта для поиска',calcNote:'Подсказка под расчётом торта',allBtn:'Кнопка «Весь каталог»'}
    for (const k in site.texts) {
      const t = original.texts[k] || site.texts[k]
      field(body,labels[k] || t.slice(0,60)+(t.length>60?'…':''),site.texts,k,renderTexts,t.length>70?'long':'text')
    }
  }
  function list(k) {
    const L = LISTS[k]
    const body = page(L.title,menuPage)
    body.append(button(L.add,()=>k==='gallery'?addPhotos():add(k),'master-primary'))
    if (k==='cats') body.append(el('p','Категория «Новый год» показывается ещё и отдельным праздничным блоком. Пустые категории посетители не видят.'))
    if (k==='gallery') {
      const grid = el('div',null,'master-photos')
      site.gallery.forEach(row=>{
        const b = button('',()=>edit(k,row))
        const img = el('img')
        img.src = photoURL(row.img)
        img.alt = ''
        img.loading = 'lazy'
        b.append(img)
        b.setAttribute('aria-label','Фото')
        grid.append(b)
      })
      return body.append(grid)
    }
    site[k].forEach((row,i)=>{
      const b = button(L.label(row,i) || 'Без названия',()=>edit(k,row),'master-row')
      const src = L.img?.(row)
      if (src) {
        const img = el('img')
        img.src = photoURL(src)
        img.alt = ''
        img.loading = 'lazy'
        b.prepend(img)
      }
      body.append(b)
    })
  }
  function blank(k) {
    const row = {id:uid()}
    for (const [name,,type] of LISTS[k].fields) row[name] = type==='check' ? false : ''
    if (k==='stories') row.imgs = ''
    if (k==='items') Object.assign(row,{cat:filter!=='all' ? filter : site.cats[0]?.id || '',top:true})
    return row
  }
  function add(k) {
    if (k==='items' && !site.cats.length) return message('Сначала добавьте категорию.')
    const row = blank(k)
    if (k==='items' || k==='reviews' || k==='stories') site[k].unshift(row)
    else site[k].push(row)
    renderSite()
    changed()
    edit(k,row)
  }
  function edit(k,row) {
    const L = LISTS[k], rows = site[k], index = rows.indexOf(row)
    const body = page(L.title,()=>list(k))
    const redraw = ()=>{ if (k==='cats') renderTabs(); renderCards(); renderLists(); renderStories() }
    for (const [name,label,type,hint] of L.fields) {
      if (type==='photo') photoButton(body,row,name,row[name] ? 'Заменить фото' : label)
      else if (type==='cat') field(body,label,row,name,redraw,site.cats)
      else field(body,label,row,name,redraw,type,hint)
    }
    if (k==='stories') storyPhotos(body,row,redraw)
    if (k==='reviews' && row.img) body.append(button('Убрать фото у отзыва',()=>{row.img='';changed();redraw();edit(k,row)}))
    const actions = el('div',null,'master-options')
    for (const [label,step] of [['Выше',-1],['Ниже',1]]) {
      const to = index+step
      const b = button(label,()=>{
        ;[rows[index],rows[to]] = [rows[to],rows[index]]
        changed()
        redraw()
        edit(k,row)
      })
      b.disabled = !rows[to]
      actions.append(b)
    }
    body.append(actions)
    if (k==='items') body.append(button('Посмотреть на сайте',()=>{close();openItem(row.id)}))
    body.append(button('Готово',()=>list(k),'master-primary'),button('Удалить '+L.one,()=>{
      if (k==='cats' && site.items.some(g=>g.cat===row.id)) {
        return message('Сначала перенесите товары из этой категории в другую.')
      }
      if (!confirm('Удалить '+L.one+'?')) return
      rows.splice(rows.indexOf(row),1)
      changed()
      redraw()
      list(k)
    },'master-delete'))
  }
  function storyPhotos(body,row,redraw) {
    const ph = ()=>String(row.imgs||'').split(' ').filter(Boolean)
    const set = list=>{ row.imgs = list.join(' '); changed(); redraw(); edit('stories',row) }
    body.append(el('p','Фото истории по порядку. Первое фото видно в кружочке. Каждое фото показывается 5 секунд.'))
    body.append(button('Добавить фото в историю',()=>pickFiles(true,path=>{ row.imgs = [...ph(),path].join(' ') },()=>edit('stories',row)),'master-primary'))
    const grid = el('div',null,'master-story')
    ph().forEach((path,i,all)=>{
      const cell = el('div'), img = el('img')
      img.src = photoURL(path)
      img.alt = ''
      img.loading = 'lazy'
      const acts = el('div')
      const mv = (label,to)=>{ const b = button(label,()=>{ const l = ph(); [l[i],l[to]] = [l[to],l[i]]; set(l) }); b.disabled = to<0 || to>=all.length; return b }
      const rm = button('✕',()=>{
        if (all.length===1) return message('В истории должно остаться хотя бы одно фото. Или удалите всю историю.')
        if (!confirm('Убрать это фото из истории?')) return
        const l = ph(); l.splice(i,1); set(l)
      })
      rm.setAttribute('aria-label','Убрать фото')
      acts.append(mv('←',i-1),mv('→',i+1),rm)
      cell.append(img,el('span',i ? 'Фото '+(i+1) : 'В кружочке'),acts)
      grid.append(cell)
    })
    body.append(grid)
    body.append(button('Посмотреть историю',()=>{ close(); editor.preview(row.id) }))
  }
  function valid() {
    for (const k in LISTS) {
      for (const row of site[k]) {
        const miss = LISTS[k].need.find(n=>!String(row[n] || '').trim())
        if (miss) {
          edit(k,row)
          const label = (LISTS[k].fields.find(f=>f[0]===miss) || [,'фото'])[1]
          message('Заполните поле: '+label+'. Или удалите эту запись.')
          return false
        }
      }
    }
    if (site.items.some(r=>!site.cats.some(c=>c.id===r.cat))) {
      edit('items',site.items.find(r=>!site.cats.some(c=>c.id===r.cat)))
      message('Выберите категорию товара.')
      return false
    }
    const c = site.contacts
    if (!/^[78]?\d{10}$/.test(c.phone.replace(/\D/g,'')) || !/^\+?[\d\s()-]+$/.test(c.phone) ||
        [c.vk,c.message,...(c.max?[c.max]:[])].some(v=>!/^https:\/\/[^/\s]+(?:\/\S*)?$/i.test(v))) {
      contacts()
      message('Проверьте телефон и ссылки. Ссылки начинаются с https://')
      return false
    }
    return true
  }
  async function save() {
    if (busy) return
    if (!MASTER_URL) return message('В демо публикация отключена.')
    if (!changes()) return message('Все правки уже опубликованы.')
    if (!valid()) return
    setBusy(true)
    message('Публикуем, не закрывайте страницу…',true)
    try {
      const published = referenced(base)
      const result = await api({a:'save',base:site.rev,token,data:site,
        files:Object.entries(files).filter(([path])=>!published.has(path)).map(([path,b64])=>({path,b64}))})
      if (!result.ok) {
        const errors = {
          auth:'Вход истёк. Нажмите «Выйти» и войдите снова, правки сохранятся.',
          conflict:'Сайт уже обновили с другого устройства. Черновик остался здесь.',
          too_big:'Слишком много данных за раз. Опубликуйте часть фото, потом остальные.',
          too_many_files:'Слишком много новых фото за раз. Опубликуйте часть, потом остальные.',
          bad_file:'Не получилось с новыми фото. Замените их и попробуйте снова.',
          bad_data:'Проверьте заполнение полей.',
          no_gh_token:'Публикация ещё не подключена.'
        }
        return message(errors[result.err] || 'Не удалось опубликовать. Попробуйте ещё раз.',true)
      }
      site.rev = result.rev
      base = structuredClone(site)
      updateCount()
      storeDraft()
      message('Опубликовано! Через 1–2 минуты все увидят изменения.',true)
    } catch { message('Нет ответа от сервера. Проверьте интернет и обновите страницу, черновик сохранён.',true) }
    finally { setBusy(false) }
  }
  $('#master-open').addEventListener('click',e=>{
    e.preventDefault()
    if (location.hash!=='#master') history.replaceState(null,'','#master')
    start()
  })
  addEventListener('hashchange',()=>{if(location.hash==='#master') start()})
  if (location.hash==='#master') start()
})()
