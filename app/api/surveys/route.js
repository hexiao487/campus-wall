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

/** 问卷列表 */
export async function GET(request) {
  try {
    const me = await getSessionUser(request);
    const supabase = getSupabase();
    const list = await readAll(supabase, SURVEY_KEY);
    const sorted = list.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return NextResponse.json({ surveys: sorted.map((s) => surveyView(s, me)) });
  } catch (e) {
    return NextResponse.json({ error: '加载问卷失败：' + e.message }, { status: 500 });
  }
}

/** 发起问卷 */
export async function POST(request) {
  try {
    const me = await getSessionUser(request);
    if (!me?.id) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const title = cleanText(body.title, 60);
    const desc = cleanMultiText(body.desc, 300);
    const rawQuestions = Array.isArray(body.questions) ? body.questions : [];

    if (!title) return NextResponse.json({ error: '给问卷起个标题吧' }, { status: 400 });

    const questions = [];
    for (const raw of rawQuestions.slice(0, 8)) {
      const qText = cleanText(raw && raw.text, 80);
      const qImage = cleanImage(raw && raw.image);
      const opts = (Array.isArray(raw && raw.options) ? raw.options : [])
        .map((o) => {
          const text = cleanText(typeof o === 'string' ? o : o && o.text, 60);
          const image = cleanImage(typeof o === 'string' ? '' : o && o.image);
          if (!text && !image) return null;
          return { id: uid('so_'), text: text || '看图选这个', image };
        })
        .filter(Boolean)
        .slice(0, 8);
      if (!qText || opts.length < 2) continue;
      questions.push({ id: uid('sq_'), text: qText, image: qImage, options: opts });
    }
    if (!questions.length) {
      return NextResponse.json({ error: '至少需要一道题，且每题两个选项' }, { status: 400 });
    }

    const deadline = parseDeadline(body.deadline);
    if (body.deadline && !deadline) return NextResponse.json({ error: '截止时间格式不对' }, { status: 400 });
    if (deadline && new Date(deadline).getTime() <= Date.now()) {
      return NextResponse.json({ error: '截止时间要晚于现在' }, { status: 400 });
    }

    const resultMode = RESULT_MODES.includes(body.resultMode) ? body.resultMode : 'never';
    const item = {
      id: uid('sv_'),
      title,
      desc,
      questions,
      deadline,
      resultMode,
      answers: {},
      creator: { id: me.id, name: me.username || '同学' },
      createdAt: new Date().toISOString()
    };

    const supabase = getSupabase();
    const list = await readAll(supabase, SURVEY_KEY);
    await writeAll(supabase, SURVEY_KEY, [item, ...list]);
    return NextResponse.json({ ok: true, survey: surveyView(item, me) });
  } catch (e) {
    return NextResponse.json({ error: '发起问卷失败：' + e.message }, { status: 500 });
  }
}
