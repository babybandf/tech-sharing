const timeline = document.querySelector('#timeline');
const search = document.querySelector('#search');
const filters = document.querySelector('#filters');
const count = document.querySelector('#result-count');
const views = document.querySelector('#views');
let shares = [], category = '';
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function link(label, href, className) {
  const node = element('a', className, label);
  node.href = href;
  node.target = '_blank';
  node.rel = 'noopener';
  return node;
}
function render() {
  const results = filterShares(shares, search.value, category);
  count.textContent = results.length + ' 件作品';
  timeline.replaceChildren();
  if (!results.length) {
    timeline.append(element('p', 'empty', '没有找到匹配的作品，请尝试其他关键词。'));
    return;
  }
  for (const [index, share] of results.entries()) {
    const article = element('article','entry');
    article.style.setProperty('--i',index);
    const date = element('time','entry-date');
    date.dateTime = share.date;
    date.append(element('span','',share.date.slice(0,4)),element('strong','',share.date.slice(5).replace('-','.')));
    const content = element('div','entry-content');
    const cover = link('',share.href,'cover');
    cover.setAttribute('aria-label',share.title);
    const img = element('img');
    img.src = share.cover;
    img.alt = share.title + ' 封面';
    img.loading = 'lazy';
    cover.append(img);
    const details = element('div','entry-details');
    const meta = element('div','meta');
    meta.append(element('span','category',[share.type,share.category].filter(Boolean).join(' / ')),element('time','meta-date',share.date.replaceAll('-','.')));
    const title = element('h3');
    title.append(link(share.title,share.href));
    const tags = element('div','tags');
    for (const tag of share.tags || []) tags.append(element('span','tag',tag));
    const links = element('div','links');
    links.append(link('打开作品 ↗',share.href,'primary'));
    for (const extra of share.links || []) links.append(link(extra.label+' ↗',extra.href,'secondary'));
    const more = element('div','more');
    more.append(element('p','',share.description),tags,links);
    details.append(meta,title,more);
    content.append(cover,details);
    article.append(date,content);
    timeline.append(article);
  }
}
function renderFilters() {
  const types = new Set(shares.map(s => s.type).filter(Boolean));
  filters.replaceChildren();
  for (const value of new Set(['', ...(types.size > 1 ? types : []), ...shares.map(s => s.category)])) {
    const button = element('button','',value || '全部');
    button.type = 'button';
    button.setAttribute('aria-pressed',String(value === category));
    button.addEventListener('click',() => { category = value; timeline.classList.remove('is-fresh'); renderFilters(); render(); });
    filters.append(button);
  }
}
function setView(view) {
  timeline.classList.toggle('is-grid',view === 'grid');
  for (const button of views.children) button.setAttribute('aria-pressed',String(button.dataset.view === view));
}
function savedView() {
  try { return localStorage.getItem('view') === 'grid' ? 'grid' : 'list'; } catch { return 'list'; }
}
function renderSummary() {
  const sorted = filterShares(shares);
  if (!sorted.length) return;
  const month = share => share.date.slice(0,7).replace('-','.');
  const padded = value => String(value).padStart(2,'0');
  document.querySelector('#stat-count').textContent = padded(shares.length);
  document.querySelector('#stat-topics').textContent = padded(new Set(shares.map(s => s.category)).size);
  document.querySelector('#stat-range').textContent = month(sorted.at(-1)) + ' → ' + month(sorted[0]);
  const latest = document.querySelector('#latest');
  latest.href = sorted[0].href;
  latest.querySelector('span').textContent = sorted[0].title;
  latest.hidden = false;
}
views.addEventListener('click',event => {
  const button = event.target.closest('button');
  if (!button) return;
  setView(button.dataset.view);
  try { localStorage.setItem('view',button.dataset.view); } catch {}
});
setView(savedView());
search.addEventListener('input',() => { timeline.classList.remove('is-fresh'); render(); });
document.addEventListener('keydown',event => {
  if (event.code !== 'Slash' || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey || document.activeElement === search) return;
  event.preventDefault();
  search.focus();
});
timeline.addEventListener('pointermove',event => {
  const card = event.target.closest('.entry-content');
  if (!card) return;
  const box = card.getBoundingClientRect();
  card.style.setProperty('--mx',event.clientX - box.left + 'px');
  card.style.setProperty('--my',event.clientY - box.top + 'px');
});
fetch('shares.json').then(response => {
  if (!response.ok) throw new Error('Catalog unavailable');
  return response.json();
}).then(data => {
  shares = data;
  timeline.classList.add('is-fresh');
  renderSummary();
  renderFilters();
  render();
}).catch(() => timeline.replaceChildren(element('p','empty','作品目录加载失败，请刷新页面重试。')));
