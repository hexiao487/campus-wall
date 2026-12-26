'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';

const TYPES = [
  { key: 'post', label: '举报帖子' },
  { key: 'user', label: '举报用户' },
  { key: 'other', label: '投诉建议' }
];

const CATEGORIES = ['辱骂攻击', '广告刷屏', '色情低俗', '隐私泄露', '诈骗骗钱', '违规内容', '投诉建议', '其他'];

export default function ReportPage() {
  const [me, setMe] = useState(null);
  const [checked, setChecked] = useState(false);
  const [type, setType] = useState('other');
  const [postId, setPostId] = useState('');
  const [postLabel, setPostLabel] = useState('');
  const [targetLabel, setTargetLabel] = useState('');
  const [category, setCategory] = useState('违规内容');
  const [detail, setDetail] = useState('');
  const [contact, setContact] = useState('');
  const [anonymous, setAnonymous] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);

  const loadMe = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      const data = await res.json();
      setMe(data.user || null);
    } catch {
      setMe(null);
    } finally {
      setChecked(true);
    }
  }, []);

  useEffect(() => {
    loadMe();
    const q = new URLSearchParams(window.location.search);
    const pid = q.get('postId') || '';
    const label = q.get('label') || '';
    if (pid) {
      setType('post');
      setPostId(pid);
      setPostLabel(label || `帖子 ${pid}`);
      setCategory('违规内容');
    }
  }, [loadMe]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setMe(null);
  }

  function askConfirm(e) {
    e.preventDefault();
    setErr('');
    if (!me) {
      setErr('请先登录再提交');
      return;
    }
    if (type === 'post' && !postId) {
      setErr('请从帖子右上角「举报」进入，或填写帖子链接');
      return;
    }
    if (type === 'user' && !targetLabel.trim()) {
      setErr('写一下要举报的账号');
      return;
    }
    if (!detail.trim()) {
      setErr('简单说一下发生了什么吧');
      return;
    }
    setConfirming(true);
  }

  async function submit() {
    setBusy(true);
    setErr('');
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          postId,
          targetLabel: type === 'post' ? postLabel : type === 'user' ? targetLabel.trim() : '',
          category,
          detail: detail.trim(),
          contact: contact.trim(),
          anonymous
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '提交失败');
      setDone({ id: data.id, delivered: data.delivered || null });
      setConfirming(false);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader me={me} onLogout={handleLogout} />
      <main className="shell">
        <div className="hero">
          <h1>
            举报<span> · 投诉</span>
          </h1>
          <p>提交后会同步送到管理员绑定的邮箱和站内私信。</p>
        </div>

        {!checked ? (
          <div className="empty">正在加载…</div>
        ) : done ? (
          <div className="card report-done">
            <div className="report-done-ico">✓</div>
            <div className="report-done-title">已受理</div>
            <div className="report-done-sub">
              受理编号 <b>{done.id}</b>
              <br />
              管理员会通过邮件和私信收到这条记录，处理结果会在管理后台留痕。
            </div>
            <div className="report-done-meta">
              通知渠道：
              {done.delivered?.email ? '邮件已发送' : '邮件未发送（管理员未绑定邮箱或邮件服务未配置）'} ·{' '}
              {done.delivered?.dm ? `私信已送达 ${done.delivered.dmTo.join('、')}` : '私信未送达'}
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
              <Link className="btn btn-primary" href="/">
                返回首页
              </Link>
              <button className="btn btn-ghost" onClick={() => { setDone(null); setDetail(''); }}>
                再提交一条
              </button>
            </div>
          </div>
        ) : !me ? (
          <div className="card report-login">
            <div className="report-done-title">先登录一下</div>
            <div className="report-done-sub">举报需要账号身份，但可以勾选匿名，管理员只会看到「匿名」。</div>
            <Link className="btn btn-primary" href="/login" style={{ marginTop: 16 }}>
              去登录
            </Link>
          </div>
        ) : (
          <form className="card report-form" onSubmit={askConfirm}>
            <div className="report-label">要举报什么</div>
            <div className="seg">
              {TYPES.map((t) => (
                <button
                  type="button"
                  key={t.key}
                  className={`seg-item ${type === t.key ? 'on' : ''}`}
                  onClick={() => setType(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {type === 'post' && (
              <div className="report-field">
                <div className="report-label">帖子</div>
                <input
                  className="report-input"
                  value={postLabel || postId}
                  onChange={(e) => setPostLabel(e.target.value)}
                  placeholder="从帖子右上角举报进入会自动填好，也可以粘贴帖子内容"
                />
              </div>
            )}

            {type === 'user' && (
              <div className="report-field">
                <div className="report-label">账号昵称或 ID</div>
                <input
                  className="report-input"
                  value={targetLabel}
                  onChange={(e) => setTargetLabel(e.target.value)}
                  placeholder="例如：同学7582"
                  maxLength={60}
                />
              </div>
            )}

            <div className="report-field">
              <div className="report-label">问题分类</div>
              <div className="chip-wrap">
                {CATEGORIES.map((c) => (
                  <button
                    type="button"
                    key={c}
                    className={`chip ${category === c ? 'on' : ''}`}
                    onClick={() => setCategory(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="report-field">
              <div className="report-label">具体情况（必填）</div>
              <textarea
                className="report-textarea"
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                placeholder="时间、地点、发生了什么，越具体越好处理"
                maxLength={500}
                rows={5}
              />
              <div className="report-count">{detail.length}/500</div>
            </div>

            <div className="report-field">
              <div className="report-label">联系方式（选填，方便回访）</div>
              <input
                className="report-input"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="手机号 / 邮箱 / 微信，都可以"
                maxLength={80}
              />
            </div>

            <label className="report-anon">
              <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
              <span>匿名提交（管理员看不到你的昵称）</span>
            </label>

            {err && <div className="alert">{err}</div>}

            <button className="btn btn-primary report-submit" type="submit">
              提交举报
            </button>
          </form>
        )}

        {confirming && (
          <div className="modal-mask" onClick={() => !busy && setConfirming(false)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-title">确认提交</div>
              <div className="modal-body">
                类型：{TYPES.find((t) => t.key === type)?.label}
                <br />
                分类：{category}
                <br />
                身份：{anonymous ? '匿名' : me?.username || '本人'}
                <br />
                <br />
                提交后会立即发邮件和私信给管理员，并返回「已受理」。
              </div>
              <div className="modal-actions">
                <button className="btn btn-ghost" onClick={() => setConfirming(false)} disabled={busy}>
                  再改改
                </button>
                <button className="btn btn-primary" onClick={submit} disabled={busy}>
                  {busy ? '提交中…' : '确认提交'}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
