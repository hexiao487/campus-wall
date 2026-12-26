import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { getSessionUser } from '@/lib/auth';
import { readJson, writeJson } from '@/lib/store';
import { emailConfig, isValidEmail, normalizeEmail } from '@/lib/email';

const KEY = 'report_email';

async function requireAdmin(request) {
  const me = await getSessionUser(request);
  if (!me || me.role !== 'admin') return { error: NextResponse.json({ error: '只有管理员可以操作' }, { status: 403 }) };
  return { me };
}

/** 管理员查看举报接收邮箱设置 */
export async function GET(request) {
  try {
    const { error } = await requireAdmin(request);
    if (error) return error;
    const supabase = getSupabase();
    const list = await readJson(supabase, KEY, []);
    return NextResponse.json({
      ok: true,
      emails: (Array.isArray(list) ? list : [list]).filter(Boolean),
      mailReady: !!emailConfig(),
      envEmail: String(process.env.ADMIN_REPORT_EMAIL || '')
        .split(',')
        .map((s) => normalizeEmail(s))
        .filter((e) => e && isValidEmail(e))
    });
  } catch (e) {
    return NextResponse.json({ error: '读取失败：' + e.message }, { status: 500 });
  }
}

/** 管理员保存举报接收邮箱（逗号分隔，最多 5 个） */
export async function POST(request) {
  try {
    const { error } = await requireAdmin(request);
    if (error) return error;
    const body = await request.json();
    const raw = Array.isArray(body.emails) ? body.emails : String(body.emails || '').split(',');
    const emails = Array.from(
      new Set(raw.map((e) => normalizeEmail(e)).filter((e) => e && isValidEmail(e)))
    ).slice(0, 5);
    if (raw.filter((e) => String(e).trim()).length && !emails.length) {
      return NextResponse.json({ error: '邮箱格式不对' }, { status: 400 });
    }
    const supabase = getSupabase();
    await writeJson(supabase, KEY, emails);
    return NextResponse.json({ ok: true, emails });
  } catch (e) {
    return NextResponse.json({ error: '保存失败：' + e.message }, { status: 500 });
  }
}
