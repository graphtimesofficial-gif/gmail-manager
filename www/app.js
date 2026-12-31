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
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.gmails)) { d.deleted = d.deleted || {}; return d; } } catch (e) {}
    return { gmails: [], deleted: {} };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(data)); if (window.__gmSync) window.__gmSync.schedule(); }
  function touchCur() { const g = data.gmails.find((x) => x.id === current); if (g) g.updated = Date.now(); }
  /* ---------- crypto (PBKDF2 + AES-GCM) ---------- */
  const TE = new TextEncoder(), TD = new TextDecoder();
  const b64 = (u) => { const a = new Uint8Array(u); let s2 = ''; for (let i = 0; i < a.length; i++) s2 += String.fromCharCode(a[i]); return btoa(s2); };
  const ub64 = (x) => Uint8Array.from(atob(x), (ch) => ch.charCodeAt(0));
  let KEYC = null, keyCheck = null;
  async function deriveKey(pass, salt, iter) {
    const base = await crypto.subtle.importKey('raw', TE.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: ub64(salt), iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encWith(key, str) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, TE.encode(str)); return b64(iv) + ':' + b64(ct); }
  async function decWith(key, str) { const [i, c] = String(str).split(':'); return TD.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ub64(i) }, key, ub64(c))); }
  const encS = (str) => (str ? encWith(KEYC, str) : Promise.resolve(''));
  async function decS(str) { if (!str) return ''; try { return await decWith(KEYC, str); } catch (e) { return null; } }
  function genPass(n) {
    const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?-_+='];
    const all = sets.join(''); const r = crypto.getRandomValues(new Uint32Array(n || 16));
    let out = sets.map((st, i) => st[r[i] % st.length]).join('');
    for (let i = 4; i < r.length; i++) out += all[r[i] % all.length];
    return out.split('').sort(() => (crypto.getRandomValues(new Uint8Array(1))[0] & 1) - 0.5).join('');
  }
  const pwField = (id, val, ph) => `<div class="pw-wrap"><span class="pw-in"><input id="${id}" type="password" class="ltr" placeholder="${ph || ''}" value="${esc(val || '')}" autocomplete="new-password"><button class="pw-eye" data-eye="${id}" type="button">👁</button></span><button class="pw-gen" data-gen="${id}" type="button">🎲 ساخت رمز</button></div>`;
  document.addEventListener('click', (e) => {
    const eye = e.target.closest('[data-eye]'); if (eye) { const i = document.getElementById(eye.dataset.eye); i.type = i.type === 'password' ? 'text' : 'password'; }
    const gen = e.target.closest('[data-gen]'); if (gen) { const i = document.getElementById(gen.dataset.gen); i.value = genPass(16); i.type = 'text'; toast('رمز قوی ساخته شد'); }
  });

  function saveOpen() { localStorage.setItem(OPEN_KEY, JSON.stringify([...openSet])); }

  function normUrl(u) {
    u = (u || '').trim();
    if (!u) return '';
    if (/^@[\w\d_]{3,}$/.test(u)) return 'https://t.me/' + u.slice(1);
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
    return 'https://' + u;
  }
  const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const isWindows = () => /Windows/i.test(navigator.userAgent);
  const openerOn = () => localStorage.getItem('gm_opener') === '1';
  function openUrl(u, prof) {
    if (!u) return;
    if (prof && !isNative() && isWindows() && openerOn() && /^https?:/i.test(u) && (prof.email || prof.pname)) {
      const link = 'gmopen://open?b=' + encodeURIComponent(prof.browser || 'chrome') + '&p=' + encodeURIComponent(prof.pname || prof.email) + '&u=' + encodeURIComponent(u);
      window.location.href = link; return;
    }
    if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
      window.location.href = u; // Capacitor opens external links in the browser / matching app
    } else {
      window.open(u, '_blank', 'noopener');
    }
  }
  const FMT = (() => { try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return null; } })();
  const fdate = (t) => (t ? (FMT ? FMT.format(new Date(t)) : new Date(t).toLocaleString()) : 'ثبت نشده (قبل از اضافه شدن تاریخ)');
  const browserName = (b) => (b === 'edge' ? 'Edge' : 'Chrome');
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
  const isDesk = () => window.matchMedia('(min-width: 900px)').matches;
  const gmail = () => data.gmails.find((g) => g.id === current);

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800); }
  function hl(text) {
    const s = esc(text); if (!query) return s;
    const q = esc(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return s.replace(new RegExp(q, 'gi'), (m) => '<mark>' + m + '</mark>');
  }
  const match = (...vals) => vals.some((v) => (v || '').toLowerCase().includes(query.toLowerCase()));
  function subtreeHit(n) { return match(n.title, n.url, n.note, n.mail, typeOf(n.type).name) || (n.children || []).some(subtreeHit); }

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
        <h3>هنوز پروفایلی ثبت نکردی</h3><div>از اینجا شروع کن:</div>
        <ol><li>دکمه نارنجی + را بزن و پروفایل مرورگرت را با جیمیلش ثبت کن.</li><li>روی پروفایل بزن و اکانت‌هایی که در آن ساختی (هارک، ChatGPT، سایت‌ها…) را با لینک و جیمیل ثبت‌نام اضافه کن.</li><li>هر اکانت می‌تواند زیرشاخه خودش را داشته باشد.</li></ol></div>`;
      return;
    }
    const items = all.filter((g) => !query || match(g.email, g.label, g.note) || (g.children || []).some(subtreeHit));
    if (!items.length) { list.innerHTML = `<div class="empty"><h3>نتیجه‌ای پیدا نشد</h3><div>عبارت دیگری را امتحان کن.</div></div>`; return; }
    list.innerHTML = items.map((g) => {
      const c = countDesc(g.children);
      return `<div class="card gcard${isDesk() && g.id === current ? ' sel' : ''}" data-id="${g.id}">
        <div class="tile" style="background:${colorFor(g.email)}">${esc((g.label || g.email).trim().charAt(0) || 'G')}</div>
        <div class="gmeta"><div class="email">${hl(g.email)}</div><div class="label"><bdi>${browserName(g.browser)}</bdi>${g.pname ? ' · ' + hl(g.pname) : ''}${g.label ? ' · ' + hl(g.label) : ''}</div></div>
        <span class="badge">${fa(c)} اکانت</span>
        <span class="chev"><svg viewBox="0 0 24 24"><path d="M8.6 5.4L10 4l8 8-8 8-1.4-1.4L15.2 12z"/></svg></span></div>`;
    }).join('');
  }
  $('#gmail-list').addEventListener('click', (e) => {
    const c = e.target.closest('.gcard'); if (!c) return;
    current = c.dataset.id; renderDetail();
    if (isDesk()) { show('screen-detail', false); renderHome(); } else show('screen-detail', true);
  });
  $('#search').addEventListener('input', (e) => { query = e.target.value.trim(); renderHome(); });

  /* ---------- detail ---------- */
  function renderDetail() {
    const g = gmail();
    document.body.classList.toggle('no-sel', !g);
    if (!g) {
      if (isDesk()) {
        $('#tree').innerHTML = `<div class="empty desk-empty"><div class="ill"><svg viewBox="0 0 24 24"><path d="M3 5h18a1 1 0 011 1v12a1 1 0 01-1 1H3a1 1 0 01-1-1V6a1 1 0 011-1zm1 2.4V17h16V7.4l-8 5.6z"/></svg></div><h3>${data.gmails.length ? 'یک پروفایل را از لیست انتخاب کن' : 'اول یک پروفایل اضافه کن'}</h3><div>اکانت‌ها و لینک‌هایش اینجا به‌صورت درختی نمایش داده می‌شود.</div></div>`;
      } else show('screen-home');
      return;
    }
    $('#detail-tile').textContent = (g.label || g.email).trim().charAt(0) || 'G';
    $('#detail-tile').style.background = colorFor(g.email);
    $('#detail-email').textContent = g.email;
    $('#detail-label').innerHTML = 'پروفایل <bdi>' + browserName(g.browser) + '</bdi>' + (g.pname ? ' «<bdi>' + esc(g.pname) + '</bdi>»' : '') + ' · ' + fa(countDesc(g.children)) + ' اکانت';
    $('#detail-note').textContent = g.note || '';
    $('#detail-cred').innerHTML = `<span class="cred-chip">📧 <span class="v">${esc(g.email)}</span><button data-copy-email="1">کپی</button></span>`
      + (g.pw ? `<span class="cred-chip">🔑 <span class="v" id="pw-mask">••••••••</span><button data-pw="show">نمایش</button><button data-pw="copy">کپی</button></span>` : `<span class="cred-chip muted">🔑 رمز ثبت نشده <button data-pw="add">افزودن</button></span>`)
      + (g.tfa ? `<span class="cred-chip">🛡️ تأیید دومرحله‌ای فعال</span>` : '')
      + (g.recEmail ? `<span class="cred-chip">↩️ <span class="v">${esc(g.recEmail)}</span></span>` : '')
      + (g.recPhone ? `<span class="cred-chip">📱 <span class="v">${esc(g.recPhone)}</span></span>` : '');
    const tree = $('#tree');
    if (!(g.children || []).length) {
      tree.innerHTML = `<div class="empty"><div class="ill"><svg viewBox="0 0 24 24"><path d="M6 3a3 3 0 011 5.83V11h6a2 2 0 002-2v-.17a3 3 0 112 0V9a4 4 0 01-4 4H7v2.17A3 3 0 116 15V8.83A3 3 0 016 3z"/></svg></div>
        <h3>هنوز اکانتی نیست</h3><div>با دکمه + اولین اکانت یا سایتی که در این پروفایل ساختی را اضافه کن.</div></div>`;
      return;
    }
    const view = localStorage.getItem('gm_view') || 'diagram';
    document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('primary', b.dataset.view === view));
    $('#btn-expand-all').hidden = $('#btn-collapse-all').hidden = view === 'diagram';
    tree.classList.toggle('is-diagram', view === 'diagram');
    tree.innerHTML = view === 'diagram' ? renderDiagram(g) : renderNodes(g.children);
  }
  function renderNodes(nodes) {
    return nodes.filter((n) => !query || subtreeHit(n)).map((n) => {
      const kids = n.children || [];
      const open = query ? true : openSet.has(n.id);
      const t = typeOf(n.type);
      const hit = query && match(n.title, n.url, n.note, n.mail);
      const title = `<span class="ntitle${n.url ? ' is-link' : ''}">${hl(n.title)}</span>`;
      return `<div class="node" data-id="${n.id}">
        <div class="nrow${hit ? ' hit' : ''}${n.url ? ' has-link' : ''}" data-row="${n.id}" title="${n.url ? esc(n.url) : ''}">
          <button class="toggle ${kids.length ? (open ? 'open' : '') : 'none'}" data-toggle="${n.id}" aria-label="باز/بسته"><svg viewBox="0 0 24 24"><path d="M8.6 5.4L10 4l8 8-8 8-1.4-1.4L15.2 12z"/></svg></button>
          <div class="ntype" title="${t.name}">${t.icon}</div>
          <div class="nmain">${title}
            ${n.url ? `<div class="nurl">${hl(n.url)}</div>` : ''}
            ${n.mail ? `<div class="nmail">✉️ <span>${hl(n.mail)}</span></div>` : ''}
            ${n.note ? `<div class="nnote">${hl(n.note)}</div>` : ''}
          </div>
          ${n.pw || n.user ? '<span class="kbadge" title="اطلاعات ورود">🔑</span>' : ''}
          ${kids.length ? `<span class="ncount">${fa(countDesc(kids))}</span>` : ''}
          ${n.url ? `<button class="ngo" data-go="${n.id}" title="باز کردن لینک" aria-label="باز کردن لینک">↗</button>` : ''}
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
    const go = e.target.closest('[data-go]');
    if (go) { const r = findNode(g.children, go.dataset.go); if (r) openUrl(r.node.url, g); return; }
    if (e.target.closest('[data-zoom]')) { const z = e.target.closest('[data-zoom]').dataset.zoom; zoom = z === 'in' ? Math.min(zoom + 0.15, 1.6) : z === 'out' ? Math.max(zoom - 0.15, 0.4) : 1; const o = $('#org'); if (o) o.style.zoom = zoom; return; }
    if (e.target.closest('[data-root]')) { gmailForm(g.id); return; }
    const row = e.target.closest('[data-row]');
    if (row) itemPage(row.dataset.row);
  });
  $('#btn-back').onclick = () => history.back();
  $('#btn-open-gmail').onclick = () => { const g = gmail(); if (g) openUrl('https://mail.google.com/mail/u/?authuser=' + encodeURIComponent(g.email), g); };
  document.querySelectorAll('[data-view]').forEach((b) => b.onclick = () => { localStorage.setItem('gm_view', b.dataset.view); renderDetail(); });
  let zoom = 1;
  function renderDiagram(g) {
    const box = (n) => {
      const t = typeOf(n.type); let host = '';
      try { host = n.url ? new URL(n.url).hostname.replace(/^www\./, '') : ''; } catch (e) { host = n.url || ''; }
      const hit = query && match(n.title, n.url, n.note, n.mail);
      return `<div class="obox${n.url ? ' has-link' : ''}${hit ? ' hit' : ''}" data-row="${n.id}"><span class="oic">${t.icon}</span><b>${hl(n.title)}</b>${host ? `<small>${esc(host)}</small>` : ''}${n.mail && n.mail !== g.email ? `<small class="om">✉️ ${esc(n.mail)}</small>` : ''}</div>`;
    };
    const branch = (ns) => ns.filter((n) => !query || subtreeHit(n)).map((n) => `<li>${box(n)}${(n.children || []).length ? `<ul>${branch(n.children)}</ul>` : ''}</li>`).join('');
    return `<div class="org-tools"><button class="chip-btn" data-zoom="out">－</button><button class="chip-btn" data-zoom="reset">۱۰۰٪</button><button class="chip-btn" data-zoom="in">＋</button></div>
      <div class="org-wrap"><div class="org" id="org" style="zoom:${zoom}"><ul><li><div class="obox root" data-root="1"><span class="oic">🧭</span><b>${esc(g.email)}</b><small class="rt">پروفایل <bdi>${browserName(g.browser)}</bdi>${g.pname ? ' «<bdi>' + esc(g.pname) + '</bdi>»' : ''}</small></div><ul>${branch(g.children)}</ul></li></ul></div></div>`;
  }
  function itemPage(id) {
    const g = gmail(); const r = findNode(g.children, id); if (!r) return; const n = r.node; const t = typeOf(n.type);
    const kids = n.children || [];
    openSheet(`<div class="ip-head"><div class="ntype big">${t.icon}</div><div><h3>${esc(n.title)}</h3><div class="sub">${t.name}${r.parent ? ' · زیرِ «' + esc(r.parent.title) + '»' : ''}</div></div></div>
      ${n.url ? `<div class="ip-link"><div class="ip-url" id="ip-url">${esc(n.url)}</div><div class="ip-btns"><button class="btn" id="ip-open">↗ باز کردن در پروفایل <bdi>${browserName(g.browser)}</bdi></button><button class="btn ghost" id="ip-copy">📋 کپی لینک</button></div></div>` : '<div class="sub">لینکی ثبت نشده.</div>'}
      <div class="card about-card ip-info">
        <div class="row"><span>پروفایل مرورگر</span><b class="ltr-b">${esc(g.email)}${g.pname ? ' («' + esc(g.pname) + '»)' : ''}</b></div>
        <div class="row"><span>ثبت‌نام با جیمیل</span><b class="ltr-b">${esc(n.mail || g.email)}</b></div>
        ${n.user ? `<div class="row"><span>نام کاربری</span><b class="ltr-b">${esc(n.user)} <button class="mini" id="ip-cu">کپی</button></b></div>` : ''}
        ${n.pw ? `<div class="row"><span>رمز</span><b class="ltr-b"><span id="ip-pw">••••••••</span> <button class="mini" id="ip-sp">نمایش</button><button class="mini" id="ip-cp">کپی</button></b></div>` : ''}
        <div class="row"><span>تاریخ ثبت</span><b>${fdate(n.created)}</b></div>
        ${n.updated && n.updated !== n.created ? `<div class="row"><span>آخرین ویرایش</span><b>${fdate(n.updated)}</b></div>` : ''}
        <div class="row"><span>زیرشاخه‌ها</span><b>${fa(countDesc(kids))}</b></div>
      </div>
      ${n.note ? `<div class="changelog">${esc(n.note)}</div>` : ''}
      ${kids.length ? `<div class="sec-title">زیرشاخه‌ها</div><div class="ip-kids">${kids.map((k) => `<button class="chip-btn" data-kid="${k.id}">${typeOf(k.type).icon} ${esc(k.title)}</button>`).join('')}</div>` : ''}
      <div class="ip-actions">
        <button class="chip-btn" data-a="add">➕ زیرشاخه</button><button class="chip-btn" data-a="edit">✏️ ویرایش</button><button class="chip-btn" data-a="up">⬆️ بالا</button><button class="chip-btn danger-chip" data-a="del">🗑️ حذف</button>
      </div>`, (b) => {
      const q = (x) => b.querySelector(x);
      if (q('#ip-open')) q('#ip-open').onclick = () => openUrl(n.url, g);
      if (q('#ip-copy')) q('#ip-copy').onclick = () => copyText(n.url);
      if (q('#ip-cu')) q('#ip-cu').onclick = () => copyText(n.user);
      if (q('#ip-cp') || q('#ip-sp')) {
        const withPw = async (fn) => { const pw = await decS(n.pw); if (pw === null) { toast('این رمز با رمز ورود فعلی باز نمی‌شود'); return; } fn(pw); };
        q('#ip-cp').onclick = () => withPw(copyText);
        q('#ip-sp').onclick = () => withPw((pw) => { const m = q('#ip-pw'); const on = m.dataset.on === '1'; m.textContent = on ? '••••••••' : pw; m.dataset.on = on ? '' : '1'; q('#ip-sp').textContent = on ? 'نمایش' : 'پنهان'; });
      }
      b.querySelectorAll('[data-kid]').forEach((k) => k.onclick = () => { closeSheet(); setTimeout(() => itemPage(k.dataset.kid), 300); });
      b.querySelector('.ip-actions').onclick = (e) => {
        const a = e.target.closest('[data-a]'); if (!a) return; const act = a.dataset.a;
        if (act === 'add') { closeSheet(); setTimeout(() => nodeForm(null, id), 300); }
        if (act === 'edit') { closeSheet(); setTimeout(() => nodeForm(id, null), 300); }
        if (act === 'up') { const i = r.list.indexOf(n); if (i > 0) { r.list.splice(i, 1); r.list.splice(i - 1, 0, n); touchCur(); save(); renderDetail(); toast('جابه‌جا شد'); } }
        if (act === 'del') {
          const c = countDesc(n.children);
          confirmBox('حذف شود؟', `«${n.title}»${c ? ' و ' + fa(c) + ' زیرشاخه آن' : ''} حذف می‌شود.`, () => { r.list.splice(r.list.indexOf(n), 1); touchCur(); save(); renderDetail(); toast('حذف شد'); });
        }
      };
    });
  }
  $('#btn-expand-all').onclick = () => {
    const g = gmail(); const walk = (ns) => ns.forEach((n) => { if ((n.children || []).length) openSet.add(n.id); walk(n.children || []); });
    walk(g.children || []); saveOpen(); renderDetail(); toast('همه شاخه‌ها باز شد');
  };
  $('#btn-collapse-all').onclick = () => {
    const g = gmail(); const walk = (ns) => ns.forEach((n) => { openSet.delete(n.id); walk(n.children || []); });
    walk(g.children || []); saveOpen(); renderDetail(); toast('همه شاخه‌ها بسته شد');
  };
  $('#detail-cred').addEventListener('click', async (e) => {
    const g = gmail(); if (!g) return;
    if (e.target.closest('[data-copy-email]')) { copyText(g.email); return; }
    const b = e.target.closest('[data-pw]'); if (!b) return;
    if (b.dataset.pw === 'add') { gmailForm(g.id); return; }
    const pw = await decS(g.pw); if (pw === null) { toast('این رمز با رمز ورود فعلی باز نمی‌شود'); return; }
    if (b.dataset.pw === 'copy') copyText(pw);
    else { const m = $('#pw-mask'); const showing = m.dataset.on === '1'; m.textContent = showing ? '••••••••' : pw; m.dataset.on = showing ? '' : '1'; b.textContent = showing ? 'نمایش' : 'پنهان'; }
  });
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
  $('#sheet-close').onclick = () => closeSheet();
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#sheet').classList.contains('show')) closeSheet(); });

  function gmailForm(id) {
    const g = id ? data.gmails.find((x) => x.id === id) : null;
    let br = (g && g.browser) || 'chrome';
    openSheet(`<h3>${g ? 'ویرایش پروفایل' : 'افزودن پروفایل مرورگر'}</h3><div class="sub">جیمیلی که پروفایل مرورگر با آن ساخته شده را بنویس؛ وارد جیمیل نمی‌شوی.</div>
      <div class="field"><label>جیمیل پروفایل *</label><input id="f-email" class="ltr" type="email" inputmode="email" placeholder="name@gmail.com" value="${esc(g ? g.email : '')}"></div>
      <div class="field"><label>مرورگر</label><div class="seg" id="f-br"><span data-b="chrome" class="${br === 'chrome' ? 'sel' : ''}">Chrome</span><span data-b="edge" class="${br === 'edge' ? 'sel' : ''}">Edge</span></div></div>
      <div class="field"><label>نام پروفایل در مرورگر (اختیاری؛ برای پروفایلی که با ایمیل وارد نشده)</label><input id="f-pname" placeholder="مثلاً mn" value="${esc(g ? g.pname : '')}"></div>
      <div class="field"><label>برچسب (اختیاری)</label><input id="f-label" placeholder="مثلاً کاری، شخصی" value="${esc(g ? g.label : '')}"></div>
      <div class="sec-title">🔐 اطلاعات امنیتی (رمزنگاری‌شده)</div>
      <div class="field"><label>رمز جیمیل پروفایل</label>${pwField('f-pw', '', 'رمز این جیمیل')}</div>
      <div class="field"><label>ایمیل بازیابی</label><input id="f-rec" class="ltr" inputmode="email" value="${esc(g ? g.recEmail : '')}"></div>
      <div class="field"><label>شماره بازیابی</label><input id="f-phone" class="ltr" inputmode="tel" value="${esc(g ? g.recPhone : '')}"></div>
      <label class="check"><input type="checkbox" id="f-tfa" ${g && g.tfa ? 'checked' : ''}> تأیید دومرحله‌ای (2FA) فعال است</label>
      <div class="field"><label>یادداشت (اختیاری)</label><textarea id="f-note">${esc(g ? g.note : '')}</textarea></div>
      <button class="btn" id="f-save">${g ? 'ذخیره تغییرات' : 'ثبت جیمیل'}</button>`, async (b) => {
      b.querySelector('#f-br').onclick = (e) => { const t = e.target.closest('[data-b]'); if (!t) return; br = t.dataset.b; b.querySelectorAll('#f-br span').forEach((x) => x.classList.toggle('sel', x === t)); };
      if (g && g.pw) { const v = await decS(g.pw); if (v !== null) b.querySelector('#f-pw').value = v; }
      b.querySelector('#f-save').onclick = async () => {
        const email = b.querySelector('#f-email').value.trim();
        if (!email) { toast('آدرس جیمیل را بنویس'); return; }
        const label = b.querySelector('#f-label').value.trim(), note = b.querySelector('#f-note').value.trim();
        const pw = await encS(b.querySelector('#f-pw').value);
        const extra = { browser: br, pname: b.querySelector('#f-pname').value.trim(), recEmail: b.querySelector('#f-rec').value.trim(), recPhone: b.querySelector('#f-phone').value.trim(), tfa: b.querySelector('#f-tfa').checked, pw };
        if (g) Object.assign(g, { email, label, note, updated: Date.now() }, extra);
        else data.gmails.push(Object.assign({ id: uid(), email, label, note, children: [], created: Date.now(), updated: Date.now() }, extra));
        save(); closeSheet(); renderHome(); if (g) renderDetail(); toast(g ? 'ذخیره شد' : 'پروفایل ثبت شد');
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
            data.gmails = data.gmails.filter((x) => x.id !== id); (data.deleted = data.deleted || {})[id] = Date.now(); if (current === id) current = null; save(); renderHome(); if (isDesk()) renderDetail(); else setTimeout(() => history.back(), 300); toast('حذف شد');
          });
        }
      };
    });
  }
  function allMails() {
    const set = new Set();
    data.gmails.forEach((g) => { set.add(g.email); const w = (ns) => (ns || []).forEach((n) => { if (n.mail) set.add(n.mail); w(n.children); }); w(g.children); });
    return [...set].filter(Boolean);
  }
  function nodeForm(nodeId, parentId) {
    const g = gmail(); const r = nodeId ? findNode(g.children, nodeId) : null; const n = r ? r.node : null;
    const parent = parentId ? findNode(g.children, parentId).node : null;
    let sel = n ? n.type : 'account';
    openSheet(`<h3>${n ? 'ویرایش' : 'افزودن زیرشاخه'}</h3>
      <div class="sub">${n ? '' : 'زیرِ: ' + esc(parent ? parent.title : g.email)}</div>
      <div class="field"><label>عنوان *</label><input id="f-title" placeholder="مثلاً اکانت هارک، ربات تلگرام" value="${esc(n ? n.title : '')}"></div>
      <div class="field"><label>ثبت‌نام با جیمیل</label><input id="f-mail" class="ltr" inputmode="email" list="mail-list" value="${esc(n ? (n.mail || g.email) : g.email)}"><datalist id="mail-list">${allMails().map((m) => `<option value="${esc(m)}">`).join('')}</datalist></div>
      <div class="field"><label>لینک</label><input id="f-url" class="ltr" inputmode="url" placeholder="https://… یا @username" value="${esc(n ? n.url : '')}"></div>
      <div class="field"><label>نوع</label><div class="types">${TYPES.map((t) => `<span class="type${t.id === sel ? ' sel' : ''}" data-t="${t.id}">${t.icon} ${t.name}</span>`).join('')}</div></div>
      <div class="sec-title">🔐 اطلاعات ورود (اختیاری)</div>
      <div class="field"><label>نام کاربری / ایمیل ورود</label><input id="f-user" class="ltr" value="${esc(n ? n.user : '')}"></div>
      <div class="field"><label>رمز</label>${pwField('f-pw', '', 'رمز این اکانت')}</div>
      <div class="field"><label>یادداشت (اختیاری)</label><textarea id="f-note">${esc(n ? n.note : '')}</textarea></div>
      <button class="btn" id="f-save">${n ? 'ذخیره تغییرات' : 'افزودن'}</button>`, async (b) => {
      if (n && n.pw) { const v = await decS(n.pw); if (v !== null) b.querySelector('#f-pw').value = v; }
      b.querySelector('.types').onclick = (e) => { const t = e.target.closest('[data-t]'); if (!t) return; sel = t.dataset.t; b.querySelectorAll('.type').forEach((x) => x.classList.toggle('sel', x === t)); };
      b.querySelector('#f-save').onclick = async () => {
        const title = b.querySelector('#f-title').value.trim(); if (!title) { toast('عنوان را بنویس'); return; }
        const url = normUrl(b.querySelector('#f-url').value), note = b.querySelector('#f-note').value.trim();
        const user = b.querySelector('#f-user').value.trim(), pw = await encS(b.querySelector('#f-pw').value);
        const mail = b.querySelector('#f-mail').value.trim();
        if (n) Object.assign(n, { title, url, note, type: sel, user, pw, mail, updated: Date.now() });
        else {
          const now = Date.now();
          const item = { id: uid(), title, url, note, type: sel, user, pw, mail, created: now, updated: now, children: [] };
          if (parent) { (parent.children = parent.children || []).push(item); openSet.add(parent.id); saveOpen(); }
          else (g.children = g.children || []).push(item);
        }
        touchCur(); save(); closeSheet(); renderDetail(); toast(n ? 'ذخیره شد' : 'اضافه شد');
      };
      setTimeout(() => b.querySelector('#f-title').focus(), 250);
    });
  }
  function nodeMenu(id) {
    const g = gmail(); const r = findNode(g.children, id); if (!r) return; const n = r.node;
    openSheet(`<h3>${esc(n.title)}</h3><div class="sub" style="direction:ltr;text-align:right">${esc(n.url || 'بدون لینک')}</div>
      ${n.url ? '<div class="menu-item" data-a="open"><span class="mi">↗️</span>باز کردن لینک</div><div class="menu-item" data-a="copy"><span class="mi">📋</span>کپی لینک</div>' : ''}
      ${n.user ? '<div class="menu-item" data-a="cuser"><span class="mi">👤</span>کپی نام کاربری</div>' : ''}
      ${n.pw ? '<div class="menu-item" data-a="cpw"><span class="mi">🔑</span>کپی رمز</div><div class="menu-item" data-a="spw"><span class="mi">👁</span>نمایش رمز</div>' : ''}
      <div class="menu-item" data-a="add"><span class="mi">➕</span>افزودن زیرشاخه</div>
      <div class="menu-item" data-a="edit"><span class="mi">✏️</span>ویرایش</div>
      <div class="menu-item" data-a="up"><span class="mi">⬆️</span>بالا بردن</div>
      <div class="menu-item red" data-a="del"><span class="mi">🗑️</span>حذف</div>`, (b) => {
      b.onclick = (e) => {
        const a = e.target.closest('[data-a]'); if (!a) return;
        const act = a.dataset.a;
        if (act === 'open') { closeSheet(); openUrl(n.url); }
        if (act === 'copy') { copyText(n.url); closeSheet(); }
        if (act === 'cuser') { copyText(n.user); closeSheet(); }
        if (act === 'cpw' || act === 'spw') {
          decS(n.pw).then((pw) => {
            if (pw === null) { toast('این رمز با رمز ورود فعلی باز نمی‌شود'); return; }
            if (act === 'cpw') { copyText(pw); closeSheet(); }
            else { $('#sheet-body').innerHTML = `<h3>رمز «${esc(n.title)}»</h3>${n.user ? `<div class="sub" style="direction:ltr;text-align:right">${esc(n.user)}</div>` : ''}<div class="pw-show">${esc(pw)}</div><button class="btn" id="pw-c">کپی رمز</button>`; $('#pw-c').onclick = () => { copyText(pw); closeSheet(); }; }
          });
        }
        if (act === 'add') { closeSheet(); setTimeout(() => nodeForm(null, id), 300); }
        if (act === 'edit') { closeSheet(); setTimeout(() => nodeForm(id, null), 300); }
        if (act === 'up') { const i = r.list.indexOf(n); if (i > 0) { r.list.splice(i, 1); r.list.splice(i - 1, 0, n); touchCur(); save(); renderDetail(); } closeSheet(); }
        if (act === 'del') {
          const c = countDesc(n.children);
          confirmBox('حذف شود؟', `«${n.title}»${c ? ' و ' + fa(c) + ' زیرشاخه آن' : ''} حذف می‌شود.`, () => {
            r.list.splice(r.list.indexOf(n), 1); touchCur(); save(); renderDetail(); toast('حذف شد');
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
    <div class="menu-item" data-a="opener"><span class="mi">🪟</span>باز کردن لینک در پروفایل (ویندوز)</div>
    <div class="menu-item" data-a="theme"><span class="mi">🎨</span>ظاهر و تم</div>
    <div class="menu-item" data-a="security"><span class="mi">🔐</span>امنیت و رمز ورود</div>
    <div class="menu-item" data-a="sync"><span class="mi">☁️</span>اتصال گوشی و ویندوز (همگام‌سازی)</div>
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
        if (a.dataset.a === 'sync') syncSheet();
        if (a.dataset.a === 'security') securitySheet();
        if (a.dataset.a === 'theme') themeSheet();
        if (a.dataset.a === 'opener') openerSheet();
        if (a.dataset.a === 'update') { show('screen-about', true); checkUpdate(true); }
      }, 300);
    };
  });
  $('#btn-about-back').onclick = () => history.back();
  $('#fab-add-gmail').onclick = () => gmailForm(null);
  $('#btn-export').onclick = exportData;
  $('#btn-import').onclick = importData;

  function exportData() {
    const json = JSON.stringify(Object.assign({ app: 'gmail-manager', developer: 'محمد قاسمی', exported: new Date().toISOString(), note: 'رمزها رمزنگاری شده‌اند و فقط با رمز ورود برنامه باز می‌شوند' }, data), null, 2);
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
          const now = Date.now(); data = { gmails: d.gmails.map((g) => Object.assign({}, g, { updated: now })), deleted: {}, vault: d.vault ? Object.assign({}, d.vault, { changed: now }) : data.vault }; save(); if (d.vault && d.vault.check !== keyCheck) setTimeout(lock, 400); closeSheet(); renderHome(); toast('بازیابی شد');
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
      const isWeb = window.APP_PLATFORM === 'web' || window.APP_PLATFORM === 'pwa';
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
      <div class="sub">${window.APP_PLATFORM === 'pwa' ? 'برای رفتن به نسخه جدید فقط «بروزرسانی» را بزن.' : window.APP_PLATFORM === 'web' ? 'فایل جدید را دانلود کن و جایگزین فایل قبلی کن (همان اسم و همان پوشه) تا اطلاعاتت بماند.' : 'بعد از دانلود، فایل را باز کن و «بروزرسانی/نصب» را بزن. اطلاعاتت سر جایش می‌ماند.'}</div>
      <button class="btn" id="u-go">${window.APP_PLATFORM === 'pwa' ? 'بروزرسانی' : 'دانلود و نصب'}</button>
      <button class="btn ghost" id="u-later">بعداً</button>`, (b) => {
      b.querySelector('#u-go').onclick = () => { closeSheet(); if (window.APP_PLATFORM === 'pwa') { location.reload(); return; } openUrl(latest.url); toast('دانلود شروع شد'); };
      b.querySelector('#u-later').onclick = () => closeSheet();
    });
  }
  $('#ub-go').onclick = updateSheet;
  $('#btn-update').onclick = () => checkUpdate(true);
  setTimeout(() => checkUpdate(false), 1200);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(false); });


  /* ---------- cloud sync (secret GitHub Gist) ---------- */
  const TOK_KEY = 'gm_sync_token', GIST_KEY = 'gm_sync_gist', FILE = 'gmail-manager-data.json';
  const GH = 'https://api.github.com';
  let syncing = false, again = false, timer = null, lastOk = 0;
  const token = () => localStorage.getItem(TOK_KEY) || '';
  function setChip(state, text) {
    const c = $('#sync-chip'); if (!c) return;
    c.className = 'sync-chip ' + state; c.querySelector('span').textContent = text;
  }
  function refreshChip() {
    if (!token()) setChip('off', 'اتصال به گوشی/ویندوز');
    else if (lastOk) setChip('ok', 'همگام ✓');
  }
  async function gh(path, opt) {
    opt = opt || {};
    const r = await fetch(GH + path, Object.assign({}, opt, { cache: 'no-store', headers: Object.assign({ Authorization: 'token ' + token(), Accept: 'application/vnd.github+json' }, opt.body ? { 'Content-Type': 'application/json' } : {}) }));
    if (r.status === 401) throw new Error('auth');
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }
  async function findGist() {
    let id = localStorage.getItem(GIST_KEY);
    if (id) { try { return await gh('/gists/' + id); } catch (e) { if (e.message === 'auth') throw e; } }
    for (let page = 1; page <= 5; page++) {
      const list = await gh('/gists?per_page=100&page=' + page);
      const hit = list.find((g) => g.files && g.files[FILE]);
      if (hit) { localStorage.setItem(GIST_KEY, hit.id); return gh('/gists/' + hit.id); }
      if (list.length < 100) break;
    }
    return null;
  }
  async function readGist(g) {
    const f = g.files[FILE]; if (!f) return { gmails: [], deleted: {} };
    let txt = f.content;
    if (f.truncated) txt = await (await fetch(f.raw_url, { cache: 'no-store' })).text();
    try { const d = JSON.parse(txt); return { gmails: d.gmails || [], deleted: d.deleted || {}, vault: d.vault }; } catch (e) { return { gmails: [], deleted: {} }; }
  }
  function merge(a, b) {
    const deleted = Object.assign({}, a.deleted || {});
    Object.entries(b.deleted || {}).forEach(([k, v]) => { if (!deleted[k] || v > deleted[k]) deleted[k] = v; });
    const map = new Map();
    [...(a.gmails || []), ...(b.gmails || [])].forEach((g) => {
      const cur = map.get(g.id);
      if (!cur || (g.updated || 0) > (cur.updated || 0)) map.set(g.id, g);
    });
    const order = [];
    [...(a.gmails || []), ...(b.gmails || [])].forEach((g) => { if (!order.includes(g.id)) order.push(g.id); });
    const gmails = order.map((id) => map.get(id)).filter((g) => !(deleted[g.id] && deleted[g.id] >= (g.updated || 0)));
    const cutoff = Date.now() - 180 * 864e5;
    Object.keys(deleted).forEach((k) => { if (deleted[k] < cutoff) delete deleted[k]; });
    let vault = a.vault || b.vault;
    if (a.vault && b.vault) vault = (b.vault.changed || 0) > (a.vault.changed || 0) ? b.vault : a.vault;
    return { gmails, deleted, vault };
  }
  const snap = (d) => JSON.stringify({ gmails: d.gmails, deleted: d.deleted || {}, vault: d.vault || null });
  async function syncNow(manual) {
    if (!token()) { refreshChip(); return; }
    if (syncing) { again = true; return; }
    syncing = true; setChip('busy', 'در حال همگام‌سازی…');
    try {
      let g = await findGist();
      const remote = g ? await readGist(g) : { gmails: [], deleted: {} };
      const merged = merge(data, remote);
      const body = JSON.stringify({ app: 'gmail-manager', developer: 'محمد قاسمی', synced: new Date().toISOString(), gmails: merged.gmails, deleted: merged.deleted, vault: merged.vault }, null, 1);
      if (!g) {
        g = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: 'Gmail Manager data (محمد قاسمی)', public: false, files: { [FILE]: { content: body } } }) });
        localStorage.setItem(GIST_KEY, g.id);
      } else if (snap(merged) !== snap(remote)) {
        await gh('/gists/' + g.id, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content: body } } }) });
      }
      const changedLocal = snap(merged) !== snap(data);
      data = merged; localStorage.setItem(KEY, JSON.stringify(data));
      if (changedLocal) { renderHome(); if (current && $('#screen-detail').classList.contains('active')) renderDetail(); }
      vaultChanged();
      lastOk = Date.now(); setChip('ok', 'همگام ✓');
      if (manual) toast('همگام شد ✓');
    } catch (e) {
      if (e.message === 'auth') { setChip('err', 'توکن نامعتبر'); if (manual) toast('توکن نامعتبر است'); }
      else { setChip('err', 'آفلاین — بعداً همگام می‌شود'); if (manual) toast('اتصال برقرار نشد'); }
    } finally {
      syncing = false;
      if (again) { again = false; setTimeout(() => syncNow(false), 300); }
    }
  }
  window.__gmSync = { schedule() { if (!token()) return; clearTimeout(timer); timer = setTimeout(() => syncNow(false), 1200); } };
  function syncSheet() {
    const has = !!token();
    openSheet(`<h3>اتصال گوشی و ویندوز</h3>
      <div class="sub">اطلاعات در یک Gist خصوصی در گیت‌هاب خودت ذخیره می‌شود و همه دستگاه‌هایی که همین توکن را دارند خودکار همگام می‌شوند.</div>
      ${has ? `<div class="card about-card" style="margin:0 0 12px"><div class="row"><span>وضعیت</span><b>${lastOk ? 'متصل ✓' : 'متصل'}</b></div><div class="row"><span>توکن</span><b style="direction:ltr">••••${esc(token().slice(-4))}</b></div></div>
        <button class="btn" id="s-now">همگام‌سازی الان</button>
        <button class="btn danger" id="s-off">قطع اتصال این دستگاه</button>`
      : `<ol class="steps">
          <li>دکمه زیر را بزن تا صفحه ساخت توکن گیت‌هاب باز شود.</li>
          <li>Expiration را روی <b>No expiration</b> بگذار؛ فقط تیک <b>gist</b> زده باشد.</li>
          <li>Generate token را بزن، توکن (شروعش ghp_) را کپی کن و اینجا بچسبان.</li>
          <li>روی دستگاه دیگر هم همین توکن را وارد کن.</li></ol>
        <button class="btn ghost" id="s-make">ساخت توکن در گیت‌هاب ↗</button>
        <div class="field" style="margin-top:12px"><label>توکن گیت‌هاب</label><input id="s-tok" class="ltr" placeholder="ghp_…" autocomplete="off"></div>
        <button class="btn" id="s-save">اتصال و همگام‌سازی</button>`}`, (b) => {
      const mk = b.querySelector('#s-make'); if (mk) mk.onclick = () => openUrl('https://github.com/settings/tokens/new?scopes=gist&description=GmailManager');
      const sv = b.querySelector('#s-save');
      if (sv) sv.onclick = async () => {
        const t = b.querySelector('#s-tok').value.trim(); if (!t) { toast('توکن را بچسبان'); return; }
        localStorage.setItem(TOK_KEY, t); localStorage.removeItem(GIST_KEY);
        try { await gh('/user'); } catch (e) { localStorage.removeItem(TOK_KEY); toast(e.message === 'auth' ? 'توکن نامعتبر است' : 'اتصال برقرار نشد'); refreshChip(); return; }
        closeSheet(); syncNow(true);
      };
      const nw = b.querySelector('#s-now'); if (nw) nw.onclick = () => { closeSheet(); syncNow(true); };
      const off = b.querySelector('#s-off'); if (off) off.onclick = () => { localStorage.removeItem(TOK_KEY); localStorage.removeItem(GIST_KEY); lastOk = 0; closeSheet(); refreshChip(); toast('اتصال قطع شد؛ اطلاعات روی این دستگاه می‌ماند'); };
    });
  }
  $('#sync-chip').onclick = syncSheet;
  $('#btn-sync').onclick = syncSheet;
  refreshChip();
  setTimeout(() => syncNow(false), 600);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(false); });
  setInterval(() => { if (!document.hidden) syncNow(false); }, 45000);


  /* ---------- app lock / master password ---------- */
  const AL_KEY = 'gm_autolock';
  let lockMode = 'unlock', pendingReset = false, hiddenAt = 0;
  const autolockMs = () => { const v = localStorage.getItem(AL_KEY); return v === null ? 60000 : parseInt(v, 10); };
  function lock() {
    KEYC = null; keyCheck = null; closeSheet();
    lockMode = data.vault ? 'unlock' : 'setup';
    const L = $('#lock'); L.classList.add('show');
    $('#lock-pw').value = ''; $('#lock-pw2').value = ''; $('#lock-err').textContent = '';
    $('#lock-pw2-wrap').hidden = lockMode !== 'setup';
    $('#lock-sub').textContent = lockMode === 'setup' ? (pendingReset ? 'رمز ورود جدید تعریف کن (رمزهای ذخیره‌شده قبلی پاک می‌شوند)' : 'یک رمز ورود برای برنامه تعریف کن. رمز جیمیل‌ها با همین رمز قفل می‌شوند.') : 'رمز ورود را وارد کن';
    $('#lock-go').textContent = lockMode === 'setup' ? 'تعریف رمز و ورود' : 'ورود';
    $('#lock-sync').hidden = lockMode !== 'setup' || pendingReset;
    $('#lock-forgot').hidden = lockMode !== 'unlock';
    $('#lock-pw').autocomplete = lockMode === 'setup' ? 'new-password' : 'current-password';
    setTimeout(() => $('#lock-pw').focus(), 100);
  }
  function unlocked() { $('#lock').classList.remove('show'); renderHome(); renderDetail(); }
  async function makeVault(pass) {
    const salt = b64(crypto.getRandomValues(new Uint8Array(16))), iter = 210000;
    const key = await deriveKey(pass, salt, iter);
    return { key, vault: { salt, iter, check: await encWith(key, 'gm-ok'), changed: Date.now() } };
  }
  async function walkSecrets(fn) {
    for (const g of data.gmails) {
      g.pw = await fn(g.pw);
      const rec = async (ns) => { for (const n of ns || []) { n.pw = await fn(n.pw); await rec(n.children); } };
      await rec(g.children); g.updated = Date.now();
    }
  }
  $('#lock-go').onclick = async () => {
    const p1 = $('#lock-pw').value, err = $('#lock-err'); err.textContent = '';
    if (lockMode === 'setup') {
      const p2 = $('#lock-pw2').value;
      if (p1.length < 4) { err.textContent = 'رمز حداقل ۴ کاراکتر باشد'; return; }
      if (p1 !== p2) { err.textContent = 'رمز و تکرارش یکی نیستند'; return; }
      $('#lock-go').disabled = true;
      const { key, vault } = await makeVault(p1);
      if (pendingReset) { await walkSecrets(async () => ''); pendingReset = false; }
      data.vault = vault; KEYC = key; keyCheck = vault.check; save();
      $('#lock-go').disabled = false; unlocked(); toast('رمز ورود تعریف شد');
    } else {
      $('#lock-go').disabled = true;
      try {
        const v = data.vault; const key = await deriveKey(p1, v.salt, v.iter);
        if ((await decWith(key, v.check)) !== 'gm-ok') throw 0;
        KEYC = key; keyCheck = v.check; unlocked();
      } catch (e) { err.textContent = 'رمز اشتباه است'; $('#lock-pw').select(); }
      $('#lock-go').disabled = false;
    }
  };
  ['#lock-pw', '#lock-pw2'].forEach((sel) => $(sel).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#lock-go').click(); }));
  $('#lock-sync').onclick = () => syncSheet();
  $('#lock-forgot').onclick = () => {
    openSheet(`<h3>فراموشی رمز ورود</h3><div class="sub">رمز ورود قابل بازیابی نیست. اگر ادامه بدهی، همه <b>رمزهای ذخیره‌شده</b> پاک می‌شوند ولی جیمیل‌ها، اکانت‌ها و لینک‌ها می‌مانند و یک رمز ورود جدید تعریف می‌کنی.</div>
      <button class="btn danger" id="fg-ok">پاک کردن رمزها و تعریف رمز جدید</button><button class="btn ghost" id="fg-no">انصراف</button>`, (b) => {
      b.querySelector('#fg-no').onclick = () => closeSheet();
      b.querySelector('#fg-ok').onclick = () => { pendingReset = true; closeSheet(); data.vault = null; lock(); };
    });
  };
  function vaultChanged() {
    if (pendingReset) return;
    if (!data.vault && !KEYC) return;
    if (KEYC && data.vault && data.vault.check === keyCheck) return;
    if (!KEYC && $('#lock').classList.contains('show')) { if ((data.vault ? 'unlock' : 'setup') !== lockMode) lock(); return; }
    lock(); toast('رمز ورود روی دستگاه دیگری عوض شده؛ با رمز جدید وارد شو');
  }
  function securitySheet() {
    const al = autolockMs();
    const opts = [[0, 'فوری'], [60000, '۱ دقیقه'], [300000, '۵ دقیقه'], [900000, '۱۵ دقیقه'], [-1, 'هرگز']];
    openSheet(`<h3>امنیت و رمز ورود</h3><div class="sub">رمز جیمیل‌ها و اکانت‌ها با رمز ورود تو رمزنگاری (AES-256) می‌شوند؛ حتی در همگام‌سازی هم کسی بدون این رمز نمی‌تواند آن‌ها را بخواند.</div>
      <div class="sec-title">⏱ قفل خودکار بعد از خروج از برنامه</div>
      <div class="seg" id="al-seg">${opts.map(([v, t]) => `<span data-v="${v}" class="${v === al ? 'sel' : ''}">${t}</span>`).join('')}</div>
      <div class="sec-title">🔁 تغییر رمز ورود</div>
      <div class="field"><label>رمز فعلی</label><div class="pw-wrap"><input id="cp-old" type="password" class="ltr"><button class="pw-eye" data-eye="cp-old" type="button">👁</button></div></div>
      <div class="field"><label>رمز جدید</label><div class="pw-wrap"><input id="cp-new" type="password" class="ltr" autocomplete="new-password"><button class="pw-eye" data-eye="cp-new" type="button">👁</button></div></div>
      <div class="field"><label>تکرار رمز جدید</label><div class="pw-wrap"><input id="cp-new2" type="password" class="ltr" autocomplete="new-password"><button class="pw-eye" data-eye="cp-new2" type="button">👁</button></div></div>
      <button class="btn" id="cp-go">تغییر رمز</button>
      <button class="btn ghost" id="lk-now">🔒 قفل کردن الان</button>`, (b) => {
      b.querySelector('#al-seg').onclick = (e) => { const t = e.target.closest('[data-v]'); if (!t) return; localStorage.setItem(AL_KEY, t.dataset.v); b.querySelectorAll('#al-seg span').forEach((x) => x.classList.toggle('sel', x === t)); toast('ذخیره شد'); };
      b.querySelector('#lk-now').onclick = () => lock();
      b.querySelector('#cp-go').onclick = async () => {
        const o = b.querySelector('#cp-old').value, n1 = b.querySelector('#cp-new').value, n2 = b.querySelector('#cp-new2').value;
        try { const v = data.vault; const k = await deriveKey(o, v.salt, v.iter); if ((await decWith(k, v.check)) !== 'gm-ok') throw 0; } catch (e) { toast('رمز فعلی اشتباه است'); return; }
        if (n1.length < 4) { toast('رمز جدید حداقل ۴ کاراکتر'); return; }
        if (n1 !== n2) { toast('رمز جدید و تکرارش یکی نیستند'); return; }
        b.querySelector('#cp-go').disabled = true;
        const oldKey = KEYC; const { key, vault } = await makeVault(n1);
        await walkSecrets(async (x) => { if (!x) return x; try { return await encWith(key, await decWith(oldKey, x)); } catch (e) { return x; } });
        data.vault = vault; KEYC = key; keyCheck = vault.check; save(); closeSheet(); renderDetail(); toast('رمز ورود عوض شد ✓');
      };
    });
  }
  $('#btn-lock').onclick = () => lock();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    const ms = autolockMs();
    if (KEYC && ms >= 0 && hiddenAt && Date.now() - hiddenAt >= ms) lock();
  });

  function openerSheet() {
    const on = openerOn();
    openSheet(`<h3>باز کردن لینک در پروفایل درست (ویندوز)</h3>
      <div class="sub">مرورگرها اجازه نمی‌دهند یک صفحه وب پروفایل را انتخاب کند؛ برای همین یک برنامه کوچک کمکی روی ویندوز نصب می‌کنی. بعد از آن هر لینک، خودش در پروفایل Chrome/Edge همان پروفایلی که ثبت کرده‌ای باز می‌شود.</div>
      <ol class="steps">
        <li>برنامه کمکی را دانلود و اجرا کن (اگر ویندوز هشدار داد: More info ← Run anyway).</li>
        <li>پیام «نصب شد» و لیست پروفایل‌های پیداشده را می‌بینی.</li>
        <li>گزینه زیر را روشن کن. اولین بار مرورگر می‌پرسد «باز شود؟»؛ تیک Always allow را بزن.</li></ol>
      <button class="btn ghost" id="op-dl">⬇️ دانلود برنامه کمکی ویندوز</button>
      <label class="check" style="margin-top:14px"><input type="checkbox" id="op-on" ${on ? 'checked' : ''}> برنامه کمکی را نصب کردم؛ لینک‌ها در پروفایل باز شوند</label>
      <div class="sub">روی گوشی لازم نیست؛ لینک‌ها مثل قبل باز می‌شوند.</div>`, (b) => {
      b.querySelector('#op-dl').onclick = () => openUrl('https://github.com/graphtimesofficial-gif/gmail-manager/releases/latest/download/GmailManagerOpener.exe');
      b.querySelector('#op-on').onchange = (e) => { localStorage.setItem('gm_opener', e.target.checked ? '1' : '0'); toast(e.target.checked ? 'فعال شد' : 'غیرفعال شد'); };
    });
  }
  function themeSheet() {
    const cur = document.documentElement.dataset.theme || 'dim';
    const T = [['dim', 'نیمه‌تیره', '#17171B', '#212126'], ['dark', 'تیره', '#0B0B0C', '#151517'], ['light', 'روشن', '#F5F3F0', '#FFFFFF']];
    openSheet(`<h3>ظاهر و تم</h3><div class="sub">رنگ اصلی همیشه نارنجی می‌ماند.</div>
      <div class="themes">${T.map(([id, name, a, b]) => `<button class="theme-opt${id === cur ? ' sel' : ''}" data-th="${id}"><span class="sw" style="background:${a}"><i style="background:${b}"></i><b></b></span>${name}</button>`).join('')}</div>`, (bd) => {
      bd.querySelector('.themes').onclick = (e) => {
        const t = e.target.closest('[data-th]'); if (!t) return;
        document.documentElement.dataset.theme = t.dataset.th; localStorage.setItem('gm_theme', t.dataset.th);
        bd.querySelectorAll('.theme-opt').forEach((x) => x.classList.toggle('sel', x === t));
      };
    });
  }
  function deskInit() {
    if (isDesk() && !gmail() && data.gmails.length) current = data.gmails[0].id;
    renderDetail(); renderHome();
  }
  let lastDesk = isDesk();
  window.addEventListener('resize', () => { const d = isDesk(); if (d !== lastDesk) { lastDesk = d; if (d) deskInit(); else { show(current ? 'screen-detail' : 'screen-home', false); renderHome(); } } });
  history.replaceState({ screen: 'screen-home' }, '');
  deskInit();
  lock();
  renderHome();
})();
