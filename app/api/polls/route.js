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

/** 投票列表 */
export async function GET(request) {
  try {
    const me = await getSessionUser(request);
    const supabase = getSupabase();
    const list = await readAll(supabase, POLL_KEY);
    const sorted = list.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return NextResponse.json({ polls: sorted.map((p) => pollView(p, me)) });
  } catch (e) {
    return NextResponse.json({ error: '加载投票失败：' + e.message }, { status: 500 });
  }
}

/** 发起投票 */
export async function POST(request) {
  try {
    const me = await getSessionUser(request);
    if (!me?.id) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const title = cleanText(body.title, 60);
    const desc = cleanMultiText(body.desc, 300);
    const rawOptions = Array.isArray(body.options) ? body.options : [];
    const options = rawOptions
      .map((o) => {
        const text = cleanText(typeof o === 'string' ? o : o && o.text, 60);
        const image = cleanImage(typeof o === 'string' ? '' : o && o.image);
        if (!text && !image) return null;
        return { id: uid('o_'), text: text || '看图选这个', image };
      })
      .filter(Boolean)
      .slice(0, 10);

    if (!title) return NextResponse.json({ error: '给投票起个标题吧' }, { status: 400 });
    if (options.length < 2) return NextResponse.json({ error: '至少要有两个选项' }, { status: 400 });

    const deadline = parseDeadline(body.deadline);
    if (body.deadline && !deadline) return NextResponse.json({ error: '截止时间格式不对' }, { status: 400 });
    if (deadline && new Date(deadline).getTime() <= Date.now()) {
      return NextResponse.json({ error: '截止时间要晚于现在' }, { status: 400 });
    }

    const resultMode = RESULT_MODES.includes(body.resultMode) ? body.resultMode : 'after_vote';
    const item = {
      id: uid('pl_'),
      title,
      desc,
      options,
      deadline,
      resultMode,
      votes: {},
      creator: { id: me.id, name: me.username || '同学' },
      createdAt: new Date().toISOString()
    };

    const supabase = getSupabase();
    const list = await readAll(supabase, POLL_KEY);
    await writeAll(supabase, POLL_KEY, [item, ...list]);
    return NextResponse.json({ ok: true, poll: pollView(item, me) });
  } catch (e) {
    return NextResponse.json({ error: '发起投票失败：' + e.message }, { status: 500 });
  }
}
