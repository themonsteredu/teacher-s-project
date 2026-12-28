'use strict';

/* =====================================================
 * 모아허브(MoaHub) — SPA
 * 학교 선생님용 수업프로그램 모음: 링크 · 첨부자료 · 웹앱 · 영상
 * ===================================================== */

const $app = document.getElementById('app');

const state = {
  me: null,       // 로그인 사용자
  settings: null, // 사이트 설정 (site_open / site_notice)
  search: '',     // 카탈로그 검색어
};

const ROLE_LABELS = { admin: '관리자', teacher: '교사' };
// 학년 목록 — 중·고 확장 시 여기에 '중1', '고1' 등을 추가하면 탭·선택지에 자동 반영됨
const GRADES = ['초1', '초2', '초3', '초4', '초5', '초6'];

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function isAdmin() { return state.me && state.me.role === 'admin'; }

/* ---------------- 아이콘 (Feather 스타일 인라인 SVG) ---------------- */
const ICONS = {
  book: '<path d="M12 5v16M3 3h5a4 4 0 0 1 4 2 4 4 0 0 1 4-2h5v17h-5a4 4 0 0 0-4 1 4 4 0 0 0-4-1H3z"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h8M8 17h6"/>',
  camera: '<path d="M4 6h4l2-3h4l2 3h4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="4"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M12 16V3m-5 5 5-5 5 5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  play: '<polygon points="5 3 19 12 5 21 5 3"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  edit: '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  power: '<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  up: '<polyline points="18 15 12 9 6 15"/>',
  down: '<polyline points="6 9 12 15 18 9"/>',
  box: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
};
function icon(name) {
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

/* ---------------- API ---------------- */
async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.endsWith('/api/login')) {
    state.me = null;
    // 학생 보드는 로그인 없이 쓰므로, 보드 화면에서는 로그인으로 보내지 않는다
    if (!(location.hash || '').startsWith('#/board/')) location.hash = '#/login';
    throw Object.assign(new Error(data.error || '로그인이 필요합니다.'), {status:res.status});
  }
  // 사이트 킬스위치: 폐쇄 중이면 폐쇄 안내 화면 (학생 보드 접근 포함)
  if (res.status === 403 && data.error === 'site_closed') {
    renderClosed(data.notice);
    const err = new Error('사이트가 일시 중단되었습니다.');
    err.handled = true; // 라우트 catch에서 재렌더 방지
    throw err;
  }
  if (!res.ok) {
    const err = new Error(data.error || '요청에 실패했습니다.');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/* ---------------- 파일 mime 보정 (브라우저가 빈/틀린 타입을 주는 경우 대비) ---------------- */
const MIME_BY_EXT = {
  html: 'text/html', htm: 'text/html', pdf: 'application/pdf',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
};
function guessMime(name, browserType) {
  const ext = (String(name).split('.').pop() || '').toLowerCase();
  return MIME_BY_EXT[ext] || browserType || 'application/octet-stream';
}

/* ---------------- 토스트 / 모달 ---------------- */
function toast(message, warn = false) {
  let zone = document.getElementById('toast-zone');
  if (!zone) {
    zone = document.createElement('div');
    zone.id = 'toast-zone';
    document.body.appendChild(zone);
  }
  const el = document.createElement('div');
  el.className = `toast ${warn ? 'warn' : ''}`;
  el.textContent = message;
  zone.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function openModal(html) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal">${html}</div>`;
  back.addEventListener('mousedown', (e) => { if (e.target === back) back.remove(); });
  document.body.appendChild(back);
  return back;
}

// 작품 미리보기 확대 (패들렛식 그리드의 이미지 클릭)
function openImageLightbox(src) {
  const box = document.createElement('div');
  box.className = 'img-lightbox';
  box.innerHTML = `<button class="il-close" aria-label="닫기">✕</button><img src="${esc(src)}" alt="작품">`;
  box.addEventListener('click', () => box.remove());
  document.body.appendChild(box);
}
// 보드 그리드가 다시 그려져도 동작하도록 위임 처리 (한 번만 등록)
document.addEventListener('click', (e) => {
  const img = e.target.closest && e.target.closest('.pc-img');
  if (img && img.src) openImageLightbox(img.src);
});

/* ---------------- 본문 렌더링 (마크다운 최소 문법 + 영상 임베드) ---------------- */
function videoEmbed(url) {
  const yt = /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,20})/.exec(url);
  if (yt) {
    return `<div class="video-box"><iframe src="https://www.youtube.com/embed/${esc(yt[1])}?rel=0&modestbranding=1"
      title="영상" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
  }
  if (/^https:\/\/[^\s<>"']+\.(mp4|webm|m4v)(\?[^\s<>"']*)?$/i.test(url)) {
    return `<div class="video-box"><video controls src="${esc(url)}"></video></div>`;
  }
  return `<p><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a></p>`;
}

function renderBodyMd(text) {
  const inline = (s) => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
  let html = '';
  let listOpen = false;
  const closeList = () => { if (listOpen) { html += '</ul>'; listOpen = false; } };
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('## ')) { closeList(); html += `<h2>${inline(line.slice(3))}</h2>`; continue; }
    if (line.startsWith('- ')) { if (!listOpen) { html += '<ul>'; listOpen = true; } html += `<li>${inline(line.slice(2))}</li>`; continue; }
    if (line === '') { closeList(); continue; }
    closeList(); html += `<p>${inline(line)}</p>`;
  }
  closeList();
  return html;
}

/* ---------------- 라우터 ---------------- */
const routes = [];
function route(pattern, fn) { routes.push({ pattern, fn }); }
let disposeShell = () => {};

async function navigate() {
  disposeShell();
  const hash = location.hash || '#/';
  // 학생 활동 보드(#/board/코드)는 로그인 없이 접근 가능
  if (!state.me && hash !== '#/login' && !hash.startsWith('#/board/')) { location.hash = '#/login'; return; }
  if (state.me && state.me.mustChangePassword && hash !== '#/password' && hash !== '#/login') {
    location.hash = '#/password';
    return;
  }
  for (const r of routes) {
    const m = r.pattern.exec(hash);
    if (m) {
      try { await r.fn(...m.slice(1).map((v) => (v === undefined ? v : decodeURIComponent(v)))); }
      catch (e) { console.error(e); }
      return;
    }
  }
  location.hash = state.me ? '#/' : '#/login';
}
window.addEventListener('hashchange', navigate);

/* ---------------- 셸 (왼쪽 메뉴 · 모바일 접이식 메뉴) ---------------- */
function menuItems() {
  const items = [['#/', 'grid', '프로그램'], ['#/myclass', 'monitor', '내 수업']];
  items.push(['/student-accounts.html?view=teacher', 'users', '학교·학생 계정']);
  items.push(['/worksheet-headers.html', 'fileText', '활동지 인쇄']);
  if (isAdmin()) {
    items.push(
      ['#/manage', 'layers', '프로그램 관리'],
      ['#/tools', 'box', '도구함'],
      ['#/users', 'users', '교사 계정'],
      ['#/site', 'power', '사이트 설정'],
      ['#/logs', 'fileText', '이용 기록'],
    );
  }
  items.push(['#/settings', 'sliders', '내 설정']);
  return items;
}

function activeMenuHref(hash = location.hash || '#/') {
  const section = hash.split('/')[1];
  if (section === 'program') return '#/';
  if (section === 'boardview' || section === 'class') return '#/myclass';
  if (section === 'resources') return '#/manage';
  if (section === 'password') return '#/settings';
  return section ? `#/${section}` : '#/';
}

function shell(title, contentHtml, { showSearch = true } = {}) {
  disposeShell();
  const u = state.me;
  const activeHref = activeMenuHref();
  document.title = `${title} — 모아허브`;
  $app.innerHTML = `
    <div class="site hub-layout" id="hub-layout">
      <aside class="hub-sidebar" id="hub-sidebar" aria-label="모아허브 메뉴">
        <div class="hub-sidebar-head">
          <a class="tb-brand" href="#/" aria-label="모아허브 프로그램 홈">
            <img class="hub-brand-symbol" src="/brand/moakit-symbol.svg" alt="" width="36" height="36">
            <span><span class="tb-name">모아허브</span><small class="hub-brand-by">by MoaKit</small></span>
          </a>
          <button class="hub-menu-close" id="btn-menu-close" type="button" aria-label="메뉴 닫기">${icon('x')}</button>
        </div>
        <p class="hub-nav-label">수업 공간</p>
        <nav class="hub-nav" aria-label="주 메뉴">
          ${menuItems().map(([href, ic, text]) =>
            `<a href="${href}" class="${activeHref === href ? 'active' : ''}"${activeHref === href ? ' aria-current="page"' : ''}>${icon(ic)}<span>${text}</span></a>`).join('')}
        </nav>
        <div class="hub-sidebar-foot"><span>수업을 준비하고, 배움을 모으는 곳</span><a href="https://moakit.ai/">모아킷 홈 ${icon('link')}</a></div>
      </aside>
      <button class="hub-menu-backdrop" id="hub-menu-backdrop" type="button" aria-label="메뉴 닫기" tabindex="-1" hidden></button>
      <div class="hub-workspace" id="hub-workspace">
      <header class="topbar" id="topbar">
        <button class="tb-burger" id="btn-hamburger" type="button" aria-label="메뉴 열기" aria-controls="hub-sidebar" aria-expanded="false">${icon('menu')}</button>
        <span class="hub-page-title">${esc(title)}</span>
        <div class="tb-spacer"></div>
        ${showSearch ? `<div class="search-box">
          ${icon('search')}
          <input id="global-search" aria-label="프로그램 검색" placeholder="프로그램 검색" autocomplete="off" value="${esc(state.search)}">
        </div>` : ''}
        <div class="tb-user">
          <span class="tb-avatar">${esc(u.name.slice(0, 1))}</span>
          <span class="tb-who">${esc(u.name)}<br><b>${esc(u.roleLabel)}</b></span>
          <button class="icon-btn" id="btn-logout" title="로그아웃">${icon('logout')}</button>
        </div>
      </header>
      <main class="page"><div class="page-inner">${contentHtml}</div></main>
      <footer class="site-foot">궁금한 점은 관리자 선생님에게 문의하세요 🌱</footer>
      </div>
    </div>`;

  const layout = document.getElementById('hub-layout');
  const sidebar = document.getElementById('hub-sidebar');
  const workspace = document.getElementById('hub-workspace');
  const toggle = document.getElementById('btn-hamburger');
  const close = document.getElementById('btn-menu-close');
  const backdrop = document.getElementById('hub-menu-backdrop');
  const mobile = window.matchMedia('(max-width: 920px)');
  const originalOverflow = document.body.style.overflow;
  let menuOpen = false;
  const setMenuOpen = (open, returnFocus = false) => {
    menuOpen = mobile.matches && open;
    layout.classList.toggle('is-menu-open', menuOpen);
    toggle.setAttribute('aria-expanded', String(menuOpen));
    sidebar.inert = mobile.matches && !menuOpen;
    workspace.inert = menuOpen;
    backdrop.hidden = !menuOpen;
    document.body.style.overflow = menuOpen ? 'hidden' : originalOverflow;
    if (menuOpen) {
      sidebar.setAttribute('role', 'dialog');
      sidebar.setAttribute('aria-modal', 'true');
      close.focus();
    } else {
      sidebar.removeAttribute('role');
      sidebar.removeAttribute('aria-modal');
      if (returnFocus) toggle.focus();
    }
  };
  toggle.onclick = () => setMenuOpen(true);
  close.onclick = backdrop.onclick = () => setMenuOpen(false, true);
  layout.onkeydown = (e) => {
    if (!menuOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); setMenuOpen(false, true); }
    if (e.key === 'Tab') {
      const links = sidebar.querySelectorAll('a[href], button:not([disabled])');
      const first = links[0], last = links[links.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  const onResize = () => {
    const focusInMenu = sidebar.contains(document.activeElement);
    const focusOnToggle = document.activeElement === toggle;
    setMenuOpen(false, mobile.matches && focusInMenu);
    if (!mobile.matches && (focusOnToggle || document.activeElement === close)) sidebar.querySelector('a[aria-current="page"]')?.focus();
  };
  mobile.addEventListener('change', onResize);
  setMenuOpen(false);
  disposeShell = () => {
    setMenuOpen(false);
    mobile.removeEventListener('change', onResize);
    layout.onkeydown = null;
    disposeShell = () => {};
  };
  document.getElementById('btn-logout').onclick = async () => {
    await api('POST', '/api/logout').catch(() => {});
    state.me = null;
    location.hash = '#/login';
  };
  const globalSearch = document.getElementById('global-search');
  if (globalSearch) globalSearch.onkeydown = (e) => {
    if (e.key === 'Enter') {
      state.search = e.target.value.trim();
      if ((location.hash || '#/') === '#/') navigate(); else location.hash = '#/';
    }
  };
}

/* ---------------- 로그인 ---------------- */
route(/^#\/login$/, () => {
  let tab = 'join'; // 'join'(학생 참여 코드) | 'account'(교사 로그인)
  const render = (errMsg = '') => {
    $app.innerHTML = `
      <div class="login-wrap">
        <form class="login-card" id="login-form">
          <div class="lmark">수업</div>
          <div class="logo">모아허브</div>
          <div class="sub">선생님용 수업자료 · 학생 활동 보드</div>
          <div class="tabs" style="margin-bottom:4px">
            <button type="button" data-ltab="join" class="${tab === 'join' ? 'active' : ''}">학생 참여</button>
            <button type="button" data-ltab="account" class="${tab === 'account' ? 'active' : ''}">교사 로그인</button>
          </div>
          ${tab === 'join' ? `
            <label>참여 코드</label>
            <input class="input" name="code" maxlength="10" placeholder="예: BS2622" required autocomplete="off"
              style="font-size:22px;letter-spacing:6px;text-align:center;font-weight:800;text-transform:uppercase">
            <div class="small muted" style="margin-top:10px;line-height:1.6">선생님이 알려준 코드를 입력하세요.<br>학교에 연결된 수업은 학생 계정으로 입장합니다.</div>
            <a href="/student-accounts.html" class="btn btn-soft" style="margin-top:10px">학생 로그인 · 내 진로기록</a>
          ` : `
            <label>아이디</label>
            <input class="input" name="username" autocomplete="username" required>
            <label>비밀번호</label>
            <input class="input" name="password" type="password" autocomplete="current-password" required>
          `}
          <button class="btn btn-primary" type="submit">${tab === 'join' ? '보드 입장하기' : '로그인'}</button>
          <div class="login-error">${esc(errMsg)}</div>
        </form>
      </div>`;
    document.querySelectorAll('[data-ltab]').forEach((b) => {
      b.onclick = () => { tab = b.dataset.ltab; render(); };
    });
    document.getElementById('login-form').onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      if (tab === 'join') {
        const code = String(f.get('code') || '').trim().toLowerCase();
        if (!/^[a-z0-9]{4,10}$/.test(code)) return render('참여 코드는 영문·숫자 4~10자입니다.');
        location.hash = `#/board/${code}`;
        return;
      }
      // 서버가 멀면 몇 초 걸릴 수 있다 — 버튼을 잠가 두 번 눌리는 것을 막고, 기다리는 중임을 보여준다
      const btn = e.target.querySelector('button[type="submit"]');
      if (btn.disabled) return;
      btn.disabled = true;
      btn.textContent = '로그인 중…';
      try {
        const data = await api('POST', '/api/login', { username: f.get('username'), password: f.get('password') });
        state.me = data.user;
        state.settings = data.settings;
        const next = data.user.mustChangePassword ? '#/password' : '#/';
        // 이미 그 주소에 있으면 hashchange가 나지 않으므로 직접 그린다
        if (location.hash === next) navigate(); else location.hash = next;
      } catch (err) {
        btn.disabled = false;
        btn.textContent = '로그인';
        render(err.message);
      }
    };
  };
  render();
});

/* ---------------- 사이트 폐쇄 화면 ---------------- */
function renderClosed(notice) {
  const inner = `
    <div class="blocked-wrap">
      <div class="blocked-hero">${icon('lock')}</div>
      <h2>사이트 이용이 일시 중단되었습니다</h2>
      <p>${esc(notice || '관리자가 사이트를 잠시 닫아 두었습니다. 안내가 있을 때까지 기다려 주세요.')}</p>
      <p class="mt small muted">이 화면은 30초마다 자동으로 다시 확인합니다.</p>
    </div>`;
  // 로그인 없는 학생(보드 접근)도 이 화면을 볼 수 있음 — 셸 없이 렌더
  if (state.me) shell('안내', inner);
  else $app.innerHTML = `<div class="login-wrap"><div style="max-width:520px;width:100%">${inner}</div></div>`;
  setTimeout(() => navigate(), 30000);
}

/* ---------------- 교육과정 분류 탐색 (목록·관리 공통) ---------------- */
function curriculumFilterKey(filter = {}) {
  return JSON.stringify(filter.kind ? { kind: filter.kind } : Object.fromEntries(['school', 'grade', 'subject'].filter(key => Object.hasOwn(filter, key)).map(key => [key, filter[key]])));
}
function curriculumFilterLabel(filter = {}) {
  if (filter.kind === 'unclassified') return '미분류';
  if (filter.kind === 'test') return '테스트·검증용';
  if (!filter.school) return '전체 수업';
  return [Curriculum.schoolLabel(filter.school), filter.grade ? `${filter.grade}학년` : '', Object.hasOwn(filter, 'subject') ? filter.subject || '교과 미지정' : ''].filter(Boolean).join(' › ');
}
function curriculumTree(programs, filter = {}, id = 'curriculum-tree') {
  const count = value => programs.filter(program => Curriculum.matches(program, value)).length;
  const button = (value, label) => `<button type="button" class="ct-filter" data-ct-filter="${esc(curriculumFilterKey(value))}" aria-pressed="${curriculumFilterKey(filter) === curriculumFilterKey(value)}"><span>${esc(label)}</span><span class="ct-count">${count(value)}</span></button>`;
  const schools = Curriculum.SCHOOLS.map(school => {
    const schoolFilter = { school: school.id };
    const grades = school.grades.filter(grade => count({ ...schoolFilter, grade }) || (filter.school === school.id && filter.grade === grade));
    return `<details class="ct-school" ${filter.school === school.id ? 'open' : ''}><summary><span>${esc(school.label)}</span><span class="ct-count">${count(schoolFilter)}</span></summary>
      <div class="ct-branch">${button(schoolFilter, `${school.label} 전체`)}${grades.map(grade => {
        const gradeFilter = { ...schoolFilter, grade };
        const subjects = [...new Set(programs.flatMap(program => Curriculum.forProgram(program).links.filter(link => link.school === school.id && link.grade === grade).map(link => link.subject)))].sort((a, b) => a.localeCompare(b, 'ko'));
        return `<details class="ct-grade" ${filter.school === school.id && filter.grade === grade ? 'open' : ''}><summary><span>${grade}학년</span><span class="ct-count">${count(gradeFilter)}</span></summary><div class="ct-branch">${button(gradeFilter, `${grade}학년 전체`)}${subjects.map(subject => button({ ...gradeFilter, subject }, subject || '교과 미지정')).join('')}</div></details>`;
      }).join('')}${!grades.length ? '<p class="ct-empty">등록된 수업이 없습니다.</p>' : ''}</div>
    </details>`;
  }).join('');
  return `<aside class="ct-panel is-collapsed" id="${esc(id)}" aria-label="교육과정 분류"><button type="button" class="ct-mobile-toggle" aria-expanded="false" aria-controls="${esc(id)}-nav">${icon('layers')}<span>교육과정 분류 · <span data-ct-current>${esc(curriculumFilterLabel(filter))}</span></span>${icon('down')}</button>
    <nav class="ct-tree" id="${esc(id)}-nav" aria-label="학교급, 학년, 교과 필터"><h2>교육과정 연계</h2><p class="ct-hint">등록된 수업 수 · 여러 분류에 연결 가능</p>${button({}, '전체 수업')}${schools}<div class="ct-other">${button({ kind: 'unclassified' }, '미분류')}${button({ kind: 'test' }, '테스트·검증용')}</div></nav></aside>`;
}
function bindCurriculumTree(root, onSelect) {
  if (!root) return;
  root.querySelectorAll('[data-ct-filter]').forEach(button => {
    button.onclick = () => {
      const filter = JSON.parse(button.dataset.ctFilter);
      root.querySelectorAll('[data-ct-filter]').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.ctFilter === button.dataset.ctFilter)));
      const current = root.querySelector('[data-ct-current]');
      if (current) current.textContent = curriculumFilterLabel(filter);
      onSelect(filter);
    };
  });
  const toggle = root.querySelector('.ct-mobile-toggle');
  if (toggle) toggle.onclick = () => {
    const collapsed = root.classList.toggle('is-collapsed');
    toggle.setAttribute('aria-expanded', String(!collapsed));
  };
}
function curriculumProgramMeta(program) {
  const info = Curriculum.forProgram(program);
  return [...new Set([...info.links.map(link => Curriculum.linkLabel(link)), ...(info.links.length ? [] : ['미분류']), info.topic, program.category].filter(Boolean))];
}

/* ---------------- 카탈로그 (#/) ---------------- */
let catalogFilter = {};

route(/^#\/$/, async () => {
  // 목록을 받기 전에 셸부터 그린다 — 로그인 직후 화면이 바로 바뀌어야 "안 되는 줄 알고" 다시 누르지 않는다
  shell('프로그램', '<p class="empty-note">수업 목록을 불러오는 중…</p>');
  const data = await api('GET', '/api/programs');
  // The API already limits this list to the signed-in teacher's visible programs.
  const all = data.programs;
  const kw = state.search.trim().normalize('NFKC').toLocaleLowerCase();
  const card = (p) => {
    const hasBook = Number(p.lessonCount) > 0;
    const summary = p.title === '5학년 사회·인공지능 융합수업 · 삼국과 가야 생활 탐구실' ? '' :
      (p.description || '').split(/\r?\n/).map(t=>t.trim()).find(t=>t&&!t.startsWith('#'));
    return `<article class="book-line">
      <div><span class="book-caption">${curriculumProgramMeta(p).map(esc).join(' · ')}</span>
        <h2>${esc(p.title)}</h2>
        ${summary ? `<p class="book-excerpt">${esc(summary.slice(0,100))}${summary.length>100?'…':''}</p>` : ''}
        ${Curriculum.forProgram(p).purpose === 'test' ? '<small>테스트·검증용</small>' : ''}
        ${isAdmin() && !p.published ? '<small>비공개</small>' : ''}
      </div>
      <div class="book-links">${hasBook ? `<a href="#/book/${esc(p.id)}">교재 열기 →</a>` : ''}
        <a href="#/program/${esc(p.id)}">${hasBook ? '자료·설정' : '자료 열기 →'}</a></div></article>`;
  };
  shell('프로그램', `<div class="page-head">
      <div><div class="ph-t">교재실</div><div class="desc">학년과 교과를 선택해 수업을 찾아보세요.${state.search ? ` — 검색: "${esc(state.search)}"` : ''}</div></div>
      ${state.search ? '<button class="btn btn-ghost btn-sm" id="clear-search">검색 지우기</button>' : ''}
      ${isAdmin() ? `<a class="btn btn-primary" href="#/manage">${icon('edit')} 프로그램 관리</a>` : ''}
    </div><div class="ct-layout">${curriculumTree(all, catalogFilter, 'catalog-tree')}<div class="ct-results"><p class="ct-result-label" id="catalog-result-count" role="status" aria-live="polite"></p><div class="book-list" id="catalog-list"></div></div></div>`);
  const draw = () => {
    const list = all.filter(program => Curriculum.matches(program, catalogFilter) && (!kw || Curriculum.searchText(program).normalize('NFKC').toLocaleLowerCase().includes(kw)));
    document.getElementById('catalog-result-count').textContent = `${curriculumFilterLabel(catalogFilter)} · ${list.length}개 수업`;
    document.getElementById('catalog-list').innerHTML = list.map(card).join('') || '<p class="empty-note">조건에 맞는 공개 수업이 없습니다. 다른 분류를 선택하거나 검색어를 지워보세요.</p>';
  };
  bindCurriculumTree(document.getElementById('catalog-tree'), filter => { catalogFilter = filter; draw(); });
  draw();
  const clearBtn = document.getElementById('clear-search');
  if (clearBtn) clearBtn.onclick = () => { state.search = ''; navigate(); };
});

/* ---------------- 프로그램 상세 (#/program/:id) ---------------- */
const KIND_META = {
  link: ['link', '수업 링크', '새 탭에서 열립니다'],
  aiapp: ['monitor', '웹앱', '새 탭에서 실행됩니다'],
  video: ['play', '영상', '아래에서 바로 재생됩니다'],
};

const detailLessonSel = {}; // 프로그램별 선택된 차시 탭 기억
// 차시 표시 이름: 제목에 이미 "차시"가 들어 있으면 그대로, 아니면 "n차시 · 제목"
const lessonLabel = (l, i) => /차시/.test(l.title) ? esc(l.title) : `${i + 1}차시 · ${esc(l.title)}`;
// 왼쪽 세로 차시 목록: 수업 소개 → 공통 자료 → 차시 순. count = 그 묶음의 링크·첨부 수 (자료 유무를 미리 본다)
function lessonNavItems(lessons, links, files) {
  const count = (match) => links.filter(match).length + files.filter(match).length;
  return [
    { key: 'all', name: '수업 소개' },
    { key: 0, name: '공통 자료', count: count((x) => !x.lesson_id) },
    ...lessons.map((l, i) => ({ key: l.id, name: lessonLabel(l, i), topic: l.topic || '', count: count((x) => x.lesson_id === l.id) })),
  ];
}
// 본문에 쌓이는 묶음: 공통 자료가 먼저, 그다음 차시 순. match로 그 묶음의 링크·파일을 고른다.
function lessonSections(lessons) {
  return [
    { key: 0, name: '공통 자료', topic: '모든 차시에서 함께 쓰는 자료', dl: '공통', match: (x) => !x.lesson_id },
    ...lessons.map((l, i) => ({ key: l.id, name: lessonLabel(l, i), topic: l.topic || '', dl: '이 차시', match: (x) => x.lesson_id === l.id })),
  ];
}

