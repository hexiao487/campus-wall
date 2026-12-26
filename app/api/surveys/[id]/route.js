import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { getSessionUser } from '@/lib/auth';
import {
  SURVEY_KEY,
  RESULT_MODES,
  cleanImage,
  cleanText,
  cleanMultiText,
  parseDeadline,
  readAll,
  surveyView,
  uid,
  writeAll
} from '@/lib/ballot';

function canEdit(item, me) {
  return Boolean(me?.id) && (me.id === item.creator?.id || me.role === 'admin');
}

export async function GET(request, { params }) {
  try {
    const me = await getSessionUser(request);
    const supabase = getSupabase();
    const list = await readAll(supabase, SURVEY_KEY);
    const item = list.find((s) => s.id === params.id);
    if (!item) return NextResponse.json({ error: '问卷不存在或已删除' }, { status: 404 });
    return NextResponse.json({ survey: surveyView(item, me) });
  } catch (e) {
    return NextResponse.json({ error: '加载问卷失败：' + e.message }, { status: 500 });
  }
}

/** 发布者修改问卷（标题 / 说明 / 题目 / 截止时间 / 结果可见方式） */
export async function PATCH(request, { params }) {
  try {
    const me = await getSessionUser(request);
    if (!me?.id) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const supabase = getSupabase();
    const list = await readAll(supabase, SURVEY_KEY);
    const idx = list.findIndex((s) => s.id === params.id);
    if (idx < 0) return NextResponse.json({ error: '问卷不存在或已删除' }, { status: 404 });
    const item = list[idx];
    if (!canEdit(item, me)) return NextResponse.json({ error: '只有发布者可以修改' }, { status: 403 });

    if (body.title != null) {
      const title = cleanText(body.title, 60);
      if (!title) return NextResponse.json({ error: '标题不能为空' }, { status: 400 });
      item.title = title;
    }
    if (body.desc != null) item.desc = cleanMultiText(body.desc, 300);

    if (Array.isArray(body.questions)) {
      const nextQuestions = [];
      for (const raw of body.questions.slice(0, 8)) {
        const qId = raw && raw.id ? String(raw.id) : '';
        const qText = cleanText(raw && raw.text, 80);
        const qImage = cleanImage(raw && raw.image);
        const old = qId ? item.questions.find((q) => q.id === qId) : null;
        const opts = [];
        const seen = new Set();
        for (const o of Array.isArray(raw && raw.options) ? raw.options : []) {
          const oId = o && o.id ? String(o.id) : '';
          const oText = cleanText(o && o.text != null ? o.text : o, 60);
          const oImage = cleanImage(o && o.image);
          if (!oText && !oImage) continue;
          const exists = oId && old && old.options.some((x) => x.id === oId);
          const nextId = exists ? oId : uid('so_');
          if (seen.has(nextId)) continue;
          seen.add(nextId);
          opts.push({ id: nextId, text: oText || '看图选这个', image: oImage });
        }
        if (!qText || opts.length < 2) continue;
        nextQuestions.push({
          id: old ? old.id : uid('sq_'),
          text: qText,
          image: qImage,
          options: opts.slice(0, 8)
        });
      }
      if (!nextQuestions.length) return NextResponse.json({ error: '至少保留一道有效题目' }, { status: 400 });
      item.questions = nextQuestions;

      // 清掉已删除题目 / 选项上的答案
      const qMap = {};
      for (const q of nextQuestions) qMap[q.id] = new Set(q.options.map((o) => o.id));
      const answers = {};
      for (const [uidKey, ans] of Object.entries(item.answers || {})) {
        if (!ans || typeof ans !== 'object') continue;
        const kept = {};
        for (const [qid, optId] of Object.entries(ans)) {
          if (qMap[qid] && qMap[qid].has(optId)) kept[qid] = optId;
        }
        answers[uidKey] = kept;
      }
      item.answers = answers;
    }

    if (body.deadline !== undefined) {
      const deadline = body.deadline ? parseDeadline(body.deadline) : null;
      if (body.deadline && !deadline) return NextResponse.json({ error: '截止时间格式不对' }, { status: 400 });
      item.deadline = deadline;
    }
    if (RESULT_MODES.includes(body.resultMode)) item.resultMode = body.resultMode;
    if (body.close === true) item.closed = true;
    if (body.close === false) item.closed = false;

    item.editedAt = new Date().toISOString();
    list[idx] = item;
    await writeAll(supabase, SURVEY_KEY, list);
    return NextResponse.json({ ok: true, survey: surveyView(item, me) });
  } catch (e) {
    return NextResponse.json({ error: '修改问卷失败：' + e.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const me = await getSessionUser(request);
    if (!me?.id) return NextResponse.json({ error: '请先登录' }, { status: 401 });
    const supabase = getSupabase();
    const list = await readAll(supabase, SURVEY_KEY);
    const item = list.find((s) => s.id === params.id);
    if (!item) return NextResponse.json({ ok: true });
    if (!canEdit(item, me)) return NextResponse.json({ error: '只有发布者可以删除' }, { status: 403 });
    await writeAll(supabase, SURVEY_KEY, list.filter((s) => s.id !== params.id));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: '删除失败：' + e.message }, { status: 500 });
  }
}
