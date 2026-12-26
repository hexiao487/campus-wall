'use client';

import { useState } from 'react';

/** 选项配图按钮：选图 → 压到 1400px 内 → POST /api/upload → 回填 url */
export default function OptionImage({ value, onChange, label = '加图' }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function compress(file) {
    if (file.size < 400 * 1024) return file;
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise((res, rej) => {
        const el = new Image();
        el.onload = () => res(el);
        el.onerror = rej;
        el.src = url;
      });
      const max = 1400;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
      return blob ? new File([blob], 'opt.jpg', { type: 'image/jpeg' }) : file;
    } catch {
      return file;
    }
  }

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setErr('图片太大了');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const prepared = await compress(file);
      const fd = new FormData();
      fd.append('file', prepared);
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '上传失败');
      onChange(data.url);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  if (value) {
    return (
      <span className="opt-img-picked">
        <img src={value} alt="" />
        <button type="button" onClick={() => onChange('')} aria-label="删除图片">
          ×
        </button>
      </span>
    );
  }

  return (
    <label className="opt-img-add">
      {busy ? '上传中' : label}
      <input type="file" accept="image/*" onChange={pick} hidden />
      {err ? <em className="opt-img-err">{err}</em> : null}
    </label>
  );
}
