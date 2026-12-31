/* مدیریت جیمیل‌ها — توسعه‌دهنده: محمد قاسمی */
(function () {
  'use strict';
  const KEY = 'gm_data_v1';
  const OPEN_KEY = 'gm_open_v1';
  const TYPES = [
    { id: 'site', name: 'سایت', icon: '🌐' },
    { id: 'account', name: 'اکانت', icon: '👤' },
    { id: 'bot', name: 'ربات', icon: '🤖' },
    { id: 'channel', name: 'کانال', icon: '📢' },
    { id: 'group', name: 'گروه', icon: '👥' },
    { id: 'api', name: 'API', icon: '🔑' },
    { id: 'app', name: 'اپ', icon: '📱' },
    { id: 'other', name: 'دیگر', icon: '🔗' }
  ];
  const COLORS = ['#FF6A00', '#FF8A3D', '#FFB15C', '#FF5C39', '#F59E0B', '#FB923C', '#FFC285'];

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const typeOf = (id) => TYPES.find((t) => t.id === id) || TYPES[TYPES.length - 1];

  let data = load();
  let openSet = new Set(JSON.parse(localStorage.getItem(OPEN_KEY) || '[]'));
  let current = null; // current gmail id
  let query = '';

  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.gmails)) return d; } catch (e) {}
    return { gmails: [] };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(data)); }
  function saveOpen() { localStorage.setItem(OPEN_KEY, JSON.stringify([...openSet])); }

  function normUrl(u) {
    u = (u || '').trim();
    if (!u) return '';
    if (/^@[\w\d_]{3,}$/.test(u)) return 'https://t.me/' + u.slice(1);
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
    return 'https://' + u;
  }
  function openUrl(u) {
    if (!u) return;
    if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
      window.location.href = u; // Capacitor opens external links in the browser / matching app
    } else {
      window.open(u, '_blank', 'noopener');
    }
  }
  function countDesc(nodes) { let c = 0; (nodes || []).forEach((n) => { c += 1 + countDesc(n.children); }); return c; }
  function countLinks(nodes) { let c = 0; (nodes || []).forEach((n) => { if (n.url) c++; c += countLinks(n.children); }); return c; }
  function colorFor(s) { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; }
  function findNode(nodes, id, parent) {
    for (const n of nodes || []) {
      if (n.id === id) return { node: n, list: nodes, parent };
      const r = findNode(n.children, id, n); if (r) return r;
    }
    return null;
  }
  const gmail = () => data.gmails.find((g) => g.id === current);

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800); }
  function hl(text) {
    const s = esc(text); if (!query) return s;
    const q = esc(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return s.replace(new RegExp(q, 'gi'), (m) => '<mark>' + m + '</mark>');
  }
  const match = (...vals) => vals.some((v) => (v || '').toLowerCase().includes(query.toLowerCase()));
  function subtreeHit(n) { return match(n.title, n.url, n.note, typeOf(n.type).name) || (n.children || []).some(subtreeHit); }

  /* ---------- screens ---------- */
  function show(id, push) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    if (push) history.pushState({ screen: id, g: current }, '');
  }
  window.addEventListener('popstate', (e) => {
    if ($('#sheet').classList.contains('show')) { closeSheet(true); return; }
    const st = e.state || { screen: 'screen-home' };
    if (st.screen === 'screen-detail' && st.g) { current = st.g; renderDetail(); }
    show(st.screen || 'screen-home', false);
    if ((st.screen || 'screen-home') === 'screen-home') renderHome();
  });

  /* ---------- home ---------- */
  function renderHome() {
    const all = data.gmails;
    $('#stat-gmails').textContent = fa(all.length);
    $('#stat-items').textContent = fa(all.reduce((a, g) => a + countDesc(g.children), 0));
    $('#stat-links').textContent = fa(all.reduce((a, g) => a + countLinks(g.children), 0));
    const list = $('#gmail-list');
    if (!all.length) {
      list.innerHTML = `<div class="empty"><div class="ill"><svg viewBox="0 0 24 24"><path d="M3 5h18a1 1 0 011 1v12a1 1 0 01-1 1H3a1 1 0 01-1-1V6a1 1 0 011-1zm1 2.4V17h16V7.4l-8 5.6z"/></svg></div>
        <h3>هنوز جیمیلی ثبت نکردی</h3><div>از اینجا شروع کن:</div>
        <ol><li>دکمه نارنجی + را بزن و آدرس جیمیل را ثبت کن.</li><li>روی جیمیل بزن و زیرشاخه‌ها (هارک، ChatGPT، سایت‌ها…) را با لینک اضافه کن.</li><li>هر زیرشاخه می‌تواند زیرشاخه خودش را داشته باشد.</li></ol></div>`;
      return;
    }
    const items = all.filter((g) => !query || match(g.email, g.label, g.note) || (g.children || []).some(subtreeHit));
    if (!items.length) { list.innerHTML = `<div class="empty"><h3>نتیجه‌ای پیدا نشد</h3><div>عبارت دیگری را امتحان کن.</div></div>`; return; }
    list.innerHTML = items.map((g) => {
      const c = countDesc(g.children);
      return `<div class="card gcard" data-id="${g.id}">
        <div class="tile" style="background:${colorFor(g.email)}">${esc((g.label || g.email).trim().charAt(0) || 'G')}</div>
        <div class="gmeta"><div class="email">${hl(g.email)}</div><div class="label">${g.label ? hl(g.label) : 'بدون برچسب'}</div></div>
        <span class="badge">${fa(c)} اتصال</span>
        <span class="chev"><svg viewBox="0 0 24 24"><path d="M8.6 5.4L10 4l8 8-8 8-1.4-1.4L15.2 12z"/></svg></span></div>`;
    }).join('');
  }
  $('#gmail-list').addEventListener('click', (e) => {
    const c = e.target.closest('.gcard'); if (!c) return;
    current = c.dataset.id; renderDetail(); show('screen-detail', true);
  });
  $('#search').addEventListener('input', (e) => { query = e.target.value.trim(); renderHome(); });

  /* ---------- detail ---------- */
  function renderDetail() {
    const g = gmail(); if (!g) { show('screen-home'); return; }
    $('#detail-tile').textContent = (g.label || g.email).trim().charAt(0) || 'G';
    $('#detail-tile').style.background = colorFor(g.email);
    $('#detail-email').textContent = g.email;
    $('#detail-label').textContent = (g.label ? g.label + ' · ' : '') + fa(countDesc(g.children)) + ' اتصال';
    $('#detail-note').textContent = g.note || '';
    const tree = $('#tree');
    if (!(g.children || []).length) {
      tree.innerHTML = `<div class="empty"><div class="ill"><svg viewBox="0 0 24 24"><path d="M6 3a3 3 0 011 5.83V11h6a2 2 0 002-2v-.17a3 3 0 112 0V9a4 4 0 01-4 4H7v2.17A3 3 0 116 15V8.83A3 3 0 016 3z"/></svg></div>
        <h3>هنوز اتصالی نیست</h3><div>با دکمه + اولین اکانت یا سایتی که با این جیمیل ساختی را اضافه کن.</div></div>`;
      return;
    }
    tree.innerHTML = renderNodes(g.children);
  }
  function renderNodes(nodes) {
    return nodes.filter((n) => !query || subtreeHit(n)).map((n) => {
      const kids = n.children || [];
      const open = query ? true : openSet.has(n.id);
      const t = typeOf(n.type);
      const hit = query && match(n.title, n.url, n.note);
      const title = n.url
        ? `<a class="ntitle" href="#" data-open="${n.id}">${hl(n.title)}</a>`
        : `<span class="ntitle">${hl(n.title)}</span>`;
      return `<div class="node" data-id="${n.id}">
        <div class="nrow${hit ? ' hit' : ''}">
          <button class="toggle ${kids.length ? (open ? 'open' : '') : 'none'}" data-toggle="${n.id}" aria-label="باز/بسته"><svg viewBox="0 0 24 24"><path d="M8.6 5.4L10 4l8 8-8 8-1.4-1.4L15.2 12z"/></svg></button>
          <div class="ntype" title="${t.name}">${t.icon}</div>
          <div class="nmain">${title}
            ${n.url ? `<div class="nurl">${hl(n.url)}</div>` : ''}
            ${n.note ? `<div class="nnote">${hl(n.note)}</div>` : ''}
          </div>
          ${kids.length ? `<span class="ncount">${fa(countDesc(kids))}</span>` : ''}
          <button class="nmore" data-more="${n.id}" aria-label="گزینه‌ها"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button>
        </div>
        ${kids.length && open ? `<div class="children">${renderNodes(kids)}</div>` : ''}
      </div>`;
    }).join('');
  }
  $('#tree').addEventListener('click', (e) => {
    const g = gmail(); if (!g) return;
    const o = e.target.closest('[data-open]');
    if (o) { e.preventDefault(); const r = findNode(g.children, o.dataset.open); if (r) openUrl(r.node.url); return; }
    const t = e.target.closest('[data-toggle]');
    if (t) { const id = t.dataset.toggle; openSet.has(id) ? openSet.delete(id) : openSet.add(id); saveOpen(); renderDetail(); return; }
    const m = e.target.closest('[data-more]');
    if (m) { nodeMenu(m.dataset.more); }
  });
  $('#btn-back').onclick = () => history.back();
  $('#btn-open-gmail').onclick = () => { const g = gmail(); if (g) openUrl('https://mail.google.com/mail/u/?authuser=' + encodeURIComponent(g.email)); };
  $('#btn-expand-all').onclick = () => {
    const g = gmail(); const walk = (ns) => ns.forEach((n) => { if ((n.children || []).length) openSet.add(n.id); walk(n.children || []); });
    walk(g.children || []); saveOpen(); renderDetail(); toast('همه شاخه‌ها باز شد');
  };
  $('#btn-collapse-all').onclick = () => {
    const g = gmail(); const walk = (ns) => ns.forEach((n) => { openSet.delete(n.id); walk(n.children || []); });
    walk(g.children || []); saveOpen(); renderDetail(); toast('همه شاخه‌ها بسته شد');
  };
  $('#fab-add-child').onclick = () => nodeForm(null, null);
  $('#btn-gmail-more').onclick = () => gmailMenu(current);

  /* ---------- sheet ---------- */
  let sheetPushed = false;
  function openSheet(html, after) {
    $('#sheet-body').innerHTML = html;
    $('#sheet').classList.add('show'); $('#sheet-backdrop').classList.add('show');
    if (!sheetPushed) { history.pushState({ sheet: true, screen: document.querySelector('.screen.active').id, g: current }, ''); sheetPushed = true; }
    if (after) after($('#sheet-body'));
  }
  function closeSheet(fromPop) {
    $('#sheet').classList.remove('show'); $('#sheet-backdrop').classList.remove('show');
    if (sheetPushed) { sheetPushed = false; if (!fromPop) history.back(); }
  }
  $('#sheet-backdrop').onclick = () => closeSheet();

  function gmailForm(id) {
    const g = id ? data.gmails.find((x) => x.id === id) : null;
    openSheet(`<h3>${g ? 'ویرایش جیمیل' : 'افزودن جیمیل'}</h3><div class="sub">فقط آدرس را می‌نویسی؛ وارد جیمیل نمی‌شوی.</div>
      <div class="field"><label>آدرس جیمیل *</label><input id="f-email" class="ltr" type="email" inputmode="email" placeholder="name@gmail.com" value="${esc(g ? g.email : '')}"></div>
      <div class="field"><label>برچسب (اختیاری)</label><input id="f-label" placeholder="مثلاً کاری، شخصی" value="${esc(g ? g.label : '')}"></div>
      <div class="field"><label>یادداشت (اختیاری)</label><textarea id="f-note">${esc(g ? g.note : '')}</textarea></div>
      <button class="btn" id="f-save">${g ? 'ذخیره تغییرات' : 'ثبت جیمیل'}</button>`, (b) => {
      b.querySelector('#f-save').onclick = () => {
        const email = b.querySelector('#f-email').value.trim();
        if (!email) { toast('آدرس جیمیل را بنویس'); return; }
        const label = b.querySelector('#f-label').value.trim(), note = b.querySelector('#f-note').value.trim();
        if (g) Object.assign(g, { email, label, note });
        else data.gmails.push({ id: uid(), email, label, note, children: [], created: Date.now() });
        save(); closeSheet(); renderHome(); if (g) renderDetail(); toast(g ? 'ذخیره شد' : 'جیمیل ثبت شد');
      };
      setTimeout(() => b.querySelector('#f-email').focus(), 250);
    });
  }
  function gmailMenu(id) {
    openSheet(`<h3>گزینه‌های جیمیل</h3>
      <div class="menu-item" data-a="edit"><span class="mi">✏️</span>ویرایش</div>
      <div class="menu-item" data-a="add"><span class="mi">➕</span>افزودن زیرشاخه</div>
      <div class="menu-item red" data-a="del"><span class="mi">🗑️</span>حذف جیمیل</div>`, (b) => {
      b.onclick = (e) => {
        const a = e.target.closest('[data-a]'); if (!a) return;
        if (a.dataset.a === 'edit') { closeSheet(); setTimeout(() => gmailForm(id), 300); }
        if (a.dataset.a === 'add') { closeSheet(); setTimeout(() => nodeForm(null, null), 300); }
        if (a.dataset.a === 'del') {
          const g = data.gmails.find((x) => x.id === id); const c = countDesc(g.children);
          confirmBox('حذف جیمیل؟', `${g.email}${c ? ' و ' + fa(c) + ' زیرشاخه آن' : ''} حذف می‌شود.`, () => {
            data.gmails = data.gmails.filter((x) => x.id !== id); save(); renderHome(); setTimeout(() => history.back(), 300); toast('حذف شد');
          });
        }
      };
    });
  }
  function nodeForm(nodeId, parentId) {
    const g = gmail(); const r = nodeId ? findNode(g.children, nodeId) : null; const n = r ? r.node : null;
    const parent = parentId ? findNode(g.children, parentId).node : null;
    let sel = n ? n.type : 'account';
    openSheet(`<h3>${n ? 'ویرایش' : 'افزودن زیرشاخه'}</h3>
      <div class="sub">${n ? '' : 'زیرِ: ' + esc(parent ? parent.title : g.email)}</div>
      <div class="field"><label>عنوان *</label><input id="f-title" placeholder="مثلاً اکانت هارک، ربات تلگرام" value="${esc(n ? n.title : '')}"></div>
      <div class="field"><label>لینک</label><input id="f-url" class="ltr" inputmode="url" placeholder="https://… یا @username" value="${esc(n ? n.url : '')}"></div>
      <div class="field"><label>نوع</label><div class="types">${TYPES.map((t) => `<span class="type${t.id === sel ? ' sel' : ''}" data-t="${t.id}">${t.icon} ${t.name}</span>`).join('')}</div></div>
      <div class="field"><label>یادداشت (اختیاری)</label><textarea id="f-note">${esc(n ? n.note : '')}</textarea></div>
      <button class="btn" id="f-save">${n ? 'ذخیره تغییرات' : 'افزودن'}</button>`, (b) => {
      b.querySelector('.types').onclick = (e) => { const t = e.target.closest('[data-t]'); if (!t) return; sel = t.dataset.t; b.querySelectorAll('.type').forEach((x) => x.classList.toggle('sel', x === t)); };
      b.querySelector('#f-save').onclick = () => {
        const title = b.querySelector('#f-title').value.trim(); if (!title) { toast('عنوان را بنویس'); return; }
        const url = normUrl(b.querySelector('#f-url').value), note = b.querySelector('#f-note').value.trim();
        if (n) Object.assign(n, { title, url, note, type: sel });
        else {
          const item = { id: uid(), title, url, note, type: sel, children: [] };
          if (parent) { (parent.children = parent.children || []).push(item); openSet.add(parent.id); saveOpen(); }
          else (g.children = g.children || []).push(item);
        }
        save(); closeSheet(); renderDetail(); toast(n ? 'ذخیره شد' : 'اضافه شد');
      };
      setTimeout(() => b.querySelector('#f-title').focus(), 250);
    });
  }
  function nodeMenu(id) {
    const g = gmail(); const r = findNode(g.children, id); if (!r) return; const n = r.node;
    openSheet(`<h3>${esc(n.title)}</h3><div class="sub" style="direction:ltr;text-align:right">${esc(n.url || 'بدون لینک')}</div>
      ${n.url ? '<div class="menu-item" data-a="open"><span class="mi">↗️</span>باز کردن لینک</div><div class="menu-item" data-a="copy"><span class="mi">📋</span>کپی لینک</div>' : ''}
      <div class="menu-item" data-a="add"><span class="mi">➕</span>افزودن زیرشاخه</div>
      <div class="menu-item" data-a="edit"><span class="mi">✏️</span>ویرایش</div>
      <div class="menu-item" data-a="up"><span class="mi">⬆️</span>بالا بردن</div>
      <div class="menu-item red" data-a="del"><span class="mi">🗑️</span>حذف</div>`, (b) => {
      b.onclick = (e) => {
        const a = e.target.closest('[data-a]'); if (!a) return;
        const act = a.dataset.a;
        if (act === 'open') { closeSheet(); openUrl(n.url); }
        if (act === 'copy') { copyText(n.url); closeSheet(); }
        if (act === 'add') { closeSheet(); setTimeout(() => nodeForm(null, id), 300); }
        if (act === 'edit') { closeSheet(); setTimeout(() => nodeForm(id, null), 300); }
        if (act === 'up') { const i = r.list.indexOf(n); if (i > 0) { r.list.splice(i, 1); r.list.splice(i - 1, 0, n); save(); renderDetail(); } closeSheet(); }
        if (act === 'del') {
          const c = countDesc(n.children);
          confirmBox('حذف شود؟', `«${n.title}»${c ? ' و ' + fa(c) + ' زیرشاخه آن' : ''} حذف می‌شود.`, () => {
            r.list.splice(r.list.indexOf(n), 1); save(); renderDetail(); toast('حذف شد');
          });
        }
      };
    });
  }
  function confirmBox(title, msg, ok) {
    $('#sheet-body').innerHTML = `<h3>${title}</h3><div class="sub">${esc(msg)}</div>
      <button class="btn danger" id="c-ok">بله، حذف کن</button><button class="btn ghost" id="c-no">انصراف</button>`;
    $('#c-no').onclick = () => closeSheet();
    $('#c-ok').onclick = () => { closeSheet(); setTimeout(ok, 50); };
  }
  function copyText(t) {
    const done = () => toast('کپی شد');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => fallback());
    else fallback();
    function fallback() { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove(); }
  }

  /* ---------- menu / about / backup ---------- */
  $('#btn-menu').onclick = () => openSheet(`<h3>منو</h3>
    <div class="menu-item" data-a="add"><span class="mi">➕</span>افزودن جیمیل</div>
    <div class="menu-item" data-a="export"><span class="mi">💾</span>پشتیبان‌گیری</div>
    <div class="menu-item" data-a="import"><span class="mi">📥</span>بازیابی از پشتیبان</div>
    <div class="menu-item" data-a="update"><span class="mi">⬆️</span>بررسی بروزرسانی</div>
    <div class="menu-item" data-a="about"><span class="mi">ℹ️</span>درباره (توسعه‌دهنده: محمد قاسمی)</div>`, (b) => {
    b.onclick = (e) => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      closeSheet();
      setTimeout(() => {
        if (a.dataset.a === 'add') gmailForm(null);
        if (a.dataset.a === 'export') exportData();
        if (a.dataset.a === 'import') importData();
        if (a.dataset.a === 'about') show('screen-about', true);
        if (a.dataset.a === 'update') { show('screen-about', true); checkUpdate(true); }
      }, 300);
    };
  });
  $('#btn-about-back').onclick = () => history.back();
  $('#fab-add-gmail').onclick = () => gmailForm(null);
  $('#btn-export').onclick = exportData;
  $('#btn-import').onclick = importData;

  function exportData() {
    const json = JSON.stringify({ app: 'gmail-manager', developer: 'محمد قاسمی', exported: new Date().toISOString(), ...data }, null, 2);
    openSheet(`<h3>پشتیبان‌گیری</h3><div class="sub">این متن را کپی کن و جایی امن (مثلاً Saved Messages تلگرام) نگه دار.</div>
      <div class="field"><textarea id="x-json" class="ltr" style="min-height:200px;direction:ltr;font-size:12px" readonly>${esc(json)}</textarea></div>
      <button class="btn" id="x-copy">کپی متن پشتیبان</button>`, (b) => {
      b.querySelector('#x-copy').onclick = () => copyText(json);
    });
  }
  function importData() {
    openSheet(`<h3>بازیابی از پشتیبان</h3><div class="sub">متن پشتیبان را اینجا بچسبان. اطلاعات فعلی جایگزین می‌شود.</div>
      <div class="field"><textarea id="i-json" style="min-height:200px;direction:ltr;font-size:12px" placeholder='{"gmails":[...]}'></textarea></div>
      <button class="btn" id="i-ok">بازیابی</button>`, (b) => {
      b.querySelector('#i-ok').onclick = () => {
        try {
          const d = JSON.parse(b.querySelector('#i-json').value);
          if (!d || !Array.isArray(d.gmails)) throw 0;
          data = { gmails: d.gmails }; save(); closeSheet(); renderHome(); toast('بازیابی شد');
        } catch (e) { toast('متن پشتیبان معتبر نیست'); }
      };
    });
  }


  /* ---------- in-app update (GitHub Releases) ---------- */
  const REPO = 'graphtimesofficial-gif/gmail-manager';
  const VER = window.APP_VERSION || { name: 'dev', code: 0 };
  $('#app-ver').textContent = VER.name === 'dev' ? 'توسعه' : fa(VER.name);
  let latest = null;
  async function checkUpdate(manual) {
    const st = $('#update-status');
    if (manual) st.textContent = 'در حال بررسی…';
    try {
      const r = await fetch('https://api.github.com/repos/' + REPO + '/releases/latest', { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      const m = /v?\d+\.\d+\.(\d+)/.exec(j.tag_name || '');
      const code = m ? parseInt(m[1], 10) : 0;
      const isWeb = window.APP_PLATFORM === 'web';
      const apk = (j.assets || []).find((a) => (isWeb ? /\.html$/i : /\.apk$/i).test(a.name));
      if (!apk) throw new Error('no apk');
      latest = { code, name: (j.tag_name || '').replace(/^v/, ''), url: apk.browser_download_url, notes: j.body || '', size: apk.size };
      if (code > VER.code) {
        $('#ub-ver').textContent = 'نسخه ' + fa(latest.name) + ' — الان نسخه ' + fa(VER.name) + ' داری';
        $('#update-banner').hidden = false;
        if (manual) { st.textContent = ''; updateSheet(); }
      } else {
        $('#update-banner').hidden = true;
        if (manual) st.textContent = 'برنامه به‌روز است ✓ (نسخه ' + fa(VER.name) + ')';
      }
    } catch (e) {
      if (manual) st.textContent = 'اتصال به سرور بروزرسانی ممکن نشد. اینترنت را بررسی کن و دوباره بزن.';
    }
  }
  function updateSheet() {
    if (!latest) return;
    openSheet(`<h3>بروزرسانی به نسخه ${fa(latest.name)}</h3>
      <div class="sub">نسخه فعلی: ${fa(VER.name)} · حجم: ${fa((latest.size / 1048576).toFixed(1))} مگابایت</div>
      ${latest.notes ? `<div class="changelog">${esc(latest.notes)}</div>` : ''}
      <div class="sub">${window.APP_PLATFORM === 'web' ? 'فایل جدید را دانلود کن و جایگزین فایل قبلی کن (همان اسم و همان پوشه) تا اطلاعاتت بماند.' : 'بعد از دانلود، فایل را باز کن و «بروزرسانی/نصب» را بزن. اطلاعاتت سر جایش می‌ماند.'}</div>
      <button class="btn" id="u-go">دانلود و نصب</button>
      <button class="btn ghost" id="u-later">بعداً</button>`, (b) => {
      b.querySelector('#u-go').onclick = () => { closeSheet(); openUrl(latest.url); toast('دانلود شروع شد'); };
      b.querySelector('#u-later').onclick = () => closeSheet();
    });
  }
  $('#ub-go').onclick = updateSheet;
  $('#btn-update').onclick = () => checkUpdate(true);
  setTimeout(() => checkUpdate(false), 1200);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(false); });

  history.replaceState({ screen: 'screen-home' }, '');
  renderHome();
})();
