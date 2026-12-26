import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { getSessionUser } from '@/lib/auth';
import { SURVEY_KEY, isClosed, readAll, surveyView, writeAll } from '@/lib/ballot';

/** 提交 / 修改答卷（截止后不能再填） */
export async function POST(request, { params }) {
  try {
    const me = await getSessionUser(request);
    if (!me?.id) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const raw = body.answers && typeof body.answers === 'object' ? body.answers : null;
    if (!raw) return NextResponse.json({ error: '没有收到答案' }, { status: 400 });

    const supabase = getSupabase();
    const list = await readAll(supabase, SURVEY_KEY);
    const idx = list.findIndex((s) => s.id === params.id);
    if (idx < 0) return NextResponse.json({ error: '问卷不存在或已删除' }, { status: 404 });

    const item = list[idx];
    if (isClosed(item)) return NextResponse.json({ error: '问卷已截止，不能再填了' }, { status: 403 });

    const clean = {};
    for (const q of item.questions || []) {
      const pick = raw[q.id];
      if (!pick || !q.options.some((o) => o.id === pick)) {
        return NextResponse.json({ error: `第「${q.text}」题还没选` }, { status: 400 });
      }
      clean[q.id] = pick;
    }

    item.answers = item.answers && typeof item.answers === 'object' ? item.answers : {};
    item.answers[me.id] = { ...clean, at: new Date().toISOString() };
    list[idx] = item;
    await writeAll(supabase, SURVEY_KEY, list);
    return NextResponse.json({ ok: true, survey: surveyView(item, me) });
  } catch (e) {
    return NextResponse.json({ error: '提交问卷失败：' + e.message }, { status: 500 });
  }
}
