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
    // 兼容两种写法：{ option: 'so_x' } 或 { answers: { pick: 'so_x' } }
    const pick =
      (typeof body.option === 'string' && body.option) ||
      (body.answers && typeof body.answers.pick === 'string' && body.answers.pick) ||
      '';
    if (!pick) return NextResponse.json({ error: '先选一个选项' }, { status: 400 });

    const supabase = getSupabase();
    const list = await readAll(supabase, SURVEY_KEY);
    const idx = list.findIndex((s) => s.id === params.id);
    if (idx < 0) return NextResponse.json({ error: '问卷不存在或已删除' }, { status: 404 });

    const item = list[idx];
    if (isClosed(item)) return NextResponse.json({ error: '问卷已截止，不能再填了' }, { status: 403 });

    const options = Array.isArray(item.options) ? item.options : [];
    if (!options.some((o) => o.id === pick)) {
      return NextResponse.json({ error: '这个选项已经不存在了，重新选一个' }, { status: 400 });
    }

    item.answers = item.answers && typeof item.answers === 'object' ? item.answers : {};
    item.answers[me.id] = { pick, at: new Date().toISOString() };
    list[idx] = item;
    await writeAll(supabase, SURVEY_KEY, list);
    return NextResponse.json({ ok: true, survey: surveyView(item, me) });
  } catch (e) {
    return NextResponse.json({ error: '提交问卷失败：' + e.message }, { status: 500 });
  }
}