route(/^#\/program\/(\d+)$/, async (id) => {
  let data;
  try { data = await api('GET', `/api/programs/${id}`); }
  catch (e) { if (state.me) { toast(e.message, true); location.hash = '#/'; } return; }
  data = globalThis.LessonBook?.current(data) || data;
  const p = data.program;
  const lessons = data.lessons || [];
  // 펴 둘 묶음: 0(공통) | 차시 id. 앞서 고른 것이 있으면 그것, 없으면 첫 차시를 편다.
  const openKey = lessons.some((l) => l.id === detailLessonSel[p.id]) || detailLessonSel[p.id] === 0
    ? detailLessonSel[p.id]
    : (lessons[0]?.id ?? 0);
  const isLessonUrl = (u) => /^\/lessons\//.test(String(u || ''));
  const isToolUrl = (u) => /^\/api\/tools\/\d+\/open/.test(String(u || '')); // 도구함 웹앱
  // HTML 파일 = 실행형 웹앱 (수업용 PPT를 HTML로 만든 경우 등) — 링크·웹앱 카드에 실행 버튼으로 표시
  const isHtmlFile = (f) => /\.(html?|htm)$/i.test(f.name) || f.mime === 'text/html';
  // 한 묶음(공통·차시·전체)의 링크·파일을 종류별로 갈라 놓는다.
  // 레포 교안(/lessons/…)·도구함 웹앱: 실행(발표)로 표시. 그 외 링크는 기존대로 새 탭.
  const groupParts = (match) => {
    const ls = data.links.filter(match);
    const fs = data.files.filter(match);
    return {
      lessonLinks: ls.filter((l) => isLessonUrl(l.url)),
      toolLinks: ls.filter((l) => isToolUrl(l.url)),
      links: ls.filter((l) => l.kind !== 'video' && !isLessonUrl(l.url) && !isToolUrl(l.url)),
      videos: ls.filter((l) => l.kind === 'video' && !isLessonUrl(l.url)),
      htmlApps: fs.filter(isHtmlFile),
      docFiles: fs.filter((f) => !isHtmlFile(f)),
    };
  };
  const htmlAppRow = (f) => `
    <button class="btn btn-primary" data-slide="${f.id}" data-slidename="${esc(f.name.replace(/\.(html?|htm)$/i, ''))}" style="justify-content:flex-start;gap:8px;padding-right:14px;width:100%;text-align:left">
      ${icon('play')} <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name.replace(/\.(html?|htm)$/i, ''))}</span>
      <span class="small" style="margin-left:auto;white-space:nowrap;flex-shrink:0;opacity:.85">수업 실행 ⛶</span>
    </button>`;
  // 도구함 웹앱 행: 실행(발표). url은 /api/tools/:id/open (문자열) → openSlidePresent 문자열 분기 사용
  const toolAppRow = (l) => `
    <button class="btn btn-primary" data-slideurl="${esc(l.url)}" data-slidename="${esc(l.label || '웹앱')}" style="justify-content:flex-start;gap:8px;padding-right:14px;width:100%;text-align:left">
      ${icon('box')} <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.label || '웹앱')}</span>
      <span class="small" style="margin-left:auto;white-space:nowrap;flex-shrink:0;opacity:.85">도구함 · 실행 ⛶</span>
    </button>`;
  // 레포 교안 행: 실행(발표) + 받기(HTML 다운로드)
  // 라벨을 ?title= 로 넘겨 교안 제목([data-title])을 사이트 편집값으로 자동 교체
  const lessonSrc = (l) => l.url + (l.url.includes('?') ? '&' : '?') + 'title=' + encodeURIComponent(l.label || '');
  const lessonRow = (l) => `
    <div style="display:flex;gap:6px;align-items:stretch">
      <button class="btn btn-primary" data-slideurl="${esc(lessonSrc(l))}" data-slidename="${esc(l.label || '수업 교안')}" style="flex:1;justify-content:flex-start;gap:8px;padding-right:14px;text-align:left;min-width:0">
        ${icon('play')} <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.label || '수업 교안')}</span>
        <span class="small" style="margin-left:auto;white-space:nowrap;flex-shrink:0;opacity:.85">수업 실행 ⛶</span>
      </button>
      <a class="btn btn-soft" href="${esc(l.url)}" download title="교안 HTML 받기" style="flex-shrink:0">${icon('download')}</a>
    </div>`;

  const linkRow = (l) => {
    const [ic, label] = KIND_META[l.kind] || KIND_META.link;
    return `
      <a class="btn ${l.kind === 'aiapp' ? 'btn-primary' : 'btn-soft'}" style="justify-content:flex-start;gap:8px;padding-right:14px" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
        ${icon(ic)} <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.label || l.url)}</span> <span class="small ${l.kind === 'aiapp' ? '' : 'muted'}" style="margin-left:auto;white-space:nowrap;flex-shrink:0;opacity:.75">${label} ↗</span>
      </a>`;
  };
  const fileRow = (f) => {
    const viewable = f.mime === 'application/pdf' || /^image\//.test(f.mime || '');
    const canDl = f.downloadable || isAdmin();
    return `
    <div class="deck-line">
      <div class="dl-left">
        <span class="dl-ico">📎</span>
        <div class="dl-body">
          <div class="dl-title">${esc(f.name)} ${f.downloadable ? '' : '<span class="badge amber plain">보기 전용</span>'}</div>
          <div class="dl-meta small muted">${(f.size / 1024 / 1024).toFixed(1)}MB · ${esc(f.created_at)}</div>
        </div>
      </div>
      <div class="dl-actions">
        ${viewable ? `<button class="btn btn-soft btn-sm" data-view="${f.id}">${icon('eye')} 열람</button>` : ''}
        ${canDl
          ? `<a class="btn btn-primary btn-sm" href="/api/files/${f.id}/download" target="_blank" rel="noopener">${icon('download')} 다운로드</a>`
          : (!viewable ? '<span class="small muted">화면 열람용 PDF 변환 필요</span>' : '')}
      </div>
    </div>`;
  };
  const boardRow = (b) => `
    <div class="deck-line">
      <div class="dl-left">
        <span class="dl-ico">${b.is_open ? '🟢' : '⚪'}</span>
        <div class="dl-body">
          <div class="dl-title">${esc(b.title)}</div>
          <div class="dl-meta small muted">참여 코드 <b>${esc(String(b.code).toUpperCase())}</b> · 게시물 ${b.post_count}개 · ${b.is_open ? '진행 중' : '마감됨'}</div>
        </div>
      </div>
      <div class="dl-actions">${lessons.length ? `<a class="btn btn-primary btn-sm" href="#/teach/${b.id}">수업 진행</a>` : ''}<a class="btn btn-soft btn-sm" href="#/boardview/${b.id}">제출물·설정</a></div>
    </div>`;

  // 묶음마다 "전체 받기"가 하나씩 생기므로 id 대신 키로 구분해 눌렀을 때 찾아 쓴다
  const dlGroups = new Map();

  // 화면 조각: 소개·영상 / 운영 구성 / 자료(링크·첨부) / 보드
  const videoCardFor = (videos) => videos.length ? `<div class="card"><h2>영상</h2>${videos.map((v) => `
      ${v.label ? `<div class="field-label" style="margin:8px 0 6px">${esc(v.label)}</div>` : ''}
      ${videoEmbed(v.url)}`).join('')}</div>` : '';
  const courseCard = `<div class="card"><h2>운영 구성</h2><p class="small muted">등록된 구성에 맞춰 웹앱·PPT·활동지·교안을 확인합니다.</p><a class="btn btn-soft" href="#/course/${p.id}">구성별 자료 보기</a></div>`;
  // 한 묶음의 자료 화면. dlKey를 주면 첨부가 둘 이상일 때 "전체 받기" 버튼이 붙는다.
  const materialsFor = (parts, dlKey, dlLabel) => {
    const appRows = [...parts.lessonLinks.map(lessonRow), ...parts.toolLinks.map(toolAppRow), ...parts.htmlApps.map(htmlAppRow), ...parts.links.map(linkRow)].join('');
    const dlAllFiles = parts.docFiles.filter((f) => f.downloadable || isAdmin());
    if (dlKey != null && dlAllFiles.length >= 2) dlGroups.set(String(dlKey), dlAllFiles);
    return `
    ${appRows ? `<div class="card"><h2>수업 링크 · 웹앱</h2><div style="display:flex;flex-direction:column;gap:8px">${appRows}</div></div>` : ''}
    ${parts.docFiles.length ? `<div class="card"><h2>첨부자료</h2>
      ${dlKey != null && dlAllFiles.length >= 2 ? `<div style="margin-bottom:10px"><button class="btn btn-soft btn-sm" data-dl-group="${esc(String(dlKey))}">${icon('download')} ${dlLabel} 자료 전체 받기 (${dlAllFiles.length})</button></div>` : ''}
      ${parts.docFiles.map(fileRow).join('')}</div>` : ''}`;
  };
  const boardCard = `
    <div class="card">
      <h2>학생 활동 보드 <span class="sub">${isAdmin() ? '전체 반 보드' : '내가 만든 우리 반 보드'} — 학생들이 코드로 들어와 결과물을 올립니다</span></h2>
      <div class="deck-list">${(data.boards || []).map(boardRow).join('') || '<p class="empty-note">아직 보드가 없습니다. 수업을 시작할 때 만들어 보세요.</p>'}</div>
      <div class="mt"><button class="btn btn-soft btn-sm" id="new-board">${icon('plus')} 새 보드 만들기</button></div>
    </div>`;
  const twoCols = (left, right) => `<div class="grid main-cols"><div class="col-stack">${left}</div><div class="col-stack">${right}</div></div>`;
  // 소개가 길면 차시가 화면 밖으로 밀린다. 접어 두고 넘칠 때만 "더 보기"를 붙인다.
  const introCard = p.description ? `<div class="card" id="lesson-intro"><h2>소개</h2><div class="doc-body intro-body" id="intro-body">${renderBodyMd(p.description)}</div></div>` : '';

  // 차시가 있는 수업: 소개를 맨 위에 두고 공통 자료 → 1차시 → … 순으로 한 화면에 쌓는다.
  // 차시마다 접었다 펴므로 15차시여도 화면이 길어지지 않고, 흐름과 자료를 같이 본다.
  // 차시가 없는 수업: 예전처럼 한 화면(소개 + 전체 자료)
  const navItems = lessonNavItems(lessons, data.links, data.files);
  // 묶음 하나 = 접었다 펴는 <details>
  const sectionGroups = lessonSections(lessons);
  const section = (g) => {
    const parts = groupParts(g.match);
    const body = `${videoCardFor(parts.videos)}${materialsFor(parts, g.key, g.dl)}`;
    const count = parts.lessonLinks.length + parts.toolLinks.length + parts.links.length + parts.videos.length + parts.htmlApps.length + parts.docFiles.length;
    return `<details class="lesson-sec" id="lesson-sec-${g.key}" data-sec="${g.key}"${g.key === openKey ? ' open' : ''}>
      <summary><span class="ls-text"><span class="ls-name">${g.name}</span>${g.topic ? `<small class="ls-topic">${esc(g.topic)}</small>` : ''}</span>
        <span class="ls-count">${count ? `자료 ${count}` : '자료 없음'}</span><span class="ls-caret" aria-hidden="true">${icon('down')}</span></summary>
      <div class="ls-body">${g.key ? `<a class="btn btn-primary" href="#/book/${p.id}/${g.key}">이 차시 교재 열기</a>` : ''}${body.trim() || '<p class="empty-note">여기에 등록된 자료가 아직 없습니다.</p>'}</div>
    </details>`;
  };
  const allParts = groupParts(() => true);
  const mainHtml = !lessons.length
    ? (introCard || allParts.videos.length
        ? twoCols(introCard + videoCardFor(allParts.videos), courseCard + materialsFor(allParts, 'all', '보이는') + boardCard)
        : `<div class="col-stack" style="max-width:760px">${courseCard}${materialsFor(allParts, 'all', '보이는')}${boardCard}</div>`)
    : `<div class="col-stack lesson-main-col">${introCard}
        <div class="lesson-secs">${sectionGroups.map(section).join('')}</div>
        ${courseCard}${boardCard}</div>`;

  shell(p.title, `
    <div class="page-head">
      <div>
        <div class="ph-t">${esc(p.title)} ${p.published ? '' : '<span class="badge gray">비공개</span>'}</div>
        <div class="desc">${curriculumProgramMeta(p).map(value => esc(value)).join(' · ')}${lessons.length ? ` · ${lessons.length}차시` : ''} · 업데이트 ${esc(p.updated_at)}</div>${Curriculum.forProgram(p).purpose === 'test' ? '<span class="ct-test">테스트·검증용</span>' : ''}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${lessons.length ? `<a class="btn btn-primary" href="#/book/${p.id}">교재 열기</a>` : ''}
        ${isAdmin() ? `
          <button class="btn btn-ghost btn-sm" id="pub-toggle">${p.published ? `${icon('eyeOff')} 비공개로 전환` : `${icon('eye')} 공개하기`}</button>
          <a class="btn btn-soft btn-sm" href="#/course/${p.id}">구성별 자료</a><a class="btn btn-ghost btn-sm" href="#/manage/${p.id}">${icon('edit')} 편집</a>` : ''}
        <a class="btn btn-ghost btn-sm" href="#/">← 목록</a>
      </div>
    </div>
    ${lessons.length ? `<div class="lesson-layout">
      <aside class="lesson-nav" aria-label="차시 바로가기">
        <div class="lesson-nav-title">바로가기</div>
        <label class="lesson-nav-select">바로가기<select id="lesson-select">${navItems.map((n) => `<option value="${n.key}"${n.key === openKey ? ' selected' : ''}>${n.name}${n.topic ? ` — ${esc(n.topic)}` : ''}</option>`).join('')}</select></label>
        <ul class="lesson-nav-list">${navItems.map((n) => `<li><button type="button" data-lesson-jump="${n.key}" class="${n.key === openKey ? 'active' : ''}"${n.key === openKey ? ' aria-current="true"' : ''}>
          <span class="ln-text"><span>${n.name}</span>${n.topic ? `<small class="ln-topic">${esc(n.topic)}</small>` : ''}</span>${n.count ? `<span class="ln-count">${n.count}</span>` : ''}</button></li>`).join('')}</ul>
      </aside>
      <div class="lesson-main">${mainHtml}</div>
    </div>` : mainHtml}`);

  document.querySelectorAll('[data-view]').forEach((b) => {
    b.onclick = () => openFileViewer(Number(b.dataset.view));
  });
  document.querySelectorAll('[data-slide]').forEach((b) => {
    b.onclick = () => openSlidePresent(Number(b.dataset.slide), b.dataset.slidename);
  });
  document.querySelectorAll('[data-slideurl]').forEach((b) => {
    b.onclick = () => openSlidePresent(b.dataset.slideurl, b.dataset.slidename);
  });
  document.querySelectorAll('[data-dl-group]').forEach((btn) => {
    btn.onclick = () => {
      const group = dlGroups.get(btn.dataset.dlGroup) || [];
      // 팝업 차단 회피를 위해 파일마다 살짝 간격을 두고 순차 다운로드
      group.forEach((f, i) => setTimeout(() => {
        const a = document.createElement('a');
        a.href = `/api/files/${f.id}/download`;
        a.download = '';
        document.body.appendChild(a); a.click(); a.remove();
      }, i * 700));
      toast(`${group.length}개 파일을 순서대로 내려받습니다.`);
    };
  });
  document.getElementById('new-board').onclick = () => {
    const back = openModal(`
      <h3>새 활동 보드</h3>
      <div class="m-sub">학년·반마다 하나씩 만들어 쓰면 좋아요. 반을 고르면 [내 수업]에서 그 반 아래에 모입니다. 참여 코드는 학생이 입력하는 값입니다.</div>
      <div class="form-grid" style="grid-template-columns:1fr 1fr">
        ${classFieldsHtml('nb')}
        ${classTitleFieldHtml('nb', '보드 이름 (선택)')}
        <div><label>수업 날짜</label><input id="nb-date" type="date"><div class="small muted" style="margin-top:5px">날짜별로 정리돼요. 비워도 됩니다.</div></div>
        <div><label>참여 코드 (영문·숫자 4~10자)</label>
          <input id="nb-code" maxlength="10" placeholder="예: bs2622" autocomplete="off" style="text-transform:uppercase;letter-spacing:2px;font-weight:700">
          <div class="small muted" style="margin-top:5px;line-height:1.6">비워두면 자동 생성 · 예: <code>bs2622</code></div></div>
        <div style="grid-column:1/-1"><label>학생 명단 (선택 — 한 줄에 한 명)</label>
          <textarea id="nb-roster" rows="3" placeholder="김민준&#10;이서연&#10;박도윤" style="resize:vertical"></textarea>
          <div class="small muted" style="margin-top:5px;line-height:1.6">명단을 넣으면 누가 냈고 안 냈는지 자동으로 대조해 줍니다. (아이디·비번 없이 이름만)</div></div>
      </div>
      <div class="m-actions">
        <button class="btn btn-ghost" id="nb-cancel">취소</button>
        <button class="btn btn-primary" id="nb-save">보드 만들기</button>
      </div>
      <div class="msg" id="nb-msg"></div>`);
    // 새 수업 열기(#/myclass)와 같은 학교·학년·반 칸 — 학교는 지난번에 고른 학교로 채워 둔다
    fillClassFields(back, 'nb', { school: lastClassSchool() });
    bindAutoTitleHint(back, 'nb', () => p.title, '학년·반을 고르면 이름은 비워 둬도 돼요.');
    back.querySelector('#nb-cancel').onclick = () => back.remove();
    back.querySelector('#nb-save').onclick = async () => {
      const info = readClassFields(back, 'nb');
      const title = back.querySelector('#nb-title').value.trim();
      const code = back.querySelector('#nb-code').value.trim().toLowerCase();
      const class_date = back.querySelector('#nb-date').value || undefined;
      const roster = back.querySelector('#nb-roster').value;
      const msg = back.querySelector('#nb-msg');
      if (!title && !info.grade && !info.room) { msg.textContent = '보드 이름을 적거나 학년·반을 골라 주세요.'; msg.className = 'msg err'; return; }
      if (code && !/^[a-z0-9]{4,10}$/.test(code)) { msg.textContent = '참여 코드는 영문·숫자 4~10자여야 합니다.'; msg.className = 'msg err'; return; }
      try {
        const r = await api('POST', `/api/programs/${p.id}/boards`, { title, ...info, code: code || undefined, class_date, roster });
        rememberClassSchool(info.school);
        back.remove();
        toast(r.classSaved === false
          ? `보드는 열렸지만 반 정보는 저장하지 못했어요. [내 수업]의 [수업 정보 수정]에서 다시 정해 주세요. 참여 코드: ${r.code.toUpperCase()}`
          : `보드가 열렸습니다. 참여 코드: ${r.code.toUpperCase()}`, r.classSaved === false);
        location.hash = `#/boardview/${r.id}`;
      } catch (err) { if (!err.handled) { msg.textContent = err.message; msg.className = 'msg err'; } }
    };
  };

  // 소개가 접힌 높이를 넘을 때만 "더 보기"를 붙인다. 짧은 소개는 그대로 다 보인다.
  const introBody = document.getElementById('intro-body');
  if (introBody && introBody.scrollHeight > introBody.clientHeight + 4) {
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'intro-more';
    more.textContent = '더 보기';
    more.onclick = () => {
      const open = introBody.classList.toggle('is-open');
      more.textContent = open ? '접기' : '더 보기';
      if (!open) document.getElementById('lesson-intro').scrollIntoView({ block: 'start' });
    };
    introBody.after(more);
  }

  // 바로가기: 화면을 갈아 끼우지 않고 그 차시를 펴서 그 자리로 내려간다 — 소개와 차시를 함께 본다
  const lessonSelect = document.getElementById('lesson-select'); // 모바일: 세로 목록 대신 드롭다운
  const markActive = (key) => {
    document.querySelectorAll('[data-lesson-jump]').forEach((b) => {
      const on = b.dataset.lessonJump === String(key);
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    if (lessonSelect) lessonSelect.value = String(key);
  };
  const jumpTo = (v) => {
    const target = v === 'all'
      ? (document.getElementById('lesson-intro') || document.querySelector('.lesson-main'))
      : document.getElementById(`lesson-sec-${Number(v)}`);
    if (!target) return;
    if (v !== 'all') { target.open = true; detailLessonSel[p.id] = Number(v); markActive(Number(v)); }
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  document.querySelectorAll('[data-lesson-jump]').forEach((b) => {
    b.onclick = () => jumpTo(b.dataset.lessonJump);
  });
  if (lessonSelect) lessonSelect.onchange = () => jumpTo(lessonSelect.value);
  // 차시를 직접 펴면 그것을 기억한다 — 다시 들어와도 같은 차시가 펴져 있다
  document.querySelectorAll('.lesson-sec').forEach((sec) => {
    sec.addEventListener('toggle', () => {
      if (!sec.open) return;
      detailLessonSel[p.id] = Number(sec.dataset.sec);
      markActive(Number(sec.dataset.sec));
    });
  });
  const pubBtn = document.getElementById('pub-toggle');
  if (pubBtn) pubBtn.onclick = async () => {
    await api('PATCH', `/api/programs/${p.id}`, { published: !p.published });
    toast(p.published ? '비공개로 전환되었습니다. 교사에게 즉시 숨겨집니다.' : '공개되었습니다.');
    navigate();
  };
});

/* ---------------- 보기 전용 파일 뷰어 (워터마크 + 우클릭 차단) ---------------- */
async function openFileViewer(fileId) {
  let v;
  try { v = await api('GET', `/api/files/${fileId}/view`); }
  catch (e) { if (!e.handled) toast(e.message, true); return; }
  const isImg = /^image\//.test(v.mime || '');
  const wm = `${state.me.name} (${state.me.username}) · ${new Date().toLocaleString('ko-KR')}`;
  const overlay = document.createElement('div');
  overlay.className = 'file-viewer';
  overlay.innerHTML = `
    <div class="fv-bar">
      <span class="fv-name">📎 ${esc(v.name)} <span class="badge amber plain">보기 전용</span></span>
      <button class="fv-close" type="button">✕ 닫기</button>
    </div>
    <div class="fv-body">
      ${isImg
        ? `<img src="${esc(v.url)}" alt="${esc(v.name)}" draggable="false">`
        : `<iframe src="${esc(v.url)}#toolbar=0&navpanes=0" title="${esc(v.name)}"></iframe>`}
      <div class="fv-wm" aria-hidden="true">${Array.from({ length: 12 }, () => `<span>${esc(wm)}</span>`).join('')}</div>
    </div>`;
  overlay.addEventListener('contextmenu', (e) => e.preventDefault());
  overlay.addEventListener('dragstart', (e) => e.preventDefault());
  overlay.querySelector('.fv-close').onclick = () => overlay.remove();
  document.body.appendChild(overlay);
}

/* ---------------- 수업 슬라이드 전체화면 발표 (HTML 웹앱) ---------------- */
// 교안 HTML이 고정 픽셀(예: 1280×720)로 만들어져 화면 배율에 안 맞는 경우가 많다.
// 자료를 우리 서버에서(동일 출처) 내려주므로 iframe 내용의 실제 크기를 재서
// 화면에 꽉 차도록 비율 유지 스케일한다. 반응형 교안은 그대로 100% 채운다.
function openSlidePresent(fileIdOrUrl, name) {
  // 숫자면 업로드 교안(/api/files/:id/open), 문자열이면 레포 교안(/lessons/...) 직접
  const src = typeof fileIdOrUrl === 'number' ? `/api/files/${fileIdOrUrl}/open` : fileIdOrUrl;
  const overlay = document.createElement('div');
  overlay.className = 'slide-present';
  overlay.innerHTML = `
    <div class="sp-stage">
      <iframe class="sp-frame" src="${esc(src)}" title="${esc(name || '수업 슬라이드')}" allow="fullscreen; autoplay" scrolling="no"></iframe>
    </div>
    <div class="sp-ctrl">
      <button class="sp-btn" data-sp-fit title="화면 맞춤 / 실제 크기 전환">🖥 화면 맞춤</button>
      <button class="sp-btn" data-sp-full title="모니터 전체화면 (F11 대신)">⛶ 전체화면</button>
      <a class="sp-btn" href="${esc(src)}" target="_blank" rel="noopener" title="새 탭에서 열기">↗ 새 탭</a>
      <button class="sp-btn" data-sp-close title="닫기 (Esc)">✕</button>
    </div>`;
  const stage = overlay.querySelector('.sp-stage');
  const frame = overlay.querySelector('.sp-frame');
  const fitBtn = overlay.querySelector('[data-sp-fit]');
  const CANVAS = 4096;           // 측정용 대형 캔버스 (고정 크기 교안의 실제 크기를 드러냄)
  let natural = null;            // 교안의 고유 픽셀 크기 {w,h} — 반응형이면 null
  let fitMode = true;

  // 전체화면 발표용 주입 CSS: 반응형 교안(선생님 슬라이드 .deck / 학생 앱 .wrap)을
  // 화면 꽉 채우게 하고, 다음/이전 버튼(.foot)이 잘리지 않게 가운데만 스크롤한다.
  // (교안 파일 자체는 안 건드림 → 학생 폰 화면·새 탭 보기는 그대로 예쁜 카드 유지)
  const PRESENT_CSS = `
    html{ height:100% !important; }
    body{ margin:0 !important; padding:0 !important; min-height:0 !important; height:100% !important;
          overflow:hidden !important; display:flex !important; align-items:center !important; justify-content:center !important; }
    /* 선생님 슬라이드: 화면 꽉 채움 + 상·하단 고정, 본문만 스크롤 → 다음 버튼 항상 보임, 좌우 여백 제거 */
    body > .deck{ width:100% !important; max-width:100% !important; height:100% !important; max-height:100% !important;
                  align-self:stretch !important; margin:0 !important; border-radius:0 !important; box-shadow:none !important; overflow:hidden !important; }
    body > .deck > .topbar, body > .deck > .foot{ flex:0 0 auto !important; }
    body > .deck > .board{ flex:1 1 auto !important; min-height:0 !important; overflow:auto !important; }
    /* 학생 앱: 배경(그라데이션)은 화면 전체, 카드는 가운데에 크게 — 잘리지 않고 넘치면 안에서만 스크롤 */
    body > .wrap{ width:min(680px,92%) !important; max-height:100% !important; margin:auto !important;
                  box-shadow:none !important; overflow:auto !important; }
    /* 명시적으로 채움을 원하는 교안: <html data-present="fill"> */
    html[data-present="fill"] > body > *{ width:100% !important; max-width:100% !important; height:100% !important;
                  align-self:stretch !important; margin:0 !important; border-radius:0 !important; box-shadow:none !important; }`;

  function injectPresentCSS() {
    try {
      const doc = frame.contentDocument;
      if (!doc || !doc.head) return;
      // 반응형 템플릿(.deck/.wrap) 또는 명시적 opt-in일 때만 주입 —
      // 고정 픽셀 업로드 교안은 아래 scale(맞춤) 로직이 처리하므로 건드리지 않는다.
      const optIn = doc.documentElement.getAttribute('data-present') === 'fill';
      if (!optIn && !doc.querySelector('body > .deck, body > .wrap')) return;
      if (doc.getElementById('__sp_present')) return;
      const st = doc.createElement('style');
      st.id = '__sp_present';
      st.textContent = PRESENT_CSS;
      doc.head.appendChild(st);
    } catch { /* 교차 출처 등 — 무시 */ }
  }

  function applyLayout() {
    if (fitMode && natural) {
      const OW = stage.clientWidth, OH = stage.clientHeight;
      const k = Math.min(OW / natural.w, OH / natural.h);
      frame.style.width = natural.w + 'px';
      frame.style.height = natural.h + 'px';
      frame.style.left = '50%';
      frame.style.top = '50%';
      frame.style.transform = `translate(-50%,-50%) scale(${k})`;
    } else {
      frame.style.width = '100%';
      frame.style.height = '100%';
      frame.style.left = '0';
      frame.style.top = '0';
      frame.style.transform = 'none';
    }
    fitBtn.textContent = natural ? (fitMode ? '🖥 화면 맞춤' : '↔ 실제 크기') : '🖥 화면 맞춤';
  }

  function measureThenLayout() {
    injectPresentCSS();            // 반응형 교안이면 화면 꽉 채움 CSS 주입(측정 전에)
    frame.classList.add('sp-measuring');
    frame.style.transform = 'none';
    frame.style.left = '0'; frame.style.top = '0';
    frame.style.width = CANVAS + 'px';
    frame.style.height = CANVAS + 'px';
    // 레이아웃이 안정된 뒤 실제 크기 측정
    requestAnimationFrame(() => requestAnimationFrame(() => {
      try {
        const doc = frame.contentDocument;
        const b = doc && doc.body;
        if (b) {
          const w = Math.max(b.offsetWidth, b.scrollWidth);
          const h = Math.max(b.offsetHeight, b.scrollHeight);
          // 대형 캔버스를 꽉 채우면(=반응형) 고정 크기가 없다고 보고 100% 채움
          natural = (w && h && w < CANVAS * 0.98 && h < CANVAS * 0.98) ? { w, h } : null;
        } else {
          natural = null; // 교차 출처 등 측정 불가 — 기존처럼 100%
        }
      } catch { natural = null; }
      frame.classList.remove('sp-measuring');
      applyLayout();
    }));
  }

  frame.addEventListener('load', measureThenLayout);
  const onResize = () => applyLayout();
  window.addEventListener('resize', onResize);
  document.addEventListener('fullscreenchange', onResize);

  fitBtn.onclick = () => { fitMode = !fitMode; applyLayout(); };
  overlay.querySelector('[data-sp-full]').onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else overlay.requestFullscreen?.().catch(() => {});
  };
  const close = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    window.removeEventListener('resize', onResize);
    document.removeEventListener('fullscreenchange', onResize);
    document.removeEventListener('keydown', onKey);
    overlay.remove();
  };
  const onKey = (e) => { if (e.key === 'Escape' && !document.fullscreenElement) close(); };
  overlay.querySelector('[data-sp-close]').onclick = close;
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
}

