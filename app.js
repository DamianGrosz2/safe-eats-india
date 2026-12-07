import { km, openNow, matches, picks } from './logic.js';

const $ = s => document.querySelector(s);
const store = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const keep = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const DEFAULTS = { minReviews: 100, minRating: 4.3, veg: 'any', cuisine: '', price: '', open: false };
const S = { city: store('city', null), f: { ...DEFAULTS, ...store('f', {}) }, saved: store('saved', []), skipped: store('skipped', []), pos: null, near: false, tab: 'picks', grid: store('grid', false), cities: [], places: [] };

// Element builder: text always goes in as text, never as HTML, because the data comes from web pages.
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== null && v !== false && v !== undefined) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false && x !== ''));
  return e;
}
const web = u => /^https:\/\//.test(u || '') ? u : null;
const num = n => n.toLocaleString('en-US');
const toast = t => { const e = $('#toast'); e.textContent = t; e.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => e.className = '', 2600); };
const dist = p => S.pos && p.lat ? km(S.pos, [p.lat, p.lng]) : null;
const distText = p => { const d = dist(p); return d === null ? null : d < 1 ? `${Math.round(d * 100) * 10} m` : `${d.toFixed(1)} km`; };
const mapsUrl = p => web(p.google?.url) || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${p.area || ''} ${p.cityLabel}`)}`;

// Photos load straight from Wanderlog's image server. Without a connection the photo area disappears.
const photo = (key, size) => `https://itin-dev.wanderlogstatic.com/freeImage${size}/${key}`;
function hero(p) {
  if (!p.photos?.length) return null;
  let i = 0;
  const n = p.photos.length, img = h('img', { src: photo(p.photos[0], 'Medium'), alt: `Photo of ${p.name}` }), no = h('span', {}, `1/${n}`);
  const box = h('button', { class: 'hero', 'aria-label': `Next photo of ${p.name}`, onclick: () => { i = (i + 1) % n; img.src = photo(p.photos[i], 'Medium'); no.textContent = `${i + 1}/${n}`; } }, img, n > 1 && no);
  img.addEventListener('error', () => box.hidden = true);
  return box;
}

// Google-style line: 4.5 ★★★★☆ (14,124)
const stars = n => h('span', { class: 'stars', style: `--n:${n}`, role: 'img', 'aria-label': `${n} of 5 stars` }, '★★★★★');
const rating = p => h('span', { class: 'gr' }, p.google.rating.toFixed(1), stars(p.google.rating), `(${num(p.google.count)})`);
const openText = p => { const o = openNow(p.hours); return o === null ? null : h('span', { class: o ? 'open' : 'shut' }, o ? 'Open' : 'Closed'); };
const reviewsUrl = p => { const id = new URL(mapsUrl(p)).searchParams.get('query_place_id'); return id ? `https://search.google.com/local/reviews?placeid=${encodeURIComponent(id)}` : mapsUrl(p); };

function safety(p) {
  const a = p.analysis;
  if (!a) return { cls: '', head: 'Reviews not read yet', line: 'Only the ratings and the sources below are checked.' };
  const bad = a.illness.filter(x => x.credible), ill = bad.length, hyg = a.hygiene.filter(x => x.credible).length, avoid = p.verdict === 'avoid';
  const reports = ill ? `${ill} credible illness report${ill > 1 ? 's' : ''}, ${ill > 1 ? 'latest ' : ''}${bad[0].date}` : hyg ? `${hyg} hygiene complaint${hyg > 1 ? 's' : ''}` : '';
  const head = avoid ? `Avoid${reports ? `: ${reports}` : ''}` : reports || (!a.read ? 'Reviews not read yet' : a.read < 40 ? `No reports in the ${a.read} reviews read` : 'No illness or hygiene reports');
  const line = !a.read ? 'Only the ratings and the sources below are checked.' : avoid || reports ? `${num(a.read)} reviews read, newest ${a.newest}.`
    : a.read < 40 ? `Too few to call it safe. Newest ${a.newest}.` : `${num(a.read)} reviews read, newest ${a.newest}.`;
  return { cls: p.verdict, head, line };
}

