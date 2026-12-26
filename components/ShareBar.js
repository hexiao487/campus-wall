'use client';

import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';

const WX_JS = 'https://res.wx.qq.com/open/js/jweixin-1.6.0.js';

function loadWxSdk() {
  return new Promise((resolve) => {
    if (window.wx && window.wx.config) return resolve(true);
    const s = document.createElement('script');
    s.src = WX_JS;
    s.onload = () => resolve(Boolean(window.wx));
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
}

/**
 * 分享到微信，尽量走原生通道：
 * 1) 微信内置浏览器：用微信 JS-SDK 预设分享标题/摘要/缩略图，用户点右上角「···」→ 发送给朋友，就是微信原生发送
 * 2) 手机浏览器：Web Share API 拉起系统分享面板，直接选微信
 * 3) 电脑浏览器：没有原生通道，只能给二维码，用手机微信扫码后在微信里转发
 */
export default function ShareBar({ title, desc = '', path, label = '分享到微信' }) {
  const [url, setUrl] = useState('');
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [inWeChat, setInWeChat] = useState(false);
  const [wxReady, setWxReady] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [tip, setTip] = useState('');
  const confRef = useRef(false);

  useEffect(() => {
    const abs = path
      ? `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`
      : window.location.href;
    setUrl(abs);
    const ua = navigator.userAgent;
    const wx = /MicroMessenger/i.test(ua);
    setInWeChat(wx);
    setMobile(/Android|iPhone|iPad|iPod|Mobile/i.test(ua));

    // 微信内：配好 JS-SDK 后右上角转发出去就是带图卡片的原生分享
    if (wx && !confRef.current) {
      confRef.current = true;
      (async () => {
        try {
          const signRes = await fetch(`/api/wx/jssdk?url=${encodeURIComponent(location.href.split('#')[0])}`);
          const sign = await signRes.json();
          if (!sign.enabled) return;
          const ok = await loadWxSdk();
          if (!ok) return;
          window.wx.config({
            debug: false,
            appId: sign.appId,
            timestamp: sign.timestamp,
            nonceStr: sign.nonceStr,
            signature: sign.signature,
            jsApiList: ['updateAppMessageShareData', 'updateTimelineShareData']
          });
          window.wx.ready(() => {
            const payload = { title: title || '回声', desc: desc || '来投一票', link: abs, imgUrl: `${window.location.origin}/icon.svg` };
            window.wx.updateAppMessageShareData({ ...payload, success: () => setWxReady(true) });
            window.wx.updateTimelineShareData({ title: payload.title, link: payload.link, imgUrl: payload.imgUrl });
          });
        } catch {
          /* 静默退回提示 */
        }
      })();
    }
  }, [path, title, desc]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function share() {
    // 1. 微信内：只能走微信自己的转发菜单，这是微信唯一允许的原生发送方式
    if (inWeChat) {
      setTip(
        wxReady
          ? '分享卡片已准备好，点右上角「···」→「发送给朋友」，发出去就是带标题和图片的微信原生卡片。'
          : '点右上角「···」→「发送给朋友」，微信里只能通过这个菜单转发。'
      );
      return;
    }
    // 2. 手机浏览器：拉起系统分享面板，列表里直接选微信
    if (navigator.share) {
      try {
        await navigator.share({ title: title || '回声', text: desc || title || '来投一票', url });
        return;
      } catch {
        /* 用户取消 */
      }
    }
    // 3. 电脑：给二维码，手机微信扫码后转发
    setOpen(true);
  }

  return (
    <div className="share-wrap">
      <div className="share-row">
        <button type="button" className="btn btn-ghost btn-mini share-wx" onClick={share}>
          <span className="share-wx-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path
                d="M9.2 4C5.6 4 2.7 6.4 2.7 9.3c0 1.7.9 3.1 2.4 4.1l-.6 1.8 2.1-1.1c.6.2 1.2.3 1.9.3h.5c-.1-.4-.2-.9-.2-1.3 0-2.8 2.8-5 6.2-5h.4C15.1 5.7 12.4 4 9.2 4z"
                fill="currentColor"
              />
              <path
                d="M21.3 13.6c0-2.4-2.4-4.3-5.3-4.3s-5.3 1.9-5.3 4.3 2.4 4.3 5.3 4.3c.6 0 1.1-.1 1.6-.2l1.8.9-.5-1.5c1.4-.8 2.4-2.1 2.4-3.5z"
                fill="currentColor"
              />
            </svg>
          </span>
          {inWeChat ? '用微信转发' : label}
        </button>
        <button type="button" className="btn btn-ghost btn-mini" onClick={copy}>
          {copied ? '已复制链接' : '复制链接'}
        </button>
        {!inWeChat && (
          <button type="button" className="btn btn-ghost btn-mini" onClick={() => setOpen((v) => !v)}>
            {open ? '收起二维码' : mobile ? '二维码' : '手机微信扫码'}
          </button>
        )}
      </div>

      {inWeChat && tip && <p className="share-tip share-tip-inline">{tip}</p>}

      {open && !inWeChat && (
        <div className="share-panel">
          <div className="share-qr">
            {url && <QRCodeSVG value={url} size={140} bgColor="#ffffff" fgColor="#0a0a0a" level="M" />}
          </div>
          <p className="share-tip">用手机微信「扫一扫」打开这张投票，再点右上角「···」转发给好友或群</p>
          <p className="share-url">{url}</p>
        </div>
      )}
    </div>
  );
}
