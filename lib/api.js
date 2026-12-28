'use strict';
const crypto = require('node:crypto');
const { q, one, transaction, ready, log, getSettings, setSetting, clientIp, TS, ACADEMY_ID } = require('./db');
const { hashPassword, verifyPassword } = require('./password');
const { createSession, destroySession, getSessionUser, cleanupSessions, roleLevel } = require('./auth');
const { parseCookies } = require('./cookies');
const storage = require('./storage');
const { createWorksheetHeaders } = require('./worksheet-headers');
// 학교별 활동지 머리글 (settings `ws:school:<slug>`)
const worksheetHeaders = createWorksheetHeaders({ q, one, academyMode: !!ACADEMY_ID });

const ROLE_LABELS = { admin: '관리자', teacher: '교사' };

// HTTPS 뒤에서 운영할 때 COOKIE_SECURE=1 (Vercel에서는 자동) 설정 시 세션 쿠키에 Secure 속성이 붙는다.
const COOKIE_SECURE = (process.env.COOKIE_SECURE === '1' || process.env.VERCEL) ? '; Secure' : '';

function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    role: u.role,
    roleLabel: ROLE_LABELS[u.role],
    active: !!u.active,
    mustChangePassword: !!u.must_change_password,
    createdAt: u.created_at,
  };
}

function json(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(data);
}

function badRequest(res, message) { json(res, 400, { error: message }); }
function forbidden(res, message = '권한이 없습니다.') { json(res, 403, { error: message }); }
function notFound(res) { json(res, 404, { error: '찾을 수 없습니다.' }); }

// ---- 검증 헬퍼 ----
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,30}$/;
const URL_RE = /^https:\/\/[^\s<>"']+$/;
// Compare database IDs without losing bigint precision or accepting coercible values.
function materialId(value) {
  if (typeof value === 'number' && (!Number.isSafeInteger(value) || value <= 0)) return null;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const id = String(value);
  return /^[1-9][0-9]*$/.test(id) && BigInt(id) <= 9223372036854775807n ? id : null;
}
function materialIds(values) {
  return [...new Set((Array.isArray(values) ? values : []).map(materialId).filter(Boolean))];
}

function validPassword(pw) { return typeof pw === 'string' && pw.length >= 8 && pw.length <= 100; }
// 차시 주제: 한 줄 텍스트 200자. 비우면 '' (주제 없음)
function lessonTopic(value) { return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 200); }

// 유튜브 링크(watch·youtu.be·shorts·live·embed·모바일, 부가 파라미터 포함)를 임베드 URL로 정규화.
// 교안이 이 값을 iframe으로 그대로 띄우므로 어떤 형식이든 재생된다. 유튜브가 아니면 원본 유지(예: mp4).
function normalizeVideoUrl(url) {
  if (!url) return '';
  const m = url.match(/(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/|v\/)|youtu\.be\/)([\w-]{11})/);
  return m ? `https://www.youtube.com/embed/${m[1]}` : url;
}

// 교안 HTML에 프로그램 영상을 주입한다(window.__LESSON_VIDEO__). 교사·학생 열람 공통.
// 파일을 고치지 않고도 관리자가 프로그램 편집에서 영상 링크만 바꾸면 교안에 즉시 반영된다.
async function injectLessonVideo(html, programId, liveLinks) {
  // An empty live selection must never fall back to the program's first video.
  const vid = liveLinks ? liveLinks.find(l=>l.kind === 'video') : await one(
    "SELECT url FROM program_links WHERE program_id = $1 AND kind = 'video' ORDER BY position, id LIMIT 1",
    [programId]);
  const videoUrl = normalizeVideoUrl(vid?.url || '');
  // url은 URL_RE(https, 공백·따옴표·꺾쇠 불가)로 검증돼 있어 </script> 주입이 불가하지만, 방어적으로 < 도 escape
  const inject = `<script>window.__LESSON_VIDEO__=${JSON.stringify(videoUrl).replace(/</g, '\\u003c')};</script>`;
  return html.includes('</head>') ? html.replace('</head>', `${inject}</head>`) : inject + html;
}

// ---- 라우트 테이블 ----
const routes = [];
function route(method, pattern, minRole, handler) {
  routes.push({ method, pattern, minRole, handler });
}

// 사이트 킬스위치(회수 스위치 3) 예외 경로: 폐쇄 중에도 로그인·내정보·비번변경은 허용
const SITE_EXEMPT = [/^\/api\/login$/, /^\/api\/logout$/, /^\/api\/me$/, /^\/api\/password$/];

// 사용자 조회용 공통 SELECT (생성일을 표시 시간대 문자열로)
const USER_SELECT = `SELECT *, ${TS('created_at')} AS created_at FROM users`;

// ================= 학교별 활동지 머리글 =================
// 활동지(/lessons/**.html)가 `?school=<slug>` 로 열릴 때 읽는 공개 목록·단건. 로고·문구뿐이라 로그인 없이 준다.
// 메모(note)는 관리자 전용 칸이다. 이 두 경로는 로그인 없이 열리므로 관리자에게만 붙인다.
async function worksheetNoteAllowed(req) {
  try { return (await getSessionUser(req))?.user?.role === 'admin'; } catch { return false; }
}
const withoutNote = ({ note, ...rest }) => rest;
route('GET', /^\/api\/worksheet-headers$/, null, async (req, res) => {
  const schools = await worksheetHeaders.list();
  json(res, 200, { schools: await worksheetNoteAllowed(req) ? schools : schools.map(withoutNote) });
});
route('GET', /^\/api\/worksheet-headers\/([a-z0-9-]{2,40})$/, null, async (req, res, ctx) => {
  const school = await worksheetHeaders.get(ctx.params[0]);
  if (!school) return notFound(res);
  json(res, 200, { school: await worksheetNoteAllowed(req) ? school : withoutNote(school) });
});
// 관리자: 저장(새로 만들기·수정)·삭제. 내장 학교(보성초)는 삭제하면 기본값으로 돌아간다.
route('PUT', /^\/api\/worksheet-headers\/([a-z0-9-]{2,40})$/, 'admin', async (req, res, ctx) => {
  const r = await worksheetHeaders.save(ctx.params[0], ctx.body);
  if (r.error) return badRequest(res, r.error);
  await log(ctx.user, 'worksheet_header_saved', `school=${ctx.params[0]}`, req);
  json(res, 200, { school: r.value });
});
route('DELETE', /^\/api\/worksheet-headers\/([a-z0-9-]{2,40})$/, 'admin', async (req, res, ctx) => {
  await worksheetHeaders.remove(ctx.params[0]);
  await log(ctx.user, 'worksheet_header_deleted', `school=${ctx.params[0]}`, req);
  json(res, 200, { ok: true });
});

// ================= 인증 =================
route('POST', /^\/api\/login$/, null, async (req, res, ctx) => {
  const { username, password } = ctx.body || {};
  if (!username || !password) return badRequest(res, '아이디와 비밀번호를 입력하세요.');
  const user = await one(`${USER_SELECT} WHERE username = $1`, [String(username).trim()]);
  if (!user || !verifyPassword(String(password), user.password_hash)) {
    await log(user || null, 'login_failed', `username=${String(username).slice(0, 50)}`, req);
    return json(res, 401, { error: '아이디 또는 비밀번호가 올바르지 않습니다.' });
  }
  if (!user.active) {
    await log(user, 'login_blocked', '비활성 계정', req);
    return json(res, 403, { error: '정지된 계정입니다. 관리자에게 문의하세요.' });
  }
  await cleanupSessions();
  const token = await createSession(user.id);
  await log(user, 'login', '', req);
  const settings = await getSettings();
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Set-Cookie': `session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${12 * 3600}${COOKIE_SECURE}`,
  });
  res.end(JSON.stringify({ user: publicUser(user), settings }));
});

route('POST', /^\/api\/logout$/, 'teacher', async (req, res, ctx) => {
  await destroySession(ctx.token);
  await log(ctx.user, 'logout', '');
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Set-Cookie': `session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${COOKIE_SECURE}`,
  });
  res.end(JSON.stringify({ ok: true }));
});

route('GET', /^\/api\/me$/, 'teacher', async (req, res, ctx) => {
  json(res, 200, { user: publicUser(ctx.user), settings: await getSettings() });
});

route('POST', /^\/api\/password$/, 'teacher', async (req, res, ctx) => {
  const { current, next } = ctx.body || {};
  if (!verifyPassword(String(current || ''), ctx.user.password_hash)) {
    return badRequest(res, '현재 비밀번호가 올바르지 않습니다.');
  }
  if (!validPassword(next)) return badRequest(res, '새 비밀번호는 8자 이상이어야 합니다.');
  await q('UPDATE users SET password_hash = $1, must_change_password = false WHERE id = $2', [hashPassword(next), ctx.user.id]);
  await log(ctx.user, 'password_changed', '');
  json(res, 200, { ok: true });
});

// ================= 프로그램 =================
// 프로그램 + 링크/파일 수를 한 번에 조회
const PROGRAM_SELECT = `
  SELECT p.*, ${TS('p.created_at')} AS created_at, ${TS('p.updated_at')} AS updated_at,
    (SELECT count(*)::int FROM program_links l WHERE l.program_id = p.id AND l.kind = 'link') AS link_count,
    (SELECT count(*)::int FROM program_links l WHERE l.program_id = p.id AND l.kind = 'aiapp') AS aiapp_count,
    (SELECT count(*)::int FROM program_links l WHERE l.program_id = p.id AND l.kind = 'video') AS video_count,
    (SELECT count(*)::int FROM program_files f WHERE f.program_id = p.id) AS file_count,
    (SELECT count(*)::int FROM lessons ls WHERE ls.program_id = p.id) AS lesson_count
  FROM programs p`;

function programWithMeta(p) {
  return {
    ...p,
    published: !!p.published,
    linkCount: p.link_count, aiappCount: p.aiapp_count, videoCount: p.video_count, fileCount: p.file_count,
    lessonCount: p.lesson_count,
  };
}

function programCurriculum(saved, role) {
  if (!saved?.plan || (role !== 'admin' && saved.published !== true)
      || !Object.prototype.hasOwnProperty.call(saved.plan, 'curriculum')) return {};
  const curriculum = require('../public/curriculum');
  // Explicit empty/invalid metadata suppresses the legacy grade fallback in both list and detail.
  try { return { curriculum: curriculum.normalize(saved.plan.curriculum) }; }
  catch { return { curriculum: curriculum.normalize() }; }
}

// Teachers need classification only, not every lesson's full authoring document.
// CASE keeps JSON casts inside the requested keys even if Postgres reorders predicates.
const PUBLISHED_CURRICULA_SELECT = `
  SELECT key, jsonb_build_object('published', true, 'plan',
    jsonb_build_object('curriculum', metadata #> '{plan,curriculum}'))::text AS value
  FROM (
    SELECT key, CASE WHEN key = ANY($1::text[]) THEN value::jsonb END AS metadata
    FROM settings WHERE key = ANY($1::text[])
  ) selected
  WHERE metadata->'published' = 'true'::jsonb
    AND jsonb_typeof(metadata->'plan') = 'object'
    AND (metadata->'plan') ? 'curriculum'`;

async function publishedProgramCurricula(keys) {
  try { return await q(PUBLISHED_CURRICULA_SELECT, [keys]); }
  catch (error) {
    if (error.code !== '22P02') throw error;
    // A legacy malformed document must not hide valid programs' classification.
    // Isolate only after a parse failure and still return compact metadata, never full plans.
    const rows = [];
    for (const key of keys) {
      try { rows.push(...await q(PUBLISHED_CURRICULA_SELECT, [[key]])); }
      catch (rowError) { if (rowError.code !== '22P02') throw rowError; }
    }
    return rows;
  }
}