/* ---------------- 도구함 피커 (수업 편집에서 웹앱·웹사이트 골라 붙이기) ---------------- */
// 웹사이트 항목은 주소 전체 대신 사이트 이름(호스트)만 보인다. 전체 주소는 title 로.
function siteHost(url) {
  try { return new URL(String(url || '')).hostname || String(url || ''); } catch { return String(url || ''); }
}
// 도구 한 줄의 종류 표시 — 도구함 화면과 피커가 같이 쓴다.
function toolKindBadge(t) {
  return t.kind === 'site' ? '<span class="badge teal plain">웹사이트</span>' : '<span class="badge gray plain">웹앱</span>';
}
function toolIcon(t) {
  return t.kind === 'site' ? `<span class="dl-ico" aria-hidden="true">${icon('link')}</span>` : '<span class="dl-ico" aria-hidden="true">🧩</span>';
}
// 피커에서 고른 도구 → 수업 링크 한 줄.
// 웹사이트는 주소를 그대로 복사한 보통 링크라 링크 저장(PUT /links)의 https 검사를 그대로 타고,
// 학생 화면에서도 보통 링크로 바로 열린다. 웹앱은 예전대로 /api/tools/:id/open 으로 붙인다.
function toolLink(t, lessonId = null) {
  return t.kind === 'site'
    ? { kind: 'link', label: t.title, url: t.url, lesson_id: lessonId }
    : { kind: 'aiapp', label: t.title, url: `/api/tools/${t.id}/open`, lesson_id: lessonId };
}
function openToolPicker(tools, onPick) {
  const overlay = document.createElement('div');
  overlay.className = 'img-lightbox';
  const rows = tools.length
    ? tools.map((t) => `
        <button type="button" class="deck-line pick-row" data-pick="${t.id}" style="width:100%;text-align:left;background:#fff;border:1px solid var(--line, #e3e9e2);cursor:pointer">
          <div class="dl-left">${toolIcon(t)}
            <div class="dl-body"><div class="dl-title">${esc(t.title)}</div>
              <div class="dl-meta small muted">${toolKindBadge(t)} ${t.kind === 'site' ? `<span title="${esc(t.url)}">${esc(siteHost(t.url))}</span>` : `${(t.size / 1024 / 1024).toFixed(2)}MB`}${t.mine === false ? ` · ${esc(t.owner_name || '올린 사람 없음')}` : ''}</div></div></div>
          <span class="btn btn-primary btn-sm" style="pointer-events:none">${icon('plus')} 붙이기</span>
        </button>`).join('')
    : `<p class="empty-note">도구함이 비어 있습니다. <b>도구함</b>에서 웹앱을 올리거나 웹사이트 주소를 먼저 추가하세요.</p>`;
  overlay.innerHTML = `
    <div class="modal-card" style="max-width:560px;width:92%;background:var(--paper,#fff);border-radius:16px;padding:18px;max-height:80vh;overflow:auto" role="dialog" aria-label="도구함에서 추가">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
        <h2 style="margin:0">도구함에서 추가</h2>
        <button class="btn btn-ghost btn-sm" data-pick-close>${icon('x')} 닫기</button>
      </div>
      <div class="deck-list" style="display:flex;flex-direction:column;gap:8px">${rows}</div>
      <div class="small muted tool-note">고른 항목은 링크 목록에 들어갑니다. 웹사이트는 주소가 그대로 복사돼 학생 화면에서도 바로 열려요. 아래 <b>“링크 저장”</b>을 눌러야 반영돼요.</div>
    </div>`;
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('[data-pick-close]').onclick = close;
  overlay.querySelectorAll('[data-pick]').forEach((b) => {
    b.onclick = () => { const t = tools.find((x) => x.id === Number(b.dataset.pick)); if (t) onPick(t); close(); };
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
}

/* ---------------- 학생 활동 보드 (#/board/:code — 로그인 불필요) ---------------- */
// 한 제출에 사진이 여러 장 붙는다. 서버가 준 목록이 원본이고, 이 기능 이전의
// 제출은 목록이 없으므로 board_posts 한 칸으로 한 장짜리 목록을 만든다.
function postFiles(p) {
  if (Array.isArray(p.attachments) && p.attachments.length) return p.attachments;
  return p.file_name ? [{ index: 0, name: p.file_name, mime: p.mime, previewUrl: p.previewUrl }] : [];
}
function postCardHtml(p, { forTeacher = false, manageable = false } = {}) {
  const files = postFiles(p);
  const photos = files.filter((f) => f.previewUrl);
  const docs = files.filter((f) => !f.previewUrl);
  const gallery = photos.length
    ? `<div class="pc-photos${photos.length > 1 ? ' is-many' : ''}">${photos.map((f) => `<img class="pc-img" src="${esc(f.previewUrl)}" alt="" loading="lazy">`).join('')}${photos.length > 1 ? `<span class="pc-count">사진 ${photos.length}장</span>` : ''}</div>` : '';
  const fileChip = docs.length ? `<div class="pc-file">📄 ${esc(docs[0].name)}${docs.length > 1 ? ` 외 ${docs.length - 1}개` : ''}</div>` : '';
  return `
    <div class="post-card ${p.hidden && !p.submission ? 'is-hidden' : ''}">
      <div class="pc-head"><span class="pc-name">${esc(p.student_name)}</span><span class="pc-time">${esc(String(p.created_at).slice(5, 16))}</span></div>
      ${gallery}
      ${p.submission ? `<div class="pc-body"><small>${esc(p.sessionTitle)}</small><h3>${esc(p.title)}</h3><span class="badge green">제출 완료</span> <span class="small muted">${({saved:'진로기록 저장 완료',pending:'진로기록 저장 대기',not_requested:'게시판 제출만'})[p.careerStatus] || '진로기록 상태 미확인'}</span></div>` : ''}
      ${p.content ? `<div class="pc-body">${esc(p.content)}</div>` : ''}
      ${forTeacher ? files.filter(f=>String(f.mime).startsWith('audio/')).map(f=>`<label>${esc(f.name)}<audio controls preload="none" src="/api/posts/${p.id}/download/${f.index}?play=1"></audio></label>`).join('') : ''}
      ${fileChip}
      ${forTeacher ? `
        <div class="pc-actions">
          <span class="badge gray">선생님만 열람</span>
          ${files.map((f, i) => `<a class="btn btn-primary btn-sm" href="/api/posts/${p.id}/download/${f.index}" target="_blank" rel="noopener" title="${esc(f.name)}">${icon('download')} ${files.length > 1 ? `${i + 1}번째` : '받기'}</a>`).join('')}
          ${manageable ? `
            <button class="btn btn-danger btn-sm" data-pdel="${p.id}">${icon('trash')}</button>` : ''}
        </div>` : ''}
    </div>`;
}

// 수업 중에는 시간순 바둑판이 편하지만, 나중에 평가할 때는 한 학생이 낸 것을 모아
// 봐야 한다. 같은 학생인지는 학생 계정(studentKey)으로 보고, 계정 없이 낸 옛 제출은
// 이름으로 묶는다 — 동명이인은 계정으로 참여해야 갈라진다.
function groupPostsByStudent(posts, roster) {
  const groups = new Map();
  for (const p of posts) {
    const key = p.studentKey || `name:${p.student_name}`;
    if (!groups.has(key)) groups.set(key, { key, name: p.student_name, posts: [] });
    groups.get(key).posts.push(p);
  }
  for (const g of groups.values()) g.posts.sort((a, b) => Number(a.id) - Number(b.id));
  const list = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  // 명단에 있는데 한 장도 안 낸 학생은 뒤에 따로 보여 준다 — 빠진 사람이 바로 보인다.
  const missing = (roster?.missing || []).map((name) => ({ key: `missing:${name}`, name, posts: [] }));
  return { list, missing };
}
// 사진 모아 인쇄 — 학생이 낸 사진을 이름순으로 한 쪽에 두 칸씩 찍는다(교실 게시·포트폴리오용).
// 한 제출에 사진이 여러 장이면(예: 활동지에 그린 그림 + 오토드로우 화면) 두 장씩 한 칸에 나란히 둔다.
// 차시를 고르면 그 차시 제출만. 문서 파일은 인쇄할 수 없어 뺀다.
function photoLessons(posts) {
  const seen = [];
  for (const p of posts) {
    const t = p.sessionTitle || '';
    if (postFiles(p).some((f) => f.previewUrl) && !seen.includes(t)) seen.push(t);
  }
  return seen;
}
function photoPrintHtml(posts, lesson = null) {
  const picked = posts
    .filter((p) => lesson === null || (p.sessionTitle || '') === lesson)
    .slice()
    .sort((a, b) => String(a.student_name).localeCompare(String(b.student_name), 'ko') || Number(a.id) - Number(b.id));
  const items = [];
  let count = 0;
  for (const p of picked) {
    const photos = postFiles(p).filter((x) => x.previewUrl);
    const label = [p.student_name, p.sessionTitle].filter(Boolean).join(' · ');
    for (let i = 0; i < photos.length; i += 2) {
      const pair = photos.slice(i, i + 2);
      count += pair.length;
      items.push(`<figure class="pp-item${pair.length > 1 ? ' is-pair' : ''}"><div class="pp-row">${pair.map((f) => `<img src="${esc(f.previewUrl)}" alt="">`).join('')}</div><figcaption>${esc(label)}</figcaption></figure>`);
    }
  }
  return { count, html: items.join('') };
}
// 차시 거르기 — 제출에 붙은 차시 이름(sessionTitle)으로 나눈다. 차시가 하나뿐이면 고를 것이 없다.
function postLessons(posts) {
  const seen = [];
  for (const p of posts) { const t = p.sessionTitle || ''; if (p.submission && !seen.includes(t)) seen.push(t); }
  return seen;
}
function postsOfLesson(posts, lesson) {
  return lesson === null ? posts : posts.filter((p) => (p.sessionTitle || '') === lesson);
}
// 사진 크게 — 이름순으로 사진만 큰 바둑판에. 카드의 단추·배지를 빼고 그림과 이름만 둔다.
function galleryItems(posts) {
  const sorted = posts.slice().sort((a, b) => String(a.student_name).localeCompare(String(b.student_name), 'ko') || Number(a.id) - Number(b.id));
  const items = [];
  for (const p of sorted) {
    const photos = postFiles(p).filter((f) => f.previewUrl);
    photos.forEach((f, i) => items.push({
      src: f.previewUrl,
      name: p.student_name,
      label: [p.student_name, photos.length > 1 ? `${i + 1}/${photos.length}` : '', p.sessionTitle].filter(Boolean).join(' · '),
      href: `/api/posts/${p.id}/download/${f.index}`,
    }));
  }
  return items;
}
function photoGalleryHtml(posts) {
  const items = galleryItems(posts);
  const docs = posts.reduce((n, p) => n + postFiles(p).filter((f) => !f.previewUrl).length, 0);
  if (!items.length) return `<p class="empty-note">아직 사진이 없습니다.${docs ? ` 문서 파일 ${docs}개는 이름별·올린 순서 보기에서 받으세요.` : ''}</p>`;
  return `<div class="sb-gallery">${items.map((it, i) => `<figure class="sbg-item"><button type="button" class="sbg-open" data-gallery="${i}" aria-label="${esc(it.label)} 크게 보기"><img src="${esc(it.src)}" alt="" loading="lazy"></button><figcaption>${esc(it.label)}</figcaption></figure>`).join('')}</div>${docs ? `<p class="small muted">문서 파일 ${docs}개는 이름별·올린 순서 보기에서 받으세요.</p>` : ''}`;
}
function boardPostsHtml(data, mode) {
  if (mode === 'photo') return photoGalleryHtml(data.posts);
  const options = { forTeacher: true, manageable: data.manageable };
  if (mode !== 'student') {
    return `<div class="sb-grid">${data.posts.map((p) => postCardHtml(p, options)).join('') || '<p class="empty-note" style="grid-column:1/-1">아직 게시물이 없습니다.</p>'}</div>`;
  }
  const { list, missing } = groupPostsByStudent(data.posts, data.roster);
  if (!list.length && !missing.length) return '<p class="empty-note">아직 게시물이 없습니다.</p>';
  const section = (g) => {
    const photos = g.posts.reduce((n, p) => n + postFiles(p).length, 0);
    return `<section class="sb-student">
      <header class="sbs-head"><h3>${esc(g.name)}</h3><span class="small muted">${g.posts.length ? `제출 ${g.posts.length}개 · 파일 ${photos}개` : '아직 제출 없음'}</span></header>
      ${g.posts.length ? `<div class="sb-grid">${g.posts.map((p) => postCardHtml(p, options)).join('')}</div>` : ''}
    </section>`;
  };
  // 아이마다 한 칸씩 바둑판으로(한 줄에 서너 명). 예전처럼 아이마다 화면 한 줄을 다 쓰면 너무 길었다.
  return `<div class="sb-students">${list.map(section).join('') + missing.map(section).join('')}</div>`;
}

function careerMaterialUrl(link, code, studentId, sessionId = '') {
  const original = String(link.url || '');
  // 도구함 웹앱(/api/tools/:id/open)은 교사 로그인이 있어야 열려 학생 태블릿에서는 401 이 난다.
  // 보드 코드로 확인하는 학생 경로로 바꾼다 — 서버가 이 보드에 그 링크가 공유됐는지 다시 본다.
  const tool = /^\/api\/tools\/(\d+)\/open$/.exec(original);
  if (tool) return /^[a-z0-9]{4,10}$/i.test(code || '') ? `/api/join-board/${code}/tool/${tool[1]}/open` : original;
  if (link.kind !== 'aiapp' || !/^[a-z0-9]{4,10}$/i.test(code || '')) return original;
  try {
    const target = new URL(original, location.origin);
    // Only the Hub-hosted activity can use this browser's protected account and board cookies.
    const scienceOrigin = target.origin === location.origin;
    const scienceApp = scienceOrigin && /3차시-학생용-감각짝맞추기\.html$/i.test(decodeURIComponent(target.pathname));
    if (!scienceApp || !/^[A-Za-z0-9_-]{1,100}$/.test(sessionId)) return original;
    target.searchParams.set('hub_code', code);
    target.searchParams.set('hub_session', sessionId);
    target.searchParams.delete('student_id');
    return `${target.pathname}${target.search}${target.hash}`;
  } catch { return original; }
}

// 학생 화면: 오늘의 수업자료 렌더 (교사가 공유한 링크·웹앱·영상·파일)
function studentMaterialsHtml(materials, code, studentId = '', sessionId = '') {
  const links = (materials && materials.links) || [];
  const files = (materials && materials.files) || [];
  if (!links.length && !files.length) return '';
  const linkItem = (l) => {
    if (l.kind === 'video') {
      return `<div class="mat-video">${videoEmbed(l.url)}<div class="mat-cap">${esc(l.label || '영상')}</div></div>`;
    }
    // 도구함 웹앱은 링크 종류를 바꿔 저장했어도 웹앱이다(주소가 학생 경로로 바뀌어 열린다).
    const app = l.kind === 'aiapp' || /^\/api\/tools\/\d+\/open$/.test(String(l.url || ''));
    const tag = app ? '🖥 웹앱' : '🔗 링크';
    const label = l.label || (app ? '웹앱 열기' : '링크 열기');
    return `<a class="mat-link" href="${esc(careerMaterialUrl(l, code, studentId, sessionId))}" target="_blank" rel="noopener">${tag} <b>${esc(label)}</b><span class="mat-go">열기 →</span></a>`;
  };
  const fileItem = (f) => {
    const isHtml = /\.html?$/i.test(f.name) || f.mime === 'text/html';
    if (isHtml) {
      return `<a class="mat-link" href="/api/join-board/${code}/file/${f.id}/open" target="_blank" rel="noopener">🖥 <b>${esc(f.name)}</b><span class="mat-go">실행 →</span></a>`;
    }
    return `<button class="mat-link" data-matfile="${f.id}">📎 <b>${esc(f.name)}</b><span class="mat-go">열람 →</span></button>`;
  };
  return `
    <div class="card mat-card">
      <div class="mat-h">📚 오늘의 수업자료</div>
      <div class="mat-list">${links.map(linkItem).join('')}${files.map(fileItem).join('')}</div>
    </div>`;
}

// 학생: 공유된 파일 열람 (보기 전용 오버레이)
async function openStudentFile(code, fileId, isCurrent = () => true) {
  let v;
  try { v = await api('GET', `/api/join-board/${code}/file/${fileId}/view`); }
  catch (e) { if (isCurrent() && !e.handled) toast(e.message, true); return; }
  if (!isCurrent()) return;
  const isImg = /^image\//.test(v.mime || '');
  const overlay = document.createElement('div');
  overlay.className = 'file-viewer';
  overlay.innerHTML = `
    <div class="fv-bar">
      <span class="fv-name">${esc(v.name)}</span>
      <button class="fv-close" type="button">닫기</button>
    </div>
    <div class="fv-body">
      ${isImg
        ? `<img src="${esc(v.url)}" alt="${esc(v.name)}" draggable="false">`
        : `<iframe src="${esc(v.url)}#toolbar=0&navpanes=0" title="${esc(v.name)}"></iframe>`}
    </div>`;
  overlay.addEventListener('contextmenu', (e) => e.preventDefault());
  overlay.querySelector('.fv-close').onclick = () => overlay.remove();
  document.body.appendChild(overlay);
}

route(/^#\/board\/([A-Za-z0-9]{4,10})$/, async (code) => {
  code = String(code).toLowerCase();
  let data;
  try { data = await api('GET', `/api/join-board/${code}`); }
  catch (e) {
    if (e.handled) return; // site_closed → 폐쇄 화면이 이미 렌더됨
    // 과정(수업) 코드가 아니면 반 코드일 수 있다 — 반 개설 뒤로 아이들은 반 코드 하나로 들어온다.
    // 과정 코드를 먼저 보므로 이미 뿌린 예전 코드는 그대로 산다. 로그인이 필요한 수업(401)은 반으로 넘기지 않는다.
    if (e.status === 403 || e.status === 404) {
      let cls = null;
      try { cls = await api('GET', `/api/join-class/${code}`); }
      catch (e2) { if (e2.handled) return; }
      if (cls && cls.class) { renderClassLanding(code, cls); return; }
    }
    $app.innerHTML = `
      <div class="login-wrap"><div class="login-card" style="text-align:center">
        <div class="lmark">수업</div>
        <div class="logo">참여할 수 없어요</div>
        <div class="sub" style="margin-bottom:16px">${esc(e.message)}<br>선생님께 코드를 다시 확인해 보세요.</div>
        ${e.status===401?`<a class="btn btn-primary" href="/student-accounts.html?board=${encodeURIComponent(code)}" style="justify-content:center">학생 계정으로 로그인</a>`:''}
        <a class="btn btn-soft" href="#/login" style="justify-content:center">처음으로</a>
      </div></div>`;
    return;
  }
  document.title = `${data.board.title} — 모아허브`;
  // Only the verified server join controls identity. URL/localStorage UUIDs are never adopted.
  // Account UUIDs are not passed to external apps; their results are submitted in the Hub.
  const careerStudentId = data.accountLinked ? '' : (data.careerStudentId || '');
  await renderStudentClass(code, data, careerStudentId);

});

/* ---------------- 내 수업 대시보드 (#/myclass — 교사·관리자) ---------------- */
const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
function dateLabel(iso) {
  if (!iso) return '날짜 미정';
  const [y, m, d] = iso.split('-').map(Number);
  const wd = WEEKDAY[new Date(y, m - 1, d).getDay()];
  return `${y}. ${m}. ${d} (${wd})`;
}
function rosterBadge(r) {
  if (!r || !r.hasRoster) return '';
  const done = r.missingCount === 0;
  return `<span class="badge ${done ? 'green' : 'amber'}" title="명단 ${r.total}명 중 제출 ${r.submittedCount}명">제출 ${r.submittedCount}/${r.total}</span>`;
}

/* ---- 반별로 묶기 (#/myclass) ----
 * 한 반(보성초 2학년 3반)이 프로그램(커리큘럼)마다 수업을 따로 열고, 수업마다 참여 코드가 다르다.
 * 서버가 수업마다 classInfo {school, grade, room} 를 준다(settings sb:class:<보드>, 없으면 null).
 * 묶음 열쇠에 학교 이름이 들어가야 다른 학교의 2학년 3반과 섞이지 않는다.
 * DOM 을 쓰지 않는 함수만 여기 모은다 — tests/class-groups.test.mjs 가 이 구간을 떼어 시험한다. */
const koCompare = (a, b) => String(a || '').localeCompare(String(b || ''), 'ko');
function hasClassInfo(info) { return !!info && !!(info.school || info.grade || info.room); }
// 서버 normClassInfo() 와 같은 규칙: 학교 40자, 학년 1~6(그 밖은 null), 반은 끝의 '반'을 떼고 10자
function normClassFields(v) {
  const text = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const g = /^(?:초\s*)?([1-6])\s*(?:학년)?$/.exec(text(v && v.grade, 10));
  return { school: text(v && v.school, 40), grade: g ? Number(g[1]) : null, room: text(text(v && v.room, 40).replace(/반$/, ''), 10) };
}
function classRoomLabel(info) {
  return [info && info.grade ? `${info.grade}학년` : '', info && info.room ? `${info.room}반` : ''].filter(Boolean).join(' ');
}
// '보성초 · 2학년 3반' — 없는 칸은 뺀다
function classLabel(info) {
  return hasClassInfo(info) ? [info.school, classRoomLabel(info)].filter(Boolean).join(' · ') : '';
}
// 이름을 비우고 반만 고르면 붙는 이름. lib/api.js 의 autoBoardTitle() 과 같아야 한다.
function autoClassTitle(info, programTitle) {
  return [classRoomLabel(info), String(programTitle || '').trim()].filter(Boolean).join(' · ').slice(0, 100);
}
function classGroupKey(b) {
  const i = b && b.classInfo;
  return hasClassInfo(i) ? `${i.school || ''}|${i.grade || ''}|${i.room || ''}` : '';
}
// 줄의 큰 글자는 프로그램 이름이다. 수업 이름이 자동 이름(또는 프로그램 이름) 그대로면 같은 말을 두 번 쓰지 않는다.
function showBoardTitle(b) {
  const title = String(b.title || '').trim();
  return !!title && title !== String(b.programTitle || '').trim() && title !== autoClassTitle(b.classInfo, b.programTitle);
}
// 반: 둘 다 숫자면 숫자 차례(9반 → 10반), 아니면 가나다. 반 미정은 뒤로.
function compareClassRoom(a, b) {
  if (!a !== !b) return a ? -1 : 1;
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return Number(a) - Number(b);
  return koCompare(a, b);
}
// 학교(가나다, 학교 미지정은 뒤) → 학년(숫자) → 반
function compareClassInfo(a, b) {
  if (!a.school !== !b.school) return a.school ? -1 : 1;
  return koCompare(a.school, b.school) || (a.grade || 99) - (b.grade || 99) || compareClassRoom(a.room || '', b.room || '');
}
// 한 반 안에서는 진행 중 먼저 → 프로그램 이름 → 최근 날짜
function compareClassRows(a, b) {
  if (!a.isOpen !== !b.isOpen) return a.isOpen ? -1 : 1;
  const byProgram = koCompare(a.programTitle, b.programTitle);
  if (byProgram) return byProgram;
  const da = a.classDate || '', db = b.classDate || '';
  if (da !== db) { if (!da) return 1; if (!db) return -1; return da < db ? 1 : -1; }
  return Number(b.id) - Number(a.id);
}
// [{ key, info, label, boards }] — 반 미지정(key '')은 맨 뒤
function groupBoardsByClass(boards) {
  const groups = new Map();
  for (const b of boards) {
    const key = classGroupKey(b);
    if (!groups.has(key)) groups.set(key, { key, info: key ? b.classInfo : null, label: key ? classLabel(b.classInfo) : '반 미지정', boards: [] });
    groups.get(key).boards.push(b);
  }
  const list = [...groups.values()];
  for (const g of list) g.boards.sort(compareClassRows);
  return list.sort((a, b) => (!a.key ? 1 : !b.key ? -1 : compareClassInfo(a.info, b.info)));
}
function classSchools(boards) {
  return [...new Set(boards.map((b) => (hasClassInfo(b.classInfo) ? b.classInfo.school : '')).filter(Boolean))].sort(koCompare);
}
// 학교 칩: 학교가 둘 이상일 때만. '학교 미지정'은 반은 정했는데 학교를 비운 수업이 있을 때만.
function classSchoolChips(boards) {
  const schools = classSchools(boards);
  if (schools.length < 2) return [];
  const chips = [{ id: 'all', label: '전체' }, ...schools.map((s) => ({ id: `school:${s}`, label: s }))];
  if (boards.some((b) => hasClassInfo(b.classInfo) && !b.classInfo.school)) chips.push({ id: 'none', label: '학교 미지정' });
  return chips;
}
function boardInSchoolChip(b, chipId) {
  if (!chipId || chipId === 'all') return true;
  if (!hasClassInfo(b.classInfo)) return false; // 반 미지정은 '전체'에서만
  return chipId === 'none' ? !b.classInfo.school : chipId === `school:${b.classInfo.school}`;
}
/* ---- 반별로 묶기 끝 ---- */

/* ---- 반 먼저 (#/myclass · #/class/:id · 아이들 반 코드 화면) ----
 * 원장님 결정: 수업 열기는 프로그램 고르기가 아니라 반 개설(학교·학년·반)부터 한다.
 * 반(settings sb:cls:<id>)을 만든 뒤 그 반이 쓸 과정(프로그램마다 연 수업)과 도구함 도구를 넣고,
 * 아이들은 반 코드 하나로 들어와 과정·도구 목록에서 골라 시작한다.
 * 과정 = 보드의 sb:class 에 classId 가 붙은 것. 반 개설 전에 연 수업(classId 없음)은
 * 학교|학년|반이 같은 반 카드 아래에 [반에 넣기]로 보인다 — 예전 과정 코드는 그대로 산다.
 * DOM 을 쓰지 않는 함수만 여기 모은다 — tests/class-first-ui.test.mjs 가 이 구간을 떼어 시험한다. */
// 반 이름: 서버가 준 label → 직접 붙인 이름 → '2학년 3반'
function classNameOf(c) {
  return String((c && (c.label || c.name)) || classRoomLabel(c) || '이름 없는 반');
}
// 머리 제목 '보성초 · 2학년 3반' — 학교가 없으면 반 이름만
function classHeading(c) {
  return [c && c.school, classNameOf(c)].filter(Boolean).join(' · ');
}
function classInfoKey(info) {
  return hasClassInfo(info) ? `${info.school || ''}|${info.grade || ''}|${info.room || ''}` : '';
}
function compareClasses(a, b) {
  const info = (c) => ({ school: c.school || '', grade: c.grade || null, room: c.room || '' });
  return compareClassInfo(info(a), info(b)) || koCompare(classNameOf(a), classNameOf(b));
}
// 고칠 수 있는 줄이 하나라도 있어야 안내·묶음 단추를 보인다(함께 보기로 받은 수업만 있으면 눌러도 403 이다).
function editableBoards(boards) { return boards.filter((b) => !b.shared); }
function withEditFlags(g) {
  const canEdit = editableBoards(g.boards).length > 0;
  // 반 개설에는 학년·반·반 이름 중 하나가 있어야 한다(학교만으로는 반 이름이 안 나온다).
  return { ...g, canEdit, canCreate: canEdit && !!(g.info && (g.info.grade || g.info.room)) };
}
// 반 카드 + 반으로 개설하지 않은 학교|학년|반 묶음 + 반 미지정(맨 뒤).
// classes: GET /api/classes, boards: GET /api/my-boards 에서 담당·학교 고르기를 거친 것.
// → { classes: [{ cls, curricula, legacy }], legacy: [{ key, info, label, boards, canEdit, canCreate }], unassigned: { boards, canEdit } | null }
function groupClassesAndBoards(classes, boards) {
  const list = [...classes].sort(compareClasses).map((cls) => ({ cls, curricula: [], legacy: [], inboxBoard: null }));
  const byId = new Map(list.map((g) => [String(g.cls.id), g]));
  const byKey = new Map();
  for (const g of list) { const k = classInfoKey(g.cls); if (k && !byKey.has(k)) byKey.set(k, g); }
  const rest = [];
  for (const b of boards) {
    const cid = b.classInfo && b.classInfo.classId;
    const home = cid ? byId.get(String(cid)) : null;
    // 반 제출함은 과정이 아니다 — 과정 줄·[반에 넣기] 줄에 섞지 않고 반 카드의 한 줄로만 보인다.
    // 반 카드가 없으면(다른 선생님 반을 걸러 냈을 때 등) 반별 보기에서는 뺀다. 날짜별 보기에는 '반 제출함'으로 나온다.
    if (isInboxBoard(b)) { if (home && !home.inboxBoard) home.inboxBoard = b; continue; }
    if (home) { home.curricula.push(b); continue; }
    // 반 개설 전에 연 수업(또는 이 화면에 없는 반의 수업)은 학교|학년|반이 같은 반 아래로
    const match = byKey.get(classGroupKey(b));
    if (match) match.legacy.push(b); else rest.push(b);
  }
  for (const g of list) { g.curricula.sort(compareClassRows); g.legacy.sort(compareClassRows); }
  const groups = groupBoardsByClass(rest);
  const none = groups.find((g) => !g.key);
  return {
    classes: list,
    legacy: groups.filter((g) => g.key).map(withEditFlags),
    unassigned: none ? withEditFlags({ ...none, info: null }) : null,
  };
}
function classSearchText(c) {
  return `${classHeading(c)} ${c.code || ''} ${c.ownerName || ''}`.toLowerCase();
}
function boardSearchText(b, cls) {
  return `${b.title} ${b.programTitle} ${b.code} ${b.teacherName || ''} ${classLabel(b.classInfo)} ${cls ? classSearchText(cls) : ''}`.toLowerCase();
}
// 찾기: 반 이름·반 코드가 맞으면 그 반을 통째로, 아니면 맞는 수업만 남긴다.
function searchClassGroups(grouped, search) {
  if (!search) return grouped;
  const hit = (b, cls) => boardSearchText(b, cls).includes(search);
  const classes = grouped.classes.map((g) => (classSearchText(g.cls).includes(search) ? g
    : { ...g, curricula: g.curricula.filter((b) => hit(b, g.cls)), legacy: g.legacy.filter((b) => hit(b, g.cls)) }))
    .filter((g) => classSearchText(g.cls).includes(search) || g.curricula.length || g.legacy.length);
  const legacy = grouped.legacy.map((g) => withEditFlags({ ...g, boards: g.boards.filter((b) => hit(b)) })).filter((g) => g.boards.length);
  const left = grouped.unassigned ? grouped.unassigned.boards.filter((b) => hit(b)) : [];
  return { classes, legacy, unassigned: left.length ? withEditFlags({ ...grouped.unassigned, boards: left }) : null };
}
function classGroupsBoardCount(grouped) {
  return grouped.classes.reduce((n, g) => n + g.curricula.length + g.legacy.length, 0)
    + grouped.legacy.reduce((n, g) => n + g.boards.length, 0) + (grouped.unassigned ? grouped.unassigned.boards.length : 0);
}
// 명단은 서버가 글자(한 줄에 한 명) 또는 배열로 줄 수 있다 — 고치기 칸에는 한 줄에 한 명으로.
function rosterText(r) {
  if (Array.isArray(r)) return r.map((x) => String(x ?? '')).join('\n');
  return typeof r === 'string' ? r : '';
}
// 아이들 화면: 반 코드로 들어오면 그 반의 과정·도구를 큰 카드로(GET /api/join-class/:code).
// 과정은 #/board/<과정 코드>, 웹사이트는 새 창 보통 링크, 도구함 웹앱은 반 코드로 확인하는 학생 경로로 연다.
const BOARD_CODE_UI = /^[a-z0-9]{4,10}$/i;
function classLandingCurricula(data) {
  return ((data && data.curricula) || []).filter((c) => BOARD_CODE_UI.test(String(c && c.code || '')));
}
function classLandingTools(data) {
  // 서버가 이미 검사한 주소지만 https 가 아닌 것은 링크로 만들지 않는다(javascript: 같은 주소 차단)
  return ((data && data.tools) || []).filter((t) => (t && t.kind === 'site'
    ? /^https:\/\//i.test(String(t.url || '')) : /^\d+$/.test(String(t && t.id))));
}
function classLandingHtml(code, data) {
  const cls = (data && data.class) || {};
  const curricula = classLandingCurricula(data);
  const tools = classLandingTools(data);
  const inboxCode = classLandingInboxCode(data);
  const safeCode = String(code || '').toLowerCase();
  const card = (href, mark, title, go, external) => `
        <li><a class="kcl-card${external ? ' is-tool' : ''}" href="${esc(href)}"${external ? ' target="_blank" rel="noopener"' : ''}>
          <span class="kcl-mark" aria-hidden="true">${mark}</span>
          <b class="kcl-title">${esc(title)}</b>
          <span class="kcl-go">${go}${external ? '<span class="mcg-sr"> (새 창)</span>' : ''}</span></a></li>`;
  const curriculumCards = curricula.map((c) => card(`#/board/${String(c.code).toLowerCase()}`, '📘', c.title || '과정', '들어가기 →', false)).join('');
  const toolCards = tools.map((t) => (t.kind === 'site'
    ? card(t.url, '🔗', t.title || '웹사이트', '열기 ↗', true)
    : card(`/api/join-class/${safeCode}/tool/${t.id}/open`, '🧩', t.title || '웹앱', '열기 ↗', true))).join('');
  // 받을 자료: 보통 <a download> — 서버가 반 코드·파일을 확인하고 짧게 사는 서명 주소로 넘긴다(태블릿에서도 그냥 받아진다)
  const files = BOARD_CODE_UI.test(safeCode) ? classFilesOf(data) : [];
  const fileCards = files.map((f) => `
        <li><a class="kcl-card kcl-file" href="/api/join-class/${esc(safeCode)}/file/${esc(f.id)}" download>
          ${/\.(png|jpe?g|webp|gif)$/i.test(f.name) ? `<img class="kcl-file-preview" src="/api/join-class/${esc(safeCode)}/file/${esc(f.id)}/preview" alt="${esc(f.title)} 미리보기" loading="lazy">` : `<span class="kcl-mark" aria-hidden="true">${classFileEmoji(f.name)}</span>`}
          <b class="kcl-title">${esc(f.title)}</b>
          <span class="kcl-sub">${classFileDate(f.createdAt) ? `${esc(classFileDate(f.createdAt))} · ` : ''}${fileSizeLabel(f.size)}</span>
          <span class="kcl-go">받기 ↓</span></a></li>`).join('');
  return `
    <div class="kcl">
      <header class="kcl-head">
        <div class="kcl-brand">모아허브 · 우리 반</div>
        <h1>${esc(classHeading(cls))}</h1>
        <p>오늘 할 것을 골라 눌러 보세요.</p>
      </header>
      ${inboxCode ? `
      <div class="kcl-sec">
        <a class="kcl-card kcl-inbox" href="#/board/${esc(inboxCode)}">
          <span class="kcl-mark" aria-hidden="true">📷</span>
          <b class="kcl-title">활동지·사진 올리기</b>
          <span class="kcl-sub">다 한 활동지를 사진으로 찍어 선생님께 보내요.</span>
          <span class="kcl-go">올리러 가기 →</span></a>
      </div>` : ''}
      ${curricula.length || tools.length || inboxCode || files.length ? '' : '<p class="kcl-empty" role="status">아직 선생님이 과정을 넣지 않았어요.<br>조금 기다렸다가 다시 들어와 보세요.</p>'}
      ${curricula.length ? `
      <section class="kcl-sec" aria-labelledby="kcl-cur">
        <h2 id="kcl-cur">배우는 과정</h2>
        <ul class="kcl-grid">${curriculumCards}</ul>
      </section>` : ''}
      ${files.length ? `
      <section class="kcl-sec" aria-labelledby="kcl-file">
        <h2 id="kcl-file">받을 자료</h2>
        <ul class="kcl-grid">${fileCards}</ul>
      </section>` : ''}
      ${tools.length ? `
      <section class="kcl-sec" aria-labelledby="kcl-tool">
        <h2 id="kcl-tool">쓰는 도구</h2>
        <ul class="kcl-grid">${toolCards}</ul>
      </section>` : ''}
      <div class="kcl-foot"><a class="btn btn-soft" href="#/login">다른 코드 넣기</a></div>
    </div>`;
}

/* 반 제출함 — 원장님 요청: 과정을 열지 않아도 반마다 아이들이 활동지·사진을 올리는 곳.
 * 서버가 숨은 시스템 프로그램 아래 반마다 보드를 하나 만들고 그 보드의 sb:class 에 inbox: true 를 붙인다.
 * 올리기·보기·받기·인쇄는 기존 수업 보드(#/board · #/boardview)를 그대로 쓴다. 과정이 아니므로 과정 줄·과정 수에 섞지 않는다. */
function isInboxBoard(b) { return !!(b && b.classInfo && b.classInfo.inbox === true); }
// GET /api/classes(/:id) 의 inbox {boardId, code, postCount} — 모양이 맞지 않으면 없는 것으로 본다
function classInboxOf(c) {
  const box = c && c.inbox;
  if (!box || !/^\d+$/.test(String(box.boardId))) return null;
  const code = String(box.code || '').toLowerCase();
  return { boardId: Number(box.boardId), code: BOARD_CODE_UI.test(code) ? code : '', postCount: Number(box.postCount) || 0 };
}
// 아이들 반 코드 화면의 [활동지·사진 올리기] — 서버가 반도 제출함도 열려 있을 때만 inbox {code} 를 준다
function classLandingInboxCode(data) {
  const code = String((data && data.inbox && data.inbox.code) || '').toLowerCase();
  return BOARD_CODE_UI.test(code) ? code : '';
}
// 내 수업 반 카드의 한 줄 '📷 반 제출함 · 제출 n개 [보기]'. 반 목록의 inbox 가 먼저, 없으면 내 수업 목록의 제출함 보드로.
function classInboxLineHtml(c, inboxBoard) {
  const box = classInboxOf(c)
    || (inboxBoard && /^\d+$/.test(String(inboxBoard.id)) ? { boardId: Number(inboxBoard.id), postCount: Number(inboxBoard.postCount) || 0 } : null);
  if (!box) return '';
  return `
      <div class="kc-inboxline">
        <span class="kc-inbox-t"><span aria-hidden="true">📷</span> 반 제출함 · 제출 ${box.postCount}개</span>
        <a class="btn btn-soft btn-sm" href="#/boardview/${box.boardId}">보기<span class="mcg-sr"> — ${esc(classHeading(c))} 반 제출함</span></a>
      </div>`;
}
// 반 화면(#/class/:id) 코드판 바로 아래 카드. 제출함을 아직 못 만들었으면 [다시 만들기]를 둔다.
function classInboxCardHtml(inbox, error = '') {
  return `
    <section class="card kc-inbox" aria-labelledby="kc-inbox-h">
      <div class="kc-inbox-main">
        <h2 id="kc-inbox-h"><span aria-hidden="true">📷</span> 반 제출함${inbox ? ` <span class="small muted">제출 ${inbox.postCount}개</span>` : ''}</h2>
        <p class="small muted kc-note">아이들이 반 코드로 들어와 활동지·사진을 올리는 곳이에요. 과정을 열지 않아도 돼요.</p>
        ${inbox ? '' : `<p class="small kc-closednote" role="status">반 제출함을 아직 만들지 못했어요.${error ? ` (${esc(error)})` : ''}</p>`}
      </div>
      ${inbox
        ? `<a class="btn btn-primary btn-sm" href="#/boardview/${inbox.boardId}">제출물 보기</a>`
        : '<button type="button" class="btn btn-soft btn-sm" id="kc-inbox-make">다시 만들기</button>'}
    </section>`;
}
// 수업 화면(#/boardview) 머리 단추. 반에 붙은 수업이면 [반 화면 · 도구 추가](도구는 반 화면에서 넣는다), 아니면 [반에 넣기].
// 수업을 고칠 수 있는 선생님(만든 사람·관리자)만 — 함께 보는 선생님은 반 화면을 열 수 없다(403).
const CLASS_ID_UI = /^[0-9a-f]{12}$/;
function boardClassActionHtml(board, manageable) {
  if (!manageable || !board) return '';
  const cid = String((board.classInfo && board.classInfo.classId) || '');
  if (CLASS_ID_UI.test(cid)) return `<a class="btn btn-soft btn-sm" href="#/class/${esc(cid)}">반 자료 올리기 · 반 화면</a>`;
  if (isInboxBoard(board)) return '';
  return '<button type="button" class="btn btn-soft btn-sm" id="board-attach">반에 넣기</button>';
}

/* 아이들 자료 — 원장님 요청: "내가 아이들이 다운받을 자료 올릴 수 있게 해줘".
 * 선생님이 반 화면에서 활동지 PDF·그림·한글·PPT·워드·엑셀·zip 을 올리면, 아이들은 반 코드로 들어와 로그인 없이 바로 받는다.
 * 서버는 파일마다 settings 의 sb:clsfile:<반>:<파일> 한 줄을 쓴다. 저장소 경로는 화면에 오지 않는다 — 받기는 늘 서버 경로를 거친다.
 * 형식은 프로그램 첨부(FILE_EXT_RE)에서 html/htm 만 뺀 것 — 아이들이 받은 HTML 파일은 열어도 헷갈리기만 한다. 서버와 같은 규칙이어야 한다. */
const CLASS_FILE_EXT_UI = /\.(pdf|ppt|pptx|doc|docx|xls|xlsx|hwp|hwpx|zip|png|jpg|jpeg|webp|gif)$/i;
const CLASS_FILE_ACCEPT = '.pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.hwp,.hwpx,.zip,.png,.jpg,.jpeg,.webp,.gif';
const CLASS_FILE_MAX_BYTES = 100 * 1024 * 1024; // 서버 MAX_FILE_SIZE 와 같다
const CLASS_FILE_LIMIT = 30; // 한 반에 이만큼까지 — 서버와 같다
const CLASS_FILE_ID_UI = /^[0-9a-f]{12}$/;
// 올리기 전에 브라우저에서 먼저 거른다. 괜찮으면 '' — 서버가 같은 규칙으로 한 번 더 막는다.
function classFileProblem(file) {
  const name = String((file && file.name) || '').trim();
  if (!name || !CLASS_FILE_EXT_UI.test(name)) return '올릴 수 없는 파일 형식이에요. (PDF·그림·한글·PPT·워드·엑셀·zip)';
  const size = Number(file.size) || 0;
  if (size <= 0) return '빈 파일이에요.';
  if (size > CLASS_FILE_MAX_BYTES) return '파일은 100MB 이하여야 해요.';
  return '';
}
// 512KB · 1.5MB · 23MB
function fileSizeLabel(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1000 * 1024) return `${Math.max(1, Math.round(n / 1024))}KB`;
  const mb = n / 1024 / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)}MB`;
}
function classFileEmoji(name) {
  const ext = (String(name || '').split('.').pop() || '').toLowerCase();
  if (/^(png|jpe?g|webp|gif)$/.test(ext)) return '🖼️';
  if (/^pptx?$/.test(ext)) return '📊';
  if (/^xlsx?$/.test(ext)) return '📈';
  if (/^(hwpx?|docx?)$/.test(ext)) return '📝';
  if (ext === 'zip') return '🗜️';
  return '📄';
}
// 올린 날 '2026. 10. 28' — 서버가 ISO 글자든 밀리초든 받는다. 못 읽으면 빈칸.
function classFileDate(v) {
  if (v === null || v === undefined || v === '') return '';
  const d = new Date(/^\d+$/.test(String(v)) ? Number(v) : v);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}`;
}
// GET /api/classes/:id · GET /api/join-class/:code 의 files — 번호 모양이 맞고 이름이 있는 것만(링크 주소에 들어간다)
function classFilesOf(data) {
  return ((data && data.files) || [])
    .filter((f) => f && CLASS_FILE_ID_UI.test(String(f.id)) && String(f.name || '').trim())
    .map((f) => ({ id: String(f.id), name: String(f.name).trim(), title: String(f.title || f.name).trim(), size: Number(f.size) || 0, mime: String(f.mime || ''), createdAt: f.createdAt ?? null }));
}
// 반 화면 한 줄: 종류 그림 · 이름(길면 말줄임) · 크기 · 날짜 · [받기](선생님 경로) · [삭제]
function classFileRowHtml(classId, f) {
  const date = classFileDate(f.createdAt);
  return `
      <li class="kc-file">
        ${/\.(png|jpe?g|webp|gif)$/i.test(f.name) ? `<a href="/api/classes/${esc(classId)}/files/${esc(f.id)}/preview" target="_blank" rel="noopener"><img class="kc-file-preview" src="/api/classes/${esc(classId)}/files/${esc(f.id)}/preview" alt="${esc(f.title || f.name)} 미리보기" loading="lazy"></a>` : `<span class="kc-file-ico" aria-hidden="true">${classFileEmoji(f.name)}</span>`}
        <div class="kc-file-main">
          <div class="kc-file-name" title="${esc(f.title || f.name)}">${esc(f.title || f.name)}</div>
          <div class="small muted">${esc(f.name)} · ${fileSizeLabel(f.size)}${date ? ` · ${esc(date)} 올림` : ''}</div>
        </div>
        <div class="mcg-actions">
          <a class="btn btn-ghost btn-sm" href="/api/classes/${esc(classId)}/files/${esc(f.id)}/download" download>받기<span class="mcg-sr"> — ${esc(f.name)}</span></a>
          <button type="button" class="btn btn-ghost btn-sm cc-del" data-kc-fdel="${esc(f.id)}">삭제<span class="mcg-sr"> — ${esc(f.name)}</span></button>
        </div>
      </li>`;
}
// 반 화면(#/class/:id) 반 제출함 카드 바로 아래. notice: 다시 그린 뒤에도 남기는 실패 안내(파일마다 한 줄).
function classFilesCardHtml(classId, files, notice = []) {
  const full = files.length >= CLASS_FILE_LIMIT;
  return `
    <section class="card kc-sec kc-files" aria-labelledby="kc-files-h">
      <div class="kc-sechead"><h2 id="kc-files-h"><span aria-hidden="true">📥</span> 아이들 자료 <span class="small muted">${files.length}개</span></h2>
        <button type="button" class="btn btn-soft btn-sm" id="kc-file-add"${full ? ' disabled' : ''}>자료 올리기</button></div>
      <p class="small muted kc-note">여기 올린 파일은 아이들이 반 코드로 들어와 바로 내려받을 수 있어요.<br>PDF·그림·한글·PPT·워드·엑셀·zip · 하나에 100MB까지 · 한 반에 ${CLASS_FILE_LIMIT}개까지${full ? ' — 다 찼어요. 안 쓰는 자료를 지우면 더 올릴 수 있어요.' : ''}</p>
      <input type="file" id="kc-file-input" multiple accept="${CLASS_FILE_ACCEPT}" hidden>
      <p class="small kc-filemsg${notice.length ? ' is-err' : ''}" id="kc-file-msg" role="status" aria-live="polite">${notice.map(esc).join('<br>')}</p>
      ${files.length
        ? `<ul class="kc-files-list">${files.map((f) => classFileRowHtml(classId, f)).join('')}</ul>`
        : '<p class="empty-note">아직 올린 자료가 없어요. [자료 올리기]로 활동지·그림 파일을 올려 주세요.</p>'}
    </section>`;
}
// 내 수업 반 카드 머리 '과정 2 · 도구 1 · 자료 3' — 자료는 있을 때만
function classSumText(c, curriculaCount) {
  const n = Number(c && c.fileCount) || 0;
  return `과정 ${typeof (c && c.curriculumCount) === 'number' ? c.curriculumCount : curriculaCount} · 도구 ${((c && c.tools) || []).length}${n > 0 ? ` · 자료 ${n}` : ''}`;
}
/* ---- 반 먼저 끝 ---- */

