'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';

/**
 * 分享到微信：
 * - 微信内打开：提示点右上角「···」转发
 * - 其他环境：系统分享（手机）／复制链接 + 扫码（电脑）
 */
export default function ShareBar({ title, path, label = '分享到微信' }) {
  const [url, setUrl] = useState('');
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [inWeChat, setInWeChat] = useState(false);

  useEffect(() => {
    const abs = path
      ? `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`
      : window.location.href;
    setUrl(abs);
    setInWeChat(/MicroMessenger/i.test(navigator.userAgent));
  }, [path]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  async function share() {
    // 微信内直接给转发提示，其余优先走系统分享
    if (inWeChat) {
      setOpen(true);
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: title || '回声', text: title || '来投一票', url });
        return;
      } catch {
        /* 用户取消就走二维码 */
      }
    }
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
          {inWeChat ? '转发给微信好友' : label}
        </button>
        <button type="button" className="btn btn-ghost btn-mini" onClick={copy}>
          {copied ? '已复制链接' : '复制链接'}
        </button>
        <button type="button" className="btn btn-ghost btn-mini" onClick={() => setOpen((v) => !v)}>
          {open ? '收起二维码' : '二维码'}
        </button>
      </div>

      {open && (
        <div className="share-panel">
          {inWeChat ? (
            <p className="share-tip">点右上角「···」，选「发送给朋友」或「分享到朋友圈」</p>
          ) : (
            <>
              <div className="share-qr">
                {url && <QRCodeSVG value={url} size={140} bgColor="#ffffff" fgColor="#0a0a0a" level="M" />}
              </div>
              <p className="share-tip">用微信「扫一扫」打开，再点右上角转发给好友</p>
            </>
          )}
          <p className="share-url">{url}</p>
        </div>
      )}
    </div>
  );
}
