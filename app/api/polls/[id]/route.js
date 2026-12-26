import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { getSessionUser } from '@/lib/auth';
import {
  POLL_KEY,
  RESULT_MODES,
  cleanImage,
  cleanText,
  cleanMultiText,
  parseDeadline,
  pollView,
  readAll,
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
    const list = await readAll(supabase, POLL_KEY);
    const item = list.find((p) => p.id === params.id);
    if (!item) return NextResponse.json({ error: '投票不存在或已删除' }, { status: 404 });
    return NextResponse.json({ poll: pollView(item, me) });
  } catch (e) {
    return NextResponse.json({ error: '加载投票失败：' + e.message }, { status: 500 });
  }
}

/** 发布者修改投票（标题 / 说明 / 选项 / 截止时间 / 结果可见方式） */
export async function PATCH(request, { params }) {
  try {
    const me = await getSessionUser(request);
    if (!me?.id) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const supabase = getSupabase();
    const list = await readAll(supabase, POLL_KEY);
    const idx = list.findIndex((p) => p.id === params.id);
    if (idx < 0) return NextResponse.json({ error: '投票不存在或已删除' }, { status: 404 });
    const item = list[idx];
    if (!canEdit(item, me)) return NextResponse.json({ error: '只有发布者可以修改' }, { status: 403 });

    if (body.title != null) {
      const title = cleanText(body.title, 60);
      if (!title) return NextResponse.json({ error: '标题不能为空' }, { status: 400 });
      item.title = title;
    }
    if (body.desc != null) item.desc = cleanMultiText(body.desc, 300);

    if (Array.isArray(body.options)) {
      const kept = [];
      const seen = new Set();
      for (const raw of body.options.slice(0, 10)) {
        const id = raw && raw.id ? String(raw.id) : '';
        const text = cleanText(raw && raw.text != null ? raw.text : raw, 60);
        const image = cleanImage(raw && raw.image);
        if (!text && !image) continue;
        const exists = id && item.options.some((o) => o.id === id);
        const nextId = exists ? id : uid('o_');
        if (seen.has(nextId)) continue;
        seen.add(nextId);
        kept.push({ id: nextId, text: text || '看图选这个', image });
      }
      if (kept.length < 2) return NextResponse.json({ error: '至少要有两个选项' }, { status: 400 });
      item.options = kept;
      // 清掉已被删掉选项上的票
      const valid = new Set(kept.map((o) => o.id));
      const votes = {};
      for (const [uidKey, optId] of Object.entries(item.votes || {})) if (valid.has(optId)) votes[uidKey] = optId;
      item.votes = votes;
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
    await writeAll(supabase, POLL_KEY, list);
    return NextResponse.json({ ok: true, poll: pollView(item, me) });
  } catch (e) {
    return NextResponse.json({ error: '修改投票失败：' + e.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const me = await getSessionUser(request);
    if (!me?.id) return NextResponse.json({ error: '请先登录' }, { status: 401 });
    const supabase = getSupabase();
    const list = await readAll(supabase, POLL_KEY);
    const item = list.find((p) => p.id === params.id);
    if (!item) return NextResponse.json({ ok: true });
    if (!canEdit(item, me)) return NextResponse.json({ error: '只有发布者可以删除' }, { status: 403 });
    await writeAll(supabase, POLL_KEY, list.filter((p) => p.id !== params.id));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: '删除失败：' + e.message }, { status: 500 });
  }
}