const quotes = list => list.map(x => h('blockquote', {}, `“${x.quote}”`,
  h('small', {}, [x.source, x.date, x.why].filter(Boolean).join(' · '))));
const block = (title, ...kids) => kids.flat().filter(Boolean).length ? [h('h2', {}, title), ...kids.flat()] : [];

function details(p) {
  const s = safety(p), a = p.analysis;
  const credible = a ? [...a.illness, ...a.hygiene].filter(x => x.credible) : [];
  const doubtful = a ? [...a.illness, ...a.hygiene].filter(x => !x.credible) : [];
  return [
    hero(p),
    h('div', { class: 'top' },
      h('span', { class: p.veg === 'pure' ? 'veg' : '' }, p.veg === 'pure' ? 'Pure veg' : p.veg === 'friendly' ? 'Also serves meat' : 'Veg status unknown'),
      h('span', {}, distText(p) && `${distText(p)} · `, openText(p))),
    h('h1', {}, p.name),
    h('p', { class: 'dim' }, [p.area, p.cuisine[0], p.price].filter(Boolean).join(' · ')),
    p.google?.rating ? h('a', { class: 'rate', href: reviewsUrl(p), target: '_blank', rel: 'noopener' }, rating(p)) : h('p', { class: 'dim' }, 'No Google rating checked'),
    h('div', { class: `safe ${s.cls}` }, h('b', {}, s.head), h('p', {}, s.line)),
    p.why && h('p', { class: 'why' }, p.why),
    h('a', { class: 'go', href: mapsUrl(p), target: '_blank', rel: 'noopener' }, 'Open in Google Maps'),
    ...(p.reviews?.length ? block('Newest Google reviews', p.reviews.map(r => h('div', { class: 'rev' }, h('small', {}, stars(r.stars), r.date), r.text)),
      h('a', { class: 'more', href: reviewsUrl(p), target: '_blank', rel: 'noopener' }, 'Read all on Google')) : []),
    ...block('Reported problems', quotes(credible)),
    ...(a ? block('Can you trust the rating?', h('p', {}, a.trust.text)) : []),
    ...(a ? block('Tourist trap?', h('p', {}, a.trap.text)) : []),
    ...block('What to order', p.order?.length ? h('p', {}, p.order.join(', ')) : null),
    ...block('Better skip', p.skip?.length ? h('p', {}, p.skip.join(', ')) : null),
    ...block('Complaints we did not count', a?.noise ? h('p', {}, a.noise) : null, quotes(doubtful)),
    ...block('Who says so', p.sources.map(x => h(web(x.url) ? 'a' : 'div', { class: 'src', href: web(x.url), target: '_blank', rel: 'noopener' }, x.name, h('small', {}, [x.note, x.year].filter(Boolean).join(' · '))))),
  ].filter(Boolean);
}

function decide(p, save) {
  const key = save ? 'saved' : 'skipped';
  if (!S[key].includes(p.id)) S[key].push(p.id);
  keep(key, S[key]);
  renderPicks();
}

