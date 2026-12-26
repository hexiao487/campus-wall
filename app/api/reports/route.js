import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { getSessionUser } from '@/lib/auth';
import { readJson, writeJson } from '@/lib/store';
import { BOT_ID } from '@/lib/bot';
import { emailConfig, isValidEmail, normalizeEmail, reportMailHtml, sendMail } from '@/lib/email';

const KEY = 'reports';
const SITE = 'https://www.abcdabcd.asia';

const TYPE_LABEL = {
  post: '举报帖子',
  user: '举报用户',
  other: '投诉 / 其他问题'
};

const CATEGORIES = ['辱骂攻击', '广告刷屏', '色情低俗', '隐私泄露', '诈骗骗钱', '违规内容', '投诉建议', '其他'];

/** 举报 / 投诉：POST 提交；GET（管理员）列表；PATCH 处理结果 */
export async function POST(request) {
  try {
    const me = await getSessionUser(request);
    if (!me?.id) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const type = ['post', 'user', 'other'].includes(body.type) ? body.type : body.postId ? 'post' : 'other';
    const postId = type === 'post' ? String(body.postId || '') : '';
    const targetId = type === 'user' ? String(body.targetId || '') : '';
    const targetLabel = String(body.targetLabel || '').slice(0, 120);
    const category = CATEGORIES.includes(body.category) ? body.category : '其他';
    const detail = String(body.detail || body.reason || '')
      .replace(/\r/g, '')
      .trim()
      .slice(0, 500);
    const contact = String(body.contact || '').trim().slice(0, 80);
    const anonymous = body.anonymous !== false;

    if (type === 'post' && !postId) return NextResponse.json({ error: '缺少帖子 id' }, { status: 400 });
    if (type === 'user' && !targetId && !targetLabel) {
      return NextResponse.json({ error: '写一下要举报的账号' }, { status: 400 });
    }
    if (!detail) return NextResponse.json({ error: '简单说一下发生了什么吧' }, { status: 400 });

    const supabase = getSupabase();

    // 补全被举报对象的描述，方便管理员定位
    let post = null;
    if (postId) {
      const { data } = await supabase
        .from('posts')
        .select('id, author_name, content, image_url')
        .eq('id', postId)
        .maybeSingle();
      post = data || null;
    }
    const finalTargetLabel =
      targetLabel ||
      (post ? `帖子：${(post.content || post.author_name || '（图片帖）').slice(0, 60)}` : '') ||
      (targetId ? `用户 ${targetId}` : '未指定');

    const list = await readJson(supabase, KEY, []);
    const arr = Array.isArray(list) ? list : [];

    // 同一个人对同一对象、同一分类、未处理的重复提交直接算已受理
    const dup = arr.find(
      (r) =>
        r.by === me.id &&
        !r.done &&
        r.category === category &&
        ((postId && r.postId === postId) || (targetId && r.targetId === targetId))
    );
    if (dup) {
      return NextResponse.json({ ok: true, accepted: true, duplicate: true, id: dup.id, delivered: dup.delivered || null });
    }

    const report = {
      id: `RP${Date.now().toString(36).toUpperCase()}`,
      kind: 'complaint',
      type,
      typeLabel: TYPE_LABEL[type],
      postId,
      targetId,
      targetLabel: finalTargetLabel,
      category,
      reason: detail,
      detail,
      contact,
      anonymous,
      by: me.id,
      byName: me.username,
      at: new Date().toISOString(),
      done: false
    };

    // ① 邮件：发给所有管理员账号绑定的邮箱
    const delivered = { email: false, dm: false, emailTo: [], dmTo: [] };
    try {
      const { data: admins } = await supabase.from('users').select('id, username, email').eq('role', 'admin');
      const adminList = (admins || []).filter((a) => a && a.id);
      const cfg = emailConfig();
      const savedMail = await readJson(supabase, 'report_email', []);
      const savedList = (Array.isArray(savedMail) ? savedMail : [savedMail])
        .map((e) => normalizeEmail(e))
        .filter((e) => e && isValidEmail(e));
      const emails = Array.from(
        new Set(
          adminList
            .map((a) => normalizeEmail(a.email))
            .filter((e) => e && isValidEmail(e))
            .concat(
              String(process.env.ADMIN_REPORT_EMAIL || '')
                .split(',')
                .map((s) => normalizeEmail(s))
                .filter((e) => e && isValidEmail(e))
            )
            .concat(savedList)
        )
      );
      if (cfg && emails.length) {
        try {
          await sendMail({
            cfg,
            to: emails,
            subject: `【回声】新${type === 'other' ? '投诉' : '举报'} · ${category} · ${report.id}`,
            html: reportMailHtml({ report, siteUrl: SITE })
          });
          delivered.email = true;
          delivered.emailTo = emails.map((e) => e.replace(/^(.).*(@.*)$/, '$1***$2'));
        } catch {
          delivered.email = false;
        }
      }
    } catch {
      /* 邮件失败不影响受理 */
    }

    // ② 私信：以站内助手「豆沙包」的身份通知每个管理员
    try {
      const { data: admins } = await supabase.from('users').select('id, username').eq('role', 'admin');
      const dmBody = `【${type === 'other' ? '投诉受理' : '举报受理'}】${report.id}\n分类：${category}\n对象：${finalTargetLabel}\n详情：${detail}\n提交人：${
        anonymous ? '匿名' : `${me.username || '用户'}${contact ? `（${contact}）` : ''}`
      }`;
      for (const a of admins || []) {
        if (!a?.id || a.id === BOT_ID) continue;
        const { error } = await supabase.from('dm_messages').insert({
          sender_id: BOT_ID,
          receiver_id: a.id,
          kind: 'text',
          content: dmBody.slice(0, 1000)
        });
        if (!error) delivered.dmTo.push(a.username || a.id);
      }
      delivered.dm = delivered.dmTo.length > 0;
    } catch {
      /* 私信失败不影响受理 */
    }

    report.delivered = delivered;
    await writeJson(supabase, KEY, [report, ...arr].slice(0, 300));

    return NextResponse.json({ ok: true, accepted: true, id: report.id, delivered, report: { id: report.id } });
  } catch (e) {
    return NextResponse.json({ error: '提交失败：' + e.message }, { status: 500 });
  }
}

