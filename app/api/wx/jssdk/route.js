import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSupabase } from '@/lib/supabase';
import { readJson, writeJson } from '@/lib/store';

export const runtime = 'nodejs';

const TICKET_KEY = 'wx_jsapi_ticket';

/** 取 jsapi_ticket（有效期 7200s，缓存进 app_config） */
async function getTicket(supabase, appid, secret) {
  const cached = await readJson(supabase, TICKET_KEY, null);
  if (cached && cached.ticket && cached.expiresAt > Date.now() + 60 * 1000 && cached.appid === appid) {
    return cached.ticket;
  }
  const tokenRes = await fetch(
    `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${encodeURIComponent(
      appid
    )}&secret=${encodeURIComponent(secret)}`,
    { cache: 'no-store' }
  );
  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) throw new Error(tokenData.errmsg || '拿不到 access_token');

  const ticketRes = await fetch(
    `https://api.weixin.qq.com/cgi-bin/ticket/getticket?access_token=${tokenData.access_token}&type=jsapi`,
    { cache: 'no-store' }
  );
  const ticketData = await ticketRes.json();
  if (!ticketData.ticket) throw new Error(ticketData.errmsg || '拿不到 jsapi_ticket');

  await writeJson(supabase, TICKET_KEY, {
    appid,
    ticket: ticketData.ticket,
    expiresAt: Date.now() + (ticketData.expires_in || 7200) * 1000
  });
  return ticketData.ticket;
}

/**
 * 微信 JS-SDK 签名：配置好后，微信里点右上角「···」发出去的就是带标题/摘要/缩略图的原生分享卡
 * 未配置公众号时返回 enabled:false，前端自动退回「点右上角转发」的提示
 */
export async function GET(request) {
  const appid = process.env.WECHAT_APPID;
  const secret = process.env.WECHAT_SECRET;
  if (!appid || !secret) {
    return NextResponse.json({ enabled: false, reason: '未配置公众号 AppID/AppSecret' });
  }

  try {
    const url = new URL(request.url).searchParams.get('url') || '';
    if (!url) return NextResponse.json({ enabled: false, reason: '缺少 url' });

    const supabase = getSupabase();
    const ticket = await getTicket(supabase, appid, secret);
    const nonceStr = crypto.randomBytes(8).toString('hex');
    const timestamp = Math.floor(Date.now() / 1000);
    const raw = `jsapi_ticket=${ticket}&noncestr=${nonceStr}&timestamp=${timestamp}&url=${url}`;
    const signature = crypto.createHash('sha1').update(raw).digest('hex');

    return NextResponse.json({
      enabled: true,
      appId: appid,
      timestamp,
      nonceStr,
      signature
    });
  } catch (e) {
    return NextResponse.json({ enabled: false, reason: e.message });
  }
}