// 새 수업·수업 정보 수정 모달이 함께 쓰는 학교·학년·반 칸. schools 는 내 수업에 이미 쓴 학교 이름(고르기 목록).
let knownClassSchools = []; // 마지막으로 연 [내 수업]의 학교 이름 — 프로그램 화면의 '새 보드'도 같은 목록을 쓴다
function lastClassSchool() { try { return localStorage.getItem('moakit:lastSchool') || ''; } catch { return ''; } }
function rememberClassSchool(school) { if (school) { try { localStorage.setItem('moakit:lastSchool', school); } catch {} } }
function classFieldsHtml(prefix, schools = []) {
  const names = [...new Set([...schools, ...knownClassSchools, lastClassSchool()].filter(Boolean))].sort(koCompare);
  return `
      <div class="mcg-full"><label for="${prefix}-school">학교</label>
        <input id="${prefix}-school" list="${prefix}-schools" maxlength="40" placeholder="예: 보성초" autocomplete="off">
        <datalist id="${prefix}-schools">${names.map((s) => `<option value="${esc(s)}"></option>`).join('')}</datalist></div>
      <div><label for="${prefix}-grade">학년</label>
        <select id="${prefix}-grade"><option value="">선택 안 함</option>${[1, 2, 3, 4, 5, 6].map((g) => `<option value="${g}">${g}학년</option>`).join('')}</select></div>
      <div><label for="${prefix}-room">반</label>
        <input id="${prefix}-room" maxlength="10" placeholder="예: 3" autocomplete="off"></div>`;
}
function fillClassFields(root, prefix, info) {
  root.querySelector(`#${prefix}-school`).value = (info && info.school) || '';
  root.querySelector(`#${prefix}-grade`).value = info && info.grade ? String(info.grade) : '';
  root.querySelector(`#${prefix}-room`).value = (info && info.room) || '';
}
function readClassFields(root, prefix) {
  return normClassFields({
    school: root.querySelector(`#${prefix}-school`).value,
    grade: root.querySelector(`#${prefix}-grade`).value,
    room: root.querySelector(`#${prefix}-room`).value,
  });
}
// 수업 이름 칸 + 그 아래 자동 이름 안내 줄(자리표시자는 글자를 치면 사라지고 잘려서 안내를 따로 둔다)
function classTitleFieldHtml(prefix, label) {
  return `
      <div class="mcg-full"><label for="${prefix}-title">${label}</label>
        <input id="${prefix}-title" maxlength="100" placeholder="예: 분수의 덧셈" autocomplete="off" aria-describedby="${prefix}-title-hint">
        <div class="small muted mcg-titlehint" id="${prefix}-title-hint"></div></div>`;
}
// 이름 칸을 비우면 어떤 이름이 붙는지 미리 보여 준다(학년·반·프로그램을 바꿀 때마다)
function bindAutoTitleHint(root, prefix, programTitle, emptyText = '') {
  const hint = root.querySelector(`#${prefix}-title-hint`);
  const update = () => {
    const info = readClassFields(root, prefix);
    hint.textContent = info.grade || info.room ? `이름을 비워 두면 이렇게 붙어요: ${autoClassTitle(info, programTitle())}` : emptyText;
  };
  root.querySelectorAll(`#${prefix}-grade, #${prefix}-room`).forEach((el) => {
    el.addEventListener('input', update);
    el.addEventListener('change', update);
  });
  update();
  return update;
}

route(/^#\/myclass$/, async () => {
  // 반 목록과 수업 목록을 함께 받는다. 반 목록만 실패하면(잠시 끊김 등) 수업은 예전처럼 반별로 보인다.
  const [data, classData] = await Promise.all([
    api('GET', '/api/my-boards'),
    api('GET', '/api/classes').catch((e) => { if (e.handled) throw e; return { classes: [], failed: true }; }),
  ]);
  const boards = data.boards;
  const classes = classData.classes || [];
  const byId = new Map(boards.map((b) => [String(b.id), b]));
  const classById = new Map(classes.map((c) => [String(c.id), c]));
  // 학교 칩·학교 고르기 목록은 반과 수업을 함께 본다 — 반만 만들고 과정이 아직 없어도 학교가 나오게
  const classAsBoard = (c) => ({ classInfo: { school: c.school || '', grade: c.grade || null, room: c.room || '' } });
  knownClassSchools = classSchools([...boards, ...classes.map(classAsBoard)]);
  // 관리자는 전 교사의 수업·반을 본다. 남의 것이 하나라도 섞여 있을 때만 담당 표시와
  // 선생님별 고르기를 켠다 — 교사 화면은 자기 것뿐이라 예전 그대로다.
  const others = boards.filter((b) => !b.mine);
  const otherClasses = classes.filter((c) => !c.mine);
  const showOwner = others.length > 0 || otherClasses.length > 0;
  const teacherOfBoard = (b) => b.teacherName || '(담당 없음)';
  const teacherOfClass = (c) => c.ownerName || '(담당 없음)';
  const teachers = [...new Set([...others.map(teacherOfBoard), ...otherClasses.map(teacherOfClass)])].sort((a, b) => a.localeCompare(b, 'ko'));
  let pickedTeacher = 'all';
  let search = '';
  // 반별(기본): 반 카드 아래에 그 반의 과정. 날짜별: 예전 날짜 묶음.
  // 고른 보기는 이 브라우저에 남긴다. 학교 칩은 반별 보기에서만 걸린다.
  let view = 'class';
  try { if (localStorage.getItem('moakit:myclass') === 'date') view = 'date'; } catch {}
  const schoolChips = classSchoolChips([...boards, ...classes.map(classAsBoard)]);
  let pickedSchool = 'all';
  let shown = { classes: [], legacy: [], unassigned: null }; // 마지막으로 그린 반별 묶음 — 단추가 번호로 찾는다
  const ownerBadge = (b) => (b.mine
    ? '<span class="badge teal">내 수업</span>'
    : b.shared
      ? `<span class="badge teal">함께 보기</span> <span class="badge gray">담당 ${esc(b.teacherName || '알 수 없음')}</span>`
      : `<span class="badge gray">담당 ${esc(b.teacherName || '알 수 없음')}</span>`);
  const classOwnerBadge = (c) => (c.mine ? '<span class="badge teal">내 반</span>' : `<span class="badge gray">담당 ${esc(c.ownerName || '알 수 없음')}</span>`);
  const statusBadge = (b) => (b.isOpen ? '<span class="badge green">진행 중</span>' : '<span class="badge gray">마감됨</span>');
  // 날짜별 보기의 카드. 반 제출함은 '반 제출함'으로 적고 프로그램·수정·삭제 단추를 두지 않는다
  // (숨은 시스템 프로그램이라 열 수 없고, 반 이름은 반 화면에서 고친다).
  const card = (b) => {
    const inbox = isInboxBoard(b);
    return `
    <div class="class-card ${b.isOpen ? '' : 'closed'}">
      <div class="cc-top">
        <div class="cc-title">${esc(b.title)}</div>
        ${statusBadge(b)}
      </div>
      ${showOwner ? `<div class="cc-owner">${ownerBadge(b)}</div>` : ''}
      ${hasClassInfo(b.classInfo) ? `<div class="mcg-cardclass small">${icon('users')} ${esc(classLabel(b.classInfo))}</div>` : ''}
      <div class="cc-prog small muted">${inbox ? '<span aria-hidden="true">📷</span> 반 제출함 · 아이들이 반 코드로 올린 활동지·사진' : `${esc(b.programTitle)}${b.programPublished ? '' : ' · <span style="color:#c0392b">프로그램 비공개</span>'}`}</div>
      ${b.isOpen && !inbox ? `<div class="cc-code">참여 코드 <b>${esc(b.code)}</b></div>` : ''}
      <div class="cc-stat small muted">🧑‍🎓 제출 ${b.postCount}개${inbox ? '' : ` · 📚 공유 자료 ${b.itemCount}개`} ${rosterBadge(b.roster)}</div>
      <div class="cc-actions">
        ${inbox || b.shared ? '' : `<a class="btn btn-primary btn-sm" href="#/teach/${b.id}">수업 열기</a>`}
        <a class="btn btn-soft btn-sm" href="#/boardview/${b.id}">${inbox || b.shared ? '제출물 보기' : '제출물·설정'}</a>
        ${inbox ? (CLASS_ID_UI.test(String(b.classInfo.classId || '')) ? `<a class="btn btn-ghost btn-sm" href="#/class/${esc(b.classInfo.classId)}">반 화면</a>` : '') : `<a class="btn btn-ghost btn-sm" href="#/program/${b.programId}">프로그램</a>
        ${b.shared ? '' : `<button class="btn btn-ghost btn-sm" data-edit-board="${b.id}" title="수업 이름·학교·학년·반 고치기">${icon('edit')} 수업 정보 수정</button>
        <button class="btn btn-ghost btn-sm cc-del" data-del-board="${b.id}" data-title="${esc(b.title)}" title="수업 삭제" aria-label="수업 삭제: ${esc(b.title)}">${icon('trash')}</button>`}`}
      </div>
    </div>`;
  };
  // 반별 보기의 한 줄 = 한 수업(과정). 큰 글자는 프로그램(커리큘럼) 이름 — 같은 반 안에서는 그게 수업을 가른다.
  // mode: 'in'(반의 과정) · 'legacy'(반 개설 전 수업 — 같은 반에 [반에 넣기]) · 'group'(반으로 개설하지 않은 묶음)
  //       · 'unassigned'(반 미지정 — [반에 넣기]로 내 반 고르기). 함께 보는 수업에는 고치는 단추가 없다.
  const row = (b, mode, cls) => {
    const where = classLabel(b.classInfo);
    const attach = mode === 'legacy'
      ? `<button type="button" class="btn btn-soft btn-sm" data-attach-board="${b.id}" data-attach-class="${esc(cls.id)}">${icon('users')} 반에 넣기<span class="mcg-sr"> — ${esc(b.title)}을 ${esc(classHeading(cls))}에</span></button>`
      : mode === 'unassigned'
        ? `<button type="button" class="btn btn-soft btn-sm" data-pick-class="${b.id}">${icon('users')} 반에 넣기<span class="mcg-sr"> — ${esc(b.title)}</span></button>`
        : '';
    const edit = attach
      ? `<button type="button" class="btn btn-ghost btn-sm" data-edit-board="${b.id}" title="수업 정보 수정" aria-label="수업 정보 수정: ${esc(b.title)}">${icon('edit')}</button>`
      : `<button type="button" class="btn btn-ghost btn-sm" data-edit-board="${b.id}">${icon('edit')} 수업 정보 수정<span class="mcg-sr"> — ${esc(b.title)}</span></button>`;
    return `
      <li class="mcg-row${b.isOpen ? '' : ' is-closed'}">
        <div class="mcg-main">
          <div class="mcg-prog">${esc(b.programTitle)}${b.programPublished ? '' : ' <span class="badge red">프로그램 비공개</span>'}</div>
          ${showBoardTitle(b) ? `<div class="mcg-title">${esc(b.title)}</div>` : ''}
          <div class="mcg-meta">
            ${statusBadge(b)}
            ${b.isOpen ? `<span class="mcg-code">코드 <b>${esc(String(b.code).toUpperCase())}</b></span>` : ''}
            ${rosterBadge(b.roster) || `<span>제출 ${b.postCount}개</span>`}
            ${b.classDate ? `<span>${esc(dateLabel(b.classDate))}</span>` : ''}
            ${showOwner ? `<span class="mcg-owner">${ownerBadge(b)}</span>` : ''}
          </div>
        </div>
        <div class="mcg-actions">
          ${b.shared ? '' : `<a class="btn btn-primary btn-sm" href="#/teach/${b.id}">수업 열기</a>`}
          <a class="btn btn-soft btn-sm" href="#/boardview/${b.id}">${b.shared ? '제출물 보기' : '제출물·설정'}<span class="mcg-sr"> — ${esc(where ? `${where} ${b.programTitle}` : b.title)}</span></a>
          <a class="btn btn-ghost btn-sm" href="#/program/${b.programId}">프로그램<span class="mcg-sr"> — ${esc(b.programTitle)}</span></a>
          ${b.shared ? '' : `${attach}${edit}
          <button type="button" class="btn btn-ghost btn-sm cc-del" data-del-board="${b.id}" data-title="${esc(b.title)}" title="수업 삭제" aria-label="수업 삭제: ${esc(b.title)}">${icon('trash')}</button>`}
        </div>
      </li>`;
  };
  const emptyHtml = () => (boards.length || classes.length
    ? '<div class="empty-note">고른 조건에 맞는 반·수업이 없습니다.</div>'
    : '<div class="empty-note">아직 만든 반이 없습니다. 위 <b>[반 개설]</b>로 첫 반을 만들고, 그 반이 쓸 과정과 도구를 넣어 보세요.</div>');
  // 날짜별 그룹 (최신 날짜 먼저, 날짜 미정은 맨 아래)
  const dateListHtml = (rows) => {
    const groups = new Map();
    for (const b of rows) {
      const key = b.classDate || '';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(b);
    }
    const keys = [...groups.keys()].sort((a, b) => {
      if (!a) return 1; if (!b) return -1; return a < b ? 1 : -1;
    });
    return keys.map((k) => `
    <div class="date-group">
      <div class="date-head">${icon('clock')} ${esc(dateLabel(k))} <span class="small muted">· ${groups.get(k).length}개 수업</span></div>
      <div class="class-grid">${groups.get(k).map(card).join('')}</div>
    </div>`).join('');
  };
  // 반 카드: 머리(학교 · 반 이름, 반 코드, 과정·도구 수, [반 열기]) + 그 반의 과정 줄 + 반 개설 전 같은 반 수업
  const classCardHtml = (g, i) => {
    const c = g.cls;
    const legacyEditable = editableBoards(g.legacy).length > 0;
    return `
    <section class="mcg-group kc-group${c.isOpen === false ? ' is-closed' : ''}" aria-labelledby="kc-h-${i}">
      <div class="kc-top">
        <h2 class="kc-head" id="kc-h-${i}">${icon('users')} <span>${esc(classHeading(c))}</span>${c.isOpen === false ? ' <span class="badge gray">마감됨</span>' : ''}</h2>
        <div class="kc-sum">
          <span class="mcg-code">반 코드 <b>${esc(String(c.code || '').toUpperCase())}</b></span>
          <span class="small muted">${esc(classSumText(c, g.curricula.length))}</span>
          ${showOwner ? classOwnerBadge(c) : ''}
          <a class="btn btn-primary btn-sm" href="#/class/${esc(c.id)}">${icon('layers')} 반 열기<span class="mcg-sr"> — ${esc(classHeading(c))}</span></a>
        </div>
      </div>
      ${classInboxLineHtml(c, g.inboxBoard)}
      ${g.curricula.length || g.legacy.length ? '' : '<p class="mcg-hint small muted">아직 넣은 과정이 없어요. [반 열기]에서 과정과 도구를 넣어 주세요.</p>'}
      ${g.curricula.length ? `<ul class="mcg-rows">${g.curricula.map((b) => row(b, 'in', c)).join('')}</ul>` : ''}
      ${g.legacy.length ? `
      ${legacyEditable ? '<p class="mcg-hint small muted kc-legacyhint">반 개설 전에 연 같은 반 수업이에요. [반에 넣기]를 누르면 이 반의 과정으로 들어가 아이들이 반 코드로도 들어올 수 있어요.</p>' : ''}
      <ul class="mcg-rows">${g.legacy.map((b) => row(b, 'legacy', c)).join('')}</ul>` : ''}
    </section>`;
  };
  // 반으로 개설하지 않은 학교|학년|반 묶음 — #57 모양 그대로, [이 반 개설하기]로 반을 만들고 수업을 넣는다
  const legacyGroupHtml = (g, i) => `
    <section class="mcg-group" aria-labelledby="mcg-h-${i}">
      <h2 class="mcg-head" id="mcg-h-${i}">${icon('users')} <span>${esc(g.label)}</span> <span class="small muted">· 수업 ${g.boards.length}개</span>
        ${g.canCreate ? `<button type="button" class="btn btn-soft btn-sm kc-make" data-make-class="${i}">${icon('plus')} 이 반 개설하기<span class="mcg-sr"> — ${esc(g.label)}</span></button>` : ''}</h2>
      ${g.canCreate ? '<p class="mcg-hint small muted">아직 반으로 개설하지 않은 수업이에요. [이 반 개설하기]를 누르면 반이 만들어지고 이 수업들이 그 반의 과정으로 들어가요.</p>' : ''}
      <ul class="mcg-rows">${g.boards.map((b) => row(b, 'group')).join('')}</ul>
    </section>`;
  const unassignedHtml = (g) => `
    <section class="mcg-group" aria-labelledby="mcg-h-none">
      <h2 class="mcg-head" id="mcg-h-none">${icon('users')} <span>반 미지정</span> <span class="small muted">· 수업 ${g.boards.length}개</span></h2>
      ${g.canEdit ? '<p class="mcg-hint small muted">어느 반 수업인지 아직 정하지 않았어요. [반에 넣기]로 내 반을 고르면 그 반의 과정으로 모여요.</p>' : ''}
      <ul class="mcg-rows">${g.boards.map((b) => row(b, 'unassigned')).join('')}</ul>
    </section>`;
  const teacherPass = (mine, name) => {
    if (pickedTeacher === 'mine') return mine;
    return pickedTeacher === 'all' || name === pickedTeacher;
  };
  const boardHay = (b) => boardSearchText(b, b.classInfo && b.classInfo.classId ? classById.get(String(b.classInfo.classId)) : null);
  const visibleBoards = () => boards.filter((b) => {
    if (!teacherPass(!!b.mine, teacherOfBoard(b))) return false;
    if (view === 'class' && !boardInSchoolChip(b, pickedSchool)) return false;
    if (view === 'class' || !search) return true; // 반별 보기의 찾기는 searchClassGroups 가 한다
    return boardHay(b).includes(search);
  });
  const visibleClasses = () => classes.filter((c) => teacherPass(!!c.mine, teacherOfClass(c)) && boardInSchoolChip(classAsBoard(c), pickedSchool));
  // 관리자 문구는 관리자에게만. 교사 목록에 남의 수업이 있다면 함께 보기로 받은 것뿐이다.
  const adminView = isAdmin() && showOwner;
  const hasShared = boards.some((b) => b.shared);
  const title = adminView ? '전체 수업' : '내 수업';
  const anything = boards.length || classes.length;
  shell(title, `
    <div class="page-head">
      <div>
        <div class="ph-t">${title}</div>
        <div class="desc">${adminView
          ? '관리자에게는 모든 선생님의 반과 수업이 보입니다. 어느 수업이든 열어서 그대로 진행할 수 있습니다.'
          : hasShared
            ? '반을 먼저 개설하고, 그 반이 쓸 과정과 도구를 넣어요. 아이들은 반 코드 하나로 들어와요. 함께 보기로 받은 수업은 아이들이 낸 것을 보고, 받고, 인쇄할 수 있어요.'
            : '반을 먼저 개설하고, 그 반이 쓸 과정과 도구를 넣어요. 아이들은 반 코드 하나로 들어와 골라서 시작해요.'}</div>
      </div>
      <div><button class="btn btn-primary btn-sm" id="mc-new-class">${icon('plus')} 반 개설</button></div>
    </div>
    ${classData.failed ? '<div class="card kc-warn small">반 목록을 불러오지 못했어요. 수업은 아래에 그대로 보입니다. 잠시 뒤 새로고침해 주세요.</div>' : ''}
    ${showOwner ? `
    <div class="mc-toolbar">
      <label class="mc-filter">담당 선생님
        <select id="mc-teacher">
          <option value="all">전체 (${boards.length}개)</option>
          <option value="mine">내 수업 (${boards.length - others.length}개)</option>
          ${teachers.map((t) => `<option value="${esc(t)}">${esc(t)} (${others.filter((b) => teacherOfBoard(b) === t).length}개)</option>`).join('')}
        </select>
      </label>
      <label class="mc-filter wide">찾기
        <input id="mc-search" type="search" placeholder="반 이름 · 반 코드 · 수업 이름 · 프로그램 · 참여 코드 · 선생님" autocomplete="off">
      </label>
      <span class="small muted" id="mc-count"></span>
    </div>` : ''}
    ${anything ? `
    <div class="mcg-bar">
      <div class="sb-tabs" role="group" aria-label="수업 묶는 방식">
        <button type="button" data-mc-view="class">반별</button>
        <button type="button" data-mc-view="date">날짜별</button>
      </div>
      <span class="small muted" id="mcg-note"></span>
    </div>
    <div class="sb-lessons mcg-schools" id="mcg-schools" role="group" aria-label="학교 고르기" hidden></div>` : ''}
    <div id="mc-list"></div>
  `);
  // 반에 넣기: 보드의 sb:class 에 classId 를 붙인다(서버가 그 반의 학교·학년·반으로 맞춘다)
  const attachBoard = async (boardId, classId, quiet = false) => {
    await api('PATCH', `/api/boards/${boardId}`, { classId });
    if (!quiet) { toast('반에 넣었습니다. 아이들이 반 코드로도 이 과정에 들어올 수 있어요.'); navigate(); }
  };
  function bindCards() {
    document.querySelectorAll('[data-del-board]').forEach((btn) => {
      btn.onclick = async () => {
        const name = btn.dataset.title || '이 수업';
        if (!confirm(`'${name}' 수업을 삭제할까요?\n제출된 결과물과 첨부 원본, 아직 저장되지 않은 진로기록까지 모두 삭제되며 되돌릴 수 없습니다.`)) return;
        try {
          await api('DELETE', `/api/boards/${btn.dataset.delBoard}`);
          toast('수업이 삭제되었습니다.');
          navigate();
        } catch (e) { if (!e.handled) toast(e.message, true); }
      };
    });
    document.querySelectorAll('[data-edit-board]').forEach((btn) => {
      const b = byId.get(btn.dataset.editBoard);
      if (!b) return;
      btn.onclick = () => openRenameClassModal(b.id, b.title, {
        classInfo: b.classInfo, programTitle: b.programTitle, schools: knownClassSchools, focus: btn.dataset.focus,
      });
    });
    document.querySelectorAll('[data-attach-board]').forEach((btn) => {
      btn.onclick = async () => {
        btn.disabled = true;
        try { await attachBoard(btn.dataset.attachBoard, btn.dataset.attachClass); }
        catch (e) { btn.disabled = false; if (!e.handled) toast(e.message, true); }
      };
    });
    document.querySelectorAll('[data-pick-class]').forEach((btn) => {
      const b = byId.get(btn.dataset.pickClass);
      if (!b) return;
      // 고를 수 있는 반: 내가 만든 반(관리자는 전부)
      btn.onclick = () => openPickClassModal(b, classes.filter((c) => c.mine || isAdmin()), (classId) => attachBoard(b.id, classId));
    });
    document.querySelectorAll('[data-make-class]').forEach((btn) => {
      const g = shown.legacy[Number(btn.dataset.makeClass)];
      if (!g) return;
      btn.onclick = async () => {
        const mine = editableBoards(g.boards);
        if (!confirm(`'${g.label}' 반을 개설하고 수업 ${mine.length}개를 이 반의 과정으로 넣을까요?\n아이들은 새 반 코드로도, 예전 과정 코드로도 들어올 수 있어요.`)) return;
        btn.disabled = true;
        try {
          const r = await api('POST', '/api/classes', { school: g.info.school || '', grade: g.info.grade || null, room: g.info.room || '' });
          let failed = 0;
          for (const b of mine) { try { await attachBoard(b.id, r.id, true); } catch (e) { if (e.handled) return; failed += 1; } }
          toast(failed
            ? `반은 만들었지만 수업 ${failed}개는 넣지 못했어요. [반에 넣기]로 다시 넣어 주세요. 반 코드: ${String(r.code || '').toUpperCase()}`
            : `반을 개설했습니다. 반 코드: ${String(r.code || '').toUpperCase()}`, failed > 0);
          navigate();
        } catch (e) { btn.disabled = false; if (!e.handled) toast(e.message, true); }
      };
    });
  }
  function drawSchoolChips() {
    const box = document.getElementById('mcg-schools');
    if (!box) return;
    if (view !== 'class' || !schoolChips.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = schoolChips.map((c, i) => `<button type="button" data-mcg-school="${i}" aria-pressed="${c.id === pickedSchool}">${esc(c.label)}</button>`).join('');
    box.querySelectorAll('[data-mcg-school]').forEach((btn) => {
      btn.onclick = () => {
        pickedSchool = schoolChips[Number(btn.dataset.mcgSchool)].id;
        redraw();
        // 칩을 다시 그려도 키보드 초점이 고른 칩에 남게
        document.querySelector(`[data-mcg-school="${btn.dataset.mcgSchool}"]`)?.focus();
      };
    });
  }
  function redraw() {
    document.querySelectorAll('[data-mc-view]').forEach((b) => {
      const on = b.dataset.mcView === view;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const note = document.getElementById('mcg-note');
    if (note) note.textContent = view === 'class' ? '반마다 그 반이 쓰는 과정을 한 줄씩 모아 봐요.' : '수업 날짜가 최근인 것부터 봐요.';
    drawSchoolChips();
    const list = document.getElementById('mc-list');
    let count;
    if (view === 'class') {
      shown = searchClassGroups(groupClassesAndBoards(visibleClasses(), visibleBoards()), search);
      count = classGroupsBoardCount(shown);
      const html = shown.classes.map(classCardHtml).join('') + shown.legacy.map(legacyGroupHtml).join('') + (shown.unassigned ? unassignedHtml(shown.unassigned) : '');
      list.innerHTML = html || emptyHtml();
    } else {
      const rows = visibleBoards();
      count = rows.length;
      list.innerHTML = rows.length ? dateListHtml(rows) : emptyHtml();
    }
    // 반별 보기는 반 제출함을 수업 수에 세지 않는다(반 카드의 한 줄로만 보인다)
    const total = view === 'class' ? boards.filter((b) => !isInboxBoard(b)).length : boards.length;
    const countEl = document.getElementById('mc-count');
    if (countEl) countEl.textContent = count === total ? `${total}개 수업` : `${count} / ${total}개 수업`;
    bindCards();
  }
  document.getElementById('mc-new-class').onclick = () => openClassFormModal(null, { schools: knownClassSchools });
  document.getElementById('mc-teacher')?.addEventListener('change', (e) => { pickedTeacher = e.target.value; redraw(); });
  document.getElementById('mc-search')?.addEventListener('input', (e) => { search = e.target.value.trim().toLowerCase(); redraw(); });
  document.querySelectorAll('[data-mc-view]').forEach((btn) => {
    btn.onclick = () => {
      view = btn.dataset.mcView === 'date' ? 'date' : 'class';
      try { localStorage.setItem('moakit:myclass', view); } catch {}
      redraw();
    };
  });
  redraw();
});

// 반 미지정 수업 → 내 반 하나를 골라 넣는다. 반이 없으면 반 개설부터 안내한다.
function openPickClassModal(board, classes, onPick) {
  const list = [...classes].sort(compareClasses);
  const back = openModal(`
    <h3>반에 넣기</h3>
    <div class="m-sub"><b>${esc(board.programTitle || board.title)}</b> 수업을 어느 반의 과정으로 넣을까요? 넣으면 그 반의 학교·학년·반으로 정리되고, 아이들은 반 코드로도 들어올 수 있어요. 예전 과정 코드도 그대로예요.</div>
    ${list.length ? `<div class="kc-pick-list">${list.map((c) => `
      <button type="button" class="kc-pick" data-pick-cls="${esc(c.id)}">
        <span class="kc-pick-main"><b>${esc(classHeading(c))}</b><span class="small muted">반 코드 ${esc(String(c.code || '').toUpperCase())}${c.isOpen === false ? ' · 마감됨' : ''}</span></span>
        <span class="kc-pick-go" aria-hidden="true">넣기 →</span>
      </button>`).join('')}</div>`
    : '<p class="empty-note">아직 만든 반이 없어요. 먼저 [반 개설]로 반을 만들어 주세요.</p>'}
    <div class="m-actions">
      <button type="button" class="btn btn-ghost" id="pc-cancel">닫기</button>
      ${list.length ? '' : `<button type="button" class="btn btn-primary" id="pc-new">${icon('plus')} 반 개설</button>`}
    </div>
    <div class="msg" id="pc-msg"></div>`);
  back.querySelector('#pc-cancel').onclick = () => back.remove();
  back.querySelector('#pc-new')?.addEventListener('click', () => {
    back.remove();
    openClassFormModal(null, { schools: knownClassSchools, preset: board.classInfo });
  });
  back.querySelectorAll('[data-pick-cls]').forEach((btn) => {
    btn.onclick = async () => {
      back.querySelectorAll('[data-pick-cls]').forEach((b) => { b.disabled = true; });
      try { await onPick(btn.dataset.pickCls); back.remove(); }
      catch (e) {
        back.querySelectorAll('[data-pick-cls]').forEach((b) => { b.disabled = false; });
        if (!e.handled) { const msg = back.querySelector('#pc-msg'); msg.textContent = e.message; msg.className = 'msg err'; }
      }
    };
  });
  back.querySelector('[data-pick-cls]')?.focus();
}

// 반 개설(cls 없음)과 반 정보 수정(cls 있음)이 함께 쓰는 창.
// 서버 규칙과 같게: 학년·반·반 이름 중 하나는 있어야 하고, 코드는 영문·숫자 4~10자(비우면 자동).
// opts: schools(학교 고르기 목록) · preset(새 반의 학교·학년·반 기본값)
function openClassFormModal(cls = null, opts = {}) {
  const editing = !!cls;
  const before = editing
    ? { ...normClassFields(cls), name: String(cls.name || ''), code: String(cls.code || '').toLowerCase(), roster: rosterText(cls.roster) }
    : null;
  const back = openModal(`
    <h3>${editing ? '반 정보 수정' : '반 개설'}</h3>
    <div class="m-sub">${editing
      ? '학교·학년·반을 바꾸면 이 반의 과정도 함께 그 반으로 정리됩니다. 아이들이 낸 것은 그대로예요.'
      : '반을 먼저 만들고, 그다음에 이 반이 쓸 과정(프로그램)과 도구를 넣어요. 아이들은 반 코드 하나로 들어와 골라서 시작해요.'}</div>
    <div class="form-grid kc-form">
      ${classFieldsHtml('kc', opts.schools || [])}
      <div class="mcg-full"><label for="kc-name">반 이름 (선택)</label>
        <input id="kc-name" maxlength="60" autocomplete="off" aria-describedby="kc-name-hint">
        <div class="small muted mcg-titlehint" id="kc-name-hint"></div></div>
      <div class="mcg-full"><label for="kc-code">참여 코드 (선택 · 영문·숫자 4~10자)</label>
        <input id="kc-code" class="kc-codeinput" maxlength="10" placeholder="${editing ? '' : '비워 두면 자동'}" autocomplete="off" aria-describedby="kc-code-hint">
        <div class="small muted mcg-titlehint" id="kc-code-hint">${editing ? '코드를 바꾸면 아이들은 새 코드로 들어와야 해요.' : '비워 두면 숫자 6자리로 정해져요. 아이들은 이 코드 하나로 들어와요.'}</div></div>
      <div class="mcg-full"><label for="kc-roster">학생 명단 (선택 — 한 줄에 한 명)</label>
        <textarea id="kc-roster" rows="3" placeholder="김민준&#10;이서연&#10;박도윤" aria-describedby="kc-roster-hint"></textarea>
        <div class="small muted mcg-titlehint" id="kc-roster-hint">명단을 넣으면 과정마다 누가 냈고 안 냈는지 대조해 줘요.${editing ? ' 바꾸면 이 반의 모든 과정 명단도 함께 바뀌어요.' : ''}</div></div>
    </div>
    <div class="m-actions">
      <button type="button" class="btn btn-ghost" id="kc-cancel">취소</button>
      <button type="button" class="btn btn-primary" id="kc-save">${editing ? '저장' : '반 개설'}</button>
    </div>
    <div class="msg" id="kc-msg"></div>`);
  const nameInput = back.querySelector('#kc-name');
  const codeInput = back.querySelector('#kc-code');
  const rosterInput = back.querySelector('#kc-roster');
  const msg = back.querySelector('#kc-msg');
  const saveBtn = back.querySelector('#kc-save');
  if (editing) {
    fillClassFields(back, 'kc', before);
    nameInput.value = before.name;
    codeInput.value = before.code;
    rosterInput.value = before.roster;
  } else {
    // 학교는 지난번에 고른 학교로 채워 둔다(한 선생님은 대개 한 학교에서 여러 반을 맡는다)
    const preset = normClassFields(opts.preset || {});
    fillClassFields(back, 'kc', { ...preset, school: preset.school || lastClassSchool() });
  }
  // 반 이름을 비우면 어떤 이름으로 보이는지 미리 보여 준다
  const nameHint = back.querySelector('#kc-name-hint');
  const updateName = () => {
    const auto = classRoomLabel(readClassFields(back, 'kc'));
    nameInput.placeholder = auto || '예: 별빛반';
    nameHint.textContent = auto ? `비워 두면 '${auto}'(으)로 보여요.` : '학년·반을 고르지 않으면 반 이름을 적어 주세요.';
  };
  back.querySelectorAll('#kc-grade, #kc-room').forEach((el) => ['input', 'change'].forEach((t) => el.addEventListener(t, updateName)));
  updateName();
  back.querySelector(editing ? '#kc-name' : '#kc-school').focus();
  back.querySelector('#kc-cancel').onclick = () => back.remove();
  const fail = (text, el) => { msg.textContent = text; msg.className = 'msg err'; el?.focus(); };
  const save = async () => {
    const info = readClassFields(back, 'kc');
    const name = nameInput.value.replace(/\s+/g, ' ').trim();
    const code = codeInput.value.trim().toLowerCase();
    const roster = rosterInput.value;
    if (!info.grade && !info.room && !name) return fail('학년·반을 고르거나 반 이름을 적어 주세요.', back.querySelector('#kc-grade'));
    if (code && !BOARD_CODE_UI.test(code)) return fail('참여 코드는 영문·숫자 4~10자예요.', codeInput);
    if (editing && !code) return fail('참여 코드는 비울 수 없어요. 예전 코드를 그대로 두거나 새 코드를 적어 주세요.', codeInput);
    saveBtn.disabled = true;
    try {
      if (editing) {
        const body = {};
        for (const k of ['school', 'grade', 'room']) if (info[k] !== before[k]) body[k] = info[k];
        if (name !== before.name) body.name = name;
        if (code !== before.code) body.code = code;
        if (roster.trim() !== before.roster.trim()) body.roster = roster;
        if (!Object.keys(body).length) { back.remove(); return; }
        await api('PATCH', `/api/classes/${encodeURIComponent(cls.id)}`, body);
        rememberClassSchool(body.school);
        back.remove();
        toast(body.code ? `반 정보를 바꿨습니다. 새 반 코드: ${code.toUpperCase()}` : '반 정보를 바꿨습니다.');
        navigate();
      } else {
        const r = await api('POST', '/api/classes', {
          ...info, name: name || undefined, code: code || undefined, roster: roster.trim() ? roster : undefined,
        });
        rememberClassSchool(info.school);
        back.remove();
        toast(`반을 개설했습니다. 반 코드: ${String(r.code || '').toUpperCase()} — 이제 과정과 도구를 넣어 주세요.`);
        location.hash = `#/class/${r.id}`;
      }
    } catch (e) {
      saveBtn.disabled = false;
      if (!e.handled) fail(e.message);
    }
  };
  saveBtn.onclick = save;
  back.querySelectorAll('#kc-school, #kc-room, #kc-name, #kc-code').forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); }));
}

