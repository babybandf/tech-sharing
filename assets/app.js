const timeline = document.querySelector('#timeline');
const search = document.querySelector('#search');
const filters = document.querySelector('#filters');
const count = document.querySelector('#result-count');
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
  return node;
}
function render() {
  const results = filterShares(shares, search.value, category);
  count.textContent = results.length + ' 场分享';
  timeline.replaceChildren();
  if (!results.length) {
    timeline.append(element('p', 'empty', '没有找到匹配的分享，请尝试其他关键词。'));
    return;
  }
  for (const share of results) {
    const article = element('article','entry');
    const date = element('time','entry-date');
    date.dateTime = share.date;
    date.append(element('span','',share.date.slice(0,4)),element('strong','',share.date.slice(5).replace('-','.')));
    const content = element('div','entry-content');
    const cover = link('',share.href,'cover');
    cover.setAttribute('aria-label',share.title);
    const img = element('img');
    img.src = share.cover;
    img.alt = share.title + ' 分享封面';
    img.loading = 'lazy';
    cover.append(img);
    const details = element('div','entry-details');
    const title = element('h3');
    title.append(link(share.title,share.href));
    const tags = element('div','tags');
    for (const tag of share.tags || []) tags.append(element('span','tag',tag));
    const links = element('div','links');
    links.append(link('打开分享 ↗',share.href,'primary'));
    for (const extra of share.links || []) links.append(link(extra.label+' ↗',extra.href,'secondary'));
    details.append(element('span','category',share.category),title,element('p','',share.description),tags,links);
    content.append(cover,details);
    article.append(date,content);
    timeline.append(article);
  }
}
function renderFilters() {
  filters.replaceChildren();
  for (const value of ['', ...new Set(shares.map(s => s.category))]) {
    const button = element('button','',value || '全部');
    button.type = 'button';
    button.setAttribute('aria-pressed',String(value === category));
    button.addEventListener('click',() => { category = value; renderFilters(); render(); });
    filters.append(button);
  }
}
search.addEventListener('input',render);
fetch('shares.json').then(response => {
  if (!response.ok) throw new Error('Catalog unavailable');
  return response.json();
}).then(data => {
  shares = data;
  document.querySelector('#total').textContent = shares.length + ' 场分享 · 持续更新';
  renderFilters();
  render();
}).catch(() => timeline.replaceChildren(element('p','empty','分享目录加载失败，请刷新页面重试。')));
