'use strict';

const { one, q, getSettings } = require('./db');
const { originAllowed, resolveIntegration } = require('./career-log-integrations');
const { validAviationSubmission } = require('./aviation-record');

function send(res, status, body, origin = '') {
  if (origin && originAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.statusCode = status;
  res.end(JSON.stringify(body));
}

function validUuid(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function cleanText(value, max) {
  if (value == null) return null;
  const text = String(value).trim();
  return text ? text.slice(0, max) : null;
}

async function handleCareerLogIngest(req, res, body, {authorizeScience} = {}) {
  const origin = String(req.headers.origin || '');
  if (req.method === 'OPTIONS') {
    if (!originAllowed(origin)) return send(res, 403, { error: 'origin_not_allowed' });
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'content-type');
    res.setHeader('Vary', 'Origin');
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'method_not_allowed' }, origin);

  const integration = resolveIntegration(body?.program_ref);
  if (!integration || !originAllowed(origin, integration)) return send(res, 403, { error: 'origin_not_allowed' }, origin);
  const science = integration.programRef === 'science-observation-ai-03';
  if (science && typeof authorizeScience !== 'function') return send(res,403,{error:'science_board_session_required'},origin);

  const settings = await getSettings();
  if (!settings.site_open) return send(res, 403, { error: 'site_closed' }, origin);

  const boardCode = String(body?.board_code || '').trim().toLowerCase();
  if (!/^[a-z0-9]{4,10}$/i.test(boardCode)) return send(res, 400, { error: 'invalid_board_code' }, origin);

  // 공개된 수업 코드만으로 아무 MOAKIT 프로그램에 기록을 만들 수 없도록,
  // 현재 열려 있는 보드와 요청한 교과 앱 링크가 같은 프로그램에 있는지 함께 확인한다.
  const board = await one(
    `SELECT b.id, b.program_id, b.is_open, b.class_date, p.title, p.published
       FROM boards b
       JOIN programs p ON p.id = b.program_id
      WHERE b.code = $1`,
    [boardCode],
  );
  if (!board || !board.is_open) return send(res, 404, { error: 'board_not_open' }, origin);
  if (!board.published) return send(res, 403, { error: 'program_not_published' }, origin);

  // A public code and a UUID in the request are not proof of student identity.
  // This applies to legacy app callers too, so they cannot forge account records.
  let studentId, scienceSessionId, config;
  try {
    const saved = await one('SELECT value FROM settings WHERE key=$1', [`sb:config:${board.id}`]);
    config = saved?.value ? JSON.parse(saved.value) : null;
    if (science) {
      // The normal board session and its page-specific draftScope are mandatory for the same-origin activity.
      const who = await authorizeScience(body);
      studentId = who.careerStudentId;
      scienceSessionId = who.activitySessionId;
    } else {
      const career = config?.career;
      if (!career?.enabled || !validUuid(career.schoolId)) return send(res, 403, {error:'career_class_not_connected'}, origin);
      const account = await require('./student-accounts/http').authorizeStudent(req,career.schoolId);
      studentId = account.careerStudentId;
    }
    if (!validUuid(studentId)) return send(res,503,{error:'student_identity_unavailable'},origin);
    if (body?.student_id != null && String(body.student_id).toLowerCase() !== studentId.toLowerCase()) {
      return send(res,409,{error:'student_identity_mismatch'},origin);
    }
  } catch (error) {
    return send(res,error.status||503,{error:error.status?error.message:'student_identity_unavailable'},origin);
  }

  // A guided class can expose a temporary assignment without any board_items write.
  // A previously shared app must not continue sending new records after a pause.
  const links = config?.live
    ? (await require('./student-board').liveMaterials(board,config,{q})).links
    : await q(
    `SELECT pl.label, pl.url
       FROM board_items bi
       JOIN program_links pl ON pl.id = bi.link_id
      WHERE bi.board_id = $1 AND bi.item_type = 'link'`,
    [board.id],
  );
  const assigned = links.some(link => {
    if (!science) return integration.linkMatches(link);
    try {
      const target = new URL(link.url,origin);
      return target.origin === origin && /3차시-학생용-감각짝맞추기\.html$/i.test(decodeURIComponent(target.pathname));
    } catch { return false; }
  });
  if (!assigned) return send(res, 403, { error: 'career_program_not_assigned' }, origin);

  const activityProcess = cleanText(body?.process, 1000);
  if (!activityProcess) return send(res, 400, { error: 'process_required' }, origin);
  const reflection = cleanText(body?.reflection, 1000);
  const artifact = cleanText(body?.artifact, 1000);
  const sourceEventId = cleanText(body?.source_event_id, 300);
  if (!sourceEventId) return send(res, 400, { error: 'source_event_id_required' }, origin);
  // program_ref가 없던 기존 History AI 호출은 기존 source_event_id 형식을 유지한다.
  // 명시적으로 V1 통합을 선택한 신규 호출에는 프로그램별 prefix를 강제한다.
  if (body?.program_ref && !sourceEventId.startsWith(integration.sourceEventPrefix)) {
    return send(res, 400, { error: 'invalid_source_event_id' }, origin);
  }

  let rawData = body?.raw_data ?? {};
  if (science) {
    const observation = rawData?.observation;
    const plant = cleanText(observation?.plant_name,200), features = cleanText(observation?.features,1000);
    const eventToken = sourceEventId.slice(`${integration.sourceEventPrefix}${boardCode}:`.length);
    if (!sourceEventId.startsWith(`${integration.sourceEventPrefix}${boardCode}:`) || !validUuid(eventToken)
      || rawData.lesson !== 3 || rawData.activity !== 'plant-observation'
      || typeof observation?.plant_name !== 'string' || typeof observation?.features !== 'string'
      || !plant || !features || observation.plant_name !== plant || observation.features !== features
      || activityProcess !== `${plant} 식물을 관찰하고 눈에 보이는 특징을 기록함`
      || artifact !== `식물 관찰 카드 · ${plant}: ${features}` || reflection !== null) {
      return send(res,400,{error:'invalid_observation'},origin);
    }
    rawData = {lesson:3,activity:'plant-observation',observation:{plant_name:plant,features}};
  }
  try {
    if (JSON.stringify(rawData).length > 50000) return send(res, 413, { error: 'raw_data_too_large' }, origin);
  } catch {
    return send(res, 400, { error: 'invalid_raw_data' }, origin);
  }
  if (integration.programRef === 'aviation-mobility-01' && !validAviationSubmission(body, {
    boardCode, studentId, sourceEventId,
  })) return send(res, 400, { error: 'invalid_career_record' }, origin);

  // Vercel Functions 런타임이 주입한 단기 OIDC 토큰만 downstream으로 전달한다.
  // 장기 service-role key나 Supabase DB 비밀값은 Hub에 두지 않는다.
  const oidc = String(req.headers['x-vercel-oidc-token'] || '');
  if (!oidc) return send(res, 503, { error: 'vercel_oidc_not_available' }, origin);
  const edgeUrl = process.env.CAREER_LOG_INGEST_URL || '';
  try {
    const url = new URL(edgeUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/functions/v1/career-log-ingest') throw new Error('invalid target');
  } catch { return send(res,503,{error:'career_log_not_configured'},origin); }

  const record = {
    student_id: studentId,
    session_ref: `hub-board:${board.id}`,
    program_ref: integration.programRef,
    occurred_at: new Date().toISOString(),
    process:activityProcess,
    artifact,
    reflection,
    source: 'hub',
    verification_status: null,
    verified_by: null,
    verified_at: null,
    raw_data: {
      ...rawData,
      hub: {
        board_id: board.id,
        program_id: board.program_id,
        class_date: board.class_date || null,
        ...(science ? {session_id:scienceSessionId} : {}),
      },
    },
    source_event_id: sourceEventId,
    supersedes_id: null,
  };

  let upstream;
  try {
    upstream = await fetch(edgeUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${oidc}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(record),
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    console.error('Career Log Edge Function unreachable', error);
    return send(res, 502, { error: 'career_log_unreachable' }, origin);
  }

  const result = await upstream.json().catch(() => ({ error: 'invalid_edge_response' }));
  if (science && upstream.ok) {
    if (result.ok !== true || !validUuid(result.record_id) || result.student_id !== studentId || typeof result.duplicate !== 'boolean') {
      return send(res,502,{error:'invalid_edge_response'},origin);
    }
    // Receipt proves storage without exposing the private Career UUID to the activity window.
    return send(res,upstream.status,{ok:true,record_id:result.record_id,duplicate:result.duplicate,source_event_id:sourceEventId,draftScope:body.draftScope},origin);
  }
  if (science) return send(res,upstream.status,{error:typeof result.error === 'string'?result.error:'career_log_store_failed'},origin);
  return send(res, upstream.status, result, origin);
}

module.exports = { handleCareerLogIngest };