// 참여 코드를 화면 가득 — 칠판(프로젝터)에 띄우는 용. Esc·아무 곳이나 누르면 닫힌다.
function openBigCode(code, label) {
  const box = document.createElement('div');
  box.className = 'kc-bigcode';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', `참여 코드 ${String(code).toUpperCase()} 크게 보기`);
  box.innerHTML = `
    <div class="kc-big-label">${esc(label)}</div>
    <div class="kc-big-code">${esc(String(code).toUpperCase())}</div>
    <div class="kc-big-help">${esc(location.host)} 첫 화면 <b>[학생 참여]</b>에 이 코드를 넣어요</div>
    <button type="button" class="kc-big-close">닫기 (Esc)</button>`;
  const before = document.activeElement;
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); window.removeEventListener('hashchange', close); before?.focus?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  box.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
  document.body.appendChild(box);
  box.querySelector('.kc-big-close').focus();
}

// 과정 추가: 프로그램을 고르면 이 반 이름으로 수업(보드)이 하나 열리고 반에 붙는다.
// 비공개 프로그램은 참여 코드를 띄워도 아이들이 못 들어오므로 교사에게는 고를 수 없게 둔다(관리자는 표시만).
function openClassProgramPicker(programs, haveIds, onPick) {
  const admin = isAdmin();
  const back = openModal(`
    <h3>과정 추가</h3>
    <div class="m-sub">이 반이 배울 프로그램을 고르세요. 고르면 과정마다 수업 화면이 열리고, 아이들은 반 코드로 들어와 이 과정을 눌러 시작해요.</div>
    ${programs.length > 6 ? '<label class="kc-find"><span class="mcg-sr">프로그램 찾기</span><input id="cp-find" type="search" placeholder="프로그램 이름으로 찾기" autocomplete="off"></label>' : ''}
    <div class="kc-pick-list" id="cp-list">${programs.length ? programs.map((p) => {
      const have = haveIds.has(String(p.id));
      const locked = p.published === false && !admin;
      return `
      <button type="button" class="kc-pick" data-cp="${p.id}" data-name="${esc(String(p.title || '').toLowerCase())}"${have || locked ? ' disabled' : ''}>
        <span class="kc-pick-main"><b>${esc(p.title)}</b>
          <span class="small muted">${[p.category, p.grade].filter(Boolean).map(esc).join(' · ')}${have ? ' · 이미 넣은 과정' : ''}</span>
          ${p.published === false ? '<span class="badge red plain">비공개 · 학생 입장 불가</span>' : ''}</span>
        <span class="kc-pick-go" aria-hidden="true">${have ? '넣음' : locked ? '' : '넣기 →'}</span>
      </button>`;
    }).join('') : '<p class="empty-note">사용할 수 있는 프로그램이 없습니다. 관리자에게 프로그램 공개를 요청하세요.</p>'}</div>
    ${!admin && programs.some((p) => p.published === false) ? '<p class="small muted kc-note">비공개 프로그램은 관리자가 공개한 뒤에 넣을 수 있어요.</p>' : ''}
    <div class="m-actions"><button type="button" class="btn btn-ghost" id="cp-cancel">닫기</button></div>
    <div class="msg" id="cp-msg"></div>`);
  back.querySelector('#cp-cancel').onclick = () => back.remove();
  back.querySelector('#cp-find')?.addEventListener('input', (e) => {
    const s = e.target.value.trim().toLowerCase();
    back.querySelectorAll('[data-cp]').forEach((b) => { b.hidden = !!s && !b.dataset.name.includes(s); });
  });
  back.querySelectorAll('[data-cp]').forEach((btn) => {
    btn.onclick = async () => {
      const p = programs.find((x) => String(x.id) === btn.dataset.cp);
      if (!p) return;
      const all = [...back.querySelectorAll('[data-cp]')];
      const was = all.map((b) => b.disabled);
      all.forEach((b) => { b.disabled = true; });
      try { await onPick(p); back.remove(); }
      catch (e) {
        all.forEach((b, i) => { b.disabled = was[i]; });
        if (!e.handled) { const msg = back.querySelector('#cp-msg'); msg.textContent = e.message; msg.className = 'msg err'; }
      }
    };
  });
  (back.querySelector('#cp-find') || back.querySelector('[data-cp]:not([disabled])'))?.focus();
}

// 도구 추가: 도구함(GET /api/tool-library)에서 여러 개를 골라 한 번에 넣는다. 이미 넣은 도구는 고를 수 없다.
const CLASS_TOOL_MAX = 30; // 서버 PUT /api/classes/:id/tools 와 같은 한도
function classToolIcon(t) {
  return `<span class="dl-ico" aria-hidden="true">${icon(t.kind === 'site' ? 'link' : 'box')}</span>`;
}
function openClassToolPicker(library, currentIds, onSave) {
  const have = new Set(currentIds.map(String));
  const picked = [];
  const back = openModal(`
    <h3>도구 추가</h3>
    <div class="m-sub">도구함의 웹사이트·웹앱을 이 반에 넣어요. 여러 개를 골라도 돼요. 아이들은 반 코드로 들어와 바로 열 수 있어요.</div>
    <div class="kc-pick-list">${library.length ? library.map((t) => `
      <button type="button" class="kc-pick kc-toggle" data-tp="${t.id}" aria-pressed="false"${have.has(String(t.id)) ? ' disabled' : ''}>
        ${classToolIcon(t)}
        <span class="kc-pick-main"><b>${esc(t.title)}</b>
          <span class="small muted">${t.kind === 'site' ? `웹사이트 · ${esc(siteHost(t.url))}` : '웹앱'}${have.has(String(t.id)) ? ' · 이미 넣음' : ''}</span>
          ${t.description ? `<span class="small muted kc-pick-desc">${esc(t.description)}</span>` : ''}</span>
        <span class="kc-check" aria-hidden="true"></span>
      </button>`).join('') : '<p class="empty-note">도구함이 비어 있습니다. 관리자가 <b>도구함</b>에 웹앱이나 웹사이트 주소를 먼저 넣어야 해요.</p>'}</div>
    <div class="m-actions">
      <button type="button" class="btn btn-ghost" id="tp-cancel">취소</button>
      <button type="button" class="btn btn-primary" id="tp-save" disabled>넣기</button>
    </div>
    <div class="msg" id="tp-msg"></div>`);
  const saveBtn = back.querySelector('#tp-save');
  const msg = back.querySelector('#tp-msg');
  back.querySelector('#tp-cancel').onclick = () => back.remove();
  back.querySelectorAll('[data-tp]').forEach((btn) => {
    btn.onclick = () => {
      const id = Number(btn.dataset.tp);
      const at = picked.indexOf(id);
      if (at >= 0) picked.splice(at, 1);
      else if (have.size + picked.length >= CLASS_TOOL_MAX) { msg.textContent = `한 반에는 도구를 ${CLASS_TOOL_MAX}개까지 넣을 수 있어요.`; msg.className = 'msg err'; return; }
      else picked.push(id);
      btn.setAttribute('aria-pressed', String(at < 0));
      msg.textContent = '';
      saveBtn.disabled = !picked.length;
      saveBtn.textContent = picked.length ? `${picked.length}개 넣기` : '넣기';
    };
  });
  saveBtn.onclick = async () => {
    if (!picked.length) return;
    saveBtn.disabled = true;
    try { await onSave(picked); back.remove(); }
    catch (e) { saveBtn.disabled = false; if (!e.handled) { msg.textContent = e.message; msg.className = 'msg err'; } }
  };
  back.querySelector('[data-tp]:not([disabled])')?.focus();
}

/* ---------------- 반 화면 (#/class/:id — 반을 만든 교사·관리자) ----------------
 * 반 코드(아이들은 이 코드 하나로 들어온다) · 과정(프로그램마다 연 수업) · 도구(도구함 웹사이트·웹앱) · 반 정보. */
const classInboxTried = new Set(); // 반 제출함을 이 탭에서 한 번 만들어 본 반 — 실패해도 화면을 되풀이해 그리지 않게
const classFileNotice = new Map(); // 반 id → 못 올린 파일 안내. 다 올린 뒤 화면을 다시 그려도 안내가 사라지지 않게 한 번만 보인다
route(/^#\/class\/([0-9a-f]{12})$/, async (id) => {
  let data;
  try { data = await api('GET', `/api/classes/${id}`); }
  catch (e) {
    if (e.handled) return;
    toast(e.status === 404 ? '없는 반이에요. 이미 지워졌을 수 있어요.' : e.status === 403 ? '이 반은 만든 선생님만 열 수 있어요.' : e.message, true);
    location.hash = '#/myclass';
    return;
  }
  const cls = data.class || data;
  // 반 제출함: 반 개설 때 서버가 만든다. 그 전에 연 반은 처음 열 때 한 번 만든다(다시 불러도 있는 것을 돌려준다).
  const inbox = classInboxOf({ inbox: data.inbox !== undefined ? data.inbox : cls.inbox });
  // 제출함은 과정이 아니다 — 서버가 빼서 주지만 한 번 더 걸러 과정 줄·[반 삭제] 막힘에 섞이지 않게 한다
  const curricula = (data.curricula || cls.curricula || []).filter((b) => !inbox || String(b.id) !== String(inbox.boardId));
  const tools = data.tools || cls.tools || [];
  const files = classFilesOf({ files: data.files || cls.files });
  const fileNotice = classFileNotice.get(id) || [];
  classFileNotice.delete(id);
  let inboxError = '';
  if (!inbox && !classInboxTried.has(id)) {
    classInboxTried.add(id);
    try { await api('POST', `/api/classes/${id}/inbox`); navigate(); return; }
    catch (e) { if (e.handled) return; inboxError = e.message; }
  }
  const open = cls.isOpen !== false;
  const heading = classHeading(cls);
  const curriculumRow = (b) => `
      <li class="mcg-row${b.isOpen ? '' : ' is-closed'}">
        <div class="mcg-main">
          <div class="mcg-prog">${esc(b.programTitle || b.title)}${b.programPublished === false ? ' <span class="badge red">프로그램 비공개</span>' : ''}</div>
          <div class="mcg-meta">
            ${b.isOpen ? '<span class="badge green">진행 중</span>' : '<span class="badge gray">마감됨</span>'}
            ${b.isOpen ? `<span class="kc-small-code">과정 코드 ${esc(String(b.code || '').toUpperCase())}</span>` : ''}
            ${rosterBadge(b.roster) || `<span>제출 ${Number(b.postCount) || 0}개</span>`}
          </div>
        </div>
        <div class="mcg-actions">
          ${b.shared ? '' : `<a class="btn btn-primary btn-sm" href="#/teach/${b.id}">수업 열기</a>`}
          <a class="btn btn-soft btn-sm" href="#/boardview/${b.id}">${b.shared ? '제출물 보기' : '제출물·설정'}<span class="mcg-sr"> — ${esc(b.programTitle || b.title)}</span></a>
        </div>
      </li>`;
  const toolRow = (t) => {
    const site = t.kind === 'site';
    const safeUrl = site && /^https:\/\//i.test(String(t.url || '')) ? t.url : '';
    return `
      <li class="kc-tool">
        ${classToolIcon(t)}
        <div class="kc-tool-main"><div class="kc-tool-t">${esc(t.title)}</div>
          <div class="small muted">${site ? `웹사이트 · <span title="${esc(t.url)}">${esc(siteHost(t.url))}</span>` : '웹앱'}</div></div>
        <div class="mcg-actions">
          ${site
            ? (safeUrl ? `<a class="btn btn-ghost btn-sm" href="${esc(safeUrl)}" target="_blank" rel="noopener">${icon('link')} 열기<span class="mcg-sr"> — ${esc(t.title)} (새 창)</span></a>` : '')
            : `<button type="button" class="btn btn-ghost btn-sm" data-kc-run="${t.id}" data-name="${esc(t.title)}">${icon('play')} 열기<span class="mcg-sr"> — ${esc(t.title)}</span></button>`}
          <button type="button" class="btn btn-ghost btn-sm" data-kc-drop="${t.id}">${icon('x')} 빼기<span class="mcg-sr"> — ${esc(t.title)}</span></button>
        </div>
      </li>`;
  };
  shell(heading, `
    <a class="kc-back small" href="#/myclass">← 내 수업</a>
    <div class="page-head">
      <div>
        <div class="ph-t kc-title">${esc(heading)} ${open ? '<span class="badge green">진행 중</span>' : '<span class="badge gray">마감됨</span>'}</div>
        <div class="desc">반에 과정(프로그램)과 도구를 넣어 두면, 아이들은 반 코드 하나로 들어와 골라서 시작해요.${cls.ownerName && !cls.mine ? ` · 담당 ${esc(cls.ownerName)}` : ''}</div>
      </div>
    </div>
    <div class="card kc-codepanel">
      <div>
        <div class="kc-codehint">아이들은 이 코드 하나로 들어와요</div>
        <div class="sb-code">${esc(String(cls.code || '').toUpperCase())}</div>
        ${open ? '' : '<p class="small kc-closednote">반이 마감돼서 지금은 이 코드로 들어올 수 없어요. 아래 [반 다시 열기]를 누르면 들어올 수 있어요.</p>'}
      </div>
      <div class="kc-codeside">
        <button type="button" class="btn btn-primary" id="kc-big">${icon('monitor')} 크게 보기</button>
        <div class="small muted">첫 화면 [학생 참여]에 이 코드를 넣으면 이 반의 과정·도구 목록이 나와요.</div>
      </div>
    </div>
    ${classInboxCardHtml(inbox, inboxError)}
    ${classFilesCardHtml(id, files, fileNotice)}
    <div class="kc-cards">
      <section class="card kc-sec" aria-labelledby="kc-cur-h">
        <div class="kc-sechead"><h2 id="kc-cur-h">과정 <span class="small muted">${curricula.length}개</span></h2>
          <button type="button" class="btn btn-soft btn-sm" id="kc-add-cur">${icon('plus')} 과정 추가</button></div>
        ${curricula.length
          ? `<ul class="mcg-rows">${curricula.map(curriculumRow).join('')}</ul>`
          : '<p class="empty-note">아직 넣은 과정이 없어요. [과정 추가]로 이 반이 배울 프로그램을 골라 주세요.</p>'}
      </section>
      <section class="card kc-sec" aria-labelledby="kc-tool-h">
        <div class="kc-sechead"><h2 id="kc-tool-h">도구 <span class="small muted">${tools.length}개</span></h2>
          <button type="button" class="btn btn-soft btn-sm" id="kc-add-tool">${icon('plus')} 도구 추가</button></div>
        <p class="small muted kc-note">도구함의 웹사이트·웹앱을 골라 넣으면 아이들 반 화면에 바로 보여요.</p>
        ${tools.length
          ? `<ul class="kc-tools">${tools.map(toolRow).join('')}</ul>`
          : '<p class="empty-note">아직 넣은 도구가 없어요. [도구 추가]를 눌러 골라 주세요.</p>'}
      </section>
      <section class="card kc-sec" aria-labelledby="kc-info-h">
        <div class="kc-sechead"><h2 id="kc-info-h">반 정보</h2></div>
        <p class="small muted kc-note">반을 마감하면 아이들이 반 코드로 들어올 수 없어요. 과정마다 연 수업은 각자 열림·마감 상태를 그대로 가지고, 과정 코드로는 예전처럼 들어올 수 있어요.</p>
        <div class="kc-infobtns">
          <button type="button" class="btn btn-ghost btn-sm" id="kc-edit">${icon('edit')} 반 정보 수정</button>
          <button type="button" class="btn btn-ghost btn-sm" id="kc-toggle">${icon('power')} ${open ? '반 마감' : '반 다시 열기'}</button>
          <button type="button" class="btn btn-ghost btn-sm cc-del" id="kc-del"${curricula.length ? ' disabled aria-describedby="kc-del-why"' : ''}>${icon('trash')} 반 삭제</button>
        </div>
        ${curricula.length ? '<p class="small muted kc-note" id="kc-del-why">과정이 있는 반은 지울 수 없어요. 과정을 먼저 지우거나 다른 반으로 옮기세요.</p>' : ''}
      </section>
    </div>`);
  document.getElementById('kc-big').onclick = () => openBigCode(cls.code || '', heading);
  const inboxMake = document.getElementById('kc-inbox-make');
  if (inboxMake) inboxMake.onclick = async () => {
    inboxMake.disabled = true;
    try { await api('POST', `/api/classes/${id}/inbox`); toast('반 제출함을 만들었어요.'); navigate(); }
    catch (err) { inboxMake.disabled = false; if (!err.handled) toast(err.message, true); }
  };
  // 아이들 자료 올리기: 파일마다 서명 3단계(file-sign → 저장소에 직접 PUT → 등록). 한 파일이 실패해도 나머지는 계속 올린다.
  const fileInput = document.getElementById('kc-file-input');
  const fileAdd = document.getElementById('kc-file-add');
  fileAdd.onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const picked = [...(fileInput.files || [])];
    fileInput.value = '';
    if (!picked.length) return;
    const modal = openModal(`<h3>자료 제목을 적어 주세요</h3><p class="small muted">아이들에게 제목과 오늘 올린 날짜가 함께 보여요.</p><div class="kc-upload-titles">${picked.map((f,i)=>`<label>자료 제목 <span class="small muted">${esc(f.name)}</span><input data-file-title="${i}" maxlength="120" value="${esc(f.name.replace(/\.[^.]+$/, ''))}" required></label>`).join('')}</div><p class="msg err" id="kc-title-msg" role="status"></p><div class="m-actions"><button type="button" class="btn btn-soft" id="kc-title-cancel">취소</button><button type="button" class="btn btn-primary" id="kc-title-submit">올리기</button></div>`);
    const titles = await new Promise((resolve) => {
      modal.querySelector('#kc-title-cancel').onclick = () => { modal.remove(); resolve(null); };
      modal.addEventListener('mousedown', (e) => { if (e.target === modal) resolve(null); });
      modal.querySelector('#kc-title-submit').onclick = () => {
        const values = [...modal.querySelectorAll('[data-file-title]')].map(el => el.value.trim());
        if (values.some(v => !v)) { modal.querySelector('#kc-title-msg').textContent = '자료마다 제목을 적어 주세요.'; return; }
        modal.remove(); resolve(values);
      };
      modal.querySelector('[data-file-title]')?.focus();
    });
    if (!titles) return;
    const msg = document.getElementById('kc-file-msg');
    const errors = [];
    let done = 0;
    let room = CLASS_FILE_LIMIT - files.length;
    fileAdd.disabled = true;
    for (let i = 0; i < picked.length; i++) {
      const f = picked[i];
      msg.className = 'small kc-filemsg';
      msg.textContent = `올리는 중 (${i + 1}/${picked.length})… ${f.name}`;
      const bad = classFileProblem(f);
      if (bad) { errors.push(`${f.name}: ${bad}`); continue; }
      if (room <= 0) { errors.push(`${f.name}: 한 반에는 자료를 ${CLASS_FILE_LIMIT}개까지 올릴 수 있어요.`); continue; }
      try {
        const mime = guessMime(f.name, f.type);
        const sign = await api('POST', `/api/classes/${id}/file-sign`, { name: f.name, size: f.size });
        const put = await fetch(sign.uploadUrl, { method: 'PUT', headers: { 'Content-Type': mime, 'x-upsert': 'true' }, body: f });
        if (!put.ok) throw new Error('저장소에 올리지 못했어요. 다시 해 보세요.');
        await api('POST', `/api/classes/${id}/files`, { path: sign.path, name: f.name, title: titles[i], size: f.size, mime });
        done++; room--;
      } catch (e) {
        if (e.handled || e.status === 401) return; // 폐쇄 화면·로그인 화면으로 이미 넘어갔다
        errors.push(`${f.name}: ${e.message}`);
      }
    }
    if (done) {
      if (errors.length) classFileNotice.set(id, errors);
      toast(`자료 ${done}개를 올렸어요.`);
      if (location.hash === `#/class/${id}`) navigate();
      return;
    }
    fileAdd.disabled = files.length >= CLASS_FILE_LIMIT;
    msg.className = 'small kc-filemsg is-err';
    msg.innerHTML = errors.map(esc).join('<br>');
  };
  document.querySelectorAll('[data-kc-fdel]').forEach((b) => {
    b.onclick = async () => {
      const f = files.find((x) => x.id === b.dataset.kcFdel);
      if (!confirm(`'${f ? f.name : '이 자료'}'을(를) 지울까요?\n아이들 화면에서도 사라져요. 되돌릴 수 없어요.`)) return;
      b.disabled = true;
      try { await api('DELETE', `/api/classes/${id}/files/${b.dataset.kcFdel}`); toast('자료를 지웠어요.'); navigate(); }
      catch (e) { b.disabled = false; if (!e.handled) toast(e.message, true); }
    };
  });
  document.getElementById('kc-add-cur').onclick = async () => {
    let programs;
    try { programs = (await api('GET', '/api/programs')).programs || []; }
    catch (e) { if (!e.handled) toast(e.message, true); return; }
    const haveIds = new Set(curricula.map((b) => String(b.programId)));
    openClassProgramPicker(programs, haveIds, async (p) => {
      const r = await api('POST', `/api/classes/${id}/curricula`, { programId: p.id });
      toast(`과정을 넣었습니다: ${p.title}${r && r.code ? ` (과정 코드 ${String(r.code).toUpperCase()})` : ''}`);
      navigate();
    });
  };
  const saveTools = async (ids, text) => {
    await api('PUT', `/api/classes/${id}/tools`, { toolIds: ids });
    toast(text);
    navigate();
  };
  document.getElementById('kc-add-tool').onclick = async () => {
    let library;
    try { library = (await api('GET', '/api/tool-library')).tools || []; }
    catch (e) { if (!e.handled) toast(e.message, true); return; }
    const current = tools.map((t) => Number(t.id));
    openClassToolPicker(library, current, (picked) => saveTools([...current, ...picked], `도구 ${picked.length}개를 넣었습니다.`));
  };
  document.querySelectorAll('[data-kc-run]').forEach((b) => {
    b.onclick = () => openSlidePresent(`/api/tools/${b.dataset.kcRun}/open`, b.dataset.name);
  });
  document.querySelectorAll('[data-kc-drop]').forEach((b) => {
    b.onclick = async () => {
      const t = tools.find((x) => String(x.id) === b.dataset.kcDrop);
      if (!confirm(`'${t ? t.title : '이 도구'}'을(를) 이 반에서 뺄까요?\n도구함에서는 지워지지 않아요.`)) return;
      b.disabled = true;
      try { await saveTools(tools.map((x) => Number(x.id)).filter((x) => String(x) !== b.dataset.kcDrop), '도구를 뺐습니다.'); }
      catch (e) { b.disabled = false; if (!e.handled) toast(e.message, true); }
    };
  });
  document.getElementById('kc-edit').onclick = () => openClassFormModal(cls, { schools: knownClassSchools });
  document.getElementById('kc-toggle').onclick = async () => {
    const ask = open
      ? '반을 마감할까요?\n아이들이 반 코드로 들어올 수 없게 됩니다. 과정마다 연 수업은 각자 열림·마감 상태를 그대로 가져요(과정 코드로는 들어올 수 있어요).'
      : '반을 다시 열까요?\n아이들이 반 코드로 다시 들어올 수 있어요.';
    if (!confirm(ask)) return;
    try {
      await api('PATCH', `/api/classes/${id}`, { isOpen: !open });
      toast(open ? '반을 마감했습니다.' : '반을 다시 열었습니다.');
      navigate();
    } catch (e) { if (!e.handled) toast(e.message, true); }
  };
  // 반 제출함에 아이들 것이 있으면 서버가 force 없이는 409 로 막는다 — 몇 개가 함께 지워지는지 알리고 한 번 더 묻는다.
  // 반을 지우면 서버가 아이들 자료(파일 원본까지)도 함께 지운다 — 있으면 확인 문구에 적는다
  const filesGone = files.length ? `\n선생님이 올린 아이들 자료 ${files.length}개도 함께 지워져요.` : '';
  const askInboxDelete = (n) => confirm(`'${heading}' 반을 삭제할까요?\n반 제출함에 아이들이 올린 제출물 ${n}개도 사진·파일 원본까지 함께 지워져요.${filesGone} 반 코드도 더 이상 쓸 수 없어요. 되돌릴 수 없어요.`);
  const deleteClass = (force) => api('DELETE', `/api/classes/${id}${force ? '?force=true' : ''}`, force ? { force: true } : undefined);
  document.getElementById('kc-del').onclick = async () => {
    if (curricula.length) return;
    const n = inbox ? inbox.postCount : 0;
    if (n ? !askInboxDelete(n) : !confirm(`'${heading}' 반을 삭제할까요?${filesGone}\n반 코드는 더 이상 쓸 수 없게 됩니다. 되돌릴 수 없어요.`)) return;
    try {
      try { await deleteClass(n > 0); }
      catch (e) {
        if (e.handled || e.status !== 409 || n > 0) throw e;
        // 화면을 연 뒤에 아이가 올렸을 수 있다. 다시 읽어 제출함에 남은 것이 있을 때만 한 번 더 묻는다.
        const fresh = await api('GET', `/api/classes/${id}`).catch(() => null);
        const box = fresh && classInboxOf({ inbox: fresh.inbox !== undefined ? fresh.inbox : (fresh.class || {}).inbox });
        if (!box || !box.postCount || (fresh.curricula || []).length) throw e;
        if (!askInboxDelete(box.postCount)) return;
        await deleteClass(true);
      }
      toast('반을 삭제했습니다.');
      location.hash = '#/myclass';
    } catch (e) { if (!e.handled) toast(e.message, true); }
  };
});

