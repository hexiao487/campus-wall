'use client';

import { useEffect, useState } from 'react';

/**
 * 分享：只做复制链接。
 * 微信/QQ/抖音 都认剪贴板，复制完粘贴给好友就行，不折腾 SDK 和二维码。
 */
export default function ShareBar({ title, path, label = '复制链接' }) {
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const abs = path
      ? `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`
      : window.location.href;
    setUrl(abs.split('#')[0]);
  }, [path]);

  async function copy() {
    const text = url || window.location.href;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2400);
  }

  return (
    <div className="share-wrap">
      <div className="share-row">
        <button type="button" className="btn btn-ghost btn-mini share-copy" onClick={copy}>
          <span className="share-copy-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7">
              <rect x="9" y="9" width="11" height="11" rx="2.5" />
              <path d="M15 6.5V5.6A2.6 2.6 0 0 0 12.4 3H5.6A2.6 2.6 0 0 0 3 5.6v6.8A2.6 2.6 0 0 0 5.6 15h.9" />
            </svg>
          </span>
          {copied ? '已复制，去微信粘贴' : label}
        </button>
        <span className={`share-copied ${copied ? 'on' : ''}`}>链接已复制，粘贴到微信就能发</span>
      </div>
      {url && <p className="share-url share-url-inline">{url}</p>}
    </div>
  );
}
