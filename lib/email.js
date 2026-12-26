import crypto from 'crypto';

/** Resend 邮件服务配置，缺任意一项即视为未配置 */
export function emailConfig() {
  const key = (process.env.RESEND_API_KEY || '').trim();
  const from = (process.env.EMAIL_FROM || '').trim();
  if (!key || !from) return null;
  return { key, from };
}

export function isValidEmail(raw) {
  const s = String(raw || '').trim();
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

export function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

export function randomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function hashCode(email, code) {
  const salt = process.env.AUTH_SECRET || 'dev-only-insecure-secret-change-me';
  return crypto
    .createHash('sha256')
    .update(`${normalizeEmail(email)}:${code}:${salt}`)
    .digest('hex');
}

function mailHtml(code, ttl) {
  return `<!DOCTYPE html><html><body style="margin:0;padding:32px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif;">
  <div style="max-width:420px;margin:0 auto;background:#ffffff;border:1px solid rgba(0,0,0,.07);border-radius:22px;padding:30px 26px;">
    <div style="font-size:13px;color:#86868b;letter-spacing:.02em;">回声</div>
    <div style="font-size:22px;font-weight:600;color:#0a0a0a;margin:10px 0 6px;">登录验证码</div>
    <div style="font-size:13px;color:#6e6e73;line-height:1.7;">请在页面中输入以下 6 位验证码完成登录。</div>
    <div style="margin:22px 0;font-size:34px;font-weight:700;letter-spacing:8px;color:#0a0a0a;background:#f5f5f7;border-radius:14px;padding:16px;text-align:center;">${code}</div>
    <div style="font-size:12px;color:#86868b;line-height:1.7;">验证码 ${ttl} 分钟内有效，只能使用一次。<br/>如果不是你本人操作，忽略这封邮件即可。</div>
  </div>
  <div style="max-width:420px;margin:14px auto 0;text-align:center;font-size:11px;color:#a1a1a6;">此邮件由回声自动发送，请勿直接回复。</div>
</body></html>`;
}

/** 通过 Resend 发送验证码邮件 */
export async function sendCodeEmail({ cfg, email, code, ttl = 10 }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: cfg.from,
      to: [email],
      subject: `【回声】登录验证码 ${code}`,
      html: mailHtml(code, ttl)
    }),
    cache: 'no-store'
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || `发送失败(${res.status})`);
  return true;
}

/** 通用发信（举报/投诉通知等） */
export async function sendMail({ cfg, to, subject, html, replyTo }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: cfg.from,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      ...(replyTo ? { reply_to: replyTo } : {})
    }),
    cache: 'no-store'
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || `发送失败(${res.status})`);
  return true;
}

/** 举报 / 投诉通知邮件正文 */
export function reportMailHtml({ report, siteUrl }) {
  const row = (k, v) =>
    `<tr><td style="padding:7px 0;font-size:13px;color:#86868b;width:86px;vertical-align:top;">${k}</td><td style="padding:7px 0;font-size:14px;color:#0a0a0a;line-height:1.7;">${v}</td></tr>`;
  return `<!DOCTYPE html><html><body style="margin:0;padding:32px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif;">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid rgba(0,0,0,.07);border-radius:22px;padding:28px 26px;">
    <div style="font-size:13px;color:#86868b;">回声 · 举报受理</div>
    <div style="font-size:22px;font-weight:600;color:#0a0a0a;margin:8px 0 14px;">收到一条新的${report.category === '投诉' ? '投诉' : '举报'}</div>
    <table style="width:100%;border-collapse:collapse;">
      ${row('编号', report.id)}
      ${row('类型', report.typeLabel || report.type || '举报')}
      ${row('分类', report.category || '其他')}
      ${row('对象', report.targetLabel || '—')}
      ${row('详情', (report.detail || report.reason || '（未填写）').replace(/[<>]/g, ' '))}
      ${row('提交人', report.anonymous ? '匿名' : `${report.byName || '用户'}（${report.by || ''}）`)}
      ${row('联系方式', report.contact || '—')}
      ${row('时间', new Date(report.at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }))}
    </table>
    <div style="margin-top:18px;">
      <a href="${siteUrl || 'https://www.abcdabcd.asia'}/admin" style="display:inline-block;background:#0a0a0a;color:#fff;text-decoration:none;font-size:14px;padding:11px 20px;border-radius:999px;">去管理后台处理</a>
    </div>
  </div>
  <div style="max-width:480px;margin:14px auto 0;text-align:center;font-size:11px;color:#a1a1a6;">此邮件由回声自动发送，请勿直接回复。</div>
</body></html>`;
}
