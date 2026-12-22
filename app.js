'use strict'
const LEAD_URL = "https://script.google.com/macros/s/AKfycbz7LjVYvkACwFHVJ7r-yOKifrQKm6rBW7e-d-ry6blUGcJ7VyA4YrdFCp2-v5-thGHiiA/exec";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const rub = n => Math.round(n).toLocaleString('ru-RU').replace(/\u00a0/g,' ') + ' ₽';
const num = s => Number(String(s).replace(/[^\d.,]/g,'').replace(',','.')) || 0;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Все данные сайта лежат в data.js. Режим мастера меняет site и вызывает renderSite().
const original = window.SITE_DATA;
let site = structuredClone(original);
let photoURL = p => p;
let editor = null;

/* picked items */
const picked = new Map();
const fabN = $('#fabN');
function renderPicked(){
  if(!picked.has('koz-custom')) updateKoz();
  const box = $('#picked');
  if(!picked.size){ box.innerHTML = '<p class="picked__empty">Пока ничего не отмечено. Можно просто описать подарок в пожеланиях.</p>'; fabN.hidden = true; return; }
  box.innerHTML = '<p class="picked__h">В заявке</p>' + [...picked].map(([k,v]) => `<span class="pick">${esc(v)}<button type="button" data-rm="${esc(k)}" aria-label="Убрать ${esc(v)}">×</button></span>`).join('');
  fabN.hidden = false; fabN.textContent = picked.size;
}
function toggle(it){
  picked.has(it.id) ? picked.delete(it.id) : picked.set(it.id, [it.name, it.price].filter(Boolean).join(' '));
  renderPicked(); renderCards();
}