// 아이들 반 코드 화면: 반 이름과 과정·도구 카드. 과정으로 들어간 뒤 '← 우리 반 목록'으로 돌아오도록
// 반 코드와 그 반의 과정 코드를 이 탭(sessionStorage)에만 기억한다 — 공유 태블릿의 다음 아이에게 남지 않게.
function renderClassLanding(code, data) {
  // 반 제출함 코드도 함께 — 제출함 화면에서도 '← 우리 반 목록'이 나온다
  const inboxCode = classLandingInboxCode(data);
  try {
    sessionStorage.setItem('moakit:class-landing', JSON.stringify({
      code, boards: [...classLandingCurricula(data).map((c) => String(c.code).toLowerCase()), ...(inboxCode ? [inboxCode] : [])],
    }));
  } catch {}
  document.title = `${classHeading((data && data.class) || {})} — 모아허브`;
  $app.innerHTML = classLandingHtml(code, data);
}

// 수업 정보 수정(이름·학교·학년·반) — 만든 교사 또는 관리자(PATCH /api/boards/:id 가 같은 규칙으로 막는다).
// 참여 코드·제출물은 그대로이므로 수업 중에 고쳐도 학생 화면은 영향받지 않는다.
// opts: classInfo(지금 반 정보) · programTitle(자동 이름용) · schools(학교 고르기 목록) · focus('class'면 반 칸부터).
// 예전처럼 (id, 이름)만 넘겨도 된다 — 손댄 반 칸만 보내므로 이미 저장된 반 정보가 지워지지 않는다.
function openRenameClassModal(id, current, opts = {}) {
  const before = normClassFields(opts.classInfo || {});
  const programTitle = opts.programTitle || '';
  const back = openModal(`
    <h3>수업 정보 수정</h3>
    <div class="m-sub">반을 정하면 [내 수업]의 반별 보기에서 그 반 아래에 모입니다. 참여 코드와 제출된 결과물은 그대로입니다.</div>
    <div class="form-grid">
      ${classTitleFieldHtml('rc', '수업 이름')}
      ${classFieldsHtml('rc', opts.schools || [])}
    </div>
    <div class="m-actions">
      <button class="btn btn-ghost" id="rc-cancel">취소</button>
      <button class="btn btn-primary" id="rc-save">저장</button>
    </div>
    <div class="msg" id="rc-msg"></div>`);
  const input = back.querySelector('#rc-title');
  const msg = back.querySelector('#rc-msg');
  const saveBtn = back.querySelector('#rc-save');
  input.value = current || '';
  fillClassFields(back, 'rc', before);
  bindAutoTitleHint(back, 'rc', () => programTitle);
  // 자동 이름(2학년 3반 · 프로그램)을 그대로 쓰던 수업이면 반을 바꾸는 대로 이름 칸도 따라 바꾼다 —
  // 저장한 뒤 이름은 3반인데 4반 아래에 있는 어긋남을 막는다. 이름을 직접 고치면 더는 따라가지 않는다.
  let followAuto = !!(before.grade || before.room) && input.value.trim() === autoClassTitle(before, programTitle);
  input.addEventListener('input', () => { followAuto = input.value.trim() === autoClassTitle(readClassFields(back, 'rc'), programTitle); });
  back.querySelectorAll('#rc-grade, #rc-room').forEach((el) => ['input', 'change'].forEach((type) => el.addEventListener(type, () => {
    const info = readClassFields(back, 'rc');
    if (followAuto && (info.grade || info.room)) input.value = autoClassTitle(info, programTitle);
  })));
  if (opts.focus === 'class') back.querySelector(before.school ? '#rc-grade' : '#rc-school').focus();
  else { input.focus(); input.select(); }
  back.querySelector('#rc-cancel').onclick = () => back.remove();
  const save = async () => {
    const info = readClassFields(back, 'rc');
    const changed = ['school', 'grade', 'room'].filter((k) => info[k] !== before[k]);
    let title = input.value.trim();
    // 이름을 비웠으면 새 수업과 같은 규칙으로 붙인다
    if (!title && (info.grade || info.room)) title = autoClassTitle(info, programTitle);
    if (!title) { msg.textContent = '수업 이름을 적거나 학년·반을 골라 주세요.'; msg.className = 'msg err'; input.focus(); return; }
    const body = {};
    if (title !== current) body.title = title;
    for (const k of changed) body[k] = info[k];
    if (!Object.keys(body).length) { back.remove(); return; }
    saveBtn.disabled = true;
    try {
      await api('PATCH', `/api/boards/${id}`, body);
      rememberClassSchool(body.school);
      back.remove();
      toast(changed.length ? '수업 정보를 바꿨습니다.' : '수업 이름을 바꿨습니다.');
      navigate();
    } catch (e) {
      saveBtn.disabled = false;
      if (!e.handled) { msg.textContent = e.message; msg.className = 'msg err'; }
    }
  };
  saveBtn.onclick = save;
  back.querySelectorAll('#rc-title, #rc-school, #rc-room').forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); }));
}

// 대시보드에서 바로 새 수업(보드) 열기 — 프로그램·반 선택 포함.
// 같은 반이 다른 프로그램을 할 때도 수업을 하나 더 연다(프로그램마다 참여 코드가 따로). 반을 고르면 반별 보기에서 그 반 아래에 모인다.
async function openNewClassModal(options = {}) {
  let programs = [];
  try { programs = (await api('GET', '/api/programs')).programs; }
  catch (e) { if (!e.handled) toast(e.message, true); return; }
  if (!programs.length) {
    toast('사용할 수 있는 공개 프로그램이 없습니다. 관리자에게 프로그램 공개를 요청하세요.', true);
    return;
  }
  // 비공개 프로그램으로 수업을 열면 참여 코드를 띄워도 학생이 못 들어온다.
  // 고르는 순간 알려 주는 것이 사후에 '프로그램 비공개' 배지를 보는 것보다 낫다.
  const opts = programs.map((p) => `<option value="${p.id}">${esc(p.title)}${p.published === false ? ' — 비공개 · 학생 입장 불가' : ''}</option>`).join('');
  const back = openModal(`
    <h3>새 수업 열기</h3>
    <div class="m-sub">프로그램과 반을 고르면 [내 수업]에서 반별로 모입니다. 같은 반이 다른 프로그램을 할 때도 수업을 하나 더 열면 됩니다.</div>
    <div class="form-grid" style="grid-template-columns:1fr 1fr">
      <div style="grid-column:1/-1"><label>프로그램</label><select id="nc-prog">${opts}</select></div>
      ${classFieldsHtml('nc', options.schools || [])}
      ${classTitleFieldHtml('nc', '수업 이름 (선택)')}
      <div><label>수업 날짜</label><input id="nc-date" type="date"></div>
      <div><label>참여 코드 (영문·숫자 4~10자)</label>
        <input id="nc-code" maxlength="10" placeholder="비워두면 자동" autocomplete="off" style="text-transform:uppercase;letter-spacing:2px;font-weight:700"></div>
      <div style="grid-column:1/-1"><label>학생 명단 (선택 — 한 줄에 한 명)</label>
        <textarea id="nc-roster" rows="3" placeholder="김민준&#10;이서연&#10;박도윤" style="resize:vertical"></textarea>
        <div class="small muted" style="margin-top:5px">명단을 넣으면 누가 냈고 안 냈는지 자동 대조합니다.</div></div>
    </div>
    <div class="m-actions">
      <button class="btn btn-ghost" id="nc-cancel">취소</button>
      <button class="btn btn-primary" id="nc-save">수업 만들기</button>
    </div>
    <div class="msg" id="nc-msg"></div>`);
  const pickedProgram = () => programs.find((p) => String(p.id) === back.querySelector('#nc-prog').value);
  // 학교는 지난번에 고른 학교로 채워 둔다(한 선생님은 대개 한 학교에서 여러 반을 맡는다)
  fillClassFields(back, 'nc', { school: options.school ?? lastClassSchool() });
  const titleInput = back.querySelector('#nc-title');
  const hint = bindAutoTitleHint(back, 'nc', () => (pickedProgram() || {}).title || '', '학년·반을 고르면 이름은 비워 둬도 돼요.');
  const ncWarn = () => {
    const picked = pickedProgram();
    back.querySelector('#nc-msg').textContent = picked && picked.published === false
      ? '이 프로그램은 비공개라 참여 코드를 띄워도 학생이 들어오지 못합니다. 프로그램을 먼저 공개하세요.' : '';
  };
  back.querySelector('#nc-prog').addEventListener('change', ncWarn);
  back.querySelector('#nc-prog').addEventListener('change', hint); // 자동 이름에 프로그램 이름이 들어간다
  ncWarn();
  back.querySelector('#nc-cancel').onclick = () => back.remove();
  back.querySelector('#nc-save').onclick = async () => {
    const programId = back.querySelector('#nc-prog').value;
    const info = readClassFields(back, 'nc');
    const title = titleInput.value.trim();
    const code = back.querySelector('#nc-code').value.trim().toLowerCase();
    const class_date = back.querySelector('#nc-date').value || undefined;
    const roster = back.querySelector('#nc-roster').value;
    const msg = back.querySelector('#nc-msg');
    if (!title && !info.grade && !info.room) { msg.textContent = '수업 이름을 적거나 학년·반을 골라 주세요.'; msg.className = 'msg err'; return; }
    if (code && !/^[a-z0-9]{4,10}$/.test(code)) { msg.textContent = '참여 코드는 영문·숫자 4~10자여야 합니다.'; msg.className = 'msg err'; return; }
    try {
      const r = await api('POST', `/api/programs/${programId}/boards`, { title, ...info, code: code || undefined, class_date, roster });
      rememberClassSchool(info.school);
      back.remove();
      toast(r.classSaved === false
        ? `수업은 열렸지만 반 정보는 저장하지 못했어요. [수업 정보 수정]에서 다시 정해 주세요. 참여 코드: ${r.code.toUpperCase()}`
        : `수업이 열렸습니다. 참여 코드: ${r.code.toUpperCase()}`, r.classSaved === false);
      location.hash = `#/boardview/${r.id}`;
    } catch (err) { if (!err.handled) { msg.textContent = err.message; msg.className = 'msg err'; } }
  };
}

/* ---------------- 보드 관리 (#/boardview/:id — 교사·관리자) ---------------- */
route(/^#\/boardview\/(\d+)$/, async (id) => {
  let data;
  try { data = await api('GET', `/api/boards/${id}/posts`); }
  catch (e) { if (!e.handled && state.me) { toast(e.message, true); location.hash = '#/'; } return; }
  const b = data.board;
  // 반 제출함(반마다 하나, 숨은 시스템 프로그램 아래 보드): 보기·받기·인쇄·제출 설정·명단은 그대로 쓰고,
  // 프로그램 자료 고르기·프로그램 링크·수업 삭제처럼 과정에만 맞는 것은 뺀다.
  const inbox = isInboxBoard(b);
  // 제출물이 있으면 아이들 것을 먼저 보여 준다. 예전에는 참여 코드·제출 설정·수업자료 카드
  // 아래(한 화면 넘게 내려가야) 있어서, 수업 뒤 결과를 보러 온 선생님이 매번 한참 내려야 했다.
  // 함께 보는 선생님(담임 등)은 보기·받기·인쇄만 한다
  const canSee = data.manageable || data.viewOnly;
  const manageBlock = data.manageable ? `
    <div class="card" id="viewer-card"><div class="small muted">함께 보는 선생님 불러오는 중…</div></div>
    <div class="card" id="submission-settings-card">차시별 제출 설정을 불러오는 중…</div>
    ${inbox ? '' : '<div class="card" id="share-card"><div class="small muted">수업자료 불러오는 중…</div></div>'}` : '';
  const postsBlock = `
    <section class="sb-posts-section" aria-label="학생 제출물">
      <div class="sb-viewbar">
        <div class="sb-tabs" role="group" aria-label="제출물 보기 방식">
          <button data-postview="student" aria-pressed="false">이름별</button>
          <button data-postview="photo" aria-pressed="false">사진 크게</button>
          <button data-postview="time" aria-pressed="false">올린 순서</button>
        </div>
        ${canSee && data.hasFiles ? `<button class="btn btn-soft btn-sm" id="board-zip" hidden>${icon('download')} 이 차시만 받기(ZIP)</button>` : ''}
        <span class="small muted" id="sb-viewnote"></span>
      </div>
      <div class="sb-lessons" id="sb-lessons" role="group" aria-label="차시 고르기"></div>
      <div id="sb-posts"></div>
    </section>`;
  shell(b.title, `
    <div class="page-head">
      <div>
        ${hasClassInfo(b.classInfo) ? `<div class="mcg-where small">${icon('users')} ${esc(classLabel(b.classInfo))}</div>` : ''}
        <div class="ph-t">${inbox ? '<span aria-hidden="true">📷</span> ' : ''}${esc(b.title)} ${b.isOpen ? '<span class="badge green">진행 중</span>' : '<span class="badge gray">마감됨</span>'}</div>
        <div class="desc">${inbox ? '반 제출함 — 아이들이 반 코드로 들어와 올린 활동지·사진이에요. 과정을 열지 않아도 돼요.' : esc(data.program.title)} · 게시물 ${data.posts.length}개 ${b.isOpen ? '· 마감하면 학생 제출·열람이 즉시 중단됩니다' : '· 결과물은 계속 보관됩니다'}</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${data.manageable && !inbox ? `<a class="btn btn-primary" href="#/teach/${id}">수업 진행</a>` : ''}
        ${boardClassActionHtml(b, data.manageable)}
        ${canSee && data.hasFiles ? `<button class="btn btn-soft btn-sm" id="board-print">${icon('fileText')} 사진 모아 인쇄</button>` : ''}
        ${canSee && data.hasFiles ? `<button class="btn btn-soft btn-sm" id="board-dlall">${icon('download')} 전체 다운로드</button>` : ''}
        ${data.manageable ? `<button class="btn ${b.isOpen ? 'btn-danger' : 'btn-primary'} btn-sm" id="board-toggle">${b.isOpen ? '마감하기' : '다시 열기'}</button>` : ''}
        ${data.manageable && !inbox ? `<button class="btn btn-primary btn-sm" id="jump-share">학생에게 도구 보이기</button><button class="btn btn-danger btn-sm" id="board-del">${icon('trash')} 수업 삭제</button>` : ''}
        ${inbox ? '' : `<a class="btn btn-ghost btn-sm" href="#/program/${data.program.id}">← 프로그램</a>`}
      </div>
    </div>
    ${data.program.published === false && !inbox ? `
    <div class="card bv-blocked">
      <div>
        <strong>학생이 이 수업에 들어올 수 없습니다</strong>
        <p class="small">프로그램 <b>${esc(data.program.title)}</b> 이 비공개라, 참여 코드를 칠판에 띄워도 학생 화면에는 “마감되었거나 없는 보드입니다”만 나옵니다.</p>
      </div>
      ${isAdmin() ? '<button class="btn btn-primary btn-sm" id="bv-publish">프로그램 공개하기</button>' : '<span class="small muted">관리자에게 프로그램 공개를 요청하세요.</span>'}
    </div>` : ''}
    ${b.classDate ? `<div class="small muted" style="margin:-6px 0 12px">${icon('clock')} 수업 날짜 ${esc(dateLabel(b.classDate))}</div>` : ''}
    ${b.isOpen ? `
    <div class="card sb-code-card">
      <div>
        <div class="small muted" style="font-weight:700">${inbox ? '반 제출함 코드' : '학생 참여 코드 — 칠판에 띄워 주세요'}</div>
        <div class="sb-code">${esc(String(b.code).toUpperCase())}</div>
      </div>
      <div class="small muted" style="line-height:1.8">${inbox
        ? '아이들은 <b>반 코드</b>로 들어와 [활동지·사진 올리기]를 누르면 돼요.<br>이 코드를 넣으면 제출함으로 바로 들어와요.'
        : '학생은 사이트 첫 화면의 <b>[학생 참여]</b> 탭에서<br>이 코드를 입력하면 됩니다. 학교 연결 수업은 학생 로그인이 필요합니다.'}</div>
    </div>` : ''}
    ${data.viewOnly ? '<div class="card bv-viewonly small">함께 보기로 받은 수업이에요. 아이들이 낸 것을 보고, 받고, 인쇄할 수 있어요. 공개·삭제·설정은 수업을 연 선생님이 해요.</div>' : ''}
    ${data.manageable ? rosterCardHtml(data.roster) : ''}
    ${data.posts.length ? postsBlock + manageBlock : manageBlock + postsBlock}`);

  // 수업 중에는 시간순, 수업이 끝난 뒤 한 학생 것을 모아 볼 때는 학생별, 그림만 훑어볼 때는 사진 크게.
  // 고른 방식은 이 브라우저에 남겨 다음에 열 때도 같은 화면으로 연다. 고른 차시는 이 화면에서만.
  // 처음에는 이름별(가나다순으로 한 아이 것을 모아)로 연다. 고른 적이 있으면 그 보기로.
  let postView = 'student';
  try { const saved = localStorage.getItem('moakit:boardview'); if (saved === 'time' || saved === 'photo' || saved === 'student') postView = saved; } catch {}
  const lessons = postLessons(data.posts);
  let lesson = null;
  const shown = () => ({ ...data, posts: postsOfLesson(data.posts, lesson) });
  function drawLessons() {
    const box = document.getElementById('sb-lessons');
    if (lessons.length < 2) { box.hidden = true; return; }
    box.innerHTML = [['', '전체'], ...lessons.map((t, i) => [String(i + 1), t || '차시 없음'])]
      .map(([v, t]) => `<button data-lesson="${v}" aria-pressed="${(v ? lessons[Number(v) - 1] : null) === lesson}">${esc(t)}</button>`).join('');
    box.querySelectorAll('[data-lesson]').forEach((btn) => {
      btn.onclick = () => {
        lesson = btn.dataset.lesson ? lessons[Number(btn.dataset.lesson) - 1] : null;
        const zip = document.getElementById('board-zip');
        if (zip) zip.hidden = lesson === null; // 전체는 위쪽 '전체 다운로드'가 맡는다
        drawLessons(); drawPosts(); bindPostActions();
      };
    });
  }
  function drawPosts() {
    const view = shown();
    document.getElementById('sb-posts').innerHTML = boardPostsHtml(view, postView);
    document.getElementById('sb-viewnote').textContent = postView === 'student'
      ? '가나다순으로, 한 아이가 낸 것을 모아서 봐요.'
      : postView === 'photo'
        ? '가나다순이에요. 사진을 누르면 크게 보고, 화살표로 다음 아이 것을 봐요.'
        : '가장 최근에 낸 것이 먼저 나와요.';
    if (postView === 'photo') {
      const items = galleryItems(view.posts);
      document.querySelectorAll('[data-gallery]').forEach((btn) => {
        btn.onclick = () => openGalleryLightbox(items, Number(btn.dataset.gallery));
      });
    }
    document.querySelectorAll('[data-postview]').forEach((b) => {
      b.classList.toggle('active', b.dataset.postview === postView);
      b.setAttribute('aria-pressed', String(b.dataset.postview === postView));
      b.onclick = () => {
        postView = b.dataset.postview;
        try { localStorage.setItem('moakit:boardview', postView); } catch {}
        drawPosts();
        bindPostActions();
      };
    });
  }

  const publishBtn = document.getElementById('bv-publish');
  if (publishBtn) publishBtn.onclick = async () => {
    publishBtn.disabled = true;
    // 관리자 전용 경로다 (PATCH /api/programs/:id 는 라우트 자체가 admin).
    try { await api('PATCH', `/api/programs/${data.program.id}`, { published: true }); toast('프로그램을 공개했습니다. 이제 학생이 참여 코드로 들어올 수 있습니다.'); navigate(); }
    catch (e) { publishBtn.disabled = false; if (!e.handled) toast(e.message, true); }
  };
  const toggleBtn = document.getElementById('board-toggle');
  if (toggleBtn) toggleBtn.onclick = async () => {
    if (b.isOpen && !confirm('보드를 마감할까요? 학생 제출과 열람이 즉시 중단됩니다. (결과물은 보관됩니다)')) return;
    await api('PATCH', `/api/boards/${id}`, { is_open: !b.isOpen });
    toast(b.isOpen ? '마감되었습니다. 결과물은 이 화면에서 계속 볼 수 있습니다.' : '보드를 다시 열었습니다.');
    navigate();
  };
  const delBtn = document.getElementById('board-del');
  if (delBtn) delBtn.onclick = async () => {
    if (!confirm(`'${b.title}' 수업을 삭제할까요?\n제출된 결과물과 첨부 원본, 아직 저장되지 않은 진로기록까지 모두 삭제되며 되돌릴 수 없습니다.`)) return;
    try {
      await api('DELETE', `/api/boards/${id}`);
      toast('수업이 삭제되었습니다.');
      location.hash = '#/myclass';
    } catch (e) { if (!e.handled) toast(e.message, true); }
  };
  // 반에 붙지 않은 수업: 내 수업의 [반에 넣기]와 같은 창으로 반을 고른다. 넣고 나면 [반 화면 · 도구 추가]가 나온다.
  const attachBtn = document.getElementById('board-attach');
  if (attachBtn) attachBtn.onclick = async () => {
    let classes;
    try { classes = (await api('GET', '/api/classes')).classes || []; }
    catch (e) { if (!e.handled) toast(e.message, true); return; }
    openPickClassModal({ title: b.title, programTitle: data.program.title, classInfo: b.classInfo },
      classes.filter((c) => c.mine || isAdmin()), async (classId) => {
        await api('PATCH', `/api/boards/${id}`, { classId });
        toast('반에 넣었습니다. [반 화면 · 도구 추가]에서 그 반의 도구를 넣을 수 있어요.');
        navigate();
      });
  };
  const dlAllBtn = document.getElementById('board-dlall');
  if (dlAllBtn) dlAllBtn.onclick = () => downloadZip(id, dlAllBtn, data.posts, b.title);
  const printBtn = document.getElementById('board-print');
  if (printBtn) printBtn.onclick = () => printBoardPhotos(id, printBtn);
  const rosterEditBtn = document.getElementById('roster-edit');
  if (rosterEditBtn) rosterEditBtn.onclick = () => openRosterModal(id, b.roster || '');
  function bindPostActions() {
    document.querySelectorAll('[data-phide]').forEach((btn) => {
      btn.onclick = async () => {
        try { await api('PATCH', `/api/posts/${btn.dataset.phide}`, { hidden: btn.dataset.val === '1' }); navigate(); } catch(e) { toast(e.message,true); }
      };
    });
    document.querySelectorAll('[data-pdel]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm('이 게시물을 삭제할까요? 첨부 사진·파일 원본도 함께 삭제됩니다.')) return;
        await api('DELETE', `/api/posts/${btn.dataset.pdel}`);
        toast('삭제되었습니다.');
        navigate();
      };
    });
  }
  drawLessons();
  drawPosts();
  bindPostActions();
  const zipBtn = document.getElementById('board-zip');
  if (zipBtn) zipBtn.onclick = () => downloadZip(id, zipBtn, shown().posts, [b.title, lesson].filter(Boolean).join('_'));

  // 학생에게 보여줄 수업자료 고르기 (보드 관리자만)
  const viewerCard = document.getElementById('viewer-card');
  if (viewerCard) loadViewerCard(viewerCard, id);
  const shareCard = document.getElementById('share-card');
  if (shareCard) { loadShareCard(shareCard, id); document.getElementById('jump-share')?.addEventListener('click',()=>shareCard.scrollIntoView({block:'start'})); }
  const submissionSettings = document.getElementById('submission-settings-card');
  if (submissionSettings) loadSubmissionSettings(submissionSettings, id);
});

// 함께 보는 선생님 — 담임선생님처럼 다른 선생님 계정이 이 수업 제출물을 보고·받고·인쇄하게 한다.
function viewerCardHtml(viewers) {
  const list = viewers.length
    ? `<div class="vc-list">${viewers.map((v) => `<span class="name-chip done">${esc(v.name)} <small class="muted">${esc(v.username)}</small> <button class="vc-remove" data-viewer-remove="${v.id}" aria-label="${esc(v.name)} 빼기">✕</button></span>`).join('')}</div>`
    : '<div class="small muted">아직 없어요.</div>';
  return `<h2 style="margin:0 0 4px">함께 보는 선생님</h2>
    <div class="small muted" style="margin-bottom:10px">담임선생님 같은 다른 선생님이 자기 모아허브 계정으로 이 수업의 아이들 제출물을 보고, 받고, 인쇄할 수 있어요. 공개·삭제·설정은 못 해요.</div>
    ${list}
    <form class="vc-add" id="viewer-add">
      <input class="input" id="viewer-username" placeholder="선생님 모아허브 아이디" autocomplete="off" maxlength="60">
      <button class="btn btn-primary btn-sm" type="submit">더하기</button>
    </form>
    <div class="msg" id="viewer-msg"></div>`;
}
async function loadViewerCard(el, boardId) {
  const draw = (viewers) => {
    el.innerHTML = viewerCardHtml(viewers);
    const msg = el.querySelector('#viewer-msg');
    const fail = (e) => { if (!e.handled) { msg.textContent = e.message; msg.className = 'msg err'; } };
    el.querySelector('#viewer-add').onsubmit = async (e) => {
      e.preventDefault();
      const username = el.querySelector('#viewer-username').value.trim();
      if (!username) return;
      try { draw((await api('POST', `/api/boards/${boardId}/viewers`, { username })).viewers); toast('함께 보는 선생님을 더했어요. 그 선생님의 [내 수업]에 이 수업이 보여요.'); }
      catch (err) { fail(err); }
    };
    el.querySelectorAll('[data-viewer-remove]').forEach((b) => {
      b.onclick = async () => {
        try { draw((await api('DELETE', `/api/boards/${boardId}/viewers/${b.dataset.viewerRemove}`)).viewers); }
        catch (err) { fail(err); }
      };
    });
  };
  try { draw((await api('GET', `/api/boards/${boardId}/viewers`)).viewers); }
  catch (e) { el.innerHTML = `<div class="small muted">${esc(e.message)}</div>`; }
}

const KIND_TAG = { link: '🔗 링크', aiapp: '🖥 웹앱', video: '▶ 영상' };
async function loadShareCard(el, boardId) {
  let d;
  try { d = await api('GET', `/api/boards/${boardId}/items`); }
  catch (e) { el.innerHTML = `<div class="small muted">${esc(e.message)}</div>`; return; }
  const sharedL = new Set(d.sharedLinkIds.map(String));
  const sharedF = new Set(d.sharedFileIds.map(String));
  const total = d.links.length + d.files.length;
  if (!total) {
    el.innerHTML = `<h2 style="margin:0 0 6px">학생에게 보여줄 수업자료</h2>
      <div class="small muted">이 프로그램에 등록된 링크·자료가 없습니다. 관리자가 <a href="#/program/${d.program.id}">프로그램</a>에 자료를 먼저 올려야 합니다.</div>`;
    return;
  }
  const row = (checked, type, id, tag, label, sub) => `
    <label class="share-row">
      <input type="checkbox" data-share="${type}:${id}" ${checked ? 'checked' : ''}>
      <span class="sr-tag">${tag}</span>
      <span class="sr-label">${esc(label)}${sub ? ` <span class="small muted">${esc(sub)}</span>` : ''}</span>
    </label>`;
  const groups = [{ id:'common', title:'공통 자료' }, ...(d.lessons || []).map(l => ({id:String(l.id), title:l.title}))];
  const known = new Set(groups.map(g => g.id));
  const groupFor = item => known.has(String(item.lesson_id)) ? String(item.lesson_id) : 'common';
  for (const g of groups) {
    g.links = d.links.filter(l => groupFor(l) === g.id);
    g.files = d.files.filter(f => groupFor(f) === g.id);
  }
  const available = groups.filter(g => g.links.length + g.files.length);
  el.innerHTML = `
    <h2>학생에게 보여줄 수업자료</h2>
    <p class="small muted">자료를 체크하고 저장하면 학생 화면에 적용됩니다.</p>
    <label class="share-filter">자료를 볼 차시<select id="share-lesson"><option value="all">전체 차시</option>${available.map(g=>`<option value="${esc(g.id)}">${esc(g.title)}</option>`).join('')}</select></label>
    <div class="share-groups">
      ${available.map((g,i)=>`<details class="share-group" data-share-group="${esc(g.id)}" ${i===0?'open':''}><summary><span>${esc(g.title)}</span><small data-share-count></small></summary><div class="share-list">
        ${g.links.map(l=>row(sharedL.has(String(l.id)), 'link', l.id, KIND_TAG[l.kind] || '🔗 링크', l.label || l.url, '')).join('')}
        ${g.files.map(f=>row(sharedF.has(String(f.id)), 'file', f.id, '📎 자료', f.name, (f.size / 1024 / 1024).toFixed(1) + 'MB')).join('')}
      </div></details>`).join('')}
    </div>
    <div class="share-actions"><button class="btn btn-primary" id="share-save">공유 자료 저장</button><p class="small muted" id="share-total"></p></div>
    <div class="msg" id="share-msg" role="status" aria-live="polite"></div>`;
  const updateCounts = (changed=false) => {
    el.querySelectorAll('[data-share-group]').forEach(group=>{
      group.querySelector('[data-share-count]').textContent=`${group.querySelectorAll('[data-share]:checked').length} / ${group.querySelectorAll('[data-share]').length}개 선택`;
    });
    const count=el.querySelectorAll('[data-share]:checked').length;
    el.querySelector('#share-total').textContent=changed?`${count}개 선택 · 저장하면 적용됩니다`:`학생에게 ${count}개 자료 공유 중`;
  };
  el.querySelector('#share-lesson').onchange=e=>{
    el.querySelectorAll('[data-share-group]').forEach(group=>{
      group.hidden=e.target.value!=='all'&&group.dataset.shareGroup!==e.target.value;
      if(e.target.value!=='all'&&!group.hidden)group.open=true;
    });
  };
  el.querySelectorAll('[data-share]').forEach(input=>input.onchange=()=>{updateCounts(true);el.querySelector('#share-msg').textContent='저장 전 변경사항이 있습니다.';});
  updateCounts();
  let saving=false;
  el.querySelector('#share-save').onclick = async () => {
    if(saving)return;
    const link_ids = []; const file_ids = [];
    el.querySelectorAll('[data-share]:checked').forEach((c) => {
      const [t, i] = c.dataset.share.split(':');
      (t === 'link' ? link_ids : file_ids).push(i);
    });
    const msg = el.querySelector('#share-msg');
    saving=true;
    el.querySelectorAll('button,input,select').forEach(control=>control.disabled=true);
    msg.textContent = '저장 중…'; msg.className = 'msg';
    try {
      const saved = await api('PUT', `/api/boards/${boardId}/items`, { link_ids, file_ids, link_urls: Object.fromEntries(d.links.map(l=>[String(l.id),l.url])) });
      const expected = new Set(link_ids).size + new Set(file_ids).size;
      if (saved.count !== expected) {
        msg.textContent = `선택한 ${expected}개 중 ${saved.count}개가 저장됐어요. 자료 목록을 새로고침하고 다시 확인해 주세요.`;
        msg.className = 'msg err';
      } else {
        msg.textContent = `저장됐어요 — 학생에게 ${saved.count}개 자료가 보입니다.`;
        msg.className = 'msg ok';
        updateCounts();
      }
    } catch (e) { if (!e.handled) { msg.textContent = e.message; msg.className = 'msg err'; } }
    finally { saving=false;el.querySelectorAll('button,input,select').forEach(control=>control.disabled=false); }
  };
}