function swipe(card, p) {
  let x0, y0, dx = 0, on = false;
  const stamp = { save: card.querySelector('.save'), skip: card.querySelector('.skip') };
  const paint = () => {
    card.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 28}deg)` : '';
    stamp.save.style.opacity = Math.max(0, Math.min(1, dx / 90));
    stamp.skip.style.opacity = Math.max(0, Math.min(1, -dx / 90));
  };
  card.addEventListener('pointerdown', e => { if (e.isPrimary) { x0 = e.clientX; y0 = e.clientY; dx = 0; on = false; card.classList.remove('back'); } });
  card.addEventListener('pointermove', e => {
    if (x0 === undefined || !e.isPrimary) return;
    const mx = e.clientX - x0;
    if (!on && Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(e.clientY - y0)) { on = true; card.setPointerCapture(e.pointerId); }
    if (on) { dx = mx; paint(); }
  });
  const end = e => {
    if (x0 === undefined) return;
    x0 = undefined;
    if (!on) return;
    if (e.type === 'pointerup' && Math.abs(dx) > 90) fly(card, p, dx > 0);
    else { dx = 0; card.classList.add('back'); paint(); }
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
  card.addEventListener('click', e => { if (on) { e.preventDefault(); on = false; } }, true); // a swipe that starts on a link must not open it
  card.addEventListener('dragstart', e => e.preventDefault());
}
function fly(card, p, save) {
  if (card.dataset.gone) return;
  card.dataset.gone = 1;
  card.classList.add('fly');
  card.style.transform = `translateX(${save ? 120 : -120}vw) rotate(${save ? 12 : -12}deg)`;
  setTimeout(() => decide(p, save), 200);
}

function renderGrid(box) {
  const list = picks(S.places, S.f, { pos: S.near ? S.pos : null, n: 999 });
  const tile = p => {
    const img = p.photos?.length && h('img', { src: photo(p.photos[0], 'Small'), alt: '', loading: 'lazy' });
    if (img) img.addEventListener('error', () => img.remove());
    return h('button', { class: 'tile', onclick: () => openPlace(p) }, h('div', { class: 'pic' }, img),
      h('b', {}, p.name), p.google && h('small', {}, rating(p)),
      h('small', {}, [p.veg === 'pure' && 'Pure veg', p.cuisine[0], p.price, distText(p)].filter(Boolean).join(' · ')), h('small', {}, openText(p)),
      p.verdict === 'caution' && h('i', { class: 'caution' }, safety(p).head),
      p.reviews?.[0] && h('q', {}, p.reviews[0].text, h('small', {}, stars(p.reviews[0].stars), p.reviews[0].date)));
  };
  box.replaceChildren(list.length ? h('div', { class: 'grid' }, list.map(tile))
    : h('div', { class: 'empty' }, h('h1', {}, 'No match'), h('p', { class: 'dim' }, 'Nothing here meets these filters.')));
}

function renderPicks() {
  const box = $('#picks');
  if (S.grid) return renderGrid(box);
  const done = [...S.skipped, ...S.saved];
  const list = picks(S.places, S.f, { pos: S.near ? S.pos : null, skipped: done });
  if (!list.length) {
    const any = picks(S.places, S.f, { n: 99 }).length;
    box.replaceChildren(h('div', { class: 'empty' }, h('h1', {}, any ? 'All picks seen' : 'No match'),
      h('p', { class: 'dim' }, any ? 'Bring back the ones you skipped, or change the filters.' : 'Nothing here meets these filters.')),
      h('div', { class: 'acts' },
        any ? h('button', { class: 'main', onclick: () => { const here = S.places.map(p => p.id); S.skipped = S.skipped.filter(i => !here.includes(i)); keep('skipped', S.skipped); renderPicks(); } }, 'Show skipped again')
          : h('button', { class: 'main', onclick: openFilters }, 'Change filters')));
    return;
  }
  const make = p => h('article', { class: 'card' }, h('div', { class: 'stamp save' }, h('b', {}, 'Save')), h('div', { class: 'stamp skip' }, h('b', {}, 'Skip')), details(p));
  const top = make(list[0]);
  const deck = h('div', { class: 'deck' });
  if (list[1]) { const u = make(list[1]); u.classList.add('under'); u.setAttribute('aria-hidden', 'true'); u.inert = true; deck.append(u); }
  deck.append(top);
  swipe(top, list[0]);
  box.replaceChildren(deck, h('div', { class: 'acts' },
    h('button', { class: 'main', onclick: () => fly(top, list[0], true) }, 'Save'),
    h('button', { class: 'sub', onclick: () => fly(top, list[0], false) }, list.length > 1 ? `Skip, ${list.length - 1} more` : 'Skip')));
}

let map, layer;
function renderMap() {
  if (S.tab !== 'map') return;
  if (!map) {
    map = L.map('map', { zoomControl: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }
  map.invalidateSize();
  layer.clearLayers();
  const pin = (cls, n, text = '') => L.divIcon({ className: `pin ${cls}`, iconSize: [n, n === 18 ? n : 26], html: text });
  const shown = S.places.filter(p => p.lat && matches(p, S.f));
  for (const p of shown) L.marker([p.lat, p.lng], { icon: pin(p.analysis ? p.verdict : '', 40, p.google ? p.google.rating.toFixed(1) : '?'), title: p.name }).on('click', () => openPlace(p)).addTo(layer);
  if (S.pos) L.marker(S.pos, { icon: pin('me', 18), interactive: false, zIndexOffset: 999 }).addTo(layer);
  const pts = shown.map(p => [p.lat, p.lng]);
  if (S.near && S.pos) map.setView(S.pos, 15);
  else if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
  else map.setView(S.cities.find(c => c.id === S.city).center, 13);
}

async function renderList() {
  if (S.tab !== 'list') return;
  const all = (await Promise.all(S.cities.map(c => load(c.id).catch(() => [])))).flat();
  const list = all.filter(p => S.saved.includes(p.id)).sort((a, b) => (dist(a) ?? 0) - (dist(b) ?? 0));
  const rules = h('button', { class: 'row', onclick: openRules }, h('span', {}, h('b', {}, 'Ordering without getting sick')), '›');
  $('#list').replaceChildren(rules, ...(list.length ? list.map(p => h('div', { class: 'row' }, h('button', { onclick: () => openPlace(p) },
    h('b', {}, p.name), h('small', {}, [p.cityLabel, distText(p), p.google?.rating].filter(Boolean).join(' · '))),
    h('a', { class: 'go', href: mapsUrl(p), target: '_blank', rel: 'noopener', 'aria-label': `${p.name} in Google Maps` }, 'Maps')))
    : [h('div', { class: 'empty', style: 'padding-top:24vh' }, h('h1', {}, 'Nothing saved'), h('p', { class: 'dim' }, 'Swipe a pick to the right to keep it here.'))]));
}

const RULES = ['Eat food cooked to order and served steaming hot: dosa, tandoori bread, curry, fresh pakora.',
  'Skip raw salad, cut fruit, and chutney or raita that has been standing.',
  'No ice, and no lassi or juice thinned with water.',
  'Drink only sealed bottles. The ring must crack when you open the cap.',
  'Eat when it is full. A busy kitchen does not keep food for long.',
  'Nothing good nearby? Take a hotel restaurant or a busy veg chain.'];
function openRules() {
  openSheet(h('h1', { style: 'margin-bottom:16px' }, 'Ordering without getting sick'), h('ul', {}, RULES.map(r => h('li', {}, r))), h('button', { class: 'main', onclick: () => $('#sheet').close() }, 'Done'));
}
function openSheet(...kids) { const d = $('#sheet'); d.replaceChildren(...kids); if (!d.open) d.showModal(); d.scrollTop = 0; }
function openPlace(p) {
  const has = S.saved.includes(p.id);
  openSheet(...details(p), h('div', { class: 'acts', style: 'margin-top:16px' },
    h('button', { class: 'main', onclick: () => { S.saved = has ? S.saved.filter(i => i !== p.id) : [...S.saved, p.id]; keep('saved', S.saved); $('#sheet').close(); render(); } }, has ? 'Remove from saved' : 'Save'),
    h('button', { class: 'sub', onclick: () => $('#sheet').close() }, 'Close')));
}

function openFilters() {
  const f = { ...S.f };
  const opt = (label, key, opts) => [h('label', { class: 't' }, label), h('div', { class: 'opt' }, opts.map(([v, t]) => h('button', {
    'aria-pressed': String(f[key] === v), onclick: e => { f[key] = v; [...e.target.parentNode.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.target))); count(); } }, t)))];
  const cuisines = [...new Set(S.places.flatMap(p => p.cuisine))].sort();
  const go = h('button', { class: 'main' });
  const count = () => { const n = S.places.filter(p => p.verdict !== 'avoid' && matches(p, f)).length; go.textContent = `Show ${n} place${n === 1 ? '' : 's'}`; };
  const sel = h('select', { 'aria-label': 'Cuisine', onchange: e => { f.cuisine = e.target.value; count(); } }, h('option', { value: '' }, 'Any cuisine'), cuisines.map(c => h('option', { value: c, selected: f.cuisine === c ? '' : null }, c)));
  go.onclick = () => { S.f = f; keep('f', f); $('#sheet').close(); render(); };
  count();
  openSheet(
    ...opt('Vegetarian', 'veg', [['any', 'Any'], ['pure', 'Pure veg']]),
    ...opt('Google reviews', 'minReviews', [[0, 'Any'], [100, '100+'], [500, '500+'], [1000, '1,000+']]),
    ...opt('Google rating', 'minRating', [[0, 'Any'], [4, '4.0+'], [4.3, '4.3+'], [4.5, '4.5+']]),
    ...opt('Price', 'price', [['', 'Any'], ['₹', '₹'], ['₹₹', '₹₹'], ['₹₹₹', '₹₹₹']]),
    ...opt('Opening hours', 'open', [[false, 'Any time'], [true, 'Open now']]),
    sel, go);
}

const cache = {};
async function load(id) {
  if (cache[id]) return cache[id];
  const r = await fetch(`data/${id}.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(r.status);
  const label = S.cities.find(c => c.id === id).label;
  return cache[id] = (await r.json()).places.map(p => ({ ...p, cityLabel: label }));
}
async function setCity(id) {
  S.city = id; keep('city', id); $('#city').value = id;
  try { S.places = await load(id); } catch { S.places = []; toast('No connection, and this city is not stored yet'); }
  if (S.f.cuisine && !S.places.some(p => p.cuisine.includes(S.f.cuisine))) S.f.cuisine = '';
  render();
}
const CHIPS = [['Open now', 'open', true], ['Pure veg', 'veg', 'pure'], ['4.5+', 'minRating', 4.5], ['1,000+ reviews', 'minReviews', 1000]];
function renderChips() {
  $('#chips').hidden = S.tab === 'list';
  $('#chips').replaceChildren(...CHIPS.map(([t, k, v]) => h('button', { 'aria-pressed': String(S.f[k] === v), onclick: () => { S.f[k] = S.f[k] === v ? DEFAULTS[k] : v; keep('f', S.f); render(); } }, t)));
}
function render() {
  renderChips();
  const n = Object.keys(DEFAULTS).filter(k => S.f[k] !== DEFAULTS[k]).length;
  $('#fcount').hidden = !n; $('#fcount').textContent = n;
  $('#near').setAttribute('aria-pressed', String(S.near));
  $('#grid').hidden = S.tab !== 'picks'; $('#grid').setAttribute('aria-pressed', String(S.grid));
  renderPicks(); renderMap(); renderList();
}