/* texts, contacts, photos */
function renderTexts(){
  const t = site.texts;
  document.title = t.title;
  $('meta[name=description]').content = t.desc;
  for(const node of $$('[data-t]')){
    const k = node.dataset.t;
    if(k in t && node !== document.activeElement) node.textContent = t[k];
  }
}
function telHref(phone){
  let d = phone.replace(/\D/g,'');
  if(d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if(d.length === 10) d = '7' + d;
  return 'tel:+' + d;
}
function renderContacts(){
  const c = site.contacts;
  for(const a of $$('a[href^="tel:"]')) a.href = telHref(c.phone);
  for(const node of $$('[data-c]')) if(node !== document.activeElement) node.textContent = c[node.dataset.c];
  for(const a of $$('[data-l]')){ const v = c[a.dataset.l] || ''; a.hidden = !v; if(v) a.href = v; }
  $('#footVk').textContent = c.vk.replace(/^https?:\/\//,'');
}
function renderPhotos(){
  for(const img of $$('[data-p]')) img.src = photoURL(site.photos[img.dataset.p]);
}

/* catalog */
let filter = 'all', full = false;
function renderTabs(){
  const used = new Set(site.items.map(i => i.cat));
  if(filter !== 'all' && !site.cats.some(c => c.id === filter)) filter = 'all';
  $('#tabs').innerHTML = [{id:'all', name:'Всё'}, ...site.cats.filter(c => editor || used.has(c.id))]
    .map(c => `<button role="tab" aria-selected="${c.id===filter}" data-f="${esc(c.id)}">${esc(c.name)}</button>`).join('');
}
function renderCards(){
  let list = site.items.filter(i => filter==='all' || i.cat===filter);
  let cut = false;
  if(filter==='all' && !full){
    const top = list.filter(i => i.top);
    const short = top.length ? top : list.slice(0,12);
    cut = short.length < list.length;
    if(cut) list = short;
  }
  $('#allWrap').hidden = !cut;
  $('#all').textContent = site.texts.allBtn + ', ' + site.items.length + ' ' + plural(site.items.length,'позиция','позиции','позиций');
  $('#grid').innerHTML = list.map(card).join('') || (editor ? '<p class="master-empty">В этой категории пока нет товаров</p>' : '');
  const ny = site.items.filter(i => i.cat==='ny');
  $('#nyGrid').innerHTML = ny.map(card).join('');
  $('#ny').hidden = !(site.show.ny || editor) || !ny.length;
  $('#ny').style.opacity = editor && !site.show.ny ? .5 : '';
}
function plural(n,a,b,c){ const m = n%100, k = n%10; return m>10&&m<20 ? c : k===1 ? a : k>1&&k<5 ? b : c; }
function card(i){ return `
    <article class="card${i.hit?' card--hit':''}">
      <button class="card__pic" data-open="${esc(i.id)}" aria-label="Подробнее: ${esc(i.name)}"><img src="${esc(photoURL(i.img))}" alt="${esc(i.name)}" loading="lazy" width="640" height="853"></button>
      <div class="card__b">
        <h3>${esc(i.name)}</h3>
        <p class="card__p"><b>${esc(i.price)}</b>${i.old?`<s>${esc(i.old)}</s>`:''}</p>
        <button class="card__add${picked.has(i.id)?' on':''}" data-add="${esc(i.id)}" aria-pressed="${picked.has(i.id)}">${picked.has(i.id)?'В заявке':'В заявку'}</button>
      </div>
    </article>`;
}
$('#tabs').onclick = e => {
  const b = e.target.closest('[data-f]'); if(!b) return;
  filter = b.dataset.f; full = false;
  $$('#tabs [data-f]').forEach(x => x.setAttribute('aria-selected', x===b));
  renderCards();
};
$('#all').onclick = () => { full = true; renderCards(); };

/* lists */
function renderLists(){
  $('#occ').innerHTML = site.occ.map(o => `<article data-edit="occ:${esc(o.id)}"><h3>${esc(o.name)}</h3><p>${esc(o.text)}</p></article>`).join('');
  $('#fills').innerHTML = site.fills.map(f => `<li data-edit="fills:${esc(f.id)}"><b>${esc(f.name)}</b>${esc(f.text)}</li>`).join('');
  $('#revs').innerHTML = site.reviews.map(r => `
      <figure class="rev${r.img?' rev--photo':''}${r.big && !r.img?' rev--big':''}" data-edit="reviews:${esc(r.id)}">
        ${r.img?`<img src="${esc(photoURL(r.img))}" width="600" height="1067" loading="lazy" alt="${esc(r.name)}">`:''}
        <blockquote>${esc(r.text)}</blockquote>
        <figcaption><b>${esc(r.name)}</b>${esc(r.sub)}</figcaption>
      </figure>`).join('');
  $('#faq').innerHTML = site.faq.map(q => `<details data-edit="faq:${esc(q.id)}"><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`).join('');
  renderCakes();
  renderGal();
}

/* dialog */
const dlg = $('#dlg');
function openItem(id){
  const i = site.items.find(x => x.id===id); if(!i) return;
  $('#dlgBody').innerHTML = `<img src="${esc(photoURL(i.img))}" alt="${esc(i.name)}" width="640" height="853">
    <div class="dlg__txt"><h3>${esc(i.name)}</h3><p class="card__p"><b>${esc(i.price)}</b>${i.old?`<s>${esc(i.old)}</s>`:''}</p><p>${esc(i.desc)}</p>
    <button class="btn" data-add="${esc(i.id)}" data-close>${picked.has(i.id)?'Убрать из заявки':'Добавить в заявку'}</button>
    <p class="dlg__hint">Точную цену Элеонора назовёт после уточнения деталей заказа.</p></div>`;
  dlg.showModal();
}
document.addEventListener('click', e => {
  if(editor){
    const ed = e.target.closest('[data-edit],[data-open]');
    if(ed && !e.target.closest('[data-add]')){
      e.preventDefault();
      if(ed.dataset.open) return editor.edit('items', ed.dataset.open);
      const [list, id] = ed.dataset.edit.split(':');
      return editor.edit(list, id);
    }
  }
  const t = e.target.closest('[data-open],[data-add],[data-rm],[data-close]'); if(!t) return;
  if(t.dataset.open) openItem(t.dataset.open);
  if(t.dataset.add){ const it = site.items.find(x => x.id===t.dataset.add); if(it) toggle(it); }
  if(t.dataset.rm){ picked.delete(t.dataset.rm); renderPicked(); renderCards(); }
  if(t.hasAttribute('data-close')) dlg.close();
});
dlg.addEventListener('click', e => { if(e.target===dlg) dlg.close(); });

/* gallery */
let shown = 12;
function renderGal(){
  $('#gal').innerHTML = site.gallery.slice(0,shown).map(g => `<img src="${esc(photoURL(g.img))}" alt="Работа Сладкой Элли" loading="lazy" width="700" height="1244" data-edit="gallery:${esc(g.id)}">`).join('');
  $('#more').hidden = shown >= site.gallery.length;
}
$('#more').onclick = () => { shown += 12; renderGal(); };

/* Козули на вес */
const kind = $('#kozKind'), weight = $('#kozKg');
function kozTotal(){
  const price = num(kind.selectedIndex ? site.prices.kozPaint : site.prices.kozPlain);
  return rub(price * Number(weight.value));
}
function updateKoz(){
  $('#kozSum').textContent = 'Итого ' + kozTotal();
}
kind.onchange = weight.onchange = updateKoz;
$('#kozAdd').onclick = () => {
  const txt = 'Козули ' + kind.value.toLowerCase() + ' ' + weight.selectedOptions[0].textContent + ', ' + kozTotal();
  picked.set('koz-custom', txt);
  renderPicked();
  $('#kozSum').textContent = 'В заявке · ' + txt;
};

/* cake calculator */
const guests = $('#guests');
function renderCakes(){
  const was = document.querySelector('[name=ct]:checked')?.value;
  $('#cakeTypes').innerHTML = site.cakes.map((c,n) => `<label><input type="radio" name="ct" value="${esc(c.id)}"${(was ? was===c.id : !n)?' checked':''}><span>${esc(c.name)}<small>${rub(num(c.price))} за кг</small></span></label>`).join('');
  if(site.cakes.length && !document.querySelector('[name=ct]:checked')) document.querySelector('[name=ct]').checked = true;
  $$('[name=ct]').forEach(r => r.onchange = calc);
  $('#calc').hidden = !site.cakes.length;
  calc();
}
function calc(){
  const g = +guests.value, r = document.querySelector('[name=ct]:checked');
  const c = r && site.cakes.find(x => x.id===r.value);
  if(!c) return {};
  const min = num(c.min);
  let kg = Math.max(1, Math.ceil(g*0.15*2)/2); if(min) kg = Math.max(min, kg);
  $('#gOut').textContent = g;
  $('#cKg').textContent = String(kg).replace('.',',') + ' кг';
  $('#cSum').textContent = rub(kg * num(c.price));
  $('#cNote').textContent = min && g*0.15 < min ? `${c.name} торт делается от ${String(min).replace('.',',')} кг, на столько гостей подойдёт торт поменьше.` : site.texts.calcNote;
  return {kg, c};
}
guests.oninput = calc;
$('#cAdd').onclick = () => {
  const {kg, c} = calc(); if(!c) return;
  picked.set('tort-calc', `${c.name} ${String(kg).replace('.',',')} кг на ${guests.value} гостей, около ${rub(kg * num(c.price))}`);
  renderPicked();
  $('#cAdd').textContent = 'Торт в заявке';
  setTimeout(() => $('#cAdd').textContent = 'Добавить торт в заявку', 1800);
};

/* nav */
const nav = $('#nav'), burger = $('#burger');
burger.onclick = e => { e.stopPropagation(); const o = !nav.classList.contains('open'); nav.classList.toggle('open',o); burger.setAttribute('aria-expanded',o); };
nav.onclick = () => { if(!editor){ nav.classList.remove('open'); burger.setAttribute('aria-expanded',false); } };
document.addEventListener('click', e => { if(!nav.contains(e.target) && e.target!==burger){ nav.classList.remove('open'); burger.setAttribute('aria-expanded',false); } });

/* form */
const form = $('#form'), client = $('#client'), phone = $('#phone'), statusBox = $('#status'), send = $('#send');
$('#day').min = new Date().toISOString().slice(0,10);
form.oninput = () => { client.setCustomValidity(''); phone.setCustomValidity(''); };
form.onsubmit = async e => {
  e.preventDefault();
  if(send.disabled || $('#website').value) return;
  if(!client.value.trim()) client.setCustomValidity('Введите имя');
  if(!/^[+\d ()-]+$/.test(phone.value) || !/^([78])?\d{10}$/.test(phone.value.replace(/\D/g,''))) phone.setCustomValidity('Проверьте номер телефона');
  if(!form.reportValidity()) return;
  const clean = s => s.trim().replace(/\s*\n\s*/g,'; ').replace(/\s+/g,' ');
  const data = {site:location.hostname, name:clean(client.value), phone:clean(phone.value), website:'',
    details:['Сайт sladkaya-elli.ru',...picked.values(),$('#day').value&&'К дате: '+$('#day').value.split('-').reverse().join('.'),$('#way').value].filter(Boolean).map(clean).join(', '),
    comment:clean($('#comment').value)};
  send.disabled = true; statusBox.textContent = 'Отправляем…';
  try{
    const r = await fetch(LEAD_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(data),signal:AbortSignal.timeout(30000)});
    if(!r.ok || !(await r.json()).ok) throw Error();
    statusBox.textContent = 'Спасибо, заявка принята! Элеонора свяжется с вами.'; if(window.goal) goal('lead');
    form.reset(); picked.clear(); renderPicked(); renderCards();
  }catch{
    const c = site.contacts;
    statusBox.innerHTML = `Не удалось отправить. Попробуйте ещё раз, <a href="${esc(c.message)}" target="_blank" rel="noopener">напишите в группу</a> или позвоните <a href="${telHref(c.phone)}">${esc(c.phone)}</a>.`;
  }finally{ send.disabled = false; }
};

const fab = $('#fab'), orderSec = $('#order');
const fabCheck = () => { const r = orderSec.getBoundingClientRect(); fab.classList.toggle('off', !!editor || scrollY < 650 || (r.top < innerHeight && r.bottom > 0)); };
addEventListener('scroll', fabCheck, {passive:true});


/* stories, как в ВК */
const storyBox = $('#stories'), sv = $('#sv'), svImg = $('#svImg'), DUR = 5000;
const slides = st => String(st.imgs || '').split(/\s+/).filter(Boolean);
let seen = new Set(); try{ seen = new Set(JSON.parse(localStorage.getItem('ellie-seen') || '[]')) }catch{}
let si = 0, pi = 0, t0 = 0, spent = 0, paused = false, raf = 0, ready = false;
function renderStories(){
  const list = (site.stories || []).filter(st => slides(st).length);
  storyBox.closest('.stories').hidden = !list.length && !editor;
  storyBox.innerHTML = list.map(st => `<button class="st${seen.has(st.id)?' st--seen':''}" type="button" data-story="${esc(st.id)}" data-edit="stories:${esc(st.id)}"><span class="st__ring"><img src="${esc(photoURL(slides(st)[0]))}" alt="" width="72" height="72"></span><span class="st__n">${esc(st.name)}</span></button>`).join('');
}
const shownStories = () => (site.stories || []).filter(st => slides(st).length);
function showSlide(){
  const st = shownStories()[si]; if(!st) return closeStory();
  const ph = slides(st);
  $('#svName').textContent = st.name;
  $('#svAva').src = photoURL(ph[0]);
  $('#svBars').innerHTML = ph.map((_,n) => `<i class="${n<pi?'done':''}"><b></b></i>`).join('');
  ready = false; spent = 0;
  svImg.onload = () => { ready = true; t0 = performance.now(); };
  svImg.src = photoURL(ph[pi]);
  if(svImg.complete && svImg.naturalWidth) svImg.onload();
  svImg.alt = st.name + ', фото ' + (pi+1);
  const nx = ph[pi+1] || slides(shownStories()[si+1] || {})[0]; if(nx) new Image().src = photoURL(nx);
  if(!seen.has(st.id)){ seen.add(st.id); try{ localStorage.setItem('ellie-seen', JSON.stringify([...seen])) }catch{} }
}
function tick(now){
  raf = requestAnimationFrame(tick);
  if(!ready || paused) { t0 = now - spent; return; }
  spent = now - t0;
  const bar = $('#svBars').children[pi]?.firstChild;
  if(bar) bar.style.width = Math.min(100, spent/DUR*100) + '%';
  if(spent >= DUR) step(1);
}
function step(d){
  if(!sv.open) return;
  const ph = slides(shownStories()[si] || {});
  pi += d;
  if(pi >= ph.length){ si++; pi = 0; }
  else if(pi < 0){ if(si > 0){ si--; pi = slides(shownStories()[si]).length - 1; } else pi = 0; }
  if(si >= shownStories().length) return closeStory();
  showSlide();
}
function openStory(id){
  si = shownStories().findIndex(st => st.id === id); if(si < 0) return;
  pi = 0; paused = false; sv.showModal(); showSlide();
  cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  if(window.goal) goal('story');
}
function closeStory(){ cancelAnimationFrame(raf); if(sv.open) sv.close(); }
storyBox.addEventListener('click', e => { if(editor) return; const b = e.target.closest('[data-story]'); if(b) openStory(b.dataset.story); });
let downAt = 0, downY = 0;
sv.addEventListener('pointerdown', e => { downAt = Date.now(); downY = e.clientY; if(e.target.closest('.sv__nav')) paused = true; });
sv.addEventListener('pointerup', e => { paused = false; if(e.clientY - downY > 90) closeStory(); });
sv.addEventListener('pointercancel', () => { paused = false; });
$('#svPrev').onclick = () => { if(Date.now() - downAt < 300) step(-1); };
$('#svNext').onclick = () => { if(Date.now() - downAt < 300) step(1); };
$('#svX').onclick = closeStory;
$('#svCta').onclick = () => closeStory();
sv.addEventListener('close', () => { cancelAnimationFrame(raf); renderStories(); });
sv.addEventListener('click', e => { if(e.target === sv) closeStory(); });
sv.addEventListener('keydown', e => { if(e.key === 'ArrowRight') step(1); if(e.key === 'ArrowLeft') step(-1); });
document.addEventListener('visibilitychange', () => { paused = document.hidden; });

function renderSite(){
  renderTexts(); renderContacts(); renderPhotos(); renderStories();
  renderTabs(); renderCards(); renderLists(); renderPicked(); fabCheck();
}
renderSite();

/* Приглашение всегда ведёт на главную, даже из режима мастера. */
const invite = $('#invite'), inviteText = $('#inviteText'), inviteSend = $('#inviteSend');
const inviteStatus = $('#inviteStatus'), inviteManual = $('#inviteManual');
const inviteUrl = $('link[rel=canonical]').href;
$('#inviteUrl').textContent = inviteUrl;
function resetInviteStatus(){
  inviteManual.hidden = true;
  inviteStatus.textContent = 'Скопированный текст можно вставить в переписку в ВК, MAX или другом приложении.';
}
function showInviteCode(show){
  $('#inviteCompose').hidden = show;
  $('#inviteCode').hidden = !show;
  $('#inviteTitle').textContent = show ? 'QR-код сайта' : 'Пригласить друзей';
  invite.scrollTop = 0;
  if(invite.open) $(show ? '#inviteBack' : '#inviteQr').focus({preventScroll:true});
}
$('#inviteQr').onclick = () => showInviteCode(true);
$('#inviteBack').onclick = () => showInviteCode(false);
function openInvite(){
  showInviteCode(false);
  if(!inviteText.value.trim()){
    inviteText.value = editor || location.hash === '#share'
      ? 'Друзья, у меня появился сайт! Теперь на нём можно выбрать и заказать мои зефирные букеты, торты и северные козули. Заглядывайте!'
      : 'Загляните на сайт Сладкой Элли! Здесь можно выбрать и заказать зефирные букеты, торты и северные козули в Архангельске.';
  }
  resetInviteStatus();
  inviteSend.hidden = typeof navigator.share !== 'function';
  $('#inviteCopy').classList.toggle('btn--ghost', !inviteSend.hidden);
  invite.showModal();
}
function inviteMessage(){
  return [inviteText.value.trim(),inviteUrl].filter(Boolean).join('\n\n');
}
function shareVia(endpoint, params){
  const link = new URL(endpoint);
  for(const [key,value] of Object.entries(params)) if(value) link.searchParams.set(key,value);
  window.open(link.href, '_blank', 'noopener,noreferrer');
}
$('#inviteVk').onclick = () => shareVia('https://vk.ru/share.php', {url:inviteUrl,comment:inviteText.value.trim()});
$('#inviteTg').onclick = () => shareVia('https://t.me/share/url', {url:inviteUrl,text:inviteText.value.trim()});
$('#inviteWa').onclick = () => shareVia('https://wa.me/', {text:inviteMessage()});
async function copyInvite(linkOnly){
  const message = linkOnly ? inviteUrl : inviteMessage();
  inviteManual.hidden = true;
  try {
    await navigator.clipboard.writeText(message);
    inviteStatus.textContent = (message === inviteUrl ? 'Ссылка скопирована.' : 'Текст и ссылка скопированы.') + ' Вставьте в сообщение друзьям.';
  } catch {
    inviteManual.hidden = false;
    const field = inviteManual.querySelector('textarea');
    field.value = message;
    field.focus();
    field.select();
    inviteStatus.textContent = 'Скопируйте выделенное вручную и вставьте в сообщение.';
  }
}
inviteSend.onclick = async () => {
  resetInviteStatus();
  try {
    await navigator.share({text:inviteText.value.trim(),url:inviteUrl});
  } catch(error) {
    if(error.name !== 'AbortError') inviteStatus.textContent = 'Не удалось открыть список приложений. Скопируйте текст и ссылку.';
  }
};
inviteText.oninput = resetInviteStatus;
$('#inviteCopy').onclick = () => copyInvite(false);
$('#inviteLink').onclick = () => copyInvite(true);
$('#inviteClose').onclick = () => invite.close();
invite.onclick = e => { if(e.target === invite) invite.close(); };
$$('[data-share]').forEach(button => button.onclick = openInvite);
function checkInviteLink(){
  if(location.hash === '#share' && !invite.open) openInvite();
}
invite.addEventListener('close', () => {
  if(location.hash === '#share') history.replaceState(null,'',location.pathname + location.search);
});
window.addEventListener('hashchange', checkInviteLink);
checkInviteLink();