/* ---- 제출 현황(명단 대조) 카드 ---- */
function rosterCardHtml(r) {
  const editBtn = '<button class="btn btn-ghost btn-sm" id="roster-edit">명단 편집</button>';
  if (!r || !r.hasRoster) {
    return `<div class="card roster-card">
      <div class="rc-head">
        <div><h2 style="margin:0 0 2px">제출 현황</h2>
          <div class="small muted">학생 명단을 넣으면 누가 냈고 안 냈는지 자동으로 대조해 줍니다.</div></div>
        ${editBtn}
      </div></div>`;
  }
  const chip = (name, done) => `<span class="name-chip ${done ? 'done' : 'miss'}">${done ? '✓' : '·'} ${esc(name)}</span>`;
  const extras = (r.extras || []).length
    ? `<div class="rc-extra small muted" style="margin-top:10px">명단 밖 제출: ${r.extras.map((n) => esc(n)).join(', ')}</div>` : '';
  return `<div class="card roster-card">
    <div class="rc-head">
      <div><h2 style="margin:0 0 2px">제출 현황
        <span class="badge ${r.missingCount === 0 ? 'green' : 'amber'}">${r.submittedCount}/${r.total} 제출</span></h2>
        <div class="small muted">명단 ${r.total}명 · 제출 ${r.submittedCount}명 · 미제출 ${r.missingCount}명</div></div>
      ${editBtn}
    </div>
    ${r.missing.length ? `<div class="rc-block"><div class="rc-label miss">아직 안 낸 학생 (${r.missingCount})</div>
      <div class="name-wrap">${r.missing.map((n) => chip(n, false)).join('')}</div></div>` : '<div class="rc-block ok small">모두 제출했어요 🎉</div>'}
    ${r.submitted.length ? `<div class="rc-block"><div class="rc-label done">제출한 학생 (${r.submittedCount})</div>
      <div class="name-wrap">${r.submitted.map((n) => chip(n, true)).join('')}</div></div>` : ''}
    ${extras}
  </div>`;
}

// 명단 편집 모달 (날짜도 함께 수정)
function openRosterModal(boardId, current) {
  const back = openModal(`
    <h3>학생 명단 편집</h3>
    <div class="m-sub">한 줄에 한 명씩 이름을 적으세요. 제출자 이름과 자동으로 대조합니다.</div>
    <div class="form-grid" style="grid-template-columns:1fr">
      <div><label>학생 명단</label>
        <textarea id="rm-roster" rows="8" style="resize:vertical" placeholder="김민준&#10;이서연&#10;박도윤">${esc(current)}</textarea></div>
    </div>
    <div class="m-actions">
      <button class="btn btn-ghost" id="rm-cancel">취소</button>
      <button class="btn btn-primary" id="rm-save">저장</button>
    </div>
    <div class="msg" id="rm-msg"></div>`);
  back.querySelector('#rm-cancel').onclick = () => back.remove();
  back.querySelector('#rm-save').onclick = async () => {
    const roster = back.querySelector('#rm-roster').value;
    try {
      await api('PATCH', `/api/boards/${boardId}`, { roster });
      back.remove();
      toast('명단을 저장했어요.');
      navigate();
    } catch (e) { if (!e.handled) { const m = back.querySelector('#rm-msg'); m.textContent = e.message; m.className = 'msg err'; } }
  };
}

// 사진 모아 인쇄. 화면 인쇄는 기본으로 막혀 있으므로(#print-guard), 인쇄할 사진만 담은
// #photo-print 를 body 에 붙이고 body.photo-print 일 때만 그것을 찍는다. 미리보기 주소는
// 시간이 지나면 만료되므로 누를 때마다 목록을 새로 받는다.
async function printBoardPhotos(boardId, btn) {
  const label = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '준비 중…';
  const done = () => { btn.disabled = false; btn.innerHTML = label; };
  let data;
  try { data = await api('GET', `/api/boards/${boardId}/posts`); }
  catch (e) { if (!e.handled) toast(e.message, true); done(); return; }
  const lessons = photoLessons(data.posts);
  if (!lessons.length) { toast('인쇄할 사진이 없습니다.', true); done(); return; }
  const go = (lesson) => runPhotoPrint(data.posts, lesson).finally(done);
  if (lessons.length === 1) { go(null); return; }
  const back = openModal(`
    <h3>어느 차시 사진을 인쇄할까요?</h3>
    <div class="m-sub">학생 이름순으로, 한 쪽에 두 장씩 인쇄합니다.</div>
    <div class="pick-grid">
      <button class="btn btn-soft" data-pp-lesson="">전체</button>
      ${lessons.map((t, i) => `<button class="btn btn-soft" data-pp-lesson="${i + 1}">${esc(t || '차시 없음')}</button>`).join('')}
    </div>
    <div class="m-actions"><button class="btn btn-ghost" id="pp-cancel">취소</button></div>`);
  back.querySelector('#pp-cancel').onclick = () => { back.remove(); done(); };
  back.querySelectorAll('[data-pp-lesson]').forEach((b) => {
    b.onclick = () => { back.remove(); go(b.dataset.ppLesson ? lessons[Number(b.dataset.ppLesson) - 1] : null); };
  });
}
async function runPhotoPrint(posts, lesson) {
  const { count, html } = photoPrintHtml(posts, lesson);
  if (!count) { toast('인쇄할 사진이 없습니다.', true); return; }
  document.getElementById('photo-print')?.remove();
  const box = document.createElement('div');
  box.id = 'photo-print';
  box.innerHTML = html;
  document.body.appendChild(box);
  toast(`사진 ${count}장을 불러오는 중이에요.`);
  const imgs = [...box.querySelectorAll('img')];
  await Promise.race([
    Promise.all(imgs.map((img) => (img.complete ? null : new Promise((r) => { img.onload = r; img.onerror = r; })))),
    new Promise((r) => setTimeout(r, 15000)),
  ]);
  const cleanup = () => { document.body.classList.remove('photo-print'); box.remove(); };
  document.body.classList.add('photo-print');
  window.addEventListener('afterprint', cleanup, { once: true });
  window.print();
}

// 사진 크게 보기 — 화살표(←/→)와 단추로 다음 아이 그림으로 넘긴다. Esc 나 바깥을 누르면 닫는다.
function openGalleryLightbox(items, start) {
  if (!items.length) return;
  let at = Math.max(0, Math.min(items.length - 1, start));
  const box = document.createElement('div');
  box.className = 'img-lightbox gallery-lightbox';
  box.innerHTML = `<button class="il-close" aria-label="닫기">✕</button>
    <button class="gl-nav gl-prev" aria-label="이전 사진">‹</button>
    <figure class="gl-figure"><img alt=""><figcaption><span class="gl-label"></span> <span class="gl-count small"></span> <a class="btn btn-soft btn-sm gl-down" target="_blank" rel="noopener">받기</a></figcaption></figure>
    <button class="gl-nav gl-next" aria-label="다음 사진">›</button>`;
  const show = () => {
    const it = items[at];
    box.querySelector('img').src = it.src;
    box.querySelector('.gl-label').textContent = it.label;
    box.querySelector('.gl-count').textContent = `${at + 1} / ${items.length}`;
    box.querySelector('.gl-down').href = it.href;
    box.querySelector('.gl-prev').disabled = at === 0;
    box.querySelector('.gl-next').disabled = at === items.length - 1;
  };
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
  const step = (d) => { const n = at + d; if (n >= 0 && n < items.length) { at = n; show(); } };
  const onKey = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); };
  box.addEventListener('click', (e) => {
    if (e.target.closest('.gl-prev')) step(-1);
    else if (e.target.closest('.gl-next')) step(1);
    else if (e.target.closest('.gl-down') || e.target.closest('.gl-figure img')) return;
    else close();
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(box);
  show();
}

// ZIP 만들기(압축 없이 담기만). 수십 장을 한 장씩 받으면 브라우저가 매번 묻고 파일이 흩어진다.
// 이름은 UTF-8 표시(비트 11)를 켜서 한글 학생 이름이 그대로 보이게 한다.
const ZIP_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function zipCrc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = ZIP_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function zipStore(files) {
  const enc = new TextEncoder();
  const head = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = f.data, crc = zipCrc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint16(12, 0x21, true); // 1980-01-01
    local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    head.push(new Uint8Array(local.buffer), name, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint16(14, 0x21, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...head, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}
// 지금 보고 있는 목록(차시를 골랐으면 그 차시)의 파일을 ZIP 하나로. 저장소에서 바로 못 받으면
// (네트워크·브라우저 제한) 예전처럼 한 장씩 내려받기로 물러난다.
async function downloadZip(boardId, btn, posts, title) {
  const label = btn.innerHTML;
  const done = () => { btn.disabled = false; btn.innerHTML = label; };
  btn.disabled = true;
  btn.innerHTML = '준비 중…';
  let files;
  try { ({ files } = await api('GET', `/api/boards/${boardId}/download-all`)); }
  catch (e) { if (!e.handled) toast(e.message, true); done(); return; }
  const ids = new Set(posts.map((p) => Number(p.id)));
  files = files.filter((f) => ids.has(Number(f.id)));
  if (!files.length) { toast('내려받을 파일이 없습니다.', true); done(); return; }
  const entries = [];
  const used = new Set();
  try {
    for (let i = 0; i < files.length; i++) {
      btn.innerHTML = `${i + 1}/${files.length}`;
      const r = await fetch(files[i].url);
      if (!r.ok) throw new Error(String(r.status));
      let name = files[i].name || `file-${i + 1}`;
      while (used.has(name)) name = `_${name}`;
      used.add(name);
      entries.push({ name, data: new Uint8Array(await r.arrayBuffer()) });
    }
  } catch {
    toast('ZIP 으로 묶지 못해 한 장씩 내려받습니다. 브라우저가 물어보면 허용해 주세요.');
    await saveOneByOne(files, btn);
    done();
    return;
  }
  const a = document.createElement('a');
  const url = URL.createObjectURL(zipStore(entries));
  a.href = url;
  a.download = `${String(title || '학생 제출물').replace(/[\\/:*?"<>|]/g, '_')}.zip`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast(`파일 ${entries.length}개를 ZIP 하나로 내려받았어요.`);
  done();
}
async function saveOneByOne(files, btn) {
  for (let i = 0; i < files.length; i++) {
    const a = document.createElement('a');
    a.href = files[i].url; a.download = files[i].name || '';
    document.body.appendChild(a); a.click(); a.remove();
    btn.innerHTML = `${i + 1}/${files.length}`;
    await new Promise((r) => setTimeout(r, 700)); // 브라우저 다중 다운로드 차단 완화
  }
}

/* ---------------- 프로그램 관리 (#/manage, admin) ---------------- */
const programManagerView = { search: '', status: 'all', curriculum: {} };
function programMatchesView(p, view = programManagerView) {
  const query = view.search.trim().normalize('NFKC').toLocaleLowerCase();
  const content = Curriculum.searchText(p).normalize('NFKC').toLocaleLowerCase();
  return (!query || content.includes(query)) && (view.status === 'all' || (view.status === 'published' ? p.published : !p.published)) && Curriculum.matches(p, view.curriculum || {});
}
function programLessonLabel(p) {
  const summary = p.courseSummary;
  if (summary?.status === 'invalid') return '수업 구성 확인 필요';
  if (summary?.variants?.length) {
    const counts = [...new Set(summary.variants.map(v => v.lessonCount))];
    return counts.map(n => `${n}차시`).join(' / ') + (summary.status === 'draft' ? ' · 구성 임시저장' : '');
  }
  return p.lessonCount > 0 ? `원본 ${p.lessonCount}차시 · 구성 미설정` : '차시 구성 미설정';
}
function programManagerRow(p) {
  return `<article class="pm-item" data-program="${esc(p.id)}">
    <div class="pm-info">
      <div class="pm-heading"><h2><a href="#/manage/${esc(p.id)}">${esc(p.title)}</a></h2><span class="pm-status ${p.published ? 'is-published' : ''}">${p.published ? '공개' : '비공개'}</span></div>
      <p class="pm-meta">${[...curriculumProgramMeta(p), programLessonLabel(p)].map(v => `<span>${esc(v)}</span>`).join('')}</p>${Curriculum.forProgram(p).purpose === 'test' ? '<span class="ct-test">테스트·검증용</span>' : ''}
    </div>
    <div class="pm-actions">
      <a class="btn btn-soft pm-configure" href="#/manage/${esc(p.id)}">${icon('layers')} 수업 구성</a>
      <details class="pm-more">
        <summary aria-label="${esc(p.title)} 더보기"><span aria-hidden="true">⋯</span></summary>
        <div class="pm-more-panel">
          <a href="#/resources/${esc(p.id)}">${icon('edit')} 기본정보 편집</a>
          <a href="#/course/${esc(p.id)}">${icon('eye')} 자료 미리보기</a>
          <button type="button" data-pub="${esc(p.id)}" data-val="${p.published ? 0 : 1}">${icon(p.published ? 'eyeOff' : 'eye')} ${p.published ? '비공개로 전환' : '공개하기'}</button>
          <button class="pm-delete" type="button" data-del="${esc(p.id)}">${icon('trash')} 수업 삭제</button>
        </div>
      </details>
    </div>
  </article>`;
}
route(/^#\/manage$/, async () => {
  if (!isAdmin()) { location.hash = '#/'; return; }
  const data = await api('GET', '/api/programs');
  shell('프로그램 관리', `
    <section class="program-manager" id="program-manager" aria-label="수업 목록 관리">
    <div class="page-head">
      <div><div class="ph-t">수업 목록</div><div class="desc">학년·교과별로 정리하고, 수업을 선택해 차시와 자료를 구성하세요.</div></div>
      <button class="btn btn-primary" id="btn-new">${icon('plus')} 수업 등록</button>
    </div>
    <div class="pm-toolbar">
      <label class="pm-search">${icon('search')}<input type="search" id="pm-search" aria-label="수업 이름, 학년, 교과, 주제 검색" placeholder="수업 이름 · 학년 · 교과 · 주제 검색" value="${esc(programManagerView.search)}" autocomplete="off"></label>
      <div class="pm-filters" role="group" aria-label="공개 상태 필터">
        ${[['all', '전체'], ['published', '공개'], ['private', '비공개']].map(([value, label]) => `<button type="button" data-pm-status="${value}" aria-pressed="${programManagerView.status === value}">${label} <span data-pm-count="${value}"></span></button>`).join('')}
      </div>
    </div>
    <div class="ct-layout"><div id="pm-tree-host">${curriculumTree(data.programs, programManagerView.curriculum, 'manager-tree')}</div><div class="ct-results">
      <p class="pm-result-count" id="pm-result-count" role="status" aria-live="polite"></p>
      <div class="pm-list" id="pm-list"></div>
    </div></div>
    </section>`, { showSearch: false });

  const manager = document.getElementById('program-manager');
  const list = document.getElementById('pm-list');
  const search = document.getElementById('pm-search');
  const closeMenus = (except) => manager.querySelectorAll('.pm-more[open]').forEach(menu => { if (menu !== except) menu.open = false; });
  const outsideClick = e => { if (!e.target.closest?.('.pm-more')) closeMenus(); };
  document.addEventListener('click', outsideClick);
  manager.onkeydown = e => {
    if (e.key !== 'Escape') return;
    const open = manager.querySelector('.pm-more[open]');
    if (open) { e.preventDefault(); open.open = false; open.querySelector('summary').focus(); }
  };
  const disposePreviousShell = disposeShell;
  disposeShell = () => { document.removeEventListener('click', outsideClick); disposePreviousShell(); };

  const drawRows = () => {
    const filtered = data.programs.filter(p => programMatchesView(p));
    document.getElementById('pm-result-count').textContent = `${curriculumFilterLabel(programManagerView.curriculum)} · ${filtered.length}개 수업 · 전체 ${data.programs.length}개`;
    const counts = { all: data.programs.length, published: data.programs.filter(p => p.published).length, private: data.programs.filter(p => !p.published).length };
    manager.querySelectorAll('[data-pm-count]').forEach(el => { el.textContent = counts[el.dataset.pmCount]; });
    manager.querySelectorAll('[data-pm-status]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.pmStatus === programManagerView.status)));
    list.innerHTML = filtered.map(programManagerRow).join('') || `<div class="pm-empty"><p>${data.programs.length ? '조건에 맞는 수업이 없습니다.' : '아직 등록한 수업이 없습니다.'}</p>${data.programs.length ? '<button class="btn btn-ghost" type="button" id="pm-reset">검색·필터 초기화</button>' : '<p class="small muted">수업 등록을 눌러 첫 수업을 만들어 보세요.</p>'}</div>`;
    const reset = document.getElementById('pm-reset');
    if (reset) reset.onclick = () => { programManagerView.search = ''; programManagerView.status = 'all'; programManagerView.curriculum = {}; search.value = ''; drawTree(); drawRows(); search.focus(); };
    list.querySelectorAll('.pm-more').forEach(menu => { menu.ontoggle = () => { if (menu.open) closeMenus(menu); }; });
    list.querySelectorAll('[data-pub]').forEach(button => {
      button.onclick = async () => {
        if (button.disabled) return;
        const program = data.programs.find(p => String(p.id) === button.dataset.pub);
        if (!program) return;
        const published = button.dataset.val === '1';
        button.disabled = true;
        try {
          await api('PATCH', `/api/programs/${program.id}`, { published });
          program.published = published;
          toast(published ? '공개되었습니다.' : '비공개로 전환되었습니다.');
          if (manager.isConnected) { drawRows(); search.focus(); }
        } catch (err) { if (!err.handled) toast(err.message, true); button.disabled = false; }
      };
    });
    list.querySelectorAll('[data-del]').forEach(button => {
      button.onclick = async () => {
        if (button.disabled) return;
        const program = data.programs.find(p => String(p.id) === button.dataset.del);
        if (!program || !confirm(`“${program.title}” 수업을 삭제할까요? 연결된 수업 보드와 첨부자료 원본, 아직 저장되지 않은 진로기록도 함께 삭제되며 되돌릴 수 없습니다.`)) return;
        button.disabled = true;
        try {
          await api('DELETE', `/api/programs/${program.id}`);
          data.programs = data.programs.filter(p => p.id !== program.id);
          drawTree();
          toast('삭제되었습니다.');
          if (manager.isConnected) { drawRows(); search.focus(); }
        } catch (err) { if (!err.handled) toast(err.message, true); button.disabled = false; }
      };
    });
  };
  const drawTree = () => {
    document.getElementById('pm-tree-host').innerHTML = curriculumTree(data.programs, programManagerView.curriculum, 'manager-tree');
    bindCurriculumTree(document.getElementById('manager-tree'), filter => { programManagerView.curriculum = filter; drawRows(); });
  };
  bindCurriculumTree(document.getElementById('manager-tree'), filter => { programManagerView.curriculum = filter; drawRows(); });
  search.oninput = () => { programManagerView.search = search.value; drawRows(); };
  manager.querySelectorAll('[data-pm-status]').forEach(button => { button.onclick = () => { programManagerView.status = button.dataset.pmStatus; drawRows(); }; });
  drawRows();

  document.getElementById('btn-new').onclick = () => {
    const back = openModal(`
      <h3>새 프로그램</h3>
      <div class="m-sub">제목을 정하면 다음 화면에서 학년·교과 연결, 원본 차시와 자료를 등록합니다. 처음에는 비공개 상태입니다.</div>
      <div class="form-grid" style="grid-template-columns:1fr 1fr">
        <div style="grid-column:1/-1"><label>제목</label><input id="np-title" placeholder="예: AI로 탐구하는 삼국시대"></div>
        <div style="grid-column:1/-1"><label>설명</label><textarea id="np-desc" rows="4" class="input" placeholder="## 제목, - 목록, **강조** 문법을 쓸 수 있습니다"></textarea></div>
      </div>
      <div class="m-actions">
        <button class="btn btn-ghost" id="np-cancel">취소</button>
        <button class="btn btn-primary" id="np-save">만들고 학년·교과 설정</button>
      </div>
      <div class="msg" id="np-msg"></div>`);
    back.querySelector('#np-cancel').onclick = () => back.remove();
    const save = back.querySelector('#np-save');
    save.onclick = async () => {
      if (save.disabled) return;
      save.disabled = true;
      try {
        const r = await api('POST', '/api/programs', {
          title: back.querySelector('#np-title').value,
          description: back.querySelector('#np-desc').value,
        });
        back.remove();
        toast('프로그램이 만들어졌습니다. 내용을 채워보세요.');
        location.hash = `#/manage/${r.id}`;
      } catch (err) {
        const msg = back.querySelector('#np-msg');
        msg.textContent = err.message; msg.className = 'msg err';
        save.disabled = false;
      }
    };
  };
});

/* ---------------- 프로그램 편집 (#/manage/:id, admin) ---------------- */
const KIND_OPTIONS = [['link', '🔗 수업 링크'], ['aiapp', '🖥️ 웹앱'], ['video', '▶ 영상 (유튜브)']];

route(/^#\/resources\/(\d+)$/, async (id) => {
  if (!isAdmin()) { location.hash = '#/'; return; }
  let data;
  try { data = await api('GET', `/api/programs/${id}`); }
  catch { location.hash = '#/manage'; return; }
  const p = data.program;
  const lessons = data.lessons || [];
  let links = data.links.map((l) => ({ id: l.id, kind: l.kind, label: l.label, url: l.url, lesson_id: l.lesson_id }));

  const lessonOptions = (selected) => `<option value="">공통</option>${lessons.map((ls, i) =>
    `<option value="${ls.id}" ${Number(selected) === ls.id ? 'selected' : ''}>${lessonLabel(ls, i)}</option>`).join('')}`;

  const linkRowHtml = (l, i) => `
    <div class="deck-line" data-row="${i}">
      <div class="dl-left" style="flex:1;gap:8px;flex-wrap:wrap">
        <select data-lk="${i}" style="width:140px">${KIND_OPTIONS.map(([k, label]) => `<option value="${k}" ${l.kind === k ? 'selected' : ''}>${label}</option>`).join('')}</select>
        ${lessons.length ? `<select data-lls="${i}" style="width:130px" title="소속 차시">${lessonOptions(l.lesson_id)}</select>` : ''}
        <input data-ll="${i}" placeholder="이름표 (예: 젭 교실)" value="${esc(l.label)}" style="width:170px">
        <input data-lu="${i}" placeholder="https:// 주소" value="${esc(l.url)}" style="flex:1;min-width:200px">
      </div>
      <div class="dl-actions">
        <button class="btn btn-ghost btn-sm" data-lmv="${i}" data-dir="-1" title="위로">${icon('up')}</button>
        <button class="btn btn-ghost btn-sm" data-lmv="${i}" data-dir="1" title="아래로">${icon('down')}</button>
        <button class="btn btn-danger btn-sm" data-ldel="${i}">${icon('x')}</button>
      </div>
    </div>`;

  const fileRowHtml = (f) => {
    const isHtml = /\.(html?|htm)$/i.test(f.name) || f.mime === 'text/html';
    return `
    <div class="deck-line">
      <div class="dl-left">
        <span class="dl-ico">${isHtml ? '🖥️' : '📎'}</span>
        <div class="dl-body">
          <div class="dl-title">${esc(f.name)} ${isHtml ? '<span class="badge blue plain">HTML 웹앱</span>' : (f.downloadable ? '' : '<span class="badge amber plain">보기 전용</span>')}</div>
          <div class="dl-meta small muted">${(f.size / 1024 / 1024).toFixed(1)}MB</div>
        </div>
      </div>
      <div class="dl-actions">
        ${lessons.length ? `<select data-fls="${f.id}" style="width:130px" title="소속 차시">${lessonOptions(f.lesson_id)}</select>` : ''}
        ${isHtml ? `<a class="btn btn-soft btn-sm" href="/api/files/${f.id}/open" target="_blank" rel="noopener">${icon('play')} 실행</a>` : `
        <label class="ir-toggle" title="끄면 교사는 화면 열람만 가능합니다">
          <input type="checkbox" data-fdl="${f.id}" ${f.downloadable ? 'checked' : ''}> 다운로드 허용
        </label>`}
        <a class="btn btn-ghost btn-sm" href="/api/files/${f.id}/download" target="_blank" rel="noopener">${icon('download')}</a>
        <button class="btn btn-danger btn-sm" data-fdel="${f.id}">${icon('trash')}</button>
      </div>
    </div>`;
  };

  shell(`편집 — ${p.title}`, `
    <div class="page-head">
      <div><div class="ph-t">공통 자료 관리</div><div class="desc">${p.published ? '<span class="badge green">공개 중</span> 저장하면 교사 화면에 바로 반영됩니다.' : '<span class="badge gray">비공개</span> 공개 전까지 교사에게 보이지 않습니다.'}</div></div>
      <div style="display:flex;gap:8px">
        <button class="btn ${p.published ? 'btn-ghost' : 'btn-primary'} btn-sm" id="pub-toggle">${p.published ? '비공개로 전환' : '공개하기'}</button>
        <a class="btn btn-soft btn-sm" href="#/manage/${p.id}">수업 구성으로 돌아가기</a><a class="btn btn-ghost btn-sm" href="#/program/${p.id}">미리보기</a>
        <a class="btn btn-ghost btn-sm" href="#/manage">← 목록</a>
      </div>
    </div>
    <div class="card" style="margin-bottom:18px">
      <h2>기본 정보</h2>
      <div class="form-grid" style="grid-template-columns:2fr 1fr 1fr">
        <div><label>제목</label><input id="ed-title" value="${esc(p.title)}"></div>
        <div><label>기존 학년 분류</label><select id="ed-grade">
          <option value="">미지정</option>
          ${GRADES.map((g) => `<option value="${g}" ${p.grade === g ? 'selected' : ''}>${g}</option>`).join('')}
        </select><p class="small muted">기존 자료의 학년 표시입니다. 교육과정 연결은 <a href="#/manage/${esc(p.id)}">수업 구성 → 기본정보</a>에서 설정하세요.</p></div>
        <div><label>카테고리 (폴더)</label><input id="ed-cat" value="${esc(p.category)}" maxlength="50"></div>
      </div>
      <div class="form-grid mt" style="grid-template-columns:1fr">
        <div><label>설명</label><textarea id="ed-desc" rows="5" class="input">${esc(p.description)}</textarea>
        <div class="small muted" style="margin-top:5px"><code>## 제목</code> <code>- 목록</code> <code>**강조**</code> 문법을 쓸 수 있습니다.</div></div>
      </div>
      <div class="mt"><button class="btn btn-primary btn-sm" id="save-info">기본 정보 저장</button></div>
      <div class="msg" id="info-msg"></div>
    </div>
    <div class="card" style="margin-bottom:18px">
      <h2>차시 <span class="sub">차시를 만들면 링크·파일을 차시별로 묶고, 교사 화면에 차시 탭이 생깁니다</span></h2>
      <div class="deck-list" id="lesson-rows">
        ${lessons.map((l, i) => `
          <div class="deck-line">
            <div class="dl-left"><span class="dl-ico">${i + 1}</span>
              <div class="dl-body"><div class="dl-title">${lessonLabel(l, i)}</div>
                <div class="dl-meta small muted">${l.topic ? `주제 · ${esc(l.topic)}` : '주제 없음 — "주제" 버튼으로 입력하면 목차와 차시 화면에 보입니다'}</div></div></div>
            <div class="dl-actions">
              <button class="btn btn-ghost btn-sm" data-lmv2="${l.id}" data-dir="-1" title="위로">${icon('up')}</button>
              <button class="btn btn-ghost btn-sm" data-lmv2="${l.id}" data-dir="1" title="아래로">${icon('down')}</button>
              <button class="btn btn-ghost btn-sm" data-lrename="${l.id}">이름 변경</button>
              <button class="btn btn-ghost btn-sm" data-ltopic="${l.id}">주제</button>
              <button class="btn btn-danger btn-sm" data-ldel2="${l.id}" title="차시 삭제 (자료는 공통으로 이동)">${icon('trash')}</button>
            </div>
          </div>`).join('') || '<p class="empty-note">차시가 없습니다. 차시 없이 공통 자료만 써도 됩니다.</p>'}
      </div>
      <div class="mt" style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-soft btn-sm" id="add-lesson">${icon('plus')} 차시 추가</button>
        <button class="btn btn-ghost btn-sm" id="auto-lessons" title='파일·링크 이름의 "1차시_" 같은 표기를 인식해 자동으로 차시를 만들고 배정합니다'>✨ 파일명으로 차시 자동 구성</button>
      </div>
    </div>
    <div class="card" style="margin-bottom:18px">
      <h2>링크 · 웹앱 · 영상 <span class="sub">순서대로 보여집니다. 저장을 눌러야 반영됩니다.</span></h2>
      <div id="link-rows" class="deck-list">${links.map(linkRowHtml).join('') || ''}</div>
      <div class="mt" style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-soft btn-sm" id="add-link">${icon('plus')} 항목 추가</button>
        <button class="btn btn-soft btn-sm" id="pick-tool">${icon('box')} 도구함에서 추가</button>
        <button class="btn btn-primary btn-sm" id="save-links">링크 저장</button>
      </div>
      <div class="msg" id="link-msg"></div>
    </div>
    <div class="card">
      <h2>첨부자료 · HTML 웹앱 <span class="sub">PDF·PPT·한글·zip·이미지·<b>HTML</b>, 100MB 이하 — HTML 파일은 교사 화면에서 <b>수업 웹앱으로 바로 실행</b>됩니다. 새 파일은 기본 보기 전용(교사 다운로드 차단)</span></h2>
      <div id="file-rows" class="deck-list">${data.files.map(fileRowHtml).join('') || '<p class="empty-note">첨부자료가 없습니다.</p>'}</div>
      <div class="mt" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button class="btn btn-soft btn-sm" id="up-btn">${icon('plus')} 파일 업로드</button>
        ${lessons.length ? `<label class="small muted" style="display:flex;gap:6px;align-items:center">올릴 차시:
          <select id="up-lesson" style="width:140px">${lessonOptions(null)}</select></label>` : ''}
        <input type="file" id="up-file" accept=".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.hwp,.hwpx,.zip,.png,.jpg,.jpeg,.webp,.gif,.html,.htm" style="display:none">
      </div>
      <div class="msg" id="file-msg"></div>
    </div>`);

  // 기본 정보
  document.getElementById('save-info').onclick = async () => {
    const msg = document.getElementById('info-msg');
    try {
      await api('PATCH', `/api/programs/${p.id}`, {
        title: document.getElementById('ed-title').value,
        grade: document.getElementById('ed-grade').value,
        category: document.getElementById('ed-cat').value,
        description: document.getElementById('ed-desc').value,
      });
      toast('저장되었습니다.');
      msg.textContent = '';
    } catch (err) { msg.textContent = err.message; msg.className = 'msg err'; }
  };
  document.getElementById('pub-toggle').onclick = async () => {
    await api('PATCH', `/api/programs/${p.id}`, { published: !p.published });
    toast(p.published ? '비공개로 전환되었습니다.' : '공개되었습니다.');
    navigate();
  };

  // 파일·링크 이름의 "n차시" 표기를 인식해 차시 생성 + 자동 배정
  document.getElementById('auto-lessons').onclick = async () => {
    const pat = /(\d+)\s*차시/;
    const nums = new Set();
    data.files.forEach((f) => { const m = pat.exec(f.name); if (m) nums.add(Number(m[1])); });
    collectLinks();
    links.forEach((l) => { const m = pat.exec(l.label || ''); if (m) nums.add(Number(m[1])); });
    if (!nums.size) { toast('파일·링크 이름에서 "1차시" 같은 표기를 찾지 못했습니다.', true); return; }
    const sorted = [...nums].sort((a, b) => a - b);
    if (!confirm(`이름에서 ${sorted.map((n) => n + '차시').join(', ')}를 찾았습니다.\n차시를 만들고 파일·링크를 자동으로 배정할까요?`)) return;
    try {
      // 이미 있는 차시(제목이 "n차시"로 시작)는 재사용
      const byNum = {};
      lessons.forEach((l) => { const m = /^(\d+)\s*차시/.exec(l.title); if (m) byNum[Number(m[1])] = l.id; });
      for (const n of sorted) {
        if (!byNum[n]) {
          const r = await api('POST', `/api/programs/${p.id}/lessons`, { title: `${n}차시` });
          byNum[n] = r.id;
        }
      }
      for (const f of data.files) {
        const m = pat.exec(f.name);
        if (m && f.lesson_id !== byNum[Number(m[1])]) {
          await api('PATCH', `/api/files/${f.id}`, { lesson_id: byNum[Number(m[1])] });
        }
      }
      let linkChanged = false;
      links.forEach((l) => { const m = pat.exec(l.label || ''); if (m) { l.lesson_id = byNum[Number(m[1])]; linkChanged = true; } });
      if (linkChanged) await api('PUT', `/api/programs/${p.id}/links`, { previous: data.links, links: links.filter((l) => l.url && l.url.trim()) });
      toast(`${sorted.length}개 차시로 자동 구성했습니다. 교사 화면에 차시 탭이 생깁니다.`);
      navigate();
    } catch (err) { toast(err.message, true); }
  };

  // 차시 관리
  const bindLessonRows = () => {
    document.getElementById('add-lesson').onclick = async () => {
      const title = prompt('차시 이름을 입력하세요. (예: 나를 알아보기)');
      if (!title || !title.trim()) return;
      const topic = prompt('이 차시의 수업 주제 (예: 인공지능이란 무엇일까?) — 나중에 입력해도 됩니다', '') || '';
      await api('POST', `/api/programs/${p.id}/lessons`, { title: title.trim(), topic: topic.trim() });
      toast('차시가 추가되었습니다.');
      navigate();
    };
    document.querySelectorAll('[data-lrename]').forEach((b) => {
      b.onclick = async () => {
        const cur = lessons.find((l) => l.id === Number(b.dataset.lrename));
        const title = prompt('새 차시 이름', cur ? cur.title : '');
        if (!title || !title.trim()) return;
        await api('PATCH', `/api/lessons/${b.dataset.lrename}`, { title: title.trim() });
        navigate();
      };
    });
    document.querySelectorAll('[data-ltopic]').forEach((b) => {
      b.onclick = async () => {
        const cur = lessons.find((l) => l.id === Number(b.dataset.ltopic));
        const topic = prompt('이 차시의 수업 주제 (예: 인공지능이란 무엇일까?) — 비우면 주제를 지웁니다', cur?.topic || '');
        if (topic === null) return;
        try { await api('PATCH', `/api/lessons/${b.dataset.ltopic}`, { topic: topic.trim() }); }
        catch (e) { toast(e.message, true); return; }
        navigate();
      };
    });
    document.querySelectorAll('[data-ldel2]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('이 차시를 삭제할까요? 소속된 링크·파일은 삭제되지 않고 공통 자료로 이동합니다.')) return;
        await api('DELETE', `/api/lessons/${b.dataset.ldel2}`);
        toast('차시가 삭제되었습니다. 자료는 공통으로 이동했습니다.');
        navigate();
      };
    });
    document.querySelectorAll('[data-lmv2]').forEach((b) => {
      b.onclick = async () => {
        const ids = lessons.map((l) => l.id);
        const i = ids.indexOf(Number(b.dataset.lmv2));
        const j = i + Number(b.dataset.dir);
        if (j < 0 || j >= ids.length) return;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        await api('PUT', `/api/programs/${p.id}/lessons-order`, { ids });
        navigate();
      };
    });
  };
  bindLessonRows();

  // 링크 편집
  const collectLinks = () => {
    links = links.map((link, i) => ({
      id: link.id,
      kind: document.querySelector(`[data-lk="${i}"]`).value,
      label: document.querySelector(`[data-ll="${i}"]`).value,
      url: document.querySelector(`[data-lu="${i}"]`).value,
      lesson_id: (document.querySelector(`[data-lls="${i}"]`)?.value || null) && Number(document.querySelector(`[data-lls="${i}"]`).value) || null,
    }));
  };
  const redrawLinks = () => {
    document.getElementById('link-rows').innerHTML = links.map(linkRowHtml).join('');
    bindLinkRows();
  };
  const bindLinkRows = () => {
    document.querySelectorAll('[data-ldel]').forEach((b) => {
      b.onclick = () => { collectLinks(); links.splice(Number(b.dataset.ldel), 1); redrawLinks(); };
    });
    document.querySelectorAll('[data-lmv]').forEach((b) => {
      b.onclick = () => {
        collectLinks();
        const i = Number(b.dataset.lmv);
        const j = i + Number(b.dataset.dir);
        if (j < 0 || j >= links.length) return;
        [links[i], links[j]] = [links[j], links[i]];
        redrawLinks();
      };
    });
  };
  bindLinkRows();
  document.getElementById('add-link').onclick = () => {
    collectLinks();
    links.push({ kind: 'link', label: '', url: '' });
    redrawLinks();
  };
  // 도구함에서 웹앱·웹사이트 골라 링크로 붙이기 (현재 선택된 차시에 배정)
  document.getElementById('pick-tool').onclick = async () => {
    let tools;
    try { tools = (await api('GET', '/api/tools')).tools || []; }
    catch (err) { toast(err.message, true); return; }
    const curLesson = document.getElementById('up-lesson')?.value; // 파일 업로드용 차시 선택값 재사용
    openToolPicker(tools, (t) => {
      collectLinks();
      links.push(toolLink(t, curLesson ? Number(curLesson) : null));
      redrawLinks();
      toast(`"${t.title}" 추가됨 — 아래 “링크 저장”을 눌러 반영하세요.`);
    });
  };
  document.getElementById('save-links').onclick = async () => {
    collectLinks();
    const msg = document.getElementById('link-msg');
    try {
      const cleaned = links.filter((l) => l.url.trim());
      const saved = await api('PUT', `/api/programs/${p.id}/links`, { links: cleaned, previous: data.links });
      data.links = saved.links;
      cleaned.forEach((l,i) => { l.id = saved.links[i].id; });
      toast(`링크 ${cleaned.length}개가 저장되었습니다.`);
      msg.textContent = '';
    } catch (err) { msg.textContent = err.message; msg.className = 'msg err'; }
  };

  // 파일 업로드 (서명 업로드 3단계: sign → Supabase 직접 PUT → confirm)
  document.getElementById('up-btn').onclick = () => document.getElementById('up-file').click();
  document.getElementById('up-file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const msg = document.getElementById('file-msg');
    if (file.size > 100 * 1024 * 1024) { msg.textContent = '파일은 100MB 이하여야 합니다.'; msg.className = 'msg err'; e.target.value = ''; return; }
    msg.textContent = '업로드 중…'; msg.className = 'msg';
    try {
      const mime = guessMime(file.name, file.type);
      const sign = await api('POST', `/api/programs/${p.id}/file-sign`, { name: file.name, size: file.size });
      const put = await fetch(sign.uploadUrl, { method: 'PUT', headers: { 'Content-Type': mime, 'x-upsert': 'true' }, body: file });
      if (!put.ok) throw new Error('저장소 업로드에 실패했습니다.');
      const lessonSel = document.getElementById('up-lesson');
      await api('POST', `/api/programs/${p.id}/file-confirm`, {
        path: sign.path, name: file.name, mime, size: file.size,
        lesson_id: lessonSel && lessonSel.value ? Number(lessonSel.value) : null,
      });
      toast('업로드되었습니다.');
      navigate();
    } catch (err) { msg.textContent = err.message; msg.className = 'msg err'; }
    e.target.value = '';
  };
  document.querySelectorAll('[data-fdel]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm('이 첨부자료를 삭제할까요? 저장소 원본도 함께 삭제됩니다.')) return;
      await api('DELETE', `/api/files/${b.dataset.fdel}`);
      toast('삭제되었습니다.');
      navigate();
    };
  });
  document.querySelectorAll('[data-fdl]').forEach((el) => {
    el.onchange = async () => {
      try {
        await api('PATCH', `/api/files/${el.dataset.fdl}`, { downloadable: el.checked });
        toast(el.checked ? '교사 다운로드가 허용되었습니다.' : '보기 전용으로 전환되었습니다. 교사 다운로드가 즉시 차단됩니다.');
        navigate();
      } catch (err) { toast(err.message, true); el.checked = !el.checked; }
    };
  });
  document.querySelectorAll('[data-fls]').forEach((el) => {
    el.onchange = async () => {
      try {
        await api('PATCH', `/api/files/${el.dataset.fls}`, { lesson_id: el.value ? Number(el.value) : null });
        toast('차시가 변경되었습니다.');
      } catch (err) { toast(err.message, true); }
    };
  });
});