$('#city').onchange = e => { S.near = false; setCity(e.target.value); };
$('#filter').onclick = openFilters;
$('#grid').onclick = () => { S.grid = !S.grid; keep('grid', S.grid); render(); };
$('#near').onclick = () => {
  if (S.near) { S.near = false; return render(); }
  if (!navigator.geolocation) return toast('This browser has no location');
  toast('Finding you…');
  navigator.geolocation.getCurrentPosition(g => {
    S.pos = [g.coords.latitude, g.coords.longitude]; S.near = true;
    const c = [...S.cities].sort((a, b) => km(S.pos, a.center) - km(S.pos, b.center))[0], d = km(S.pos, c.center);
    toast(d > 60 ? `Nearest stop with data: ${c.label}, ${Math.round(d)} km` : `Near you in ${c.label}`);
    setCity(c.id);
  }, e => toast(e.code === 1 ? 'Location is off for this site. Turn it on in iPhone Settings.' : 'No position yet. Try again outside.'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
};
$('#sheet').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  S.tab = b.dataset.tab;
  document.querySelectorAll('nav button').forEach(x => x.setAttribute('aria-current', String(x === b)));
  for (const t of ['picks', 'map', 'list']) $(`#${t}`).hidden = t !== S.tab;
  render();
});

const idx = await (await fetch('data/index.json', { cache: 'no-cache' })).json();
S.cities = idx.cities;
$('#city').append(...S.cities.map(c => h('option', { value: c.id }, c.label)));
await setCity(S.cities.some(c => c.id === S.city) ? S.city : S.cities[0].id);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
