import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { getSessionUser } from '@/lib/auth';
import { isValidEmail, normalizeEmail } from '@/lib/email';

/** 管理员给某个账号绑定 / 解绑登录邮箱（POST { userId, email }） */
export async function POST(request) {
  try {
    const me = await getSessionUser(request);
    if (!me || me.role !== 'admin') return NextResponse.json({ error: '只有管理员可以操作' }, { status: 403 });

    const body = await request.json().catch(() => ({}));
    const userId = String(body.userId || '');
    const email = normalizeEmail(body.email);
    if (!userId) return NextResponse.json({ error: '缺少账号 id' }, { status: 400 });
    if (email && !isValidEmail(email)) return NextResponse.json({ error: '邮箱格式不对' }, { status: 400 });

    const supabase = getSupabase();

    const { data: target } = await supabase
      .from('users')
      .select('id, username, email, role')
      .eq('id', userId)
      .maybeSingle();
    if (!target) return NextResponse.json({ error: '这个账号不存在' }, { status: 404 });

    if (email) {
      const { data: taken } = await supabase
        .from('users')
        .select('id, username')
        .eq('email', email)
        .neq('id', userId)
        .maybeSingle();
      if (taken) {
        return NextResponse.json({ error: `这个邮箱已经绑给了「${taken.username}」` }, { status: 409 });
      }
    }

    const { error } = await supabase
      .from('users')
      .update({ email: email || null })
      .eq('id', userId);
    if (error) throw new Error(error.message);

    return NextResponse.json({
      ok: true,
      user: { id: target.id, username: target.username, role: target.role, email: email || null }
    });
  } catch (e) {
    return NextResponse.json({ error: '绑定失败：' + e.message }, { status: 500 });
  }
}