// ---- 반 제출함 시스템 프로그램 ----
// 반 제출함(반마다 하나, 과정 없이 반 코드로 활동지·사진을 올리는 곳)도 보드다. 보드는 프로그램이 있어야 하므로
// 학원마다 숨은 프로그램 '반 제출함' 하나를 처음 쓸 때 만들고 그 id 를 settings 의 sys:inbox-program 에 적어 둔다.
// 학생 관문(openBoardByCode)이 published 를 요구하므로 공개로 두되, 선생님·관리자가 보는 어느 목록에도 나오지 않고
// 프로그램 경로로 고치거나 지울 수 없다 — 지우면 모든 반의 제출물이 한꺼번에 사라진다.
const INBOX_PROGRAM_KEY = 'sys:inbox-program';
const INBOX_PROGRAM_TITLE = '반 제출함';
const INBOX_LESSON_TITLE = '활동지·사진';
const INBOX_PROGRAM_LOCKED = '반 제출함 전용 과정이라 고치거나 지울 수 없습니다. 모든 반의 아이들 제출물이 여기에 들어 있어요.';
// 목록 조회 안에서 거른다(왕복을 늘리지 않는다). 키가 없으면 아무것도 거르지 않는다.
const NOT_INBOX_PROGRAM = `NOT EXISTS (SELECT 1 FROM settings s WHERE s.key = '${INBOX_PROGRAM_KEY}' AND s.value = p.id::text)`;
// 학원(배포)마다 id 가 한 번 정해지면 바뀌지 않으므로 인스턴스 안에서 기억한다. 아직 없으면 기억하지 않는다
// (다른 인스턴스가 곧 만들 수 있다).
let inboxProgramCache = null;
async function inboxProgramId() {
  if (inboxProgramCache) return inboxProgramCache;
  let row = null;
  // 읽기가 실패하면 일반 프로그램으로 본다 — 이 값은 막기·거르기에만 쓰고, 뒤따르는 쓰기도 같은 DB 라 함께 실패한다.
  try { row = await one('SELECT value FROM settings WHERE key=$1', [INBOX_PROGRAM_KEY]); } catch { return null; }
  const id = materialId(row?.value ?? null);
  if (id) inboxProgramCache = id;
  return id;
}
async function isInboxProgram(programId) {
  const id = await inboxProgramId();
  return !!id && String(programId) === id;
}
// 프로그램 고치기·지우기 경로의 문지기. 막았으면 true(응답은 이미 나갔다).
async function refuseInboxProgram(res, programId) {
  if (!await isInboxProgram(programId)) return false;
  forbidden(res, INBOX_PROGRAM_LOCKED);
  return true;
}
// 있으면 그것, 없으면 만든다. 동시에 두 반이 처음 열려도 하나만 생기게 잠금 안에서 다시 확인한다.
// 넣는 칸은 화면과 같은 조합(title·category·grade·description)이고 공개는 뒤에 UPDATE 로 켠다 —
// 전환 모드의 hub 뷰가 그 조합만 받는다(교육과정 시드와 같은 방식). 차시 하나('활동지·사진')가 있어야
// 학생 제출 화면이 그 차시로 제출을 받는다.
async function ensureInboxProgram() {
  const known = await inboxProgramId();
  if (known) {
    const program = await one('SELECT * FROM programs WHERE id = $1', [known]);
    if (program) return program;
    inboxProgramCache = null; // 누가 표를 직접 지웠다 — 새로 만든다
  }
  const program = await transaction(async (c) => {
    await c.q('SELECT pg_advisory_xact_lock(hashtext($1))', [INBOX_PROGRAM_KEY]);
    const row = await c.one('SELECT value FROM settings WHERE key=$1', [INBOX_PROGRAM_KEY]);
    const saved = materialId(row?.value ?? null);
    if (saved) {
      const found = await c.one('SELECT * FROM programs WHERE id = $1', [saved]);
      if (found) return found;
    }
    const made = await c.one('INSERT INTO programs (title, category, grade, description) VALUES ($1, $2, $3, $4) RETURNING id',
      [INBOX_PROGRAM_TITLE, '', '', '반마다 아이들이 반 코드로 들어와 활동지·사진을 올리는 곳 (모아허브가 자동으로 만든 숨은 과정)']);
    await c.q('UPDATE programs SET published = true WHERE id = $1', [made.id]);
    await c.one('INSERT INTO lessons (program_id, position, title) VALUES ($1, $2, $3) RETURNING id', [made.id, 0, INBOX_LESSON_TITLE]);
    await c.q(ACADEMY_ID ? 'INSERT INTO settings (key, value) VALUES ($1, $2)'
      : 'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [INBOX_PROGRAM_KEY, String(made.id)]);
    return c.one('SELECT * FROM programs WHERE id = $1', [made.id]);
  });
  if (!program) throw new Error('inbox program missing');
  inboxProgramCache = String(program.id);
  return program;
}

route('GET', /^\/api\/programs$/, 'teacher', async (req, res, ctx) => {
  // 교사는 공개 중인 프로그램만, 관리자는 전체. 반 제출함 시스템 프로그램은 누구에게도 안 보인다.
  const where = ctx.user.role === 'admin' ? `WHERE ${NOT_INBOX_PROGRAM}` : `WHERE p.published = true AND ${NOT_INBOX_PROGRAM}`;
  const rows = await q(`${PROGRAM_SELECT} ${where} ORDER BY p.sort_order, p.id DESC`);
  // One compact teacher read for returned programs; full draft summaries stay admin-only.
  const summaries = new Map(), curricula = new Map();
  if (rows.length) {
    const keys = rows.map(p => `course_plan:${p.id}`);
    const settings = ctx.user.role === 'admin'
      ? await q('SELECT key,value FROM settings WHERE key = ANY($1::text[])', [keys])
      : await publishedProgramCurricula(keys);
    for (const row of settings) {
      try {
        const saved = courseEdition(JSON.parse(row.value), ctx.user.role === 'admin');
        if (!saved?.plan) continue;
        const meta = programCurriculum(saved, ctx.user.role);
        if (meta.curriculum) curricula.set(row.key, meta.curriculum);
        if (ctx.user.role !== 'admin') continue;
        if (!Array.isArray(saved.plan.variants) || !saved.plan.variants.length) throw new Error('Invalid variants');
        const variants = saved.plan.variants.map(v => {
          if (!Array.isArray(v?.sessions) || !v.sessions.length) throw new Error('Invalid sessions');
          return { name: String(v.name || ''), lessonCount: v.sessions.length };
        });
        if (ctx.user.role === 'admin') summaries.set(row.key, { status: saved.published ? 'published' : 'draft', variants });
      } catch {
        if (ctx.user.role === 'admin') summaries.set(row.key, { status: 'invalid', variants: [] });
      }
    }
  }
  json(res, 200, { programs: rows.map(p => ({
    ...programWithMeta(p),
    ...(curricula.has(`course_plan:${p.id}`) ? { curriculum: curricula.get(`course_plan:${p.id}`) } : {}),
    ...(ctx.user.role === 'admin' ? { courseSummary: summaries.get(`course_plan:${p.id}`) || { status: 'none', variants: [] } } : {}),
  })) });
});

route('GET', /^\/api\/programs\/(\d+)$/, 'teacher', async (req, res, ctx) => {
  const program = await one(`${PROGRAM_SELECT} WHERE p.id = $1`, [Number(ctx.params[0])]);
  if (!program) return notFound(res);
  // 회수 스위치 1: 비공개 프로그램은 교사에게 즉시 차단
  if (ctx.user.role !== 'admin' && !program.published) return forbidden(res, '비공개 처리된 프로그램입니다.');
  const courseRow = await one('SELECT value FROM settings WHERE key=$1', [`course_plan:${program.id}`]);
  let curriculum = {};
  try { curriculum = programCurriculum(courseEdition(courseRow && JSON.parse(courseRow.value), ctx.user.role === 'admin'), ctx.user.role); } catch { /* Malformed legacy metadata does not break the program. */ }
  const links = await q('SELECT * FROM program_links WHERE program_id = $1 ORDER BY position, id', [program.id]);
  const files = await q(`SELECT id, program_id, lesson_id, name, mime, size, downloadable, ${TS('created_at')} AS created_at FROM program_files WHERE program_id = $1 ORDER BY id`, [program.id]);
  const lessons = await q('SELECT * FROM lessons WHERE program_id = $1 ORDER BY position, id', [program.id]);
  // 보드 스코핑: 교사는 자기가 만든 반 보드만, 관리자는 전체
  const boardWhere = ctx.user.role === 'admin' ? '' : 'AND b.created_by = $2';
  const boardParams = ctx.user.role === 'admin' ? [program.id] : [program.id, ctx.user.id];
  const boardRows = await q(
    `SELECT b.id, b.title, b.code, b.is_open, b.created_by, ${TS('b.created_at')} AS created_at,
       (SELECT count(*)::int FROM board_posts p WHERE p.board_id = b.id AND p.hidden = false) AS post_count
     FROM boards b WHERE b.program_id = $1 ${boardWhere} ORDER BY b.id DESC`, boardParams);
  const boards = await accessibleSchoolBoards(res, ctx.user, boardRows);
  if (!boards) return;
  json(res, 200, { program: { ...programWithMeta(program), ...curriculum }, links, files, lessons, boards });
});

// Keep the last published edition at the top level: board snapshots and the
// teacher classification query read only that edition. A draft is admin-only.
function courseEdition(value, editing) {
  if (!value) return {revision:null, plan:null};
  if (editing && value.draft) return value.draft;
  if (editing && !value.published) return value;
  if (value.published !== true) return {revision:null, plan:null};
  return {revision:value.revision, published:true, plan:value.plan};
}

route('GET', /^\/api\/programs\/(\d+)\/course-plan$/, 'teacher', async (req,res,ctx) => {
  const program = await one('SELECT id,published FROM programs WHERE id=$1', [ctx.params[0]]);
  if (!program) return notFound(res);
  const admin = ctx.user.role === 'admin';
  if (!admin && !program.published) return forbidden(res,'비공개 처리된 프로그램입니다.');
  const query = new URL(req.url || '/', 'http://internal').searchParams;
  const previous = query.get('previous') === '1';
  if (previous && !admin) return forbidden(res);
  const key = previous ? `course_plan:previous:${program.id}` : `course_plan:${program.id}`;
  const row = await one('SELECT value FROM settings WHERE key=$1', [key]);
  const stored = row && JSON.parse(row.value);
  const editing = admin && query.get('published') !== '1';
  const result = courseEdition(stored, editing);
  if (editing && stored?.hasPrevious) result.hasPrevious = true;
  if (previous && stored?.info) result.info = stored.info;
  json(res,200,result);
});

async function putCourseDocument(c,key,document) {
  // In tenant mode the view upserts through INSTEAD OF INSERT only.
  const value = JSON.stringify(document);
  await c.q('INSERT INTO settings (key,value) VALUES ($1,$2)' +
    (ACADEMY_ID ? '' : ' ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value'),[key,value]);
  const row = await c.one('SELECT value FROM settings WHERE key=$1',[key]);
  const saved = row && JSON.parse(row.value);
  if (saved?.revision !== document.revision || saved?.draft?.revision !== document.draft?.revision) {
    throw new Error('수업 구성 저장 내용을 확인할 수 없습니다.');
  }
}

route('PUT', /^\/api\/programs\/(\d+)\/course-plan$/, 'admin', async (req,res,ctx) => {
  const program = await one('SELECT id FROM programs WHERE id=$1', [ctx.params[0]]);
  if (!program) return notFound(res);
  if (await refuseInboxProgram(res, program.id)) return;
  const key = `course_plan:${program.id}`, editing = ctx.body?.info, publish = ctx.body?.publish === true;
  if (editing !== undefined && (typeof editing?.title !== 'string' || !editing.title.trim() ||
      editing.title.length > 200 || typeof editing.description !== 'string')) {
    return badRequest(res, '수업명과 수업 소개를 확인하세요.');
  }
  const info = editing ? {title:editing.title.trim(),description:editing.description.trim()} : null;
  let result;
  try {
    result = await transaction(async c => {
      await c.q('SELECT pg_advisory_xact_lock(hashtext($1))',[key]);
      const row = await c.one('SELECT value FROM settings WHERE key=$1',[key]);
      const stored = row && JSON.parse(row.value);
      if (ctx.body?.revision !== courseEdition(stored,true).revision) {
        return {status:409,error:'다른 화면에서 수정되었습니다. 새로고침 후 다시 확인하세요.'};
      }
      const current = await c.one('SELECT id,title,description FROM programs WHERE id=$1',[program.id]);
      if (!current) return {status:404,error:'수업을 찾을 수 없습니다.'};
      const lessonIds = (await c.q('SELECT id FROM lessons WHERE program_id=$1',[program.id])).map(x=>x.id);
      const fileIds = (await c.q('SELECT id FROM program_files WHERE program_id=$1',[program.id])).map(x=>x.id);
      const author = require('./course-plan');
      const plan = author.normalize(ctx.body?.plan,{lessonIds,fileIds});
      const issues = author.issues(plan);
      if (publish && issues.length) return {status:400,error:issues.slice(0,6).join(' / ')};
      const saved = {revision:crypto.randomUUID(),plan,published:publish};
      if (!publish && info) saved.info = info;
      const prior = courseEdition(stored,false);
      const hasPrevious = !!stored?.hasPrevious || (publish && !!prior.plan);
      if (publish && prior.plan) {
        await putCourseDocument(c,`course_plan:previous:${program.id}`,{
          ...prior,info:{title:current.title,description:current.description}
        });
      }
      const next = !publish && prior.plan ? {...prior,draft:saved} : saved;
      await putCourseDocument(c,key,{...next,hasPrevious});
      // Title, description and visibility must never leak out of a draft or commit separately.
      if (publish && info) {
        await c.q('UPDATE programs SET title = $1 WHERE id = $2',[info.title,program.id]);
        await c.q('UPDATE programs SET description = $1 WHERE id = $2',[info.description,program.id]);
        await c.q('UPDATE programs SET published = $1 WHERE id = $2',[true,program.id]);
        await c.q('UPDATE programs SET updated_at = now() WHERE id = $1',[program.id]);
      }
      return {...saved,hasPrevious,issues};
    });
  } catch (e) {
    if (e.status === 400) return badRequest(res,e.message);
    throw e;
  }
  if (result.error) return json(res,result.status,{error:result.error});
  await log(ctx.user,'course_plan_saved',`program=${program.id} published=${publish}`,req);
  json(res,200,result);
});

// ================= 차시 =================
route('POST', /^\/api\/programs\/(\d+)\/lessons$/, 'admin', async (req, res, ctx) => {
  const program = await one('SELECT * FROM programs WHERE id = $1', [Number(ctx.params[0])]);
  if (!program) return notFound(res);
  if (await refuseInboxProgram(res, program.id)) return;
  const title = String(ctx.body?.title || '').trim().slice(0, 100);
  if (!title) return badRequest(res, '차시 이름을 입력하세요.');
  const topic = lessonTopic(ctx.body?.topic);
  // 전환 모드(ACADEMY_ID): lessons 는 외부에서 관리하는 hub 뷰라 topic 컬럼이 없다 — 이름만 저장하고 주제는 거절한다
  if (ACADEMY_ID && topic) return badRequest(res, '이 배포에서는 차시 주제를 아직 저장할 수 없습니다. 이름만 입력하세요.');
  const max = await one('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM lessons WHERE program_id = $1', [program.id]);
  const r = ACADEMY_ID
    ? await one('INSERT INTO lessons (program_id, position, title) VALUES ($1, $2, $3) RETURNING id', [program.id, max.p, title])
    : await one('INSERT INTO lessons (program_id, position, title, topic) VALUES ($1, $2, $3, $4) RETURNING id', [program.id, max.p, title, topic]);
  await log(ctx.user, 'lesson_created', `program=${program.id} title=${title}`, req);
  json(res, 200, { ok: true, id: r.id });
});

route('PATCH', /^\/api\/lessons\/(\d+)$/, 'admin', async (req, res, ctx) => {
  const lesson = await one('SELECT * FROM lessons WHERE id = $1', [Number(ctx.params[0])]);
  if (!lesson) return notFound(res);
  if (await refuseInboxProgram(res, lesson.program_id)) return;
  if (ctx.body?.title !== undefined && String(ctx.body.title).trim()) {
    await q('UPDATE lessons SET title = $1 WHERE id = $2', [String(ctx.body.title).trim().slice(0, 100), lesson.id]);
  }
  if (ctx.body?.topic !== undefined) {
    if (ACADEMY_ID) return badRequest(res, '이 배포에서는 차시 주제를 아직 저장할 수 없습니다.');
    await q('UPDATE lessons SET topic = $1 WHERE id = $2', [lessonTopic(ctx.body.topic), lesson.id]);
  }
  json(res, 200, { ok: true });
});

// 차시 삭제 — 소속 링크·파일은 공통 자료로 승격(SET NULL), 삭제되지 않음
route('DELETE', /^\/api\/lessons\/(\d+)$/, 'admin', async (req, res, ctx) => {
  const lesson = await one('SELECT * FROM lessons WHERE id = $1', [Number(ctx.params[0])]);
  if (!lesson) return notFound(res);
  if (await refuseInboxProgram(res, lesson.program_id)) return;
  await q('DELETE FROM lessons WHERE id = $1', [lesson.id]);
  await log(ctx.user, 'lesson_deleted', `id=${lesson.id} title=${lesson.title}`, req);
  json(res, 200, { ok: true });
});

// 차시 순서 전체 교체 (배열 순서 = 표시 순서)
route('PUT', /^\/api\/programs\/(\d+)\/lessons-order$/, 'admin', async (req, res, ctx) => {
  const program = await one('SELECT * FROM programs WHERE id = $1', [Number(ctx.params[0])]);
  if (!program) return notFound(res);
  if (await refuseInboxProgram(res, program.id)) return;
  const ids = Array.isArray(ctx.body?.ids) ? ctx.body.ids.map(Number) : null;
  if (!ids) return badRequest(res, 'ids 배열이 필요합니다.');
  for (const [i, id] of ids.entries()) {
    await q('UPDATE lessons SET position = $1 WHERE id = $2 AND program_id = $3', [i, id, program.id]);
  }
  json(res, 200, { ok: true });
});

route('POST', /^\/api\/programs$/, 'admin', async (req, res, ctx) => {
  const { title, category, grade, description } = ctx.body || {};
  if (!title || !String(title).trim()) return badRequest(res, '제목을 입력하세요.');
  const r = await one(
    'INSERT INTO programs (title, category, grade, description) VALUES ($1, $2, $3, $4) RETURNING id',
    [String(title).trim(), String(category || '').trim().slice(0, 50), String(grade || '').trim().slice(0, 10), String(description || '').trim()]
  );
  await log(ctx.user, 'program_created', `id=${r.id} title=${title}`, req);
  json(res, 200, { ok: true, id: r.id });
});

route('PATCH', /^\/api\/programs\/(\d+)$/, 'admin', async (req, res, ctx) => {
  const program = await one('SELECT * FROM programs WHERE id = $1', [Number(ctx.params[0])]);
  if (!program) return notFound(res);
  if (await refuseInboxProgram(res, program.id)) return;
  const { title, category, grade, description, published, sort_order } = ctx.body || {};
  if (title !== undefined && String(title).trim()) {
    await q('UPDATE programs SET title = $1 WHERE id = $2', [String(title).trim(), program.id]);
  }
  if (category !== undefined) {
    await q('UPDATE programs SET category = $1 WHERE id = $2', [String(category).trim().slice(0, 50), program.id]);
  }
  if (grade !== undefined) {
    await q('UPDATE programs SET grade = $1 WHERE id = $2', [String(grade).trim().slice(0, 10), program.id]);
  }
  if (description !== undefined) {
    await q('UPDATE programs SET description = $1 WHERE id = $2', [String(description).trim(), program.id]);
  }
  if (published !== undefined) {
    // 회수 스위치 1: 즉시 비공개 — 다음 요청부터 교사 목록·상세·다운로드가 모두 차단된다
    await q('UPDATE programs SET published = $1 WHERE id = $2', [!!published, program.id]);
  }
  if (sort_order !== undefined && Number.isInteger(Number(sort_order))) {
    await q('UPDATE programs SET sort_order = $1 WHERE id = $2', [Number(sort_order), program.id]);
  }
  await q('UPDATE programs SET updated_at = now() WHERE id = $1', [program.id]);
  await log(ctx.user, 'program_updated', `id=${program.id} ${JSON.stringify(ctx.body).slice(0, 200)}`, req);
  json(res, 200, { ok: true });
});

route('DELETE', /^\/api\/programs\/(\d+)$/, 'admin', async (req, res, ctx) => {
  const program = await one('SELECT * FROM programs WHERE id = $1', [Number(ctx.params[0])]);
  if (!program) return notFound(res);
  // 반 제출함 프로그램을 지우면 모든 반의 제출함(아이들 사진)이 한꺼번에 사라진다
  if (await refuseInboxProgram(res, program.id)) return;
  // Program deletion cascades into student boards, so content-admin access alone
  // must not remove another school's submissions.
  const boards = await q('SELECT id FROM boards WHERE program_id=$1', [program.id]);
  for (const board of boards) if (!await requireSchoolBoard(res, ctx.user, board)) return;
  let files;
  try {
    files = await transaction(async c => {
      const current = await c.one('SELECT id FROM programs WHERE id=$1 FOR UPDATE', [program.id]);
      if (!current) throw Object.assign(new Error('프로그램을 찾을 수 없습니다.'), {status:404});
      // A submission holds SHARE locks on both rows through its snapshot commit.
      // Parent locking also prevents a new board from appearing during deletion.
      const lockedBoards = await c.q('SELECT id FROM boards WHERE program_id=$1 ORDER BY id FOR UPDATE', [program.id]);
      // Reject boards created after the earlier authorization pass; retry will
      // authorize their school without acquiring another Hub pool connection.
      const authorized = new Set(boards.map(board => String(board.id)));
      if (lockedBoards.some(board => !authorized.has(String(board.id)))) throw Object.assign(new Error('수업 구성이 변경되었습니다. 다시 확인한 뒤 삭제하세요.'), {status:409});
      const pending = await noPendingCareer(c, lockedBoards.map(board => board.id), ctx.user);
      const originals = storage.storageEnabled ? await c.q('SELECT storage_path FROM program_files WHERE program_id=$1', [program.id]) : [];
      originals.push(...await boardAttachmentPaths(c, lockedBoards.map(board => board.id)));
      await purgeBoardSettings(c, lockedBoards.map(board => board.id));
      await c.q('DELETE FROM programs WHERE id=$1', [program.id]);
      return { originals, pending };
    });
  } catch (error) { return json(res,error.status || 503,{error:error.status ? error.message : '프로그램 삭제를 완료하지 못했습니다.'}); }
  // Career archives are separate; ordinary files are removed only after commit.
  for (const file of files.originals) await storage.removeObject(file.storage_path);
  await log(ctx.user, 'program_deleted', `id=${program.id} title=${program.title} careerPending=${files.pending}`, req);
  json(res, 200, { ok: true });
});

// Stable link IDs are referenced by board_items. Saving a reordered list must
// not withdraw classroom access, or grant a new URL to a previously shared ID.
const COURSE_LINKS = 'SELECT id,lesson_id,position,kind,label,url FROM program_links WHERE program_id=$1 ORDER BY position,id';
const LINK_RECORDS = 'jsonb_to_recordset($2::jsonb) AS x(id bigint,lesson_id bigint,position int,kind text,label text,url text)';
function sameLink(a,b) {
  return !!a && String(a.lesson_id ?? '') === String(b.lesson_id ?? '') &&
    a.kind === b.kind && a.label === b.label && a.url === b.url;
}
route('PUT', /^\/api\/programs\/(\d+)\/links$/, 'admin', async (req, res, ctx) => {
  const program = await one('SELECT * FROM programs WHERE id = $1', [ctx.params[0]]);
  if (!program) return notFound(res);
  if (await refuseInboxProgram(res, program.id)) return;
  const links = ctx.body?.links, previous = ctx.body?.previous;
  if (!Array.isArray(links)) return badRequest(res,'links 배열이 필요합니다.');
  if (links.length > 500) return badRequest(res,'한 과정에는 링크를 500개까지 등록할 수 있습니다.');
  const cleaned = [];
  for (const [position,l] of links.entries()) {
    if (!l || typeof l !== 'object') return badRequest(res,'링크 형식을 확인하세요.');
    const kind = ['link','aiapp','video'].includes(l.kind) ? l.kind : 'link';
    const id = materialId(l.id), lesson_id = materialId(l.lesson_id);
    if ((l.id != null && !id) || (l.lesson_id != null && !lesson_id)) return badRequest(res,'링크와 차시 번호를 확인하세요.');
    let url;
    try { url = require('./course-plan').safeUrl(l.url); }
    catch(e) { if (e.status === 400) return badRequest(res,`${position+1}번째 링크 · ${e.message}`); throw e; }
    if (!url) return badRequest(res,'링크 주소를 입력하세요.');
    cleaned.push({id,lesson_id,position,kind,label:String(l.label || '').trim().slice(0,100),url});
  }
  const result = await transaction(async c => {
    await c.q('SELECT pg_advisory_xact_lock(hashtext($1))',[`program-links:${program.id}`]);
    const old = await c.q(COURSE_LINKS,[program.id]);
    const stale = {error:'다른 화면에서 자료가 변경됐습니다. 새로고침 후 다시 확인하세요.'};
    if (previous !== undefined && (!Array.isArray(previous) || previous.length !== old.length ||
        old.some((l,i)=>!sameLink(previous[i],l) || String(previous[i].id) !== String(l.id)))) return stale;
    const lessons = new Set((await c.q('SELECT id FROM lessons WHERE program_id = $1',[program.id])).map(l=>String(l.id)));
    const remaining = new Map(old.map(l=>[String(l.id),l]));
    const changes = [], additions = [], reassigned = [];
    for (const l of cleaned) {
      if (l.lesson_id && !lessons.has(l.lesson_id)) return {error:'이 과정의 차시를 선택하세요.'};
      // Older clients didn't send IDs. Reuse exact matches, never guess by position.
      if (!l.id && previous === undefined) {
        const match = [...remaining.values()].find(x=>sameLink(l,x));
        if (match) l.id = String(match.id);
      }
      if (!l.id) { additions.push(l); continue; }
      const prior = remaining.get(l.id);
      if (!prior) return stale;
      remaining.delete(l.id);
      if (prior.url !== l.url) reassigned.push(l.id);
      if (!sameLink(l,prior) || Number(prior.position) !== l.position) changes.push(l);
    }
    const removed = [...remaining.keys()];
    if (removed.length && previous === undefined) return stale;
    const protectedIds = removed.concat(reassigned);
    if (protectedIds.length && await c.one('SELECT 1 FROM board_items WHERE link_id = ANY($1::bigint[]) LIMIT 1',[protectedIds])) {
      return {error:'반에서 공유 중인 자료가 있습니다. 주소 변경이나 삭제 전에 해당 자료의 공유를 해제하세요.'};
    }
    if (removed.length) await c.q('DELETE FROM program_links WHERE program_id=$1 AND id=ANY($2::bigint[])',[program.id,removed]);
    if (changes.length) await c.q(`UPDATE program_links p SET lesson_id=x.lesson_id,position=x.position,kind=x.kind,label=x.label,url=x.url
      FROM ${LINK_RECORDS} WHERE p.program_id=$1 AND p.id=x.id`,[program.id,JSON.stringify(changes)]);
    if (additions.length) await c.q(`INSERT INTO program_links (program_id,lesson_id,position,kind,label,url)
      SELECT $1,x.lesson_id,x.position,x.kind,x.label,x.url FROM ${LINK_RECORDS}`,[program.id,JSON.stringify(additions)]);
    const saved = await c.q(COURSE_LINKS,[program.id]);
    if (saved.length !== cleaned.length || cleaned.some((l,i)=>!sameLink(l,saved[i]) ||
        (l.id && l.id !== String(saved[i].id)) || Number(saved[i].position) !== i)) {
      throw new Error('자료 연결을 확인할 수 없어 변경사항을 취소합니다.');
    }
    await c.q('UPDATE programs SET updated_at = now() WHERE id = $1',[program.id]);
    return {ok:true,count:saved.length,links:saved};
  });
  if (result.error) return json(res,409,result);
  await log(ctx.user, 'program_links_updated', `id=${program.id} 링크 ${cleaned.length}개`, req);
  json(res,200,result);
});

// ================= 첨부파일 (Supabase 서명 업로드 3단계) =================
// 확장자 허용 목록 — 파일명에서 판별 (브라우저 mime은 hwp 등에서 부정확)
// html은 "실행형 웹앱"으로 취급 — 교사 화면에서 새 탭으로 바로 실행된다
const FILE_EXT_RE = /\.(pdf|ppt|pptx|doc|docx|xls|xlsx|hwp|hwpx|zip|png|jpg|jpeg|webp|gif|html|htm)$/i;
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB

// 1) 서명 업로드 URL 발급 — 브라우저가 이 URL로 파일을 직접 PUT (Vercel 4.5MB 한도 우회)
route('POST', /^\/api\/programs\/(\d+)\/file-sign$/, 'admin', async (req, res, ctx) => {
  if (!storage.storageEnabled) return badRequest(res, '파일 저장소가 설정되지 않았습니다. (SUPABASE_URL/SERVICE_KEY)');
  const program = await one('SELECT * FROM programs WHERE id = $1', [Number(ctx.params[0])]);
  if (!program) return notFound(res);
  if (await refuseInboxProgram(res, program.id)) return;
  const name = String(ctx.body?.name || '').trim();
  const ext = FILE_EXT_RE.exec(name);
  if (!name || !ext) return badRequest(res, '허용되지 않는 파일 형식입니다. (pdf/ppt/doc/hwp/zip/이미지)');
  const size = Number(ctx.body?.size || 0);
  if (!size || size > MAX_FILE_SIZE) return badRequest(res, '파일은 100MB 이하여야 합니다.');
  const rand = crypto.randomBytes(8).toString('hex');
  const path = `program${program.id}/${Date.now()}-${rand}.${ext[1].toLowerCase()}`;
  try {
    const { uploadUrl } = await storage.createSignedUpload(path);
    json(res, 200, { uploadUrl, path });
  } catch (e) {
    json(res, 502, { error: String(e.message).slice(0, 200) });
  }
});

// 2) 업로드 완료 확인 → 파일 등록
route('POST', /^\/api\/programs\/(\d+)\/file-confirm$/, 'admin', async (req, res, ctx) => {
  if (!storage.storageEnabled) return badRequest(res, '파일 저장소가 설정되지 않았습니다.');
  const program = await one('SELECT * FROM programs WHERE id = $1', [Number(ctx.params[0])]);
  if (!program) return notFound(res);
  if (await refuseInboxProgram(res, program.id)) return;
  const path = String(ctx.body?.path || '');
  const name = String(ctx.body?.name || '').trim().slice(0, 200);
  const mime = String(ctx.body?.mime || 'application/octet-stream').slice(0, 100);
  const size = Number(ctx.body?.size || 0);
  if (!path.startsWith(`program${program.id}/`) || !name) return badRequest(res, '잘못된 요청입니다.');
  let lessonId = null;
  if (ctx.body?.lesson_id) {
    const lesson = await one('SELECT id FROM lessons WHERE id = $1 AND program_id = $2', [Number(ctx.body.lesson_id), program.id]);
    if (lesson) lessonId = lesson.id;
  }
  const f = await require('./db').transaction(async c => {
    await c.q('SELECT pg_advisory_xact_lock(hashtext($1))',[`file-confirm:${program.id}:${path}`]);
    const existing = await c.one('SELECT id,name,mime,size FROM program_files WHERE program_id=$1 AND storage_path=$2',[program.id,path]);
    if (existing) {
      if (existing.name !== name || existing.mime !== mime || Number(existing.size) !== size) return {conflict:true};
      return existing;
    }
    return c.one('INSERT INTO program_files (program_id, lesson_id, name, mime, size, storage_path, downloadable) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
      [program.id,lessonId,name,mime,size,path,!!ctx.body?.downloadable]);
  });
  if (f.conflict) return json(res,409,{error:'이미 등록한 파일 정보와 다릅니다.'});
  await q('UPDATE programs SET updated_at = now() WHERE id = $1', [program.id]);
  await log(ctx.user, 'file_uploaded', `program=${program.id} name=${name}`, req);
  json(res, 200, { ok: true, id: f.id });
});

// 파일 접근 공통 확인: 존재 + (교사면) 소속 프로그램 공개 여부
async function fileForViewer(ctx) {
  const f = await one('SELECT * FROM program_files WHERE id = $1', [Number(ctx.params[0])]);
  if (!f) return { error: 404 };
  const program = await one('SELECT * FROM programs WHERE id = $1', [f.program_id]);
  if (!program) return { error: 404 };
  if (ctx.user.role !== 'admin' && !program.published) return { error: 403 };
  return { f };
}

// 3) 다운로드: 공개 확인 + 보기 전용 차단 → 단기(10분) 서명 URL로 302
route('GET', /^\/api\/files\/(\d+)\/download$/, 'teacher', async (req, res, ctx) => {
  const { f, error } = await fileForViewer(ctx);
  if (error === 404) return notFound(res);
  if (error === 403) return forbidden(res, '비공개 처리된 프로그램의 자료입니다.');
  // 보기 전용 파일은 교사 다운로드 차단 (관리자는 원본 관리 주체라 항상 허용)
  if (ctx.user.role !== 'admin' && !f.downloadable) return forbidden(res, '보기 전용 자료입니다. 화면에서 열람만 할 수 있습니다.');
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  try {
    const url = await storage.createSignedDownload(f.storage_path, { downloadName: f.name });
    await log(ctx.user, 'file_downloaded', `id=${f.id} name=${f.name}`, req);
    res.writeHead(302, { Location: url, 'Cache-Control': 'private, no-store' });
    res.end();
  } catch {
    json(res, 502, { error: '파일을 불러올 수 없습니다.' });
  }
});

// 4) 열람(보기 전용): 60초짜리 inline 서명 URL을 JSON으로 — 뷰어가 iframe/img로 표시
route('GET', /^\/api\/files\/(\d+)\/view$/, 'teacher', async (req, res, ctx) => {
  const { f, error } = await fileForViewer(ctx);
  if (error === 404) return notFound(res);
  if (error === 403) return forbidden(res, '비공개 처리된 프로그램의 자료입니다.');
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  try {
    const url = await storage.createSignedDownload(f.storage_path, { ttl: 60 });
    await log(ctx.user, 'file_viewed', `id=${f.id} name=${f.name}`, req);
    json(res, 200, { url, mime: f.mime, name: f.name });
  } catch {
    json(res, 502, { error: '파일을 불러올 수 없습니다.' });
  }
});

// 5) 실행(HTML 웹앱): 공개 확인 후 서버가 직접 text/html로 응답 — 새 탭에서 웹앱처럼 실행
// 저장소 리다이렉트를 쓰지 않는 이유: 저장 시 mime이 잘못 기록되면 소스가 텍스트로
// 노출되고 한글이 깨진다. 우리 서버가 charset까지 지정해 내려주면 항상 렌더링된다.
route('GET', /^\/api\/files\/(\d+)\/open$/, 'teacher', async (req, res, ctx) => {
  const { f, error } = await fileForViewer(ctx);
  if (error === 404) return notFound(res);
  if (error === 403) return forbidden(res, '비공개 처리된 프로그램의 자료입니다.');
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  const isHtml = /\.html?$/i.test(f.name) || f.mime === 'text/html';
  try {
    const url = await storage.createSignedDownload(f.storage_path, { ttl: 600 });
    if (isHtml && Number(f.size || 0) <= 3_500_000) { // Vercel 응답 한도(4.5MB) 내에서 직접 서빙
      const r = await fetch(url);
      if (!r.ok) throw new Error('storage fetch failed');
      const html = await injectLessonVideo(Buffer.from(await r.arrayBuffer()).toString('utf-8'), f.program_id);
      await log(ctx.user, 'file_opened', `id=${f.id} name=${f.name}`, req);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        // 유튜브 임베드는 출처(origin)를 확인해 재생을 허용하므로 no-referrer면 오류 153이 난다.
        // origin만 전송(경로·서명 URL은 미노출)해 프라이버시와 재생을 모두 지킨다.
        'Referrer-Policy': 'strict-origin-when-cross-origin',
      });
      return res.end(Buffer.from(html, 'utf-8'));
    }
    await log(ctx.user, 'file_opened', `id=${f.id} name=${f.name}`, req);
    res.writeHead(302, { Location: url, 'Cache-Control': 'private, no-store' });
    res.end();
  } catch {
    json(res, 502, { error: '파일을 불러올 수 없습니다.' });
  }
});

