import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { getSessionUser } from '@/lib/auth';
import { POLL_KEY, isClosed, pollView, readAll, writeAll } from '@/lib/ballot';

/** 投票 / 改票 / 取消投票（截止后不能再投） */
export async function POST(request, { params }) {
  try {
    const me = await getSessionUser(request);
    if (!me?.id) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const optionId = String(body.optionId || '');
    if (!optionId) return NextResponse.json({ error: '缺少选项' }, { status: 400 });

    const supabase = getSupabase();
    const list = await readAll(supabase, POLL_KEY);
    const idx = list.findIndex((p) => p.id === params.id);
    if (idx < 0) return NextResponse.json({ error: '投票不存在或已删除' }, { status: 404 });

    const item = list[idx];
    if (isClosed(item)) return NextResponse.json({ error: '投票已截止，不能再投了' }, { status: 403 });
    if (!item.options.some((o) => o.id === optionId)) {
      return NextResponse.json({ error: '这个选项已被发布者删掉了' }, { status: 400 });
    }

    item.votes = item.votes && typeof item.votes === 'object' ? item.votes : {};
    if (item.votes[me.id] === optionId) {
      delete item.votes[me.id]; // 再点一次＝取消投票
    } else {
      item.votes[me.id] = optionId;
    }

    list[idx] = item;
    await writeAll(supabase, POLL_KEY, list);
    return NextResponse.json({ ok: true, poll: pollView(item, me) });
  } catch (e) {
    return NextResponse.json({ error: '投票失败：' + e.message }, { status: 500 });
  }
}