/* ---------------- 도구함 (#/tools, admin — 관리자끼리 공용) ---------------- */
// 수업과 별개로 보관하는 재사용 웹앱과 웹사이트 주소. 여기서 모아 두고, 수업 편집에서 골라 붙인다.
// 입력한 웹사이트 주소 확인 — 서버(siteUrl)와 같은 https 규칙. 주소창에서 "padlet.com" 처럼
// 앞부분 없이 옮겨 적는 일이 많아, 앞부분이 아예 없을 때만 https:// 를 붙여 준다. http:// 는 받지 않는다.
function siteAddress(value) {
  let url = String(value ?? '').trim();
  if (!url) return { error: '웹사이트 주소를 입력하세요.' };
  if (/\s/.test(url)) return { error: '주소 안에 빈칸이 있습니다. 주소만 정확히 붙여 넣어 주세요.' };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(url) && /^[^/:]+\.[^/:]+/.test(url)) url = `https://${url}`;
  if (!/^https:\/\/[^\s<>"']+$/.test(url)) return { error: '주소는 https:// 로 시작해야 합니다. 사이트 주소창의 주소를 그대로 복사해 붙여 넣어 주세요.' };
  if (url.length > 2000) return { error: '주소가 너무 깁니다. 2000자 이하로 넣어 주세요.' };
  return { url };
}
route(/^#\/tools$/, async () => {
  if (!isAdmin()) { location.hash = '#/'; return; }
  const data = await api('GET', '/api/tools');
  const tools = data.tools || [];
  const sites = tools.filter((t) => t.kind === 'site');
  const apps = tools.filter((t) => t.kind !== 'site');
  const whenWho = (t) => `${esc(String(t.created_at).slice(0, 10))}${t.mine ? '' : ` · 올린 사람 ${esc(t.owner_name || '(계정 삭제됨)')}`}`;
  // 지우기는 올린 사람만(또는 올린 계정이 지워진 항목). 서버 DELETE 와 같은 규칙.
  const canDelete = (t) => t.mine || !t.owner_name;
  const row = (t) => `
    <div class="deck-line tool-line">
      <div class="dl-left">
        ${toolIcon(t)}
        <div class="dl-body">
          <div class="dl-title" data-ttitle="${t.id}">${esc(t.title)}</div>
          <div class="dl-meta small muted">${(t.size / 1024 / 1024).toFixed(2)}MB · ${whenWho(t)}</div>
        </div>
      </div>
      <div class="dl-actions">
        <button class="btn btn-primary btn-sm" data-trun="${t.id}" data-tname="${esc(t.title)}">${icon('play')} 실행</button>
        <button class="btn btn-ghost btn-sm" data-tren="${t.id}">이름 수정</button>
        ${canDelete(t) ? `<button class="btn btn-danger btn-sm" data-tdel="${t.id}" data-tname="${esc(t.title)}" aria-label="${esc(t.title)} 삭제">${icon('trash')}</button>` : ''}
      </div>
    </div>`;
  // 웹사이트 한 줄: 열기(새 탭) · 수정(이름·주소·설명, 줄 아래에 펼침) · 삭제
  const siteRow = (t) => `
    <div class="tool-site">
      <div class="deck-line tool-line">
        <div class="dl-left">
          ${toolIcon(t)}
          <div class="dl-body">
            <div class="dl-title">${esc(t.title)}</div>
            <div class="dl-meta small muted"><span title="${esc(t.url)}">${esc(siteHost(t.url))}</span> · ${whenWho(t)}</div>
            ${t.description ? `<div class="tool-desc small muted">${esc(t.description)}</div>` : ''}
          </div>
        </div>
        <div class="dl-actions">
          <a class="btn btn-primary btn-sm" href="${esc(t.url)}" target="_blank" rel="noopener">${icon('link')} 열기</a>
          <button class="btn btn-ghost btn-sm" type="button" data-tsedit="${t.id}" aria-expanded="false" aria-controls="tsedit-${t.id}">수정</button>
          ${canDelete(t) ? `<button class="btn btn-danger btn-sm" type="button" data-tsdel="${t.id}" aria-label="${esc(t.title)} 삭제">${icon('trash')}</button>` : ''}
        </div>
      </div>
      <form class="form-grid tool-edit" id="tsedit-${t.id}" data-tsform="${t.id}" novalidate hidden>
        <div><label for="tse-title-${t.id}">이름</label><input id="tse-title-${t.id}" name="title" maxlength="120" value="${esc(t.title)}"></div>
        <div><label for="tse-url-${t.id}">주소</label><input id="tse-url-${t.id}" name="url" type="url" inputmode="url" maxlength="2000" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(t.url)}" placeholder="https://…"></div>
        <div><label for="tse-desc-${t.id}">설명 (선택)</label><input id="tse-desc-${t.id}" name="description" maxlength="500" value="${esc(t.description || '')}"></div>
        <div class="tool-edit-actions">
          <button class="btn btn-primary btn-sm" type="submit">저장</button>
          <button class="btn btn-ghost btn-sm" type="button" data-tscancel="${t.id}">취소</button>
        </div>
        <div class="msg tool-edit-msg" role="status" aria-live="polite"></div>
      </form>
    </div>`;

  shell('도구함', `
    <div class="page-head">
      <div><div class="ph-t">도구함</div><div class="desc tool-copy">관리자가 함께 쓰는, 수업과 <b>별개로</b> 보관하는 <b>웹앱</b>과 <b>웹사이트 주소</b>입니다. 여기 모아 두고, <b>수업(프로그램) 편집 → 링크</b>에서 <b>“도구함에서 추가”</b>로 골라 붙이세요. 수업 보드에서 학생에게 보이기로 하면 학생 화면에서 바로 열립니다.</div></div>
    </div>
    <div class="card" style="margin-bottom:18px">
      <h2>웹사이트 주소 추가 <span class="sub tool-copy">패들렛·캔바·오토드로우처럼 자주 쓰는 사이트 — 수업에 붙이면 주소가 그대로 복사됩니다</span></h2>
      <form id="tsite-form" class="form-grid tool-site-form mt" novalidate>
        <div><label for="tsite-title">이름</label><input id="tsite-title" name="title" maxlength="120" placeholder="예: 오토드로우"></div>
        <div><label for="tsite-url">주소</label><input id="tsite-url" name="url" type="url" inputmode="url" maxlength="2000" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…"></div>
        <div><label for="tsite-desc">설명 (선택)</label><input id="tsite-desc" name="description" maxlength="500" placeholder="예: 그림을 그리면 AI가 다듬어 줘요"></div>
        <div><button class="btn btn-primary" type="submit">${icon('plus')} 추가</button></div>
      </form>
      <div class="msg" id="tsite-msg" role="status" aria-live="polite"></div>
    </div>
    <div class="card" style="margin-bottom:18px">
      <h2>웹앱 올리기 <span class="sub">HTML 웹앱(.html) · 100MB 이하 — 실행하면 교안 발표처럼 전체화면으로 열립니다</span></h2>
      <div class="mt" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button class="btn btn-soft btn-sm" id="tup-btn">${icon('plus')} 웹앱 업로드</button>
        <input type="file" id="tup-file" accept=".html,.htm" style="display:none">
      </div>
      <div class="msg" id="tool-msg"></div>
    </div>
    <div class="card" style="margin-bottom:18px">
      <h2>보관된 웹사이트 <span class="sub">${sites.length}개</span></h2>
      <div id="tool-site-rows" class="deck-list">${sites.map(siteRow).join('') || '<p class="empty-note">아직 추가한 웹사이트 주소가 없습니다.</p>'}</div>
    </div>
    <div class="card">
      <h2>보관된 웹앱 <span class="sub">${apps.length}개</span></h2>
      <div id="tool-rows" class="deck-list">${apps.map(row).join('') || '<p class="empty-note">아직 올린 웹앱이 없습니다.</p>'}</div>
    </div>`);

  // 웹사이트 주소 추가
  document.getElementById('tsite-form').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const msg = document.getElementById('tsite-msg');
    const site = siteAddress(f.get('url'));
    if (site.error) { msg.textContent = site.error; msg.className = 'msg err'; document.getElementById('tsite-url').focus(); return; }
    const button = e.target.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      await api('POST', '/api/tools/site', { title: String(f.get('title') || '').trim(), url: site.url, description: String(f.get('description') || '').trim() });
      toast('도구함에 추가되었습니다.');
      navigate();
    } catch (err) { msg.textContent = err.message; msg.className = 'msg err'; button.disabled = false; }
  };

  // 업로드 (sign → Supabase PUT → confirm)
  document.getElementById('tup-btn').onclick = () => document.getElementById('tup-file').click();
  document.getElementById('tup-file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const msg = document.getElementById('tool-msg');
    if (!/\.(html?|htm)$/i.test(file.name)) { msg.textContent = 'HTML 웹앱(.html) 파일만 올릴 수 있습니다.'; msg.className = 'msg err'; e.target.value = ''; return; }
    if (file.size > 100 * 1024 * 1024) { msg.textContent = '파일은 100MB 이하여야 합니다.'; msg.className = 'msg err'; e.target.value = ''; return; }
    msg.textContent = '업로드 중…'; msg.className = 'msg';
    try {
      const sign = await api('POST', '/api/tools/sign', { name: file.name, size: file.size });
      const put = await fetch(sign.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'text/html', 'x-upsert': 'true' }, body: file });
      if (!put.ok) throw new Error('저장소 업로드에 실패했습니다.');
      await api('POST', '/api/tools/confirm', { path: sign.path, name: file.name, size: file.size });
      toast('도구함에 추가되었습니다.');
      navigate();
    } catch (err) { msg.textContent = err.message; msg.className = 'msg err'; }
    e.target.value = '';
  };

  // 웹사이트 수정 — 줄 아래 입력칸을 펼치고 접는다
  const setEditing = (id, open) => {
    const form = document.getElementById(`tsedit-${id}`);
    const toggle = document.querySelector(`[data-tsedit="${id}"]`);
    if (!form || !toggle) return;
    form.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) form.querySelector('input').focus();
  };
  document.querySelectorAll('[data-tsedit]').forEach((b) => {
    b.onclick = () => setEditing(b.dataset.tsedit, b.getAttribute('aria-expanded') !== 'true');
  });
  document.querySelectorAll('[data-tscancel]').forEach((b) => {
    b.onclick = () => setEditing(b.dataset.tscancel, false);
  });
  document.querySelectorAll('[data-tsform]').forEach((form) => {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const msg = form.querySelector('.tool-edit-msg');
      const title = String(f.get('title') || '').trim();
      if (!title) { msg.textContent = '이름을 입력하세요.'; msg.className = 'msg err tool-edit-msg'; return; }
      const site = siteAddress(f.get('url'));
      if (site.error) { msg.textContent = site.error; msg.className = 'msg err tool-edit-msg'; return; }
      try {
        await api('PATCH', `/api/tools/${form.dataset.tsform}`, { title, url: site.url, description: String(f.get('description') || '').trim() });
        // 수업에 붙일 때 주소를 복사해 두므로, 주소를 바꿔도 이미 붙인 수업 링크는 예전 주소 그대로다.
        const before = sites.find((t) => t.id === Number(form.dataset.tsform));
        toast(before && before.url !== site.url ? '수정되었습니다. 이미 수업에 붙여 둔 링크는 예전 주소 그대로예요.' : '수정되었습니다.');
        navigate();
      } catch (err) { msg.textContent = err.message; msg.className = 'msg err tool-edit-msg'; }
    };
  });
  document.querySelectorAll('[data-tsdel]').forEach((b) => {
    b.onclick = async () => {
      // 웹사이트는 고를 때 주소를 수업 링크로 복사하므로, 지워도 이미 붙인 수업은 그대로 열린다.
      if (!confirm('이 웹사이트를 도구함에서 삭제할까요?\n이미 이 주소를 붙여 둔 수업은 주소가 복사돼 있어 그대로 열립니다.')) return;
      try { await api('DELETE', `/api/tools/${b.dataset.tsdel}`); toast('삭제되었습니다.'); navigate(); }
      catch (err) { toast(err.message, true); }
    };
  });

  document.querySelectorAll('[data-trun]').forEach((b) => {
    b.onclick = () => openSlidePresent(`/api/tools/${b.dataset.trun}/open`, b.dataset.tname);
  });
  document.querySelectorAll('[data-tren]').forEach((b) => {
    b.onclick = async () => {
      const cur = tools.find((t) => t.id === Number(b.dataset.tren));
      const title = prompt('웹앱 이름', cur ? cur.title : '');
      if (!title || !title.trim()) return;
      try { await api('PATCH', `/api/tools/${b.dataset.tren}`, { title: title.trim() }); toast('이름이 변경되었습니다.'); navigate(); }
      catch (err) { toast(err.message, true); }
    };
  });
  document.querySelectorAll('[data-tdel]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm('이 웹앱을 도구함에서 삭제할까요?\n저장소 원본도 삭제되어, 수업에 붙여둔 링크도 즉시 열리지 않게 됩니다.')) return;
      try { await api('DELETE', `/api/tools/${b.dataset.tdel}`); toast('삭제되었습니다.'); navigate(); }
      catch (err) { toast(err.message, true); }
    };
  });
});

/* ---------------- 교사 계정 관리 (#/users, admin) ---------------- */
route(/^#\/users$/, async () => {
  if (!isAdmin()) { location.hash = '#/'; return; }
  const data = await api('GET', '/api/users');

  shell('교사 계정', `
    <div class="page-head">
      <div><div class="ph-t">교사 계정</div><div class="desc">계정을 <b>정지</b>하면 그 즉시 접속이 끊기고 다시 로그인할 수 없습니다.</div></div>
    </div>
    <div class="card" style="margin-bottom:18px">
      <h2>새 계정 만들기 <span class="sub">첫 로그인 시 비밀번호 변경이 요구됩니다</span></h2>
      <form id="user-form" class="form-grid">
        <div><label>아이디</label><input name="username" required minlength="3" placeholder="영문/숫자 3자 이상"></div>
        <div><label>이름</label><input name="name" required placeholder="홍길동"></div>
        <div><label>역할</label>
          <select name="role"><option value="teacher">교사</option><option value="admin">관리자</option></select></div>
        <div><label>초기 비밀번호 (8자 이상)</label><input name="password" type="text" required minlength="8"></div>
        <div><button class="btn btn-primary" type="submit" style="width:100%;justify-content:center">${icon('plus')} 계정 생성</button></div>
      </form>
      <div class="msg" id="user-msg"></div>
    </div>
    <div class="card">
      <div class="tbl-scroll">
        <table class="tbl resp">
          <thead><tr><th>아이디</th><th>이름</th><th>역할</th><th>상태</th><th>생성일</th><th style="width:250px">관리</th></tr></thead>
          <tbody>
            ${data.users.map((u) => `
              <tr>
                <td data-label="아이디" class="cell-main">${esc(u.username)}</td>
                <td data-label="이름">${esc(u.name)}</td>
                <td data-label="역할"><span class="badge ${u.role === 'admin' ? 'blue' : 'green'}">${esc(u.roleLabel)}</span></td>
                <td data-label="상태">${u.active ? '<span class="badge green">활성</span>' : '<span class="badge red">정지됨</span>'}</td>
                <td data-label="생성일" class="small muted">${esc(u.createdAt).slice(0, 10)}</td>
                <td>
                  ${!u.manageable ? '<span class="small muted">본인 계정</span>' : `
                  <div class="row-actions">
                    <button class="btn ${u.active ? 'btn-danger' : 'btn-primary'} btn-sm" data-act="${u.id}" data-val="${u.active ? 0 : 1}">${u.active ? '정지 (즉시 강퇴)' : '정지 해제'}</button>
                    <button class="btn btn-ghost btn-sm" data-rpw="${u.id}">비번 초기화</button>
                    <button class="btn btn-danger btn-sm" data-udel="${u.id}">${icon('trash')}</button>
                  </div>`}
                </td>
              </tr>`).join('') || '<tr><td colspan="6" class="empty-note">계정이 없습니다.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>`);

  document.getElementById('user-form').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const msg = document.getElementById('user-msg');
    try {
      await api('POST', '/api/users', {
        username: f.get('username'), name: f.get('name'), role: f.get('role'), password: f.get('password'),
      });
      toast('계정이 생성되었습니다.');
      navigate();
    } catch (err) { msg.textContent = err.message; msg.className = 'msg err'; }
  };
  document.querySelectorAll('[data-act]').forEach((b) => {
    b.onclick = async () => {
      const activate = b.dataset.val === '1';
      if (!activate && !confirm('이 계정을 정지할까요? 접속 중이면 즉시 강퇴됩니다.')) return;
      await api('PATCH', `/api/users/${b.dataset.act}`, { active: activate });
      toast(activate ? '정지가 해제되었습니다.' : '정지되었습니다. 접속 중 세션도 끊었습니다.');
      navigate();
    };
  });
  document.querySelectorAll('[data-rpw]').forEach((b) => {
    b.onclick = async () => {
      const pw = prompt('새 임시 비밀번호 (8자 이상). 대상자는 첫 로그인 시 변경해야 합니다.');
      if (!pw) return;
      try { await api('POST', `/api/users/${b.dataset.rpw}/reset-password`, { password: pw }); toast('초기화되었습니다.'); }
      catch (err) { toast(err.message, true); }
    };
  });
  document.querySelectorAll('[data-udel]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm('이 계정을 삭제할까요? 되돌릴 수 없습니다.')) return;
      await api('DELETE', `/api/users/${b.dataset.udel}`);
      toast('삭제되었습니다.');
      navigate();
    };
  });
});

/* ---------------- 사이트 설정 — 킬스위치 (#/site, admin) ---------------- */
route(/^#\/site$/, async () => {
  if (!isAdmin()) { location.hash = '#/'; return; }
  const data = await api('GET', '/api/settings');
  state.settings = data.settings;
  const open = !!state.settings.site_open;

  shell('사이트 설정', `
    <div class="page-head">
      <div><div class="ph-t">사이트 설정</div><div class="desc">사이트 전체를 즉시 닫거나 다시 열 수 있습니다.</div></div>
    </div>
    <div class="grid main-cols">
      <div class="card">
        <h2>사이트 전체 잠금 (킬스위치)</h2>
        <div class="sec-row">
          <div class="tile ${open ? 'green' : 'red'}">${icon('power')}</div>
          <div class="sx">
            <div class="sl">${open ? '사이트 열림 — 교사들이 정상 이용 중' : '사이트 닫힘 — 교사 접근 전면 차단 중'}</div>
            <div class="sd">닫으면 관리자를 제외한 모든 계정이 다음 요청부터 차단됩니다. 언제든 다시 열 수 있습니다.</div>
          </div>
          <label class="toggle"><input type="checkbox" id="site-open" ${open ? 'checked' : ''}><span class="tr"></span></label>
        </div>
        <div class="mt">
          <label>안내 문구 (닫힘 화면에 표시)</label>
          <input id="site-notice" value="${esc(state.settings.site_notice || '')}" maxlength="500" placeholder="예: 점검 중입니다. 내일 다시 열립니다.">
          <div class="mt"><button class="btn btn-primary btn-sm" id="save-notice">안내 문구 저장</button></div>
        </div>
      </div>
      <div class="card">
        <h2>회수(잠금) 수단 안내</h2>
        <div class="small" style="line-height:2">
          <b>① 프로그램별 비공개</b> — 프로그램 관리에서 토글. 해당 프로그램만 즉시 숨겨집니다.<br>
          <b>② 계정 정지</b> — 교사 계정에서 정지. 그 교사만 즉시 강퇴됩니다.<br>
          <b>③ 사이트 전체 잠금</b> — 이 화면의 킬스위치. 관리자 외 전원 차단됩니다.<br>
          <b>④ 첨부 삭제</b> — 편집 화면에서 파일 삭제 시 저장소 원본까지 소멸됩니다.
        </div>
      </div>
    </div>`);

  document.getElementById('site-open').onchange = async (e) => {
    const next = e.target.checked;
    if (!next && !confirm('사이트를 닫을까요? 관리자를 제외한 모든 교사가 즉시 차단됩니다.')) { e.target.checked = true; return; }
    try {
      const r = await api('PATCH', '/api/settings', { site_open: next });
      state.settings = r.settings;
      toast(next ? '사이트를 열었습니다.' : '사이트를 닫았습니다. 교사 접근이 차단됩니다.');
      navigate();
    } catch (err) { toast(err.message, true); e.target.checked = !next; }
  };
  document.getElementById('save-notice').onclick = async () => {
    const r = await api('PATCH', '/api/settings', { site_notice: document.getElementById('site-notice').value });
    state.settings = r.settings;
    toast('안내 문구가 저장되었습니다.');
  };
});

/* ---------------- 이용 기록 (#/logs, admin) ---------------- */
const LOG_LABELS = {
  login: ['접속', 'green'], login_failed: ['로그인 실패', 'red'], login_blocked: ['차단 (정지 계정)', 'red'],
  logout: ['로그아웃', 'gray'], password_changed: ['비밀번호 변경', 'gray'], password_reset: ['비밀번호 초기화', 'amber'],
  user_created: ['계정 생성', 'blue'], user_updated: ['계정 수정', 'amber'], user_deleted: ['계정 삭제', 'red'],
  program_created: ['프로그램 생성', 'blue'], program_updated: ['프로그램 수정', 'gray'], program_deleted: ['프로그램 삭제', 'red'],
  program_links_updated: ['링크 수정', 'gray'],
  file_uploaded: ['파일 업로드', 'blue'], file_downloaded: ['파일 다운로드', 'blue'], file_deleted: ['파일 삭제', 'red'],
  settings_updated: ['사이트 설정 변경', 'amber'],
};
function browserOf(ua) {
  if (!ua) return '-';
  if (ua.includes('Edg')) return 'Edge';
  if (ua.includes('Chrome')) return 'Chrome';
  if (ua.includes('Firefox')) return 'Firefox';
  if (ua.includes('Safari')) return 'Safari';
  return '기타';
}

route(/^#\/logs$/, async () => {
  if (!isAdmin()) { location.hash = '#/'; return; }
  const data = await api('GET', '/api/logs');
  shell('이용 기록', `
    <div class="page-head">
      <div><div class="ph-t">이용 기록</div><div class="desc">최근 300건의 접속·변경 기록입니다.</div></div>
    </div>
    <div class="card">
      ${data.logs.length ? `<div class="log-list">
        ${data.logs.map((l) => {
          const [label, color] = LOG_LABELS[l.action] || [l.action, 'gray'];
          return `<div class="log-item">
            <div class="li-main">
              <div class="li-top"><span class="badge ${color}">${esc(label)}</span><span class="li-who">${esc(l.username || '알 수 없음')}</span></div>
              ${l.detail ? `<div class="li-det">${esc(l.detail)}</div>` : ''}
            </div>
            <div class="li-meta">${esc(l.created_at)}<br>${l.ip ? `${esc(l.ip)} · ${esc(browserOf(l.ua))}` : ''}</div>
          </div>`;
        }).join('')}
      </div>` : '<div class="empty-note">기록이 없습니다.</div>'}
    </div>`);
});

/* ---------------- 비밀번호 변경 / 내 설정 ---------------- */
function passwordCardHtml(forced) {
  return `
    <div class="card" style="max-width:460px">
      <h2>비밀번호 변경</h2>
      ${forced ? '<p class="msg err" style="margin-bottom:12px">보안을 위해 비밀번호를 변경해야 서비스를 이용할 수 있습니다.</p>' : ''}
      <form id="pw-form" class="form-grid" style="grid-template-columns:1fr">
        <div><label>현재 비밀번호</label><input name="current" type="password" required autocomplete="current-password"></div>
        <div><label>새 비밀번호 (8자 이상)</label><input name="next" type="password" required minlength="8" autocomplete="new-password"></div>
        <div><label>새 비밀번호 확인</label><input name="next2" type="password" required minlength="8" autocomplete="new-password"></div>
        <button class="btn btn-primary" type="submit" style="justify-content:center">변경하기</button>
      </form>
      <div class="msg" id="pw-msg"></div>
    </div>`;
}
function bindPasswordForm() {
  document.getElementById('pw-form').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const msg = document.getElementById('pw-msg');
    if (f.get('next') !== f.get('next2')) {
      msg.textContent = '새 비밀번호가 서로 다릅니다.';
      msg.className = 'msg err';
      return;
    }
    const btn = e.target.querySelector('button[type="submit"]');
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = '변경 중…';
    msg.textContent = '';
    try {
      await api('POST', '/api/password', { current: f.get('current'), next: f.get('next') });
      state.me.mustChangePassword = false;
      toast('비밀번호가 변경되었습니다.');
      setTimeout(() => { location.hash = '#/'; }, 500);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = '변경하기';
      msg.textContent = err.message; msg.className = 'msg err';
    }
  };
}

route(/^#\/password$/, async () => {
  shell('비밀번호 변경', passwordCardHtml(state.me.mustChangePassword));
  bindPasswordForm();
});

route(/^#\/settings$/, async () => {
  const u = state.me;
  shell('설정', `
    <div class="grid main-cols">
      <div class="col-stack">
        <div class="card">
          <h2>내 정보</h2>
          <div class="preview-kv" style="grid-template-columns:110px 1fr">
            <span class="k">이름</span><span class="v">${esc(u.name)}</span>
            <span class="k">아이디</span><span class="v">${esc(u.username)}</span>
            <span class="k">역할</span><span><span class="badge blue">${esc(u.roleLabel)}</span></span>
          </div>
        </div>
        ${passwordCardHtml(false)}
      </div>
      <div class="card">
        <h2>서비스 정보</h2>
        <div class="preview-kv" style="grid-template-columns:110px 1fr">
          <span class="k">서비스</span><span class="v">모아허브 (MoaHub)</span>
        </div>
        <p class="small muted mt" style="line-height:1.9">
          같은 학교 선생님들을 위한 수업프로그램 모음 사이트입니다.
          계정·자료 관련 문의는 관리자 선생님에게 연락하세요.
        </p>
      </div>
    </div>`);
  bindPasswordForm();
});

/* ---------------- 부팅 ---------------- */
async function boot() {
  try {
    const data = await api('GET', '/api/me');
    state.me = data.user;
    state.settings = data.settings;
  } catch { state.me = null; }
  if (!location.hash) location.hash = state.me ? '#/' : '#/login';
  navigate();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