// 파일별 다운로드 허용 토글
route('PATCH', /^\/api\/files\/(\d+)$/, 'admin', async (req, res, ctx) => {
  const f = await one('SELECT * FROM program_files WHERE id = $1', [Number(ctx.params[0])]);
  if (!f) return notFound(res);
  if (ctx.body?.downloadable !== undefined) {
    await q('UPDATE program_files SET downloadable = $1 WHERE id = $2', [!!ctx.body.downloadable, f.id]);
  }
  if (ctx.body?.lesson_id !== undefined) {
    let lessonId = null;
    if (ctx.body.lesson_id) {
      const lesson = await one('SELECT id FROM lessons WHERE id = $1 AND program_id = $2', [Number(ctx.body.lesson_id), f.program_id]);
      if (!lesson) return badRequest(res, '이 프로그램의 차시가 아닙니다.');
      lessonId = lesson.id;
    }
    await q('UPDATE program_files SET lesson_id = $1 WHERE id = $2', [lessonId, f.id]);
  }
  await log(ctx.user, 'file_updated', `id=${f.id} ${JSON.stringify(ctx.body).slice(0, 100)}`, req);
  json(res, 200, { ok: true });
});

route('DELETE', /^\/api\/files\/(\d+)$/, 'admin', async (req, res, ctx) => {
  const f = await one('SELECT * FROM program_files WHERE id = $1', [Number(ctx.params[0])]);
  if (!f) return notFound(res);
  await storage.removeObject(f.storage_path); // 원본 소멸 — 버킷에서 즉시 삭제
  await q('DELETE FROM program_files WHERE id = $1', [f.id]);
  await log(ctx.user, 'file_deleted', `id=${f.id} name=${f.name}`, req);
  json(res, 200, { ok: true });
});

// ================= 내 도구함 (재사용 웹앱 · 웹사이트 주소) =================
// 수업(프로그램)과 별개로 보관. 수업 편집에서 골라 붙인다 — 웹앱은 /api/tools/:id/open 링크로,
// 웹사이트는 주소를 그대로 복사한 보통 링크로 붙는다.
const TOOL_EXT_RE = /\.(html?|htm)$/i;
// 웹사이트 주소(패들렛·캔바·오토드로우 등)도 같은 tools 표에 담는다. 칸(kind·url)을 늘리지 않고
// mime 을 표식으로 쓴다: SITE_MIME 이면 size=0, storage_path 는 저장소 경로가 아니라 그 주소다.
// 전환 모드(ACADEMY_ID)에서는 lib/db.js 의 DDL 이 돌지 않아 새 칸을 만들어도 프로덕션에는 없다.
// 넣는 칸도 웹앱 등록(confirm)과 똑같은 조합이라 전환 모드 뷰가 그대로 받는다.
const SITE_MIME = 'text/uri-list';
const isSiteTool = (t) => t?.mime === SITE_MIME;

// 웹사이트 주소 검사. 수업 링크 저장(PUT /links)과 같은 규칙(URL_RE — https 만, 빈칸·꺾쇠·따옴표 불가)에
// 길이·제어문자·URL 해석을 더한다. 고른 주소는 수업 링크로 그대로 복사되므로 링크 저장에서도 통과해야 한다.
function siteUrl(value) {
  const url = String(value ?? '').trim();
  if (!url) return { error: '웹사이트 주소를 입력하세요.' };
  if (url.length > 2000) return { error: '주소가 너무 깁니다. 2000자 이하로 넣어 주세요.' };
  if (/[\u0000-\u001f\u007f\s]/.test(url)) return { error: '주소 안에 빈칸이나 줄바꿈이 있습니다. 주소만 정확히 붙여 넣어 주세요.' };
  let parsed;
  try { parsed = new URL(url); } catch { parsed = null; }
  if (!parsed || parsed.protocol !== 'https:' || !URL_RE.test(url) || !parsed.hostname) {
    return { error: '웹사이트 주소는 https:// 로 시작해야 합니다. (http:// 나 javascript: 같은 주소는 받지 않습니다)' };
  }
  if (parsed.username || parsed.password) return { error: '주소에 아이디·비밀번호를 넣을 수 없습니다.' };
  return { url, host: parsed.hostname };
}

// 목록에 내보내는 모양. 웹앱의 저장소 경로는 내보내지 않는다(서명 없이는 못 쓰지만 굳이 알릴 이유가 없다).
function publicTool({ storage_path, ...t }) {
  return isSiteTool(t) ? { ...t, kind: 'site', url: storage_path } : { ...t, kind: 'app' };
}

// 목록 — 관리자 도구함 화면 + 수업에 붙이는 피커. 관리자끼리 공용.
route('GET', /^\/api\/tools$/, 'admin', async (req, res, ctx) => {
  // 관리자가 둘 이상이면(원장·부원장) 서로의 웹앱을 못 보고 수업에 붙이지도 못했다.
  // LEFT JOIN 이라 올린 계정이 지워진 웹앱(created_by IS NULL)도 목록에 나온다 —
  // 예전에는 그런 항목이 누구에게도 안 보이면서 지울 수도 없었다.
  const rows = await q(
    `SELECT t.id, t.title, t.description, t.size, t.mime, t.storage_path, t.created_at,
            u.name AS owner_name, (t.created_by = $1) AS mine
       FROM tools t LEFT JOIN users u ON u.id = t.created_by
      ORDER BY t.id DESC`, [ctx.user.id]);
  json(res, 200, { tools: rows.map(publicTool) });
});

// 반에 도구를 고르는 피커용 읽기 전용 목록 — 교사도 본다. GET /api/tools 는 관리 화면이라 관리자 전용 그대로.
// 웹앱의 저장소 경로·올린 사람은 싣지 않는다.
route('GET', /^\/api\/tool-library$/, 'teacher', async (req, res) => {
  const rows = await q('SELECT id, title, description, mime, storage_path FROM tools ORDER BY id DESC');
  json(res, 200, {
    tools: rows.map((t) => {
      const p = publicTool(t);
      return { id: Number(t.id), title: p.title, description: p.description || '', kind: p.kind, ...(p.kind === 'site' ? { url: p.url } : {}) };
    }),
  });
});

// 웹사이트 주소 추가 — 저장소를 쓰지 않으므로 파일 저장소 설정이 없어도 된다.
route('POST', /^\/api\/tools\/site$/, 'admin', async (req, res, ctx) => {
  const site = siteUrl(ctx.body?.url);
  if (site.error) return badRequest(res, site.error);
  const title = String(ctx.body?.title ?? '').trim().slice(0, 120) || site.host;
  const description = String(ctx.body?.description ?? '').trim().slice(0, 500);
  const t = await one(
    'INSERT INTO tools (title, description, mime, size, storage_path, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [title, description, SITE_MIME, 0, site.url, ctx.user.id]
  );
  await log(ctx.user, 'tool_site_added', `id=${t.id} title=${title} host=${site.host}`, req);
  json(res, 200, { ok: true, id: t.id });
});

// 업로드 1) 서명
route('POST', /^\/api\/tools\/sign$/, 'admin', async (req, res, ctx) => {
  if (!storage.storageEnabled) return badRequest(res, '파일 저장소가 설정되지 않았습니다. (SUPABASE_URL/SERVICE_KEY)');
  const name = String(ctx.body?.name || '').trim();
  if (!name || !TOOL_EXT_RE.test(name)) return badRequest(res, '도구함에는 HTML 웹앱(.html) 파일만 올릴 수 있습니다.');
  const size = Number(ctx.body?.size || 0);
  if (!size || size > MAX_FILE_SIZE) return badRequest(res, '파일은 100MB 이하여야 합니다.');
  const rand = crypto.randomBytes(8).toString('hex');
  const path = `tools/${ctx.user.id}/${Date.now()}-${rand}.html`;
  try {
    const { uploadUrl } = await storage.createSignedUpload(path);
    json(res, 200, { uploadUrl, path });
  } catch (e) {
    json(res, 502, { error: String(e.message).slice(0, 200) });
  }
});

// 업로드 2) 확인 → 등록
route('POST', /^\/api\/tools\/confirm$/, 'admin', async (req, res, ctx) => {
  if (!storage.storageEnabled) return badRequest(res, '파일 저장소가 설정되지 않았습니다.');
  const path = String(ctx.body?.path || '');
  if (!path.startsWith(`tools/${ctx.user.id}/`)) return badRequest(res, '잘못된 요청입니다.');
  const title = String(ctx.body?.title || ctx.body?.name || '웹앱').trim().replace(TOOL_EXT_RE, '').slice(0, 120) || '웹앱';
  const size = Number(ctx.body?.size || 0);
  const t = await one(
    'INSERT INTO tools (title, description, mime, size, storage_path, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [title, String(ctx.body?.description || '').slice(0, 500), 'text/html', size, path, ctx.user.id]
  );
  await log(ctx.user, 'tool_uploaded', `id=${t.id} title=${title}`, req);
  json(res, 200, { ok: true, id: t.id });
});

// 이름·설명 수정 (웹사이트는 주소도)
route('PATCH', /^\/api\/tools\/(\d+)$/, 'admin', async (req, res, ctx) => {
  // 이름·설명 고치기는 관리자끼리 서로 열어 둔다 (되돌릴 수 있는 변경이다).
  const t = await one('SELECT * FROM tools WHERE id = $1', [Number(ctx.params[0])]);
  if (!t) return notFound(res);
  const title = ctx.body?.title !== undefined ? String(ctx.body.title).trim().slice(0, 120) : t.title;
  if (!title) return badRequest(res, '이름을 입력하세요.');
  const description = ctx.body?.description !== undefined ? String(ctx.body.description).slice(0, 500) : t.description;
  // 주소는 웹사이트 항목만 바꾼다. 웹앱의 storage_path 는 저장소 원본 경로라 화면에서 손대면 안 된다.
  // 이미 수업에 붙인 링크는 고르던 때의 주소를 복사해 둔 것이라, 여기서 바꿔도 그 링크는 그대로다.
  let site = null;
  if (isSiteTool(t) && ctx.body?.url !== undefined) {
    site = siteUrl(ctx.body.url);
    if (site.error) return badRequest(res, site.error);
  }
  if (site && site.url !== t.storage_path) {
    // 주소 먼저 — 실패하면 이름도 그대로 두고 알린다(반쯤 고쳐진 항목을 남기지 않는다).
    try { await q('UPDATE tools SET storage_path = $1 WHERE id = $2', [site.url, t.id]); }
    catch { return json(res, 503, { error: '주소를 바꾸지 못했습니다. 이 항목을 지우고 새 주소로 다시 추가해 주세요.' }); }
  }
  await q('UPDATE tools SET title = $1, description = $2 WHERE id = $3', [title, description, t.id]);
  await log(ctx.user, 'tool_updated', `id=${t.id}${site && site.url !== t.storage_path ? ` host=${site.host}` : ''}`, req);
  json(res, 200, { ok: true });
});

// 삭제 (웹앱은 저장소 원본도 제거 = 붙여 쓰던 링크 즉시 무효 → 회수 스위치)
route('DELETE', /^\/api\/tools\/(\d+)$/, 'admin', async (req, res, ctx) => {
  // 삭제는 좁게 둔다 — 저장소 원본까지 지워서 남이 수업에 붙여 둔 링크가 그 자리에서 죽는다.
  // 올린 사람이 지워진 웹앱(created_by IS NULL)만 예외로 열어 준다. 안 그러면 영영 못 지운다.
  const t = await one('SELECT * FROM tools WHERE id = $1 AND (created_by = $2 OR created_by IS NULL)', [Number(ctx.params[0]), ctx.user.id]);
  if (!t) return notFound(res);
  // 웹사이트의 storage_path 는 주소다. 저장소 삭제에 넘기면 엉뚱한 경로를 지우려 든다.
  if (!isSiteTool(t)) await storage.removeObject(t.storage_path);
  await q('DELETE FROM tools WHERE id = $1', [t.id]);
  await log(ctx.user, 'tool_deleted', `id=${t.id} title=${t.title} owner=${t.created_by ?? '(없음)'}${isSiteTool(t) ? ' kind=site' : ''}`, req);
  json(res, 200, { ok: true });
});

// 도구 실행 응답 — 교사(/api/tools/:id/open)·학생(/api/join-board/:code/tool/:id/open) 공통.
// 웹사이트는 그 주소로 보내고, 웹앱 HTML 은 서버가 직접 text/html 로 내려 준다(교안 발표와 같은 방식).
// opened: 실제로 열어 줄 때만 부른다(교사 경로의 이용 기록). 응답 머리를 쓴 뒤에 부른다 —
// 머리 쓰기가 실패했는데 '열었다'는 기록만 남으면 안 된다. 기록이 실패해도 이미 나간 응답은 그대로 둔다.
async function sendTool(res, t, opened = async () => {}) {
  const afterSend = async () => { try { await opened(); } catch {} };
  if (isSiteTool(t)) {
    const site = siteUrl(t.storage_path); // 저장할 때 검사했지만, 표를 직접 고친 값이 새 나가지 않게 다시 본다
    if (site.error) return notFound(res);
    // 'https://ko.wikipedia.org/wiki/고양이' 처럼 한글이 든 주소를 머리에 그대로 넣으면 Node 가
    // ERR_INVALID_CHAR 로 던져 500 이 난다. new URL().href 는 한글을 %인코딩(도메인은 punycode)한다.
    let location;
    try { location = new URL(site.url).href; } catch { return notFound(res); }
    res.writeHead(302, { Location: location, 'Cache-Control': 'private, no-store' });
    res.end();
    return afterSend();
  }
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  try {
    const url = await storage.createSignedDownload(t.storage_path, { ttl: 600 });
    if (Number(t.size || 0) <= 3_500_000) { // Vercel 응답 한도(4.5MB) 내에서 직접 서빙
      const r = await fetch(url);
      if (!r.ok) throw new Error('storage fetch failed');
      const html = Buffer.from(await r.arrayBuffer()).toString('utf-8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
      });
      res.end(Buffer.from(html, 'utf-8'));
      return afterSend();
    }
    res.writeHead(302, { Location: url, 'Cache-Control': 'private, no-store' });
    res.end();
  } catch {
    return json(res, 502, { error: '파일을 불러올 수 없습니다.' });
  }
  return afterSend();
}

// 실행: 로그인 교사면 열람 가능. 웹사이트 항목은 그 주소로 넘긴다(예전 링크가 있어도 산다).
route('GET', /^\/api\/tools\/(\d+)\/open$/, 'teacher', async (req, res, ctx) => {
  const t = await one('SELECT * FROM tools WHERE id = $1', [Number(ctx.params[0])]);
  if (!t) return notFound(res);
  await sendTool(res, t, () => log(ctx.user, 'tool_opened', `id=${t.id} title=${t.title}`, req));
});

// ================= 학생 활동 보드 (패들렛형) =================
// 학생은 계정 없이 6자리 참여 코드로 접근. 파일 실체는 관리자 소유 비공개 버킷.
const POST_FILE_EXT_RE = /\.(pdf|ppt|pptx|doc|docx|xls|xlsx|hwp|hwpx|png|jpg|jpeg|webp|gif)$/i;
const MAX_POST_FILE_SIZE = 20 * 1024 * 1024; // 20MB

// 로그인 없는 학생 라우트는 디스패처의 킬스위치 게이트를 타지 않으므로 직접 확인
async function siteClosed(res) {
  const s = await getSettings();
  if (!s.site_open) { json(res, 403, { error: 'site_closed', notice: s.site_notice || '' }); return true; }
  return false;
}

function canManageBoard(user, board) {
  return user.role === 'admin' || board.created_by === user.id;
}