export async function GET(request) {
  try {
    const me = await getSessionUser(request);
    if (!me || me.role !== 'admin') return NextResponse.json({ error: '只有管理员可以查看' }, { status: 403 });

    const supabase = getSupabase();
    const list = await readJson(supabase, KEY, []);
    const arr = Array.isArray(list) ? list : [];

    const ids = Array.from(new Set(arr.filter((r) => r.postId && !r.done).map((r) => r.postId)));
    let posts = [];
    if (ids.length) {
      const { data } = await supabase
        .from('posts')
        .select('id, author_name, content, image_url')
        .in('id', ids);
      posts = data || [];
    }
    const map = {};
    for (const p of posts) map[p.id] = p;

    return NextResponse.json({
      reports: arr.map((r) => ({ ...r, post: map[r.postId] || null })).slice(0, 100)
    });
  } catch (e) {
    return NextResponse.json({ error: '加载举报失败：' + e.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const me = await getSessionUser(request);
    if (!me || me.role !== 'admin') return NextResponse.json({ error: '只有管理员可以操作' }, { status: 403 });

    const body = await request.json().catch(() => ({}));
    const id = String(body.id || '');
    const supabase = getSupabase();
    const list = await readJson(supabase, KEY, []);
    const arr = Array.isArray(list) ? list : [];
    const next = arr.map((r) => (r.id === id ? { ...r, done: true, doneAt: new Date().toISOString() } : r));
    await writeJson(supabase, KEY, next);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: '处理失败：' + e.message }, { status: 500 });
  }
}