// 함께 보는 선생님(담임 등). 수업을 연 사람이 아이디로 더한다. 제출물 보기·받기·인쇄만 —
// 공개·숨김·삭제·설정·명단은 여전히 canManageBoard 만 한다. 수업을 연 사람이 직접 넘겨준 것이라
// 학교 담당자 확인(authorizeSchoolBoard)은 보는 사람에게 다시 요구하지 않는다.
const viewersKey = (boardId) => `sb:viewers:${boardId}`;
function parseViewerIds(value) {
  try {
    const list = JSON.parse(value || '[]');
    return Array.isArray(list) ? [...new Set(list.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : [];
  } catch { return []; }
}
async function boardViewerIds(boardId) {
  const row = await one('SELECT value FROM settings WHERE key = $1', [viewersKey(boardId)]);
  return parseViewerIds(row?.value);
}
async function isBoardViewer(user, board) {
  return (await boardViewerIds(board.id)).includes(Number(user.id));
}
async function saveBoardViewerIds(boardId, ids) {
  const key = viewersKey(boardId);
  if (!ids.length) { await q('DELETE FROM settings WHERE key = $1', [key]); return; }
  const value = JSON.stringify(ids);
  // 전환 모드의 settings 는 뷰라 ON CONFLICT 를 못 쓴다(INSTEAD OF 트리거가 upsert)
  await q(ACADEMY_ID ? 'INSERT INTO settings (key, value) VALUES ($1, $2)'
    : 'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [key, value]);
}

// 반 정보(학교·학년·반). 한 반(보성초 2학년 3반)이 프로그램마다 수업을 따로 열기 때문에
// [내 수업]이 수업을 반별로 묶으려면 수업마다 어느 반인지가 있어야 한다. boards 에 칸을 늘리지 않고
// settings 의 sb:class:<보드> 에 둔다 — 전환 모드(ACADEMY_ID)에서는 boards 가 뷰라 lib/db.js 의
// DDL 이 돌지 않는다. 학교 이름도 함께 둬야 다른 학교의 2학년 3반과 섞이지 않는다.
const classKey = (boardId) => `sb:class:${boardId}`;
const CLASS_FIELDS = ['school', 'grade', 'room'];
// 반 개설(sb:cls:<id>)의 id — crypto.randomBytes(6) 의 16진수 12자. 수업의 sb:class 에 classId 로 붙는다.
const CLASS_ID_RE = /^[0-9a-f]{12}$/;
const validClassId = (v) => (typeof v === 'string' && CLASS_ID_RE.test(v) ? v : null);
function classText(v, max) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
// 화면·예전 값이 '2', 2, '2학년', '초2' 어느 꼴로 와도 1~6 정수로. 그 밖은 null(학년 미정).
function normGrade(v) {
  const m = /^(?:초\s*)?([1-6])\s*(?:학년)?$/.exec(classText(v, 10));
  return m ? Number(m[1]) : null;
}
function normClassInfo(v) {
  return {
    school: classText(v?.school, 40),
    grade: normGrade(v?.grade),
    // '3반'으로 적어도 '3'으로 둔다 — 화면이 '반'을 붙여 보여 준다
    room: classText(classText(v?.room, 40).replace(/반$/, ''), 10),
  };
}
const emptyClassInfo = (info) => !info.school && info.grade === null && !info.room;
// classId 는 '어느 개설 반의 과정인가'. 있을 때만 싣는다 — 반 개설 전 수업의 모양은 예전 그대로다.
// inbox: true 는 그 반의 '반 제출함'(과정이 아니다). 반에 붙은 수업에만 있고, 있을 때만 싣는다.
function parseClassInfo(value) {
  try {
    const raw = JSON.parse(value || 'null');
    const info = normClassInfo(raw);
    const classId = validClassId(raw?.classId);
    if (emptyClassInfo(info) && !classId) return null;
    if (!classId) return info;
    return raw?.inbox === true ? { ...info, classId, inbox: true } : { ...info, classId };
  } catch { return null; }
}
async function boardClassInfo(boardId) {
  const row = await one('SELECT value FROM settings WHERE key=$1', [classKey(boardId)]);
  return parseClassInfo(row?.value);
}
// settings 한 줄 쓰기. 전환 모드의 settings 는 뷰라 ON CONFLICT 를 못 쓴다(INSTEAD OF 트리거가 upsert).
async function saveSbRow(key, value) {
  await q(ACADEMY_ID ? 'INSERT INTO settings (key, value) VALUES ($1, $2)'
    : 'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [key, value]);
}
// 세 칸이 모두 비고 개설 반에도 속하지 않으면 줄을 지운다 — 반 미지정으로 돌아간다
async function saveBoardClassInfo(boardId, info) {
  const key = classKey(boardId);
  const clean = normClassInfo(info);
  const classId = validClassId(info?.classId);
  if (emptyClassInfo(clean) && !classId) { await q('DELETE FROM settings WHERE key = $1', [key]); return; }
  // 반 제출함 표시는 반에 붙어 있을 때만 남긴다(반 칸을 고쳐도 제출함이 과정으로 바뀌지 않게)
  const value = !classId ? clean : (info?.inbox === true ? { ...clean, classId, inbox: true } : { ...clean, classId });
  await saveSbRow(key, JSON.stringify(value));
}
// 이름을 비우고 반만 고르면 '2학년 3반 · AI 교재'. 한 반이 프로그램을 여러 개 열 때 이름 짓는 수고를 던다.
// 학교는 넣지 않는다 — 반별 목록의 묶음 제목에 이미 나온다. public/app.js 의 autoClassTitle() 과 같아야 한다.
function autoBoardTitle(info, programTitle) {
  const room = [info.grade ? `${info.grade}학년` : '', info.room ? `${info.room}반` : ''].filter(Boolean).join(' ');
  return [room, String(programTitle || '').trim()].filter(Boolean).join(' · ').slice(0, 100);
}
// 함께 보기는 넘겨준 선생님의 권한을 빌린 것이다. 그 선생님이 지금은 못 보면(쉬는 계정·지운 계정·
// 학교 권한을 잃음) 함께 보기도 멈춘다 — 넘겨준 쪽이 잃은 권한이 받은 쪽에만 남지 않게.
async function ownerStillAllowed(board) {
  const owner = await one('SELECT id, role, active FROM users WHERE id = $1', [board.created_by]);
  if (!owner || owner.active === false) return false;
  try { await authorizeSchoolBoard(owner, board); return true; } catch { return false; }
}
// 수업을 연 사람·관리자는 예전처럼 학교 확인까지, 함께 보는 선생님은 목록에 있고 넘겨준 사람이 아직 볼 수 있는지.
async function boardAccess(res, user, board) {
  if (canManageBoard(user, board)) return (await requireSchoolBoard(res, user, board)) ? 'manage' : null;
  if (await isBoardViewer(user, board)) {
    if (await ownerStillAllowed(board)) return 'view';
    forbidden(res, '수업을 연 선생님이 지금은 이 수업을 볼 수 없어 함께 보기도 멈췄습니다.');
    return null;
  }
  forbidden(res, '직접 만든 수업이나 함께 보기로 받은 수업만 볼 수 있습니다.');
  return null;
}

async function authorizeSchoolBoard(user, board) {
  // 관리자는 모든 수업을 관리한다. 학교 연결이 끊겼거나(학교가 삭제됨) 학생 계정 연결이
  // 잠시 안 될 때도 관리자가 수업을 못 지우는 일이 없도록 여기서 먼저 통과시킨다.
  if (user?.role === 'admin') return;
  const row = await one('SELECT value FROM settings WHERE key=$1', [`sb:config:${board.id}`]);
  if (!row) return;
  const config = JSON.parse(row.value);
  // School membership remains required when Career recording is switched off.
  if (config?.career?.schoolId) {
    await require('./student-accounts/http').authorizeSchool(user, config.career.schoolId);
  }
}
async function requireSchoolBoard(res, user, board) {
  try { await authorizeSchoolBoard(user, board); return true; }
  catch (error) {
    json(res, error.status || 503, {error: error.status ? error.message : '학교 수업 관리 권한을 확인하지 못했습니다.'});
    return false;
  }
}
async function accessibleSchoolBoards(res, user, boards) {
  const allowed = [];
  for (const board of boards) {
    try { await authorizeSchoolBoard(user, board); allowed.push(board); }
    catch (error) {
      if (error.status === 403) continue;
      json(res, error.status || 503, {error: error.status ? error.message : '학교 수업 관리 권한을 확인하지 못했습니다.'});
      return null;
    }
  }
  return allowed;
}
// 진로기록이 저장되기 전에 제출물이 사라지지 않도록 막는다.
// 관리자는 예외지만 건수는 반드시 세어 이용 기록에 남긴다 — 그냥 건너뛰면 몇 건이
// 사라졌는지 아무도 알 수 없다. 교사에게는 예전처럼 409 로 막는다.
async function noPendingCareer(c, boardIds, user) {
  if (!boardIds.length) return 0;
  const row = await c.one(`WITH career_posts AS MATERIALIZED (SELECT value FROM settings WHERE key ~ '^sb:post:[1-9][0-9]*$' AND left(btrim(value),1)='{')
    SELECT count(*)::int AS pending FROM career_posts WHERE value::jsonb->'career'->>'state'='pending'
    AND value::jsonb->'career'->'payload'->>'session_ref'=ANY($1::text[])`, [boardIds.map(id => `hub-board:${id}`)]);
  const pending = Number(row?.pending) || 0;
  if (pending && user?.role !== 'admin') throw Object.assign(new Error('진로기록 저장 대기 중인 제출물이 있습니다. 저장을 확인한 뒤 수업을 삭제하세요.'), {status:409});
  return pending;
}

// settings 에는 boards 로 향하는 외래키가 없다. 수업만 지우면 그 수업에 딸린
// sb: 행(학생 이름·제출 내용·첨부 경로까지 담긴 sb:post: 포함)이 주인 없이 영원히
// 남는다. 수업 행을 지우기 전에 — board_posts 가 아직 살아 있을 때 — 함께 지운다.
// sb:rate: 는 수업이 아니라 접속 IP 단위라 대상이 아니다.
// 한 제출에 사진이 여러 장 붙는다. 두 번째 장부터는 board_posts 가 아니라 sb:post
// 메타에만 경로가 있으므로, 지우기 전에 양쪽을 함께 읽어 모은다.
async function boardAttachmentPaths(c, boardIds) {
  if (!storage.storageEnabled || !boardIds.length) return [];
  const rows = await c.q(`SELECT p.id, p.file_name, p.mime, p.size, p.storage_path, m.value AS meta
    FROM board_posts p LEFT JOIN settings m ON m.key = 'sb:post:' || p.id::text
    WHERE p.board_id = ANY($1::bigint[])`, [boardIds.map(id => String(id))]);
  return rows.flatMap(r => require('./student-board').storagePathsOf(r.meta, r)).map(storage_path => ({ storage_path }));
}

async function purgeBoardSettings(c, boardIds) {
  if (!boardIds.length) return;
  const ids = boardIds.map(id => String(id));
  await c.q(`DELETE FROM settings WHERE key IN (SELECT 'sb:post:' || id::text FROM board_posts WHERE board_id = ANY($1::bigint[]))`, [ids]);
  const exact = ids.flatMap(id => [`sb:config:${id}`, `sb:viewers:${id}`, `sb:class:${id}`]);
  const prefixes = ids.flatMap(id => ['event', 'session', 'upload'].map(kind => `sb:${kind}:${id}:%`));
  await c.q('DELETE FROM settings WHERE key = ANY($1::text[]) OR key LIKE ANY($2::text[])', [exact, prefixes]);
}

// 'YYYY-MM-DD' 형태만 통과, 그 외에는 null (수업 날짜)
function normClassDate(v) {
  const s = String(v || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

// pg가 DATE를 Date 객체로 돌려주므로 'YYYY-MM-DD' 문자열로 정리 (null 유지)
function fmtDate(v) {
  if (!v) return null;
  if (v instanceof Date) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(v).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

// 명단 텍스트 정리: 줄바꿈/쉼표 구분 → 한 줄 한 명, 공백·중복 제거
function normRoster(v) {
  const names = String(v || '')
    .split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const n of names) { if (!seen.has(n)) { seen.add(n); out.push(n); } }
  return out.slice(0, 200).join('\n');
}

// 명단과 제출자를 대조해 제출/미제출 요약을 만든다 (이름 정규화: 공백 제거 후 비교)
function rosterStatus(rosterText, postRows) {
  const roster = String(rosterText || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
  const submittedSet = new Set(postRows.map((p) => norm(p.student_name)));
  const submitted = [];
  const missing = [];
  for (const name of roster) {
    (submittedSet.has(norm(name)) ? submitted : missing).push(name);
  }
  // 명단에 없는데 제출한 사람(게스트) 집계
  const rosterNorm = new Set(roster.map(norm));
  const extras = [];
  const extraSeen = new Set();
  for (const p of postRows) {
    const key = norm(p.student_name);
    if (!rosterNorm.has(key) && !extraSeen.has(key)) { extraSeen.add(key); extras.push(p.student_name); }
  }
  return {
    hasRoster: roster.length > 0,
    total: roster.length,
    submittedCount: submitted.length,
    missingCount: missing.length,
    submitted, missing, extras,
  };
}

// 열린 보드 + 소속 프로그램 공개 확인 (학생 접근용 — 마감·비공개·삭제 모두 즉시 차단)
// 코드는 대소문자 구분 없이 (학생이 BS2622로 입력해도 bs2622로 조회)
async function openBoardByCode(code) {
  const board = await one('SELECT * FROM boards WHERE code = $1', [String(code).toLowerCase()]);
  if (!board || !board.is_open) return null;
  const program = await one('SELECT * FROM programs WHERE id = $1', [board.program_id]);
  if (!program || !program.published) return null;
  return { board, program };
}

// 보드에 공유된 수업자료 (교사가 학생에게 보여주기로 체크한 링크·파일)
async function sharedMaterials(boardId) {
  const links = await q(
    `SELECT l.id, l.kind, l.label, l.url, l.lesson_id FROM board_items bi
       JOIN program_links l ON l.id = bi.link_id
     WHERE bi.board_id = $1 AND bi.item_type = 'link' ORDER BY bi.position, bi.id`, [boardId]);
  const files = await q(
    `SELECT f.id, f.name, f.mime, f.size, f.lesson_id FROM board_items bi
       JOIN program_files f ON f.id = bi.file_id
     WHERE bi.board_id = $1 AND bi.item_type = 'file' ORDER BY bi.position, bi.id`, [boardId]);
  return { links, files };
}

// 학생용: 코드로 접근한 열린 보드에 공유된 '파일'인지 확인 후 파일 반환
async function studentSharedFile(code, fileId, live) {
  const found = await openBoardByCode(code);
  if (!found) return null;
  const item = live ? live.files.some(f=>String(f.id) === fileId) : await one(
    "SELECT 1 FROM board_items WHERE board_id = $1 AND item_type = 'file' AND file_id = $2",
    [found.board.id, Number(fileId)]);
  if (!item) return null;
  return one('SELECT * FROM program_files WHERE id = $1 AND program_id = $2', [fileId,found.board.program_id]);
}

// 학생용: 코드로 접근한 열린 보드에 그 도구함 웹앱 링크(/api/tools/:id/open)가 공유됐는지 확인 후 도구 반환.
// 도구함 자체는 관리자 공용 보관함이라 학생에게는 '이 수업에 붙여 학생에게 보이기로 한 것'만 연다.
// 주소는 링크에 저장된 글자 그대로 비교한다(번호만 맞춘 다른 도구가 열리지 않게).
async function studentSharedTool(code, toolId, live) {
  const found = await openBoardByCode(code);
  if (!found) return null;
  const item = live ? live.links.some(l=>l.url === `/api/tools/${toolId}/open`) : await one(
    `SELECT 1 FROM board_items bi JOIN program_links l ON l.id = bi.link_id
      WHERE bi.board_id = $1 AND bi.item_type = 'link' AND l.url = $2 LIMIT 1`,
    [found.board.id, `/api/tools/${toolId}/open`]);
  if (!item) return null;
  return one('SELECT * FROM tools WHERE id = $1', [toolId]);
}

// 이미지 게시물에 미리보기 URL(10분 inline)을 붙인다
async function withPreviews(posts) {
  return Promise.all(posts.map(async (p) => {
    let previewUrl = null;
    if (p.storage_path && /^image\//.test(p.mime || '') && storage.storageEnabled) {
      try { previewUrl = await storage.createSignedDownload(p.storage_path, { ttl: 600 }); } catch {}
    }
    return { ...p, previewUrl };
  }));
}

// 참여 코드 형식: 영문·숫자 4~10자 (학교+연도+학년+반 식으로 학교마다 자유 규칙 — 예: bs2622)
const BOARD_CODE_RE = /^[a-z0-9]{4,10}$/;
const CODE_FORMAT_ERROR = '참여 코드는 영문·숫자 4~10자여야 합니다. (예: bs2622)';
const CODE_TAKEN_ERROR = '이미 사용 중인 참여 코드입니다. 다른 코드를 입력하세요.';

// 반 코드 색인(sb:clscode:<코드> → 반 id). 학생은 수업 코드와 반 코드를 같은 칸에 넣으므로
// 두 코드는 서로 겹치면 안 된다 — 수업을 만들 때도, 반을 만들 때도 양쪽을 다 본다.
const clsKey = (id) => `sb:cls:${id}`;
const clsCodeKey = (code) => `sb:clscode:${code}`;
// 색인이 가리키는 반이 실제로 있고 그 반의 코드가 맞을 때만 '쓰는 중'이다.
// 반 줄 쓰기가 중간에 실패해 색인만 남았더라도 그 코드가 영영 막히지 않게 한다.
async function classByCode(code) {
  const row = await one('SELECT value FROM settings WHERE key = $1', [clsCodeKey(code)]);
  const id = validClassId(row?.value);
  if (!id) return null;
  const cls = await loadClass(id);
  return cls && cls.code === code ? cls : null;
}
async function codeTaken(code) {
  if (await one('SELECT id FROM boards WHERE code = $1', [code])) return true;
  return !!(await classByCode(code));
}

// 수업(보드) 만들기 — 예전 '수업 열기'(POST /api/programs/:id/boards)와 반에 과정 더하기가 함께 쓴다.
// 실패하면 { status, error }. 코드를 비우면 6자리 숫자를 고른다(수업·반 코드와 겹치면 다시).
async function createBoard({ program, title, classDate = null, roster = '', code = '', createdBy }) {
  const insert = (c) => one(
    'INSERT INTO boards (program_id, title, code, created_by, class_date, roster) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
    [program.id, title, c, createdBy, classDate, roster]);
  if (code) {
    // 교사가 지정한 코드 (학년·반별 고유값)
    if (!BOARD_CODE_RE.test(code)) return { status: 400, error: CODE_FORMAT_ERROR };
    if (await codeTaken(code)) return { status: 400, error: CODE_TAKEN_ERROR };
    return { board: await insert(code) };
  }
  // 미지정 시 6자리 숫자 자동 생성 (중복 시 재시도)
  for (let i = 0; i < 5; i++) {
    const c = String(crypto.randomInt(100000, 1000000));
    if (await classByCode(c)) continue;
    try { return { board: await insert(c) }; }
    catch (e) { if (!String(e.message).includes('duplicate key')) throw e; }
  }
  return { status: 500, error: '코드 생성에 실패했습니다. 다시 시도하세요.' };
}

// 보드 생성 (교사도 가능 — 수업 진행자)
route('POST', /^\/api\/programs\/(\d+)\/boards$/, 'teacher', async (req, res, ctx) => {
  const program = await one('SELECT * FROM programs WHERE id = $1', [Number(ctx.params[0])]);
  if (!program) return notFound(res);
  if (ctx.user.role !== 'admin' && !program.published) return forbidden(res, '비공개 프로그램에는 보드를 만들 수 없습니다.');
  // 반 제출함은 반을 열 때 저절로 생긴다. 이 경로로 따로 만들면 반 없는 제출함이 떠돈다.
  if (await refuseInboxProgram(res, program.id)) return;
  const classInfo = normClassInfo(ctx.body);                   // 학교·학년·반 (모두 비면 반 미지정)
  let title = String(ctx.body?.title || '').trim().slice(0, 100);
  if (!title && (classInfo.grade !== null || classInfo.room)) title = autoBoardTitle(classInfo, program.title);
  if (!title) return badRequest(res, '수업 이름을 적거나 학년·반을 골라 주세요.');
  const made = await createBoard({
    program, title, createdBy: ctx.user.id,
    classDate: normClassDate(ctx.body?.class_date),            // 'YYYY-MM-DD' | null
    roster: normRoster(ctx.body?.roster),                      // 줄바꿈 정리된 명단 텍스트
    code: String(ctx.body?.code || '').trim().toLowerCase(),
  });
  if (!made.board) return json(res, made.status, { error: made.error });
  const board = made.board;
  // 수업은 이미 만들어졌다. 반 정보 저장이 실패했다고 오류를 내면 선생님이 같은 수업을 또 만든다 —
  // 수업은 그대로 열고 화면이 '반은 다시 정해 달라'고 알리게 한다(반 미지정 묶음에 나온다).
  let classSaved = true;
  if (!emptyClassInfo(classInfo)) {
    try { await saveBoardClassInfo(board.id, classInfo); } catch { classSaved = false; }
  }
  await log(ctx.user, 'board_created', `id=${board.id} program=${program.id} title=${title} code=${board.code}${emptyClassInfo(classInfo) ? '' : ` class=${classInfo.school}|${classInfo.grade ?? ''}|${classInfo.room}`}`, req);
  json(res, 200, { ok: true, id: board.id, code: board.code, ...(classSaved ? {} : { classSaved: false }) });
});

// 보드 마감/재개·제목 변경 (만든 교사 또는 관리자)
route('PATCH', /^\/api\/boards\/(\d+)$/, 'teacher', async (req, res, ctx) => {
  const board = await one('SELECT * FROM boards WHERE id = $1', [Number(ctx.params[0])]);
  if (!board) return notFound(res);
  if (!canManageBoard(ctx.user, board)) return forbidden(res, '이 보드를 관리할 권한이 없습니다.');
  if (!await requireSchoolBoard(res, ctx.user, board)) return;
  // 반에 붙이기(classId) — 다른 칸을 고치기 전에 먼저 확인한다(반쯤 고쳐진 채 403 이 나지 않게).
  // 수업을 관리할 수 있고 그 반도 직접 연 반이어야 한다(관리자는 모두).
  let attachTo;
  if (ctx.body?.classId !== undefined) {
    // 반 제출함은 그 반에 딸린 것이다. 다른 반으로 옮기거나 떼면 반 없는 제출함이 남는다.
    if ((await boardClassInfo(board.id))?.inbox) return badRequest(res, '반 제출함은 그 반에 딸려 있어 다른 반으로 옮기거나 뗄 수 없습니다.');
    if (ctx.body.classId === null || ctx.body.classId === '') attachTo = null;
    else {
      const cls = await loadClass(ctx.body.classId);
      if (!cls) return notFound(res);
      if (!canManageClass(ctx.user, cls)) return forbidden(res, '직접 연 반에만 수업을 넣을 수 있습니다.');
      attachTo = cls;
    }
  }
  if (ctx.body?.is_open !== undefined) {
    // 회수: 마감 즉시 학생 제출·열람 차단 (결과물은 교사·관리자 열람 유지)
    await q('UPDATE boards SET is_open = $1 WHERE id = $2', [!!ctx.body.is_open, board.id]);
  }
  if (ctx.body?.title !== undefined && String(ctx.body.title).trim()) {
    await q('UPDATE boards SET title = $1 WHERE id = $2', [String(ctx.body.title).trim().slice(0, 100), board.id]);
  }
  if (ctx.body?.class_date !== undefined) {
    await q('UPDATE boards SET class_date = $1 WHERE id = $2', [normClassDate(ctx.body.class_date), board.id]);
  }
  if (ctx.body?.roster !== undefined) {
    await q('UPDATE boards SET roster = $1 WHERE id = $2', [normRoster(ctx.body.roster), board.id]);
  }
  if (CLASS_FIELDS.some((k) => ctx.body?.[k] !== undefined)) {
    // 보낸 칸만 바꾸고 안 보낸 칸은 그대로 둔다 — 학교만 고쳐도 학년·반이 지워지지 않게
    const sent = Object.fromEntries(CLASS_FIELDS.filter((k) => ctx.body[k] !== undefined).map((k) => [k, ctx.body[k]]));
    // classId 는 그대로 둔다 — 반 칸만 고쳐도 개설 반에서 빠지지 않게
    await saveBoardClassInfo(board.id, { ...(await boardClassInfo(board.id)), ...sent });
  }
  if (attachTo !== undefined) {
    // 붙이면 반의 학교·학년·반을 그대로 받아 [내 수업] 묶음이 반과 같아진다.
    // 떼면 classId 만 빼고 학교·학년·반은 남긴다(반별 묶음에서 갑자기 사라지지 않게).
    const current = (await boardClassInfo(board.id)) || {};
    await saveBoardClassInfo(board.id, attachTo
      ? { school: attachTo.school, grade: attachTo.grade, room: attachTo.room, classId: attachTo.id }
      : { school: current.school, grade: current.grade, room: current.room });
  }
  await log(ctx.user, 'board_updated', `id=${board.id} ${JSON.stringify(ctx.body).slice(0, 100)}`, req);
  json(res, 200, { ok: true });
});

// 보드 삭제 (만든 교사 또는 관리자) — 게시물 첨부 원본까지 소멸
route('DELETE', /^\/api\/boards\/(\d+)$/, 'teacher', async (req, res, ctx) => {
  const board = await one('SELECT * FROM boards WHERE id = $1', [Number(ctx.params[0])]);
  if (!board) return notFound(res);
  if (!canManageBoard(ctx.user, board)) return forbidden(res, '직접 개설한 수업만 삭제할 수 있습니다.');
  if (!await requireSchoolBoard(res, ctx.user, board)) return;
  let files;
  try { files = await removeBoard(board, ctx.user); }
  catch (error) { return json(res,error.status || 503,{error:error.status ? error.message : '수업 삭제를 완료하지 못했습니다.'}); }
  await log(ctx.user, 'board_deleted', `id=${board.id} title=${board.title} careerPending=${files.pending}`, req);
  json(res, 200, { ok: true });
});
// 수업 하나를 지운다 — 수업 삭제와 반 삭제(반 제출함)가 함께 쓴다. 권한 확인은 부르는 쪽이 한다.
// 실패하면 { status, message } 오류를 던진다. 첨부 원본은 커밋한 뒤에 지운다.
async function removeBoard(board, user) {
  const files = await transaction(async c => {
    const current = await c.one('SELECT id FROM boards WHERE id=$1 FOR UPDATE', [board.id]);
    if (!current) throw Object.assign(new Error('수업을 찾을 수 없습니다.'), {status:404});
    const pending = await noPendingCareer(c, [board.id], user);
    const originals = await boardAttachmentPaths(c, [board.id]);
    await purgeBoardSettings(c, [board.id]);
    await c.q('DELETE FROM boards WHERE id=$1', [board.id]);
    return { originals, pending };
  });
  for (const file of files.originals) await storage.removeObject(file.storage_path);
  return files;
}

// 게시물 열람 (교사·관리자 — 마감 후에도 보관물 열람 가능)
route('GET', /^\/api\/boards\/(\d+)\/posts$/, 'teacher', async (req, res, ctx) => {
  const board = await one('SELECT * FROM boards WHERE id = $1', [Number(ctx.params[0])]);
  if (!board) return notFound(res);
  const program = await one('SELECT * FROM programs WHERE id = $1', [board.program_id]);
  // 소유권 스코핑: 직접 만든 반 보드(관리자는 전체) + 함께 보기로 받은 수업
  const access = await boardAccess(res, ctx.user, board);
  if (!access) return;
  const posts = await q(`SELECT *, ${TS('created_at')} AS created_at FROM board_posts WHERE board_id = $1 ORDER BY id DESC`, [board.id]);
  const hasFiles = posts.some((p) => p.storage_path);
  // 머리에 '보성초 · 2학년 3반'. classId 가 있으면 화면이 '반 화면 · 도구 추가' 로 잇고,
  // inbox 면 반 제출함으로 보여 준다(과정 전용 카드는 숨긴다).
  const classInfo = await boardClassInfo(board.id);
  json(res, 200, {
    board: {
      id: board.id, title: board.title, code: board.code, isOpen: !!board.is_open,
      createdBy: board.created_by, classDate: fmtDate(board.class_date), roster: board.roster || '',
      classInfo, inbox: classInfo?.inbox === true,
    },
    // 비공개 프로그램으로 연 수업은 참여 코드를 띄워도 학생이 못 들어온다
    // (openBoardByCode 가 published 를 요구한다 — 회수 스위치라 그대로 둔다).
    // 수업 화면에서 그 사실을 알려 주려면 이 값이 필요하다.
    program: { id: program.id, title: program.title, published: !!program.published },
    manageable: access === 'manage',
    viewOnly: access === 'view',
    hasFiles,
    roster: rosterStatus(board.roster, posts),
    posts: await studentBoardService().teacherPosts(await withPreviews(posts),ctx.user,{viewer:access === 'view'}),
  });
});

// 교사 대시보드: 내 수업(보드) 목록 — 각 보드 = 한 반/한 수업
route('GET', /^\/api\/my-boards$/, 'teacher', async (req, res, ctx) => {
  // 교사는 자기 수업 + 함께 보기로 받은 수업. 관리자는 예전처럼 전체.
  const sharedIds = ctx.user.role === 'admin' ? [] : (await q("SELECT key, value FROM settings WHERE key LIKE 'sb:viewers:%'"))
    .filter((r) => parseViewerIds(r.value).includes(Number(ctx.user.id)))
    .map((r) => String(r.key).slice('sb:viewers:'.length)).filter((id) => /^\d+$/.test(id));
  const mine = ctx.user.role === 'admin' ? '' : 'WHERE b.created_by = $1 OR b.id = ANY($2::bigint[])';
  const params = ctx.user.role === 'admin' ? [] : [ctx.user.id, sharedIds];
  const boardRows = await q(
    `SELECT b.id, b.title, b.code, b.is_open, b.program_id, b.class_date, b.roster, b.created_by, ${TS('b.created_at')} AS created_at,
       p.title AS program_title, p.published AS program_published,
       u.name AS teacher_name,
       (SELECT count(*)::int FROM board_posts bp WHERE bp.board_id = b.id AND (bp.hidden = false OR EXISTS (SELECT 1 FROM settings m WHERE m.key = 'sb:post:' || bp.id::text))) AS post_count,
       (SELECT count(*)::int FROM board_items bi WHERE bi.board_id = b.id) AS item_count
     FROM boards b JOIN programs p ON p.id = b.program_id
     LEFT JOIN users u ON u.id = b.created_by
     ${mine} ORDER BY b.is_open DESC, b.class_date DESC NULLS LAST, b.id DESC`, params);
  // 함께 보는 수업은 수업을 연 사람이 넘겨준 것이라 학교 확인을 다시 하지 않는다.
  const shared = new Set(sharedIds.map(String));
  const isShared = (b) => shared.has(String(b.id)) && String(b.created_by) !== String(ctx.user.id);
  const own = await accessibleSchoolBoards(res, ctx.user, boardRows.filter((b) => !isShared(b)));
  if (!own) return;
  const sharedOk = [];
  for (const b of boardRows.filter(isShared)) if (await ownerStillAllowed(b)) sharedOk.push(b);
  const keep = new Set([...own.map((b) => String(b.id)), ...sharedOk.map((b) => String(b.id))]);
  const rows = boardRows.filter((b) => keep.has(String(b.id)));
  // 제출 요약(명단 대비 제출 인원)을 위해 각 보드의 제출자 이름을 모은다
  const ids = rows.map((b) => b.id);
  const nameRows = ids.length
    ? await q("SELECT board_id, student_name FROM board_posts WHERE board_id = ANY($1) AND (hidden = false OR EXISTS (SELECT 1 FROM settings m WHERE m.key = 'sb:post:' || board_posts.id::text))", [ids])
    : [];
  // 반별로 묶을 반 정보 — 돌려줄 수업들 것만 한 번에 읽는다(수업마다 따로 읽지 않는다)
  const classRows = ids.length
    ? await q('SELECT key, value FROM settings WHERE key=ANY($1::text[])', [ids.map(classKey)])
    : [];
  const classOf = new Map(classRows.map((r) => [String(r.key), parseClassInfo(r.value)]));
  const byBoard = new Map();
  for (const r of nameRows) {
    if (!byBoard.has(r.board_id)) byBoard.set(r.board_id, []);
    byBoard.get(r.board_id).push({ student_name: r.student_name });
  }
  json(res, 200, {
    boards: rows.map((b) => {
      const rs = rosterStatus(b.roster, byBoard.get(b.id) || []);
      return {
        id: b.id, title: b.title, code: b.code, isOpen: !!b.is_open,
        programId: b.program_id, programTitle: b.program_title, programPublished: !!b.program_published,
        postCount: b.post_count, itemCount: b.item_count, createdAt: b.created_at,
        classDate: fmtDate(b.class_date),
        classInfo: classOf.get(classKey(b.id)) || null,
        // 관리자에게는 전 교사의 수업이 한 목록에 나온다. 누구 반인지 없으면 고를 수가 없다.
        // 교사 응답은 지금도 자기 수업뿐이라 새로 새는 정보가 없다.
        mine: String(b.created_by) === String(ctx.user.id),
        shared: isShared(b),
        teacherName: b.teacher_name || '',
        roster: {
          hasRoster: rs.hasRoster, total: rs.total,
          submittedCount: rs.submittedCount, missingCount: rs.missingCount,
        },
      };
    }),
  });
});

// ================= 반 개설 — 반 먼저, 과정·도구는 나중에 =================
// 원장님 결정: '수업 열기'를 프로그램 고르기로 시작하지 않는다. 반(학교·학년·반)을 먼저 열고,
// 그 반이 쓸 과정(프로그램)과 도구함 도구를 나중에 더한다. 학생은 반 코드 하나로 들어와 목록에서 고른다.
// 반은 settings 의 sb:cls:<id> 한 줄(JSON)이다 — 전환 모드(ACADEMY_ID)에서는 표를 새로 만들 수 없다.
// 반의 과정은 따로 적어 두지 않는다. 보드의 sb:class 에 classId 가 붙은 수업이 그 반의 과정이다
// (목록을 반 줄에 두면 수업을 지울 때마다 두 곳을 맞춰야 하고, 어긋나면 지운 수업이 남는다).
const CLASS_TOOL_MAX = 30;
function parseClassRow(value) {
  try {
    const c = JSON.parse(value || 'null');
    const id = validClassId(c?.id);
    if (!id) return null;
    return {
      id, ...normClassInfo(c),
      name: classText(c.name, 60),
      code: String(c.code || ''),
      roster: normRoster(c.roster),
      tools: Array.isArray(c.tools) ? c.tools.map(Number).filter((n) => Number.isSafeInteger(n) && n > 0) : [],
      isOpen: c.isOpen !== false,
      createdBy: c.createdBy ?? null,
      createdAt: c.createdAt || null,
    };
  } catch { return null; }
}
async function loadClass(id) {
  if (!validClassId(id)) return null;
  const row = await one('SELECT value FROM settings WHERE key = $1', [clsKey(id)]);
  return parseClassRow(row?.value);
}
const saveClassRow = (cls) => saveSbRow(clsKey(cls.id), JSON.stringify(cls));
const canManageClass = (user, cls) => user.role === 'admin' || String(cls.createdBy) === String(user.id);
// 화면에 보이는 반 이름. 이름을 따로 안 지으면 '2학년 3반'(학교는 묶음·머리에 따로 나온다).
function classLabel(cls) {
  return cls.name || autoBoardTitle(cls, '') || cls.school || '이름 없는 반';
}
const rosterCount = (text) => String(text || '').split('\n').filter((x) => x.trim()).length;
async function ownedClass(res, ctx) {
  const cls = await loadClass(ctx.params[0]);
  if (!cls) { notFound(res); return null; }
  if (!canManageClass(ctx.user, cls)) { forbidden(res, '직접 연 반만 관리할 수 있습니다.'); return null; }
  return cls;
}
// 이 반에 붙은 수업(보드) — [{ id, inbox }]. value 에 반 id 가 든 줄만 먼저 거르고, 실제 classId 로 다시 확인한다.
// 반 제출함(inbox)은 과정이 아니다: 과정 목록·과정 수·'과정이 남은 반' 확인·학생 과정 목록에서 빠지고,
// 반의 학교·학년·반과 명단을 고칠 때는 과정과 함께 따라간다.
async function classBoardRows(classId) {
  return boardRowsOf(await q("SELECT key, value FROM settings WHERE key LIKE 'sb:class:%' AND value LIKE $1", [`%${classId}%`]), classId);
}
function boardRowsOf(rows, classId) {
  return rows.map((r) => ({ id: String(r.key).slice('sb:class:'.length), info: parseClassInfo(r.value) }))
    .filter((r) => r.info?.classId === classId && /^\d+$/.test(r.id))
    .map((r) => ({ id: r.id, inbox: r.info.inbox === true }))
    .sort((a, b) => Number(a.id) - Number(b.id));
}
// 이 반의 과정(보드 id) — 반 제출함은 뺀다.
async function classBoardIds(classId) {
  return (await classBoardRows(classId)).filter((r) => !r.inbox).map((r) => r.id);
}
// 반에 붙는 수업의 주인은 반을 연 선생님이다 — 관리자가 대신 넣어도 그 선생님의 [내 수업]에 나와야 한다.
// 반을 연 계정이 지워졌으면 넣는 사람이 맡는다.
async function classBoardOwner(cls, user) {
  if (String(cls.createdBy) === String(user.id) || cls.createdBy === null) return user.id;
  const owner = await one('SELECT id FROM users WHERE id = $1', [cls.createdBy]);
  return owner ? owner.id : user.id;
}

// ---- 반 제출함 — 과정 없이 반 코드로 활동지·사진 올리기 ----
// 업로드 장치를 새로 만들지 않고 수업 보드(board_posts·sb:post 메타·저장소·명단 대조·이름별/사진 크게/ZIP/
// 사진 모아 인쇄)를 그대로 쓴다. 반마다 숨은 시스템 프로그램 아래 보드 하나이고, 그 보드의 sb:class 에
// inbox: true 가 붙는다. 선생님이 차시·제출 설정을 따로 하지 않아도 바로 사진을 받는다.
const INBOX_BOARD_SELECT = `SELECT b.id, b.title, b.code, b.is_open,
    (SELECT count(*)::int FROM board_posts bp WHERE bp.board_id = b.id) AS post_count
  FROM boards b WHERE b.id = ANY($1::bigint[]) ORDER BY b.id`;
const inboxSummary = (b) => (b ? { boardId: b.id, code: b.code, postCount: Number(b.post_count) || 0, isOpen: !!b.is_open, title: b.title } : null);
// 차시 하나('활동지·사진'), 사진·파일·글 제출을 열고 선생님만 보게(sharing 'teacher') — 학생 계정·학교 연결은 없다.
// 저장된 설정이 없을 때 student-board 가 만드는 기본값과 같은 모양이라 제출 설정 화면도 그대로 쓴다.
async function inboxSubmissionConfig(programId) {
  const lesson = (await q('SELECT id, title FROM lessons WHERE program_id = $1 ORDER BY position, id', [programId]))[0];
  const session = {
    id: lesson ? `lesson-${lesson.id}` : 'lesson-common', title: INBOX_LESSON_TITLE, minutes: 40, bridge: '',
    sourceLessons: lesson ? [String(lesson.id)] : [], assets: {},
    submissions: { enabled: true, types: ['photo', 'document', 'text'], sharing: 'teacher' },
  };
  return { revision: null, variantId: '', name: INBOX_PROGRAM_TITLE, career: { enabled: false, schoolId: null }, sessions: [session], activeSession: session.id };
}
// 있으면 그것, 없으면 만든다(멱등). { board, created }. 실패하면 던진다 — 반 만들기는 반만 열고 넘어간다.
async function ensureClassInbox(cls, user) {
  for (const r of (await classBoardRows(cls.id)).filter((x) => x.inbox)) {
    const board = await one('SELECT * FROM boards WHERE id = $1', [r.id]);
    if (board) return { board, created: false };
  }
  const program = await ensureInboxProgram();
  const made = await createBoard({
    program, createdBy: await classBoardOwner(cls, user), roster: cls.roster,
    title: `${classLabel(cls)} · ${INBOX_PROGRAM_TITLE}`.slice(0, 100),
  });
  if (!made.board) throw Object.assign(new Error(made.error), { status: made.status });
  const board = made.board;
  // 반 표시가 없으면 반 없는 제출함이 [내 수업]에 떠돈다 — 붙이지 못하면 만든 보드를 거둔다.
  try { await saveBoardClassInfo(board.id, { school: cls.school, grade: cls.grade, room: cls.room, classId: cls.id, inbox: true }); }
  catch (e) { await q('DELETE FROM boards WHERE id = $1', [board.id]).catch(() => {}); throw e; }
  // 제출 설정은 없어도 기본값(차시마다 사진·파일·글 받기)으로 돈다. 이름만 '반 제출함'으로 보이게 적어 둔다.
  try { await saveSbRow(`sb:config:${board.id}`, JSON.stringify(await inboxSubmissionConfig(program.id))); } catch { /* 기본값으로 돈다 */ }
  return { board, created: true };
}
// 반 코드: 비우면 6자리 숫자를 고른다. 수업 코드·다른 반 코드와 겹치지 않아야 한다.
async function pickClassCode(wanted) {
  if (wanted) {
    if (!BOARD_CODE_RE.test(wanted)) return { error: CODE_FORMAT_ERROR };
    if (await codeTaken(wanted)) return { error: CODE_TAKEN_ERROR };
    return { code: wanted };
  }
  for (let i = 0; i < 8; i++) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!await codeTaken(code)) return { code };
  }
  return { error: '코드 생성에 실패했습니다. 다시 시도하세요.', status: 500 };
}
// 도구 id → 학생·교사에게 보여 줄 모양. 지워진 도구는 빠진다. 웹앱의 저장소 경로는 내보내지 않는다.
async function toolsById(ids) {
  const list = [...new Set(ids.map(Number))].filter((n) => Number.isSafeInteger(n) && n > 0);
  if (!list.length) return new Map();
  const rows = await q('SELECT id, title, description, mime, storage_path FROM tools WHERE id = ANY($1::bigint[])', [list]);
  return new Map(rows.map((t) => {
    const p = publicTool(t);
    return [Number(t.id), { id: Number(t.id), title: p.title, kind: p.kind, ...(p.kind === 'site' ? { url: p.url } : {}) }];
  }));
}
const resolveTools = (ids, map) => ids.map((id) => map.get(Number(id))).filter(Boolean);

// ---- 반 자료 — 선생님이 올리고 아이들이 반 코드로 내려받는 파일(활동지 PDF·한글·PPT·사진·zip) ----
// 파일마다 settings 한 줄 sb:clsfile:<반>:<파일>(JSON). 반 줄(sb:cls:) 안에 목록을 두지 않는 이유:
// 두 파일을 동시에 올리면 반 줄을 읽고-고쳐-쓰는 사이에 한쪽이 덮어써져 사라진다. 줄을 나누면 겹치지 않는다.
// 프로그램 첨부와 같은 확장자에서 html 만 뺀다 — 내려받은 html 은 아이들이 열면 헷갈리고 여기서는 쓸 일이 없다.
const CLASS_FILE_EXT_RE = /\.(pdf|ppt|pptx|doc|docx|xls|xlsx|hwp|hwpx|zip|png|jpg|jpeg|webp|gif)$/i;
const CLASS_FILE_MAX = 30;
const CLASS_FILE_ID_RE = /^[0-9a-f]{12}$/;
const clsFilePrefix = (classId) => `sb:clsfile:${classId}:`;
const clsFileKey = (classId, fileId) => `${clsFilePrefix(classId)}${fileId}`;
// 저장소 경로: class-files/<반>/<시각>-<16진수>.<확장자>. 확인(confirm) 때 이 모양만 받는다 — 남의 반·프로그램 파일을 못 붙이게.
const classFilePathOk = (classId, path) => new RegExp(`^class-files/${classId}/\\d{10,}-[0-9a-f]{16}\\.[a-z0-9]{2,5}$`).test(path) && CLASS_FILE_EXT_RE.test(path);
function parseClassFile(classId, key, value) {
  if (!String(key).startsWith(clsFilePrefix(classId))) return null;
  try {
    const f = JSON.parse(value || 'null');
    if (!f || !CLASS_FILE_ID_RE.test(f.id) || clsFileKey(classId, f.id) !== key) return null;
    if (typeof f.path !== 'string' || !f.path.startsWith(`class-files/${classId}/`)) return null;
    return {
      id: f.id, name: String(f.name || 'file').slice(0, 200), title: String(f.title || f.name || '자료').slice(0, 120), mime: String(f.mime || 'application/octet-stream').slice(0, 100),
      size: Number(f.size) || 0, path: f.path, createdBy: f.createdBy ?? null, createdAt: f.createdAt || null,
    };
  } catch { return null; }
}
// 새로 올린 것부터. 저장소 경로(path)는 절대 내보내지 않는다 — 학생은 반 코드 경로로만 받는다.
const sortClassFiles = (files) => files.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || b.id.localeCompare(a.id));
const classFilesOf = (rows, classId) => sortClassFiles(rows.map((r) => parseClassFile(classId, r.key, r.value)).filter(Boolean));
const publicClassFile = (f) => ({ id: f.id, name: f.name, title: f.title || f.name, mime: f.mime, size: f.size, createdAt: f.createdAt });
async function classFiles(classId) {
  return classFilesOf(await q('SELECT key, value FROM settings WHERE key LIKE $1', [`${clsFilePrefix(classId)}%`]), classId);
}
async function loadClassFile(classId, fileId) {
  if (!CLASS_FILE_ID_RE.test(String(fileId))) return null;
  const key = clsFileKey(classId, fileId);
  const row = await one('SELECT value FROM settings WHERE key = $1', [key]);
  return row ? parseClassFile(classId, key, row.value) : null;
}
// 반에 붙은 수업(classBoardRows 와 같은 모양)과 반 자료를 한 번에 읽는다 — 학생 반 입장은 아이들이
// 한꺼번에 부르는 경로라 왕복을 하나라도 줄인다. 반 화면·반 지우기도 같은 것을 쓴다.
async function classLinks(classId) {
  const rows = await q("SELECT key, value FROM settings WHERE (key LIKE 'sb:class:%' AND value LIKE $1) OR key LIKE $2",
    [`%${classId}%`, `${clsFilePrefix(classId)}%`]);
  const boardRows = rows.filter((r) => String(r.key).startsWith('sb:class:'));
  return { boards: boardRowsOf(boardRows, classId), files: classFilesOf(rows, classId) };
}
// 저장소 파일을 먼저 지우고 줄을 지운다 — 줄이 먼저 사라지면 저장소에 주인 없는 파일이 남는다.
async function removeClassFile(classId, f) {
  await storage.removeObject(f.path);
  await q('DELETE FROM settings WHERE key = $1', [clsFileKey(classId, f.id)]);
}

route('GET', /^\/api\/classes$/, 'teacher', async (req, res, ctx) => {
  const admin = ctx.user.role === 'admin';
  // 반 줄과 반 자료 줄을 한 번에 읽는다 — 자료는 반마다 몇 개인지만 센다(키 sb:clsfile:<반>:<파일>).
  // 자료 줄의 id 도 16진수 12자라 반 줄로 읽으면 가짜 반이 되므로 키 앞부분으로 먼저 가른다.
  const settingRows = await q("SELECT key, value FROM settings WHERE key LIKE 'sb:cls:%' OR key LIKE 'sb:clsfile:%'");
  const fileCounts = new Map();
  for (const r of settingRows) {
    const m = /^sb:clsfile:([0-9a-f]{12}):[0-9a-f]{12}$/.exec(String(r.key));
    if (m) fileCounts.set(m[1], (fileCounts.get(m[1]) || 0) + 1);
  }
  const classes = settingRows.filter((r) => String(r.key).startsWith('sb:cls:'))
    .map((r) => parseClassRow(r.value)).filter((c) => c && (admin || String(c.createdBy) === String(ctx.user.id)));
  const tools = await toolsById(classes.flatMap((c) => c.tools));
  // 반마다 과정 몇 개인지 — sb:class 를 한 번만 읽어 센다(반마다 따로 읽지 않는다).
  // 반 제출함은 과정으로 세지 않고 따로 모은다.
  const counts = new Map(), inboxIds = new Map();
  if (classes.length) {
    for (const r of await q("SELECT key, value FROM settings WHERE key LIKE 'sb:class:%' AND value LIKE '%classId%'")) {
      const info = parseClassInfo(r.value), id = info?.classId;
      if (!id) continue;
      const boardId = String(r.key).slice('sb:class:'.length);
      // 혹시 둘이 생겼으면(동시에 두 번 만들기) 먼저 만든 것을 쓴다 — ensureClassInbox 와 같은 차례
      if (info.inbox) { if (/^\d+$/.test(boardId) && (!inboxIds.has(id) || Number(boardId) < Number(inboxIds.get(id)))) inboxIds.set(id, boardId); }
      else counts.set(id, (counts.get(id) || 0) + 1);
    }
  }
  // 반 제출함 코드·제출 수 — 있는 것만 한 번에 읽는다
  const inboxRows = inboxIds.size ? await q(INBOX_BOARD_SELECT, [[...inboxIds.values()]]) : [];
  const inboxOf = new Map(inboxRows.map((b) => [String(b.id), b]));
  // 관리자에게는 모든 선생님의 반이 섞여 나온다. 누구 반인지 있어야 고를 수 있다.
  const owners = new Map();
  if (admin && classes.length) {
    const ownerIds = [...new Set(classes.map((c) => Number(c.createdBy)).filter((n) => Number.isSafeInteger(n) && n > 0))];
    if (ownerIds.length) for (const u of await q('SELECT id, name FROM users WHERE id = ANY($1::bigint[])', [ownerIds])) owners.set(String(u.id), u.name);
  }
  classes.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  json(res, 200, {
    classes: classes.map((c) => ({
      id: c.id, label: classLabel(c), school: c.school, grade: c.grade, room: c.room, name: c.name,
      code: c.code, isOpen: c.isOpen, rosterCount: rosterCount(c.roster),
      curriculumCount: counts.get(c.id) || 0,
      inbox: inboxSummary(inboxOf.get(String(inboxIds.get(c.id)))),
      tools: resolveTools(c.tools, tools),
      fileCount: fileCounts.get(c.id) || 0,
      createdAt: c.createdAt, mine: String(c.createdBy) === String(ctx.user.id),
      ...(admin ? { ownerName: owners.get(String(c.createdBy)) || '' } : {}),
    })),
  });
});

route('POST', /^\/api\/classes$/, 'teacher', async (req, res, ctx) => {
  const info = normClassInfo(ctx.body);
  const name = classText(ctx.body?.name, 60);
  if (info.grade === null && !info.room && !name) return badRequest(res, '학년·반을 고르거나 반 이름을 적어 주세요.');
  const picked = await pickClassCode(String(ctx.body?.code || '').trim().toLowerCase());
  if (picked.error) return json(res, picked.status || 400, { error: picked.error });
  const cls = {
    id: crypto.randomBytes(6).toString('hex'), ...info, name, code: picked.code,
    roster: normRoster(ctx.body?.roster), tools: [], isOpen: true,
    createdBy: ctx.user.id, createdAt: new Date().toISOString(),
  };
  // 색인 먼저 — 반 줄이 실패하면 색인을 거둔다(색인만 남아도 classByCode 가 반을 못 찾아 코드를 막지 않는다)
  await saveSbRow(clsCodeKey(cls.code), cls.id);
  try { await saveClassRow(cls); }
  catch (e) { await q('DELETE FROM settings WHERE key = $1', [clsCodeKey(cls.code)]).catch(() => {}); throw e; }
  await log(ctx.user, 'class_created', `id=${cls.id} code=${cls.code} class=${cls.school}|${cls.grade ?? ''}|${cls.room} name=${name}`, req);
  // 반 제출함도 함께 연다. 반은 이미 열렸다 — 제출함만 실패하면 오류 대신 inbox: null 로 알린다
  // (반 화면이 POST /api/classes/:id/inbox 로 다시 만든다. 오류를 내면 선생님이 같은 반을 또 연다).
  let inbox = null;
  try {
    const { board } = await ensureClassInbox(cls, ctx.user);
    inbox = { boardId: board.id, code: board.code };
    await log(ctx.user, 'class_inbox_created', `class=${cls.id} board=${board.id} code=${board.code}`, req);
  } catch (e) { if (!e.status) console.error('반 제출함 만들기 실패', cls.id, e.message); }
  json(res, 200, { ok: true, id: cls.id, code: cls.code, inbox });
});

// 반 제출함 만들기(이미 있으면 그것) — 반 제출함 이전에 연 반을 위한 것. 반 화면이 처음 열릴 때 한 번 부른다.
route('POST', /^\/api\/classes\/([0-9a-f]{12})\/inbox$/, 'teacher', async (req, res, ctx) => {
  const cls = await ownedClass(res, ctx);
  if (!cls) return;
  let made;
  try { made = await ensureClassInbox(cls, ctx.user); }
  catch (e) { return json(res, e.status || 503, { error: e.status ? e.message : '반 제출함을 만들지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }); }
  if (made.created) await log(ctx.user, 'class_inbox_created', `class=${cls.id} board=${made.board.id} code=${made.board.code}`, req);
  const [row] = await q(INBOX_BOARD_SELECT, [[String(made.board.id)]]);
  json(res, 200, { ok: true, created: made.created, inbox: inboxSummary(row || { ...made.board, post_count: 0 }) });
});

route('GET', /^\/api\/classes\/([0-9a-f]{12})$/, 'teacher', async (req, res, ctx) => {
  const cls = await ownedClass(res, ctx);
  if (!cls) return;
  // 과정과 반 제출함(+ 반 자료)을 한 번에 읽고 나눈다
  const { boards: linked, files } = await classLinks(cls.id);
  const ids = linked.map((r) => r.id);
  const inboxSet = new Set(linked.filter((r) => r.inbox).map((r) => r.id));
  const all = ids.length ? await q(
    `SELECT b.id, b.title, b.code, b.is_open, b.program_id, b.roster, b.class_date, ${TS('b.created_at')} AS created_at,
       p.title AS program_title, p.published AS program_published,
       (SELECT count(*)::int FROM board_posts bp WHERE bp.board_id = b.id AND (bp.hidden = false OR EXISTS (SELECT 1 FROM settings m WHERE m.key = 'sb:post:' || bp.id::text))) AS post_count
     FROM boards b JOIN programs p ON p.id = b.program_id
     WHERE b.id = ANY($1::bigint[]) ORDER BY b.id`, [ids]) : [];
  const rows = all.filter((b) => !inboxSet.has(String(b.id)));
  const inboxRow = all.find((b) => inboxSet.has(String(b.id))) || null;
  const nameRows = rows.length
    ? await q("SELECT board_id, student_name FROM board_posts WHERE board_id = ANY($1) AND (hidden = false OR EXISTS (SELECT 1 FROM settings m WHERE m.key = 'sb:post:' || board_posts.id::text))", [rows.map((b) => b.id)])
    : [];
  const tools = await toolsById(cls.tools);
  json(res, 200, {
    class: {
      id: cls.id, label: classLabel(cls), school: cls.school, grade: cls.grade, room: cls.room, name: cls.name,
      code: cls.code, isOpen: cls.isOpen, roster: cls.roster, createdAt: cls.createdAt,
      mine: String(cls.createdBy) === String(ctx.user.id),
    },
    curricula: rows.map((b) => {
      const rs = rosterStatus(b.roster, nameRows.filter((r) => String(r.board_id) === String(b.id)));
      return {
        id: b.id, title: b.title, code: b.code, isOpen: !!b.is_open,
        programId: b.program_id, programTitle: b.program_title, programPublished: !!b.program_published,
        postCount: b.post_count, classDate: fmtDate(b.class_date), createdAt: b.created_at,
        roster: { hasRoster: rs.hasRoster, total: rs.total, submittedCount: rs.submittedCount, missingCount: rs.missingCount },
      };
    }),
    // 반 제출함 — 없으면 null(반 화면이 POST /api/classes/:id/inbox 로 한 번 만든다)
    inbox: inboxSummary(inboxRow),
    tools: resolveTools(cls.tools, tools),
    // 반 자료 — 새로 올린 것부터. 저장소 경로는 싣지 않는다(받기는 /files/:id/download)
    files: files.map(publicClassFile),
  });
});

route('PATCH', /^\/api\/classes\/([0-9a-f]{12})$/, 'teacher', async (req, res, ctx) => {
  const cls = await ownedClass(res, ctx);
  if (!cls) return;
  const body = ctx.body || {};
  const next = { ...cls };
  if (CLASS_FIELDS.some((k) => body[k] !== undefined)) {
    // 보낸 칸만 바꾼다 — 학교만 고쳐도 학년·반이 지워지지 않게
    Object.assign(next, normClassInfo({ ...cls, ...Object.fromEntries(CLASS_FIELDS.filter((k) => body[k] !== undefined).map((k) => [k, body[k]])) }));
  }
  if (body.name !== undefined) next.name = classText(body.name, 60);
  if (next.grade === null && !next.room && !next.name) return badRequest(res, '학년·반을 고르거나 반 이름을 적어 주세요.');
  if (body.roster !== undefined) next.roster = normRoster(body.roster);
  if (body.isOpen !== undefined) next.isOpen = !!body.isOpen;
  let oldCode = null;
  if (body.code !== undefined) {
    const wanted = String(body.code || '').trim().toLowerCase();
    if (!wanted) return badRequest(res, CODE_FORMAT_ERROR);
    if (wanted !== cls.code) {
      const picked = await pickClassCode(wanted);
      if (picked.error) return json(res, picked.status || 400, { error: picked.error });
      next.code = picked.code;
      oldCode = cls.code;
    }
  }
  // 코드 옮기기: 새 색인 → 반 줄 → 옛 색인 지우기. 중간에 끊겨도 classByCode 가 반의 code 와
  // 맞는 색인만 믿으므로 옛 코드로 엉뚱한 반이 열리지 않는다.
  if (oldCode) await saveSbRow(clsCodeKey(next.code), next.id);
  await saveClassRow(next);
  if (oldCode) await q('DELETE FROM settings WHERE key = $1', [clsCodeKey(oldCode)]);
  const infoChanged = CLASS_FIELDS.some((k) => next[k] !== cls[k]);
  const rosterChanged = next.roster !== cls.roster;
  const labelChanged = classLabel(next) !== classLabel(cls);
  if (infoChanged || rosterChanged || labelChanged) {
    // 반 제출함도 함께 따라간다(과정 수에는 안 들어가지만 그 반의 수업이다)
    const linked = await classBoardRows(cls.id);
    const ids = linked.map((r) => r.id);
    // 반의 과정은 [내 수업]에서 반별로 묶인다. 반의 학교·학년·반을 고치면 과정들도 같이 옮겨야
    // 한 반이 두 묶음으로 갈라지지 않는다.
    if (infoChanged) for (const r of linked) await saveBoardClassInfo(r.id, { school: next.school, grade: next.grade, room: next.room, classId: next.id, inbox: r.inbox });
    // 반 명단은 그 반 아이들 명단이다. 과정(수업)마다 명단을 따로 고치지 않아도 되게 함께 바꾼다
    // (수업 화면의 제출/미제출 대조가 이 명단을 쓴다).
    if (rosterChanged && ids.length) await q('UPDATE boards SET roster = $1 WHERE id = ANY($2::bigint[])', [next.roster, ids]);
    // 반 제출함 이름은 '<반 이름표> · 반 제출함' — 반 이름이 바뀌면 따라 바꾼다(과정 이름은 선생님이 고친 것일 수 있어 두다)
    const inboxIds = linked.filter((r) => r.inbox).map((r) => r.id);
    if (labelChanged && inboxIds.length) await q('UPDATE boards SET title = $1 WHERE id = ANY($2::bigint[])', [`${classLabel(next)} · ${INBOX_PROGRAM_TITLE}`.slice(0, 100), inboxIds]);
  }
  await log(ctx.user, 'class_updated', `id=${cls.id} ${JSON.stringify(body).slice(0, 100)}`, req);
  json(res, 200, { ok: true, code: next.code });
});

route('DELETE', /^\/api\/classes\/([0-9a-f]{12})$/, 'teacher', async (req, res, ctx) => {
  const cls = await ownedClass(res, ctx);
  if (!cls) return;
  // 과정(수업)에는 아이들 제출물이 있다. 반을 지운다고 그것까지 지우면 안 되고, 반만 지우면
  // 과정이 반 없이 떠돈다 — 과정을 먼저 정리하게 한다.
  const { boards: linked, files } = await classLinks(cls.id);
  const ids = linked.filter((r) => !r.inbox).map((r) => r.id);
  if (ids.length) return json(res, 409, { error: `이 반에 과정이 ${ids.length}개 남아 있습니다. 과정을 먼저 지우거나 다른 반으로 옮기세요.` });
  // 반 제출함은 반과 함께 지운다. 아이들이 올린 것이 있으면 한 번 더 확인받는다(?force=true).
  // 주소에 싣는 이유: DELETE 는 본문을 읽지 않는다(server.js). 본문 force 도 받는다.
  const inboxIds = linked.filter((r) => r.inbox).map((r) => r.id);
  if (inboxIds.length) {
    const force = ctx.body?.force === true || new URL(req.url || '/', 'http://internal').searchParams.get('force') === 'true';
    const inboxBoards = (await q(INBOX_BOARD_SELECT, [inboxIds])) || [];
    const postCount = inboxBoards.reduce((n, b) => n + (Number(b.post_count) || 0), 0);
    if (postCount && !force) {
      return json(res, 409, { error: `반 제출함에 아이들이 올린 제출물이 ${postCount}개 있습니다. 반을 지우면 사진도 함께 사라집니다. 먼저 [제출물 보기]에서 내려받아 두세요.`, code: 'inbox_has_posts', postCount });
    }
    for (const row of inboxBoards) {
      const board = await one('SELECT * FROM boards WHERE id = $1', [row.id]);
      if (!board) continue;
      if (!await requireSchoolBoard(res, ctx.user, board)) return;
      try { await removeBoard(board, ctx.user); }
      catch (error) { return json(res, error.status || 503, { error: error.status ? error.message : '반 제출함을 지우지 못해 반도 그대로 두었습니다. 잠시 뒤 다시 시도해 주세요.' }); }
      await log(ctx.user, 'board_deleted', `id=${board.id} title=${board.title} inbox=1 class=${cls.id} posts=${Number(row.post_count) || 0}`, req);
    }
  }
  // 반 자료(선생님이 올린 파일)도 함께 지운다 — 반 줄보다 먼저. 반이 먼저 사라지면 자료를 지울 화면이 없다.
  for (const f of files) await removeClassFile(cls.id, f);
  if (files.length) await log(ctx.user, 'class_files_deleted', `class=${cls.id} count=${files.length}`, req);
  const index = await one('SELECT value FROM settings WHERE key = $1', [clsCodeKey(cls.code)]);
  await q('DELETE FROM settings WHERE key = $1', [clsKey(cls.id)]);
  // 색인은 이 반을 가리킬 때만 지운다(다른 반이 같은 코드를 쓰고 있을 리 없지만 남의 색인을 지우지 않게)
  if (index?.value === cls.id) await q('DELETE FROM settings WHERE key = $1', [clsCodeKey(cls.code)]);
  await log(ctx.user, 'class_deleted', `id=${cls.id} code=${cls.code} label=${classLabel(cls)}`, req);
  json(res, 200, { ok: true });
});

// 반에 과정 더하기 — 그 과정으로 보드(수업)를 하나 만들고 반에 붙인다.
route('POST', /^\/api\/classes\/([0-9a-f]{12})\/curricula$/, 'teacher', async (req, res, ctx) => {
  const cls = await ownedClass(res, ctx);
  if (!cls) return;
  const programId = materialId(ctx.body?.programId);
  if (!programId) return badRequest(res, '넣을 과정을 골라 주세요.');
  const program = await one('SELECT * FROM programs WHERE id = $1', [programId]);
  if (!program) return notFound(res);
  if (ctx.user.role !== 'admin' && !program.published) return forbidden(res, '비공개 과정은 반에 넣을 수 없습니다.');
  if (await refuseInboxProgram(res, program.id)) return;
  // 수업 주인은 반을 연 선생님이다(classBoardOwner)
  const createdBy = await classBoardOwner(cls, ctx.user);
  const made = await createBoard({
    program, createdBy, roster: cls.roster,
    title: `${classLabel(cls)} · ${program.title}`.slice(0, 100),
  });
  if (!made.board) return json(res, made.status, { error: made.error });
  const board = made.board;
  // 수업은 이미 만들어졌다. 반 붙이기만 실패하면 오류 대신 알린다(다시 누르면 같은 과정이 두 번 생긴다).
  let classSaved = true;
  try { await saveBoardClassInfo(board.id, { school: cls.school, grade: cls.grade, room: cls.room, classId: cls.id }); }
  catch { classSaved = false; }
  await log(ctx.user, 'class_curriculum_added', `class=${cls.id} board=${board.id} program=${program.id} code=${board.code}`, req);
  json(res, 200, { ok: true, id: board.id, code: board.code, ...(classSaved ? {} : { classSaved: false }) });
});

// 반의 도구(도구함 웹사이트·웹앱) 고르기 — 고른 차례 그대로 학생 목록에 나온다.
route('PUT', /^\/api\/classes\/([0-9a-f]{12})\/tools$/, 'teacher', async (req, res, ctx) => {
  const cls = await ownedClass(res, ctx);
  if (!cls) return;
  const raw = ctx.body?.toolIds;
  if (!Array.isArray(raw)) return badRequest(res, '도구 목록이 잘못되었습니다.');
  const ids = [];
  for (const v of raw) {
    const n = typeof v === 'number' ? v : (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN);
    if (!Number.isSafeInteger(n) || n <= 0) return badRequest(res, '도구 목록이 잘못되었습니다.');
    if (!ids.includes(n)) ids.push(n);
  }
  if (ids.length > CLASS_TOOL_MAX) return badRequest(res, `한 반에 도구는 ${CLASS_TOOL_MAX}개까지 넣을 수 있습니다.`);
  const found = await toolsById(ids);
  if (ids.some((id) => !found.has(id))) return badRequest(res, '도구함에서 지워진 도구가 있습니다. 화면을 새로 고친 뒤 다시 골라 주세요.');
  await saveClassRow({ ...cls, tools: ids });
  await log(ctx.user, 'class_tools_saved', `id=${cls.id} tools=${ids.join(',')}`, req);
  json(res, 200, { ok: true, tools: resolveTools(ids, found) });
});

// ---- 반 자료 올리기(프로그램 첨부와 같은 서명 업로드 3단계) — 반을 연 선생님 또는 관리자 ----
// 1) 서명 업로드 주소 — 브라우저가 이 주소로 파일을 바로 PUT 한다(Vercel 4.5MB 한도를 넘는 파일도 올라간다)
route('POST', /^\/api\/classes\/([0-9a-f]{12})\/file-sign$/, 'teacher', async (req, res, ctx) => {
  const cls = await ownedClass(res, ctx);
  if (!cls) return;
  if (!storage.storageEnabled) return badRequest(res, '파일 저장소가 설정되지 않았습니다. (SUPABASE_URL/SERVICE_KEY)');
  const name = String(ctx.body?.name || '').trim();
  const ext = CLASS_FILE_EXT_RE.exec(name);
  if (!name || !ext) return badRequest(res, '올릴 수 없는 파일 형식입니다. (pdf·한글·ppt·word·excel·zip·사진)');
  const size = Number(ctx.body?.size || 0);
  if (!size || size > MAX_FILE_SIZE) return badRequest(res, '파일은 100MB 이하여야 합니다.');
  if ((await classFiles(cls.id)).length >= CLASS_FILE_MAX) return badRequest(res, `한 반에 자료는 ${CLASS_FILE_MAX}개까지 올릴 수 있습니다. 안 쓰는 자료를 지운 뒤 다시 올려 주세요.`);
  const path = `class-files/${cls.id}/${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext[1].toLowerCase()}`;
  try {
    const { uploadUrl } = await storage.createSignedUpload(path);
    json(res, 200, { uploadUrl, path });
  } catch (e) {
    json(res, 502, { error: String(e.message).slice(0, 200) });
  }
});

// 2) 올리기 끝 → 자료 한 줄 등록. 같은 경로로 다시 보내면(응답이 끊겨 다시 누름) 새 줄을 만들지 않고 그것을 준다 —
// 두 줄이 한 파일을 가리키면 하나를 지울 때 다른 줄이 깨진다.
route('POST', /^\/api\/classes\/([0-9a-f]{12})\/files$/, 'teacher', async (req, res, ctx) => {
  const cls = await ownedClass(res, ctx);
  if (!cls) return;
  if (!storage.storageEnabled) return badRequest(res, '파일 저장소가 설정되지 않았습니다.');
  const path = String(ctx.body?.path || '');
  const name = String(ctx.body?.name || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200);
  const mime = String(ctx.body?.mime || 'application/octet-stream').slice(0, 100);
  const title = String(ctx.body?.title || name).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120) || name;
  const size = Number(ctx.body?.size || 0);
  if (!classFilePathOk(cls.id, path) || !name) return badRequest(res, '잘못된 요청입니다.');
  if (!CLASS_FILE_EXT_RE.test(name)) return badRequest(res, '올릴 수 없는 파일 형식입니다. (pdf·한글·ppt·word·excel·zip·사진)');
  if (!Number.isFinite(size) || size <= 0 || size > MAX_FILE_SIZE) return badRequest(res, '파일은 100MB 이하여야 합니다.');
  const existing = await classFiles(cls.id);
  const same = existing.find((f) => f.path === path);
  if (same) return json(res, 200, { ok: true, file: publicClassFile(same) });
  if (existing.length >= CLASS_FILE_MAX) {
    await storage.removeObject(path); // 등록하지 못한 파일은 저장소에 남기지 않는다
    return badRequest(res, `한 반에 자료는 ${CLASS_FILE_MAX}개까지 올릴 수 있습니다. 안 쓰는 자료를 지운 뒤 다시 올려 주세요.`);
  }
  const file = { id: crypto.randomBytes(6).toString('hex'), name, title, mime, size, path, createdBy: ctx.user.id, createdAt: new Date().toISOString() };
  await saveSbRow(clsFileKey(cls.id, file.id), JSON.stringify(file));
  await log(ctx.user, 'class_file_added', `class=${cls.id} file=${file.id} name=${name} size=${size}`, req);
  json(res, 200, { ok: true, file: publicClassFile(file) });
});

// 선생님이 반 자료 받아 보기 — 원래 파일 이름으로 저장되게 서명 주소로 보낸다
route('GET', /^\/api\/classes\/([0-9a-f]{12})\/files\/([0-9a-f]{12})\/download$/, 'teacher', async (req, res, ctx) => {
  const cls = await ownedClass(res, ctx);
  if (!cls) return;
  const f = await loadClassFile(cls.id, ctx.params[1]);
  if (!f) return notFound(res);
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  try {
    const url = await storage.createSignedDownload(f.path, { downloadName: f.name });
    res.writeHead(302, { Location: url, 'Cache-Control': 'private, no-store' });
    res.end();
  } catch {
    json(res, 502, { error: '파일을 불러올 수 없습니다.' });
  }
});

// Only image files can be displayed inline. The same ownership check as downloading applies.
route('GET', /^\/api\/classes\/([0-9a-f]{12})\/files\/([0-9a-f]{12})\/preview$/, 'teacher', async (req, res, ctx) => {
  const cls = await ownedClass(res, ctx);
  if (!cls) return;
  const f = await loadClassFile(cls.id, ctx.params[1]);
  if (!f || !/\.(png|jpe?g|webp|gif)$/i.test(f.name)) return notFound(res);
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  try {
    const url = await storage.createSignedDownload(f.path, { ttl: 120 });
    res.writeHead(302, { Location: url, 'Cache-Control': 'private, no-store' }); res.end();
  } catch { json(res, 502, { error: '사진을 불러올 수 없습니다.' }); }
});

route('DELETE', /^\/api\/classes\/([0-9a-f]{12})\/files\/([0-9a-f]{12})$/, 'teacher', async (req, res, ctx) => {
  const cls = await ownedClass(res, ctx);
  if (!cls) return;
  const f = await loadClassFile(cls.id, ctx.params[1]);
  if (!f) return notFound(res);
  await removeClassFile(cls.id, f);
  await log(ctx.user, 'class_file_deleted', `class=${cls.id} file=${f.id} name=${f.name}`, req);
  json(res, 200, { ok: true });
});

// 함께 보는 선생님 목록·더하기·빼기 (수업을 연 사람·관리자만)
// revoke: 빼기는 학교 권한을 잃은 뒤에도 된다 — 넘겨준 것을 거두는 길은 늘 열어 둔다.
async function ownedBoard(res, ctx, { revoke = false } = {}) {
  const board = await one('SELECT * FROM boards WHERE id = $1', [Number(ctx.params[0])]);
  if (!board) { notFound(res); return null; }
  if (!canManageBoard(ctx.user, board)) { forbidden(res, '수업을 연 선생님만 함께 볼 선생님을 정할 수 있습니다.'); return null; }
  if (!revoke && !await requireSchoolBoard(res, ctx.user, board)) return null;
  return board;
}
async function viewerList(boardId) {
  const ids = await boardViewerIds(boardId);
  if (!ids.length) return [];
  const users = await q('SELECT id, name, username FROM users WHERE id = ANY($1::bigint[])', [ids.map(String)]);
  return ids.map((id) => users.find((u) => Number(u.id) === id)).filter(Boolean)
    .map((u) => ({ id: Number(u.id), name: u.name || u.username, username: u.username }));
}
route('GET', /^\/api\/boards\/(\d+)\/viewers$/, 'teacher', async (req, res, ctx) => {
  const board = await ownedBoard(res, ctx);
  if (!board) return;
  json(res, 200, { viewers: await viewerList(board.id) });
});
route('POST', /^\/api\/boards\/(\d+)\/viewers$/, 'teacher', async (req, res, ctx) => {
  const board = await ownedBoard(res, ctx);
  if (!board) return;
  const username = String(ctx.body?.username || '').trim();
  if (!username) return badRequest(res, '함께 볼 선생님의 모아허브 아이디를 적어 주세요.');
  const target = await one('SELECT id, name, username, role, active FROM users WHERE username = $1', [username]);
  if (!target || target.active === false || !['teacher', 'admin'].includes(target.role)) {
    return badRequest(res, '그 아이디의 선생님 계정을 찾지 못했습니다. 아이디를 확인하거나 관리자에게 계정을 요청해 주세요.');
  }
  if (Number(target.id) === Number(board.created_by)) return badRequest(res, '수업을 연 선생님은 이미 볼 수 있습니다.');
  const ids = await boardViewerIds(board.id);
  if (!ids.includes(Number(target.id))) {
    if (ids.length >= 20) return badRequest(res, '함께 볼 선생님은 20명까지 정할 수 있습니다.');
    await saveBoardViewerIds(board.id, [...ids, Number(target.id)]);
    await log(ctx.user, 'board_viewer_added', `board=${board.id} user=${target.id}`, req);
  }
  json(res, 200, { viewers: await viewerList(board.id) });
});
route('DELETE', /^\/api\/boards\/(\d+)\/viewers\/(\d+)$/, 'teacher', async (req, res, ctx) => {
  const board = await ownedBoard(res, ctx, { revoke: true });
  if (!board) return;
  const removed = Number(ctx.params[1]);
  const ids = await boardViewerIds(board.id);
  if (ids.includes(removed)) {
    await saveBoardViewerIds(board.id, ids.filter((id) => id !== removed));
    await log(ctx.user, 'board_viewer_removed', `board=${board.id} user=${removed}`, req);
  }
  json(res, 200, { viewers: await viewerList(board.id) });
});

// 보드에 공유할 수업자료 후보(프로그램의 링크·파일) + 현재 공유 상태
route('GET', /^\/api\/boards\/(\d+)\/items$/, 'teacher', async (req, res, ctx) => {
  const board = await one('SELECT * FROM boards WHERE id = $1', [Number(ctx.params[0])]);
  if (!board) return notFound(res);
  if (!canManageBoard(ctx.user, board)) return forbidden(res, '이 보드를 관리할 권한이 없습니다.');
  if (!await requireSchoolBoard(res, ctx.user, board)) return;
  const program = await one('SELECT * FROM programs WHERE id = $1', [board.program_id]);
  const links = await q('SELECT id, kind, label, url, lesson_id FROM program_links WHERE program_id = $1 ORDER BY position, id', [program.id]);
  const files = await q('SELECT id, name, mime, size, lesson_id FROM program_files WHERE program_id = $1 ORDER BY id', [program.id]);
  const lessons = await q('SELECT * FROM lessons WHERE program_id = $1 ORDER BY position, id', [program.id]);
  const shared = await q("SELECT item_type, link_id, file_id FROM board_items WHERE board_id = $1", [board.id]);
  json(res, 200, {
    board: { id: board.id, title: board.title, code: board.code, isOpen: !!board.is_open },
    program: { id: program.id, title: program.title },
    links, files, lessons,
    sharedLinkIds: shared.filter((s) => s.item_type === 'link').map((s) => s.link_id),
    sharedFileIds: shared.filter((s) => s.item_type === 'file').map((s) => s.file_id),
  });
});

// 보드에 학생 공유 자료 설정(교사가 체크한 것으로 전체 교체)
route('PUT', /^\/api\/boards\/(\d+)\/items$/, 'teacher', async (req, res, ctx) => {
  const board = await one('SELECT * FROM boards WHERE id = $1', [Number(ctx.params[0])]);
  if (!board) return notFound(res);
  if (!canManageBoard(ctx.user, board)) return forbidden(res, '이 보드를 관리할 권한이 없습니다.');
  if (!await requireSchoolBoard(res, ctx.user, board)) return;
  const linkIds = Array.isArray(ctx.body?.link_ids) ? materialIds(ctx.body.link_ids) : [];
  const fileIds = Array.isArray(ctx.body?.file_ids) ? materialIds(ctx.body.file_ids) : [];
  const pos = await transaction(async c => {
    // Serialize the entire replacement with admin link edits and plan sharing.
    await c.q('SELECT pg_advisory_xact_lock(hashtext($1))',[`program-links:${board.program_id}`]);
    const links = await c.q('SELECT id,url FROM program_links WHERE program_id = $1', [board.program_id]);
    const validLinks = new Map(links.map(r=>[materialId(r.id),r.url]));
    const expected = ctx.body?.link_urls;
    if (expected !== undefined && linkIds.some(id=>!validLinks.has(id) || expected?.[id] !== validLinks.get(id))) return null;
    const validFiles = new Set((await c.q('SELECT id FROM program_files WHERE program_id = $1', [board.program_id])).map((r) => materialId(r.id)).filter(Boolean));
    await c.q('DELETE FROM board_items WHERE board_id = $1', [board.id]);
    let count = 0;
    for (const id of linkIds) {
      if (validLinks.has(id)) await c.q("INSERT INTO board_items (board_id, item_type, link_id, position) VALUES ($1,'link',$2,$3)", [board.id, id, count++]);
    }
    for (const id of fileIds) {
      if (validFiles.has(id)) await c.q("INSERT INTO board_items (board_id, item_type, file_id, position) VALUES ($1,'file',$2,$3)", [board.id, id, count++]);
    }
    return count;
  });
  if (pos === null) return json(res,409,{error:'선택한 자료의 주소가 변경되었습니다. 다시 불러와 확인하세요.'});
  await log(ctx.user, 'board_items_updated', `board=${board.id} links=${linkIds.length} files=${fileIds.length}`, req);
  json(res, 200, { ok: true, count: pos });
});

// 게시물 숨김 토글 (보드 관리자)
route('PATCH', /^\/api\/posts\/(\d+)$/, 'teacher', async (req, res, ctx) => {
  const post = await one('SELECT * FROM board_posts WHERE id = $1', [Number(ctx.params[0])]);
  if (!post) return notFound(res);
  const board = await one('SELECT * FROM boards WHERE id = $1', [post.board_id]);
  if (!canManageBoard(ctx.user, board)) return forbidden(res);
  if (!await requireSchoolBoard(res, ctx.user, board)) return;
  if (ctx.body?.hidden !== undefined) {
    try { require('./student-board').sameOrigin(req); if (await studentBoardService().moderate(post.id, ctx.user, ctx.body.hidden)) return json(res,200,{ok:true}); }
    catch(e) { return json(res,e.status||500,{error:e.status?e.message:'공개 설정을 변경하지 못했습니다.'}); }
    await q('UPDATE board_posts SET hidden = $1 WHERE id = $2', [!!ctx.body.hidden, post.id]);
  }
  json(res, 200, { ok: true });
});

// 게시물 삭제 (보드 관리자) — 첨부 원본 소멸
route('DELETE', /^\/api\/posts\/(\d+)$/, 'teacher', async (req, res, ctx) => {
  const post = await one('SELECT * FROM board_posts WHERE id = $1', [Number(ctx.params[0])]);
  if (!post) return notFound(res);
  const board = await one('SELECT * FROM boards WHERE id = $1', [post.board_id]);
  if (!canManageBoard(ctx.user, board)) return forbidden(res);
  if (!await requireSchoolBoard(res, ctx.user, board)) return;
  // 사진 여러 장 가운데 첫 장만 board_posts 에 있다. 나머지는 메타에서 찾아 함께 지운다.
  const meta = await one('SELECT value FROM settings WHERE key=$1', [`sb:post:${post.id}`]);
  const paths = require('./student-board').storagePathsOf(meta?.value, post);
  for (const path of paths) await storage.removeObject(path);
  await q('DELETE FROM board_posts WHERE id = $1', [post.id]);
  await q('DELETE FROM settings WHERE key=$1', [`sb:post:${post.id}`]);
  await log(ctx.user, 'post_deleted', `id=${post.id} board=${post.board_id} name=${post.student_name} files=${paths.length}`, req);
  json(res, 200, { ok: true });
});

// 학생 결과물 일괄 다운로드 (교사 — 파일이 붙은 게시물 전체의 서명 URL 목록 반환)
// zip 의존성 없이: 프론트가 이 목록을 받아 순차 다운로드한다. 파일명은 '이름_원본파일명'.
route('GET', /^\/api\/boards\/(\d+)\/download-all$/, 'teacher', async (req, res, ctx) => {
  const board = await one('SELECT * FROM boards WHERE id = $1', [Number(ctx.params[0])]);
  if (!board) return notFound(res);
  if (!await boardAccess(res, ctx.user, board)) return;
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  const posts = await q(
    `SELECT p.id, p.student_name, p.file_name, p.mime, p.size, p.storage_path, m.value AS meta
     FROM board_posts p LEFT JOIN settings m ON m.key = 'sb:post:' || p.id::text
     WHERE p.board_id = $1 ORDER BY p.id`, [board.id]);
  const safe = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, '_').trim();
  const {attachmentsOf} = require('./student-board');
  const files = [];
  for (const p of posts) {
    let meta = null;
    try { meta = p.meta ? JSON.parse(p.meta) : null; } catch { meta = null; }
    const list = attachmentsOf(meta, p);
    // 사진이 여러 장이면 이름에 장 번호를 붙여 한 학생 것끼리 붙어 정렬되게 한다.
    for (const [index, a] of list.entries()) {
      try {
        const base = a.name || 'file';
        const seq = list.length > 1 ? `_${index + 1}` : '';
        const downloadName = `${safe(p.student_name)}${seq}_${safe(base)}`.slice(0, 180);
        files.push({ id: p.id, index, name: downloadName, url: await storage.createSignedDownload(a.path, { downloadName }) });
      } catch { /* 개별 파일 실패는 건너뛴다 */ }
    }
  }
  await log(ctx.user, 'board_download_all', `board=${board.id} files=${files.length}`, req);
  json(res, 200, { count: files.length, files });
});

// 학생 결과물 다운로드 (교사 — 수합 목적이므로 항상 허용, 원본 파일명 유지)
route('GET', /^\/api\/posts\/(\d+)\/download(?:\/(\d+))?$/, 'teacher', async (req, res, ctx) => {
  const post = await one('SELECT * FROM board_posts WHERE id = $1', [Number(ctx.params[0])]);
  if (!post) return notFound(res);
  const board = await one('SELECT * FROM boards WHERE id = $1', [post.board_id]);
  if (!board) return forbidden(res);
  if (!await boardAccess(res, ctx.user, board)) return;
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  const metaRow = await one('SELECT value FROM settings WHERE key=$1', [`sb:post:${post.id}`]);
  let meta = null;
  try { meta = metaRow?.value ? JSON.parse(metaRow.value) : null; } catch { meta = null; }
  const list = require('./student-board').attachmentsOf(meta, post);
  const file = list[Number(ctx.params[1] || 0)];
  if (!file) return notFound(res);
  try {
    const url = await storage.createSignedDownload(file.path, (req.url?.endsWith('?play=1') && String(file.mime).startsWith('audio/')) ? {} : { downloadName: file.name || 'file' });
    await log(ctx.user, 'post_downloaded', `id=${post.id} name=${file.name}`, req);
    res.writeHead(302, { Location: url, 'Cache-Control': 'private, no-store' });
    res.end();
  } catch {
    json(res, 502, { error: '파일을 불러올 수 없습니다.' });
  }
});

// School-bound boards additionally require a live student account membership.

// 보드 입장: 보드 정보 + 공개 게시물
route('GET', /^\/api\/join-board\/([A-Za-z0-9]{4,10})$/, null, async (req, res, ctx) => {
  if (await siteClosed(res)) return;
  const found = await openBoardByCode(ctx.params[0]);
  if (!found) return json(res, 403, { error: 'board_closed', message: '마감되었거나 없는 보드입니다.' });
  let studentContext;
  try { studentContext = await studentBoardService().joinContext(req,res,ctx.params[0]); }
  catch (e) { return json(res,e.status||503,{error:e.status?e.message:'학생 입장을 확인하지 못했습니다.'}); }
  const materials = studentContext.materials || await sharedMaterials(found.board.id);
  res.setHeader('Cache-Control', 'no-store');
  json(res, 200, {
    board: { title: found.board.title, code: found.board.code, ...(!studentContext.accountLinked && !studentContext.materials && materials.links.some(link=>link.url==='https://aitool-green-ten.vercel.app/story-voice/') ? {roster:String(found.board.roster || '').split(/\r?\n/).map(n=>n.trim()).filter(Boolean)} : {}) },
    programTitle: found.program.title,
    // Account Career UUIDs remain server-side; draftScope is not an authentication token.
    ...studentContext,
    materials, // 교사가 학생에게 보여주기로 한 수업자료 (링크·파일)
    posts: [], // Legacy public posts are not exposed to students.
  });
});

// 학생용: 공유된 파일 열람 (60초 inline 서명 URL) — 보드에 공유된 파일만
route('GET', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/file\/(\d+)\/view$/, null, async (req, res, ctx) => {
  if (await siteClosed(res)) return;
  let access;
  try { access = await studentBoardService().authorizeAccess(req,res,ctx.params[0]); }
  catch (e) { return json(res,e.status||503,{error:e.status?e.message:'학생 입장을 확인하지 못했습니다.'}); }
  const f = await studentSharedFile(ctx.params[0], ctx.params[1], access.liveMaterials);
  if (!f) return json(res, 403, { error: 'not_shared', message: '지금은 열람할 수 없는 자료입니다.' });
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  try {
    const url = await storage.createSignedDownload(f.storage_path, { ttl: 60 });
    json(res, 200, { url, mime: f.mime, name: f.name });
  } catch { json(res, 502, { error: '파일을 불러올 수 없습니다.' }); }
});

// 학생용: 공유된 HTML 웹앱 실행 (새 탭) — 보드에 공유된 파일만
route('GET', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/file\/(\d+)\/open$/, null, async (req, res, ctx) => {
  if (await siteClosed(res)) return;
  let access;
  try { access = await studentBoardService().authorizeAccess(req,res,ctx.params[0]); }
  catch (e) { return json(res,e.status||503,{error:e.status?e.message:'학생 입장을 확인하지 못했습니다.'}); }
  const f = await studentSharedFile(ctx.params[0], ctx.params[1], access.liveMaterials);
  if (!f) return json(res, 403, { error: 'not_shared', message: '지금은 열 수 없는 자료입니다.' });
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  const isHtml = /\.html?$/i.test(f.name) || f.mime === 'text/html';
  try {
    const url = await storage.createSignedDownload(f.storage_path, { ttl: 600 });
    if (isHtml && Number(f.size || 0) <= 3_500_000) {
      const r = await fetch(url);
      if (!r.ok) throw new Error('storage fetch failed');
      const html = await injectLessonVideo(Buffer.from(await r.arrayBuffer()).toString('utf-8'), f.program_id, access.liveMaterials?.links);
      // 유튜브 임베드가 출처를 확인할 수 있도록 origin만 전송(오류 153 방지)
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
      return res.end(Buffer.from(html, 'utf-8'));
    }
    res.writeHead(302, { Location: url, 'Cache-Control': 'private, no-store' });
    res.end();
  } catch { json(res, 502, { error: '파일을 불러올 수 없습니다.' }); }
});

// 학생용: 수업에 붙인 도구함 웹앱·웹사이트 실행 (새 탭) — 보드에 공유된 링크만.
// 교사 경로(/api/tools/:id/open)는 로그인이 있어야 해서 학생 태블릿에서는 401 이 났다.
route('GET', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/tool\/(\d+)\/open$/, null, async (req, res, ctx) => {
  if (await siteClosed(res)) return;
  let access;
  try { access = await studentBoardService().authorizeAccess(req,res,ctx.params[0]); }
  catch (e) { return json(res,e.status||503,{error:e.status?e.message:'학생 입장을 확인하지 못했습니다.'}); }
  const t = await studentSharedTool(ctx.params[0], ctx.params[1], access.liveMaterials);
  if (!t) return json(res, 403, { error: 'not_shared', message: '지금은 열 수 없는 자료입니다.' });
  await sendTool(res, t);
});

// 학생: 반 코드로 입장 — 그 반의 과정·도구 목록. 과정을 누르면 예전 수업 코드(#/board/<코드>)로 간다.
// 이름·명단·선생님 정보·내부 번호(도구 번호 말고)는 싣지 않는다. 열린 과정 + 공개 프로그램만 보인다
// (openBoardByCode 와 같은 기준 — 눌러도 못 들어가는 과정을 보여 주지 않는다).
async function openClassByCode(res, code) {
  const cls = await classByCode(String(code).toLowerCase());
  if (!cls) { json(res, 404, { error: 'class_not_found', message: '없는 반 코드입니다. 코드를 다시 확인해 주세요.' }); return null; }
  if (!cls.isOpen) { json(res, 403, { error: 'class_closed', message: '지금은 닫힌 반입니다. 선생님께 여쭤 보세요.' }); return null; }
  return cls;
}
route('GET', /^\/api\/join-class\/([A-Za-z0-9]{4,10})$/, null, async (req, res, ctx) => {
  res.setHeader('Cache-Control', 'no-store');
  if (await siteClosed(res)) return;
  const cls = await openClassByCode(res, ctx.params[0]);
  if (!cls) return;
  // 과정과 반 제출함(+ 반 자료)을 한 번에 읽고 나눈다. 반 제출함은 과정 목록에 섞지 않고 inbox 로 따로 준다.
  const { boards: linked, files } = await classLinks(cls.id);
  const ids = linked.map((r) => r.id);
  const inboxSet = new Set(linked.filter((r) => r.inbox).map((r) => r.id));
  const rows = ids.length ? await q(
    `SELECT b.id, b.code, b.is_open, p.title AS program_title, p.published AS program_published
       FROM boards b JOIN programs p ON p.id = b.program_id
      WHERE b.id = ANY($1::bigint[]) ORDER BY b.id`, [ids]) : [];
  const open = (b) => b.is_open && b.program_published;
  const inboxRow = rows.find((b) => inboxSet.has(String(b.id)) && open(b));
  const tools = await toolsById(cls.tools);
  json(res, 200, {
    class: { label: classLabel(cls), school: cls.school, grade: cls.grade, room: cls.room },
    // 활동지·사진 올리기 — 누르면 #/board/<코드>. 반 제출함이 마감됐거나 아직 없으면 null
    inbox: inboxRow ? { code: inboxRow.code } : null,
    curricula: rows.filter((b) => !inboxSet.has(String(b.id)) && open(b)).map((b) => ({ title: b.program_title, code: b.code })),
    tools: resolveTools(cls.tools, tools),
    // 선생님이 올린 반 자료 — 누르면 /api/join-class/<코드>/file/<id> 로 내려받는다. 저장소 경로는 싣지 않는다.
    files: files.map(publicClassFile),
  });
});
// 학생: 반 자료 내려받기. 반이 열려 있고 그 반의 자료일 때만, 2분짜리 서명 주소로 보낸다(원래 파일 이름으로 저장).
// 키에 반 id 가 들어 있어 다른 반 자료 번호는 이 반 키로 찾히지 않는다(404).
route('GET', /^\/api\/join-class\/([A-Za-z0-9]{4,10})\/file\/([0-9a-f]{12})$/, null, async (req, res, ctx) => {
  res.setHeader('Cache-Control', 'no-store');
  if (await siteClosed(res)) return;
  const cls = await openClassByCode(res, ctx.params[0]);
  if (!cls) return;
  const f = await loadClassFile(cls.id, ctx.params[1]);
  if (!f) return json(res, 404, { error: 'file_not_found', message: '지금은 받을 수 없는 자료입니다. 선생님께 여쭤 보세요.' });
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  try {
    const url = await storage.createSignedDownload(f.path, { ttl: 120, downloadName: f.name });
    res.writeHead(302, { Location: url, 'Cache-Control': 'no-store' });
    res.end();
  } catch {
    json(res, 502, { error: '파일을 불러올 수 없습니다. 잠시 뒤 다시 눌러 주세요.' });
  }
});
// The class code must still be open and the image must belong to that class.
route('GET', /^\/api\/join-class\/([A-Za-z0-9]{4,10})\/file\/([0-9a-f]{12})\/preview$/, null, async (req, res, ctx) => {
  res.setHeader('Cache-Control', 'no-store');
  if (await siteClosed(res)) return;
  const cls = await openClassByCode(res, ctx.params[0]);
  if (!cls) return;
  const f = await loadClassFile(cls.id, ctx.params[1]);
  if (!f || !/\.(png|jpe?g|webp|gif)$/i.test(f.name)) return notFound(res);
  if (!storage.storageEnabled) return json(res, 502, { error: '파일 저장소가 설정되지 않았습니다.' });
  try {
    const url = await storage.createSignedDownload(f.path, { ttl: 120 });
    res.writeHead(302, { Location: url, 'Cache-Control': 'no-store' }); res.end();
  } catch { json(res, 502, { error: '사진을 불러올 수 없습니다.' }); }
});
// 학생: 반에 넣은 도구 열기. 도구함은 관리자 공용 보관함이라 '이 반에 넣은 것'만 연다.
route('GET', /^\/api\/join-class\/([A-Za-z0-9]{4,10})\/tool\/(\d+)\/open$/, null, async (req, res, ctx) => {
  res.setHeader('Cache-Control', 'no-store');
  if (await siteClosed(res)) return;
  const cls = await openClassByCode(res, ctx.params[0]);
  if (!cls) return;
  const toolId = Number(ctx.params[1]);
  const t = cls.tools.includes(toolId) ? await one('SELECT * FROM tools WHERE id = $1', [toolId]) : null;
  if (!t) return json(res, 403, { error: 'not_shared', message: '지금은 열 수 없는 도구입니다.' });
  await sendTool(res, t);
});

// Student submission routes share the existing board/program/site access gates.
let studentBoardApi;
function studentBoardService() {
  if (!studentBoardApi) studentBoardApi = require('./student-board').createService({
    db:require('./db'), storage, openBoardByCode, sharedMaterials, parseCookies,
    secure:!!COOKIE_SECURE, clientIp,
    resolveStudent:(req,options)=>require('./student-accounts/http').resolveStudent(req,options),
    authorizeStudent:(req,schoolId)=>require('./student-accounts/http').authorizeStudent(req,schoolId),
    authorizeSchool:(user,schoolId)=>require('./student-accounts/http').authorizeSchool(user,schoolId),
    logoutStudent:(req,res)=>require('./student-accounts/http').logoutStudent(req,res),
    careerAvailable:()=>require('./student-accounts/http').configured(),
  });
  return studentBoardApi;
}
function studentBoardRoute(action, { teacher=false, leave=false } = {}) {
  return async (req,res,ctx) => {
    res.setHeader('Cache-Control','private, no-store');
    if (!teacher && !leave && await siteClosed(res)) return;
    try {
      const api = studentBoardService();
      if (teacher && req.method !== 'GET') require('./student-board').sameOrigin(req);
      const args = teacher ? [ctx.params[0],ctx.user,ctx.body] : [req,res,ctx.params[0],ctx.params[1] || ctx.body];
      // 첨부가 여러 장인 제출은 주소 끝에 몇 번째 장인지가 붙는다.
      if (!teacher && ctx.params[2] !== undefined) args.push(ctx.params[2]);
      if (action === 'saveCareer') args.push(ctx.body);
      json(res,200,await api[action](...args));
    } catch(e) {
      // 상태 없는 오류 = 예상 못 한 서버 오류. 남기지 않으면 학생 화면의 500 을 추적할 방법이 없다.
      if (!e.status) console.error(`학생 화면 오류 [${action}]`, req.url, e);
      json(res,e.status||500,{error:e.status?e.message:'제출 처리 중 오류가 발생했습니다. 같은 내용으로 다시 시도하세요.'});
    }
  };
}
route('GET', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/submissions$/, null, studentBoardRoute('list'));
route('GET', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/live$/, null, studentBoardRoute('liveStatus'));
route('GET', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/science-career$/, null, studentBoardRoute('activityContext'));
route('POST', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/science-career$/, null, async (req,res,ctx) => {
  // This path receives the existing /api/join-board/ scoped board cookie; the general ingest path does not.
  return require('./career-log').handleCareerLogIngest(req,res,{...ctx.body,board_code:ctx.params[0],program_ref:'science-observation-ai-03'}, {
    authorizeScience:(body)=>studentBoardService().authorizeActivity(req,res,ctx.params[0],body),
  });
});
route('POST', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/file-sign$/, null, studentBoardRoute('sign'));
route('POST', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/posts$/, null, studentBoardRoute('submit'));
route('POST', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/career-records\/(\d+)\/retry$/, null, studentBoardRoute('saveCareer'));
route('GET', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/career-records$/, null, studentBoardRoute('records'));
route('GET', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/career-records\/(\d+)\/file(?:\/(\d+))?$/, null, studentBoardRoute('recordFile'));
route('GET', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/submission-file\/(\d+)(?:\/(\d+))?$/, null, studentBoardRoute('file'));
route('POST', /^\/api\/join-board\/([A-Za-z0-9]{4,10})\/leave$/, null, studentBoardRoute('leave',{leave:true}));
route('GET', /^\/api\/boards\/(\d+)\/submission-settings$/, 'teacher', studentBoardRoute('settings',{teacher:true}));
route('GET', /^\/api\/boards\/(\d+)\/career-records$/, 'teacher', studentBoardRoute('teacherRecords',{teacher:true}));
route('PUT', /^\/api\/boards\/(\d+)\/submission-settings$/, 'teacher', studentBoardRoute('saveSettings',{teacher:true}));
route('PUT', /^\/api\/boards\/(\d+)\/live$/, 'teacher', studentBoardRoute('saveLive',{teacher:true}));

// ================= 사용자 관리 =================
route('GET', /^\/api\/users$/, 'admin', async (req, res, ctx) => {
  const all = await q(`${USER_SELECT} ORDER BY role, username`);
  json(res, 200, { users: all.map((u) => ({ ...publicUser(u), manageable: u.id !== ctx.user.id })) });
});

route('POST', /^\/api\/users$/, 'admin', async (req, res, ctx) => {
  const { username, name, role, password } = ctx.body || {};
  if (!USERNAME_RE.test(String(username || ''))) {
    return badRequest(res, '아이디는 3~30자의 영문/숫자/._- 만 가능합니다.');
  }
  if (!name || String(name).trim().length === 0) return badRequest(res, '이름을 입력하세요.');
  if (!ROLE_LABELS[role]) return badRequest(res, '올바르지 않은 역할입니다.');
  if (!validPassword(password)) return badRequest(res, '비밀번호는 8자 이상이어야 합니다.');
  try {
    const r = await one(
      `INSERT INTO users (username, password_hash, name, role, must_change_password)
       VALUES ($1, $2, $3, $4, true) RETURNING id`,
      [String(username).trim(), hashPassword(String(password)), String(name).trim(), role]
    );
    await log(ctx.user, 'user_created', `id=${r.id} username=${username} role=${role}`, req);
    json(res, 200, { ok: true, id: r.id });
  } catch (e) {
    if (String(e.message).includes('duplicate key')) return badRequest(res, '이미 존재하는 아이디입니다.');
    throw e;
  }
});

route('PATCH', /^\/api\/users\/(\d+)$/, 'admin', async (req, res, ctx) => {
  const target = await one('SELECT * FROM users WHERE id = $1', [Number(ctx.params[0])]);
  if (!target) return notFound(res);
  if (target.id === ctx.user.id) return badRequest(res, '본인 계정은 여기서 변경할 수 없습니다.');
  const { active, name } = ctx.body || {};
  if (active !== undefined) {
    await q('UPDATE users SET active = $1 WHERE id = $2', [!!active, target.id]);
    // 회수 스위치 2: 정지 즉시 세션 삭제 → 다음 요청부터 강퇴 (auth.js가 매 요청 active=true 확인)
    if (!active) await q('DELETE FROM sessions WHERE user_id = $1', [target.id]);
  }
  if (name !== undefined && String(name).trim()) {
    await q('UPDATE users SET name = $1 WHERE id = $2', [String(name).trim(), target.id]);
  }
  await log(ctx.user, 'user_updated', `id=${target.id} ${JSON.stringify(ctx.body).slice(0, 200)}`, req);
  json(res, 200, { ok: true });
});

route('POST', /^\/api\/users\/(\d+)\/reset-password$/, 'admin', async (req, res, ctx) => {
  const target = await one('SELECT * FROM users WHERE id = $1', [Number(ctx.params[0])]);
  if (!target) return notFound(res);
  const { password } = ctx.body || {};
  if (!validPassword(password)) return badRequest(res, '비밀번호는 8자 이상이어야 합니다.');
  await q('UPDATE users SET password_hash = $1, must_change_password = true WHERE id = $2', [hashPassword(String(password)), target.id]);
  await q('DELETE FROM sessions WHERE user_id = $1', [target.id]);
  await log(ctx.user, 'password_reset', `target=${target.username}`, req);
  json(res, 200, { ok: true });
});

route('DELETE', /^\/api\/users\/(\d+)$/, 'admin', async (req, res, ctx) => {
  const target = await one('SELECT * FROM users WHERE id = $1', [Number(ctx.params[0])]);
  if (!target) return notFound(res);
  if (target.id === ctx.user.id) return badRequest(res, '본인 계정은 삭제할 수 없습니다.');
  await q('DELETE FROM sessions WHERE user_id = $1', [target.id]);
  await q('DELETE FROM users WHERE id = $1', [target.id]);
  await log(ctx.user, 'user_deleted', `target=${target.username}`, req);
  json(res, 200, { ok: true });
});

// ================= 사이트 설정 (킬스위치) =================
route('GET', /^\/api\/settings$/, 'teacher', async (req, res) => {
  json(res, 200, { settings: await getSettings() });
});

route('PATCH', /^\/api\/settings$/, 'admin', async (req, res, ctx) => {
  const b = ctx.body || {};
  // 회수 스위치 3: site_open=false → 관리자를 제외한 모든 API가 즉시 403 site_closed
  if (b.site_open !== undefined) await setSetting('site_open', !!b.site_open);
  if (b.site_notice !== undefined) await setSetting('site_notice', String(b.site_notice ?? '').slice(0, 500));
  await log(ctx.user, 'settings_updated', JSON.stringify(b).slice(0, 200), req);
  json(res, 200, { settings: await getSettings() });
});

// ================= 감사 로그 =================
route('GET', /^\/api\/logs$/, 'admin', async (req, res) => {
  const rows = await q(`SELECT *, ${TS('created_at')} AS created_at FROM audit_logs ORDER BY id DESC LIMIT 300`);
  json(res, 200, { logs: rows });
});

// ================= 디스패처 =================
async function handleApi(req, res, pathname, body) {
  if (pathname.startsWith('/api/student-accounts/')) {
    return require('./student-accounts/http').handle(req, res, pathname, body, {
      getSessionUser, getSettings,
      findTeacher:id=>one('SELECT id,role,active FROM users WHERE id=$1',[id]),
    });
  }
  await ready(); // 스키마·시드 초기화 (인스턴스당 1회)
  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = r.pattern.exec(pathname);
    if (!m) continue;

    // 인증
    let user = null;
    let token = null;
    if (r.minRole !== null) {
      const session = await getSessionUser(req);
      if (!session) return json(res, 401, { error: '로그인이 필요합니다.' });
      user = session.user;
      token = session.token;
      if (roleLevel(user.role) < roleLevel(r.minRole)) return forbidden(res);

      // 사이트 킬스위치: 관리자가 아니면 폐쇄 중 모든 API 차단 (예외 경로 제외)
      if (user.role !== 'admin' && !SITE_EXEMPT.some((re) => re.test(pathname))) {
        const s = await getSettings();
        if (!s.site_open) return json(res, 403, { error: 'site_closed', notice: s.site_notice || '' });
      }
    }
    return r.handler(req, res, { user, token, params: m.slice(1), body });
  }
  notFound(res);
}

module.exports = { handleApi };
