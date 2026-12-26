'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import ShareBar from '@/components/ShareBar';
import OptionImage from '@/components/OptionImage';

const MODES = [
  { key: 'never', label: '填写者看不到结果' },
  { key: 'after_end', label: '结束后填写者才能看汇总' },
  { key: 'after_vote', label: '填完就能看汇总' }
];

function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function SurveyDetailPage({ params }) {
  const id = params.id;
  const [me, setMe] = useState(null);
  const [survey, setSurvey] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ title: '', desc: '', options: [], deadline: '', resultMode: 'never' });

  const applySurvey = useCallback((s) => {
    setSurvey(s);
    setPick(s.myPick || null);
    setForm({
      title: s.title,
      desc: s.desc || '',
      options: (s.options || []).map((o) => ({ ...o })),
      deadline: toLocalInput(s.deadline),
      resultMode: s.resultMode
    });
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/surveys/${id}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '加载失败');
      applySurvey(data.survey);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [id, applySurvey]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        const data = await res.json();
        setMe(data.user || null);
      } catch {
        setMe(null);
      }
      await load();
    })();
  }, [load]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setMe(null);
  }

  async function submit() {
    if (!me) {
      window.location.href = '/login';
      return;
    }
    if (survey.closed) {
      setErr('问卷已截止，不能再填了');
      return;
    }
    if (!pick) {
      setErr('先选一个选项再提交');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`/api/surveys/${id}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ option: pick })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '提交失败');
      applySurvey(data.survey);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  function patchFormOption(i, patch) {
    setForm((f) => ({ ...f, options: f.options.map((o, j) => (j === i ? { ...o, ...patch } : o)) }));
  }

  async function saveEdit() {
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`/api/surveys/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title,
          desc: form.desc,
          options: form.options,
          deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
          resultMode: form.resultMode
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '保存失败');
      applySurvey(data.survey);
      setEditing(false);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleClose() {
    setBusy(true);
    try {
      const res = await fetch(`/api/surveys/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ close: !survey.closed })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      applySurvey(data.survey);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('删除这份问卷？已填的答卷也会一起消失。')) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/surveys/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      window.location.href = '/surveys';
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader me={me} onLogout={handleLogout} />
      <main className="shell">
        <div className="crumb">
          <Link href="/surveys">← 全部问卷</Link>
        </div>

        {loading ? (
          <div className="empty">正在加载…</div>
        ) : !survey ? (
          <div className="empty">{err || '问卷不存在或已删除'}</div>
        ) : (
          <div className="card ballot-detail">
            <div className="ballot-head">
              <span className={`ballot-state ${survey.closed ? 'off' : 'on'}`}>
                {survey.closed ? '已截止' : '开放中'}
              </span>
              {survey.voted && <span className="ballot-state me">我填过</span>}
              {survey.isPublisher && <span className="ballot-state owner">我发起</span>}
            </div>
            <h2 className="ballot-detail-title">{survey.title}</h2>
            {survey.desc && <p className="ballot-detail-desc">{survey.desc}</p>}
            <div className="ballot-meta">
              发起人 {survey.creator?.name || '匿名'} · {survey.options.length} 个选项 · {survey.total} 人已填 · 截止{' '}
              {survey.deadlineText}
              {survey.editedAt ? ' · 已修改过' : ''}
            </div>

            <ShareBar title={`${survey.title}｜回声问卷`} path={`/surveys/${survey.id}`} />

            <div className="vote-list">
              {survey.options.map((o) => {
                const picked = pick === o.id;
                const count = survey.counts ? survey.counts[o.id] || 0 : null;
                const pct = survey.counts && survey.total ? Math.round((count / survey.total) * 100) : 0;
                return (
                  <button
                    key={o.id}
                    className={`vote-option ${picked ? 'mine' : ''} ${o.image ? 'has-img' : ''} ${
                      survey.counts ? 'with-bar' : ''
                    }`}
                    onClick={() => !survey.closed && setPick((prev) => (prev === o.id ? null : o.id))}
                    disabled={survey.closed}
                  >
                    <span className="vote-dot">{picked ? '●' : '○'}</span>
                    <span className="vote-body">
                      {o.image && <img className="vote-img" src={o.image} alt={o.text} loading="lazy" />}
                      <span className="vote-text">{o.text}</span>
                    </span>
                    {survey.counts && (
                      <>
                        <span className="vote-count">
                          {count} 人 · {pct}%
                        </span>
                        <span className="vote-bar">
                          <i style={{ width: `${pct}%` }} />
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="ballot-tip">
              {survey.closed
                ? '问卷已截止，不能再填写或修改。'
                : survey.voted
                ? '已经提交过啦，可以换个选项再提交一次。'
                : '选一个提交就行。填写者之间互相看不到答案。'}
              {!survey.resultVisible && ' 汇总结果只有发布者能看。'}
            </div>

            {err && <div className="alert">{err}</div>}

            {!survey.closed && (
              <button className="btn btn-primary" onClick={submit} disabled={busy} style={{ marginTop: 12 }}>
                {busy ? '提交中…' : survey.voted ? '保存我的修改' : '提交问卷'}
              </button>
            )}

            {survey.isPublisher && (
              <div className="owner-panel">
                <div className="section-title">发布者操作</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn btn-ghost btn-mini" onClick={() => setEditing((v) => !v)}>
                    {editing ? '收起编辑' : '修改问卷'}
                  </button>
                  <button className="btn btn-ghost btn-mini" onClick={toggleClose} disabled={busy}>
                    {survey.closed ? '重新开放' : '立即截止'}
                  </button>
                  <button className="btn btn-danger btn-mini" onClick={remove} disabled={busy}>
                    删除
                  </button>
                </div>

                <div className="owner-stats">当前 {survey.total} 人提交（只有你能看汇总）</div>

                {editing && (
                  <div className="ballot-compose" style={{ marginTop: 14 }}>
                    <div className="report-label">标题</div>
                    <input
                      className="report-input"
                      value={form.title}
                      onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                      maxLength={60}
                    />
                    <div className="report-label" style={{ marginTop: 12 }}>
                      说明
                    </div>
                    <textarea
                      className="report-textarea"
                      value={form.desc}
                      onChange={(e) => setForm((f) => ({ ...f, desc: e.target.value }))}
                      rows={2}
                      maxLength={300}
                    />

                    <div className="report-label" style={{ marginTop: 12 }}>
                      选项
                    </div>
                    {form.options.map((o, oi) => (
                      <div key={o.id || oi} className="opt-row">
                        <div className="opt-row-main">
                          <input
                            className="report-input"
                            value={o.text}
                            onChange={(e) => patchFormOption(oi, { text: e.target.value })}
                            placeholder={`选项 ${oi + 1}`}
                            maxLength={60}
                          />
                          <OptionImage value={o.image || ''} onChange={(url) => patchFormOption(oi, { image: url })} />
                          {form.options.length > 2 && (
                            <button
                              className="btn btn-ghost btn-mini"
                              onClick={() =>
                                setForm((f) => ({ ...f, options: f.options.filter((_, j) => j !== oi) }))
                              }
                            >
                              删除
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {form.options.length < 10 && (
                      <button
                        className="btn btn-ghost btn-mini"
                        onClick={() =>
                          setForm((f) => ({ ...f, options: [...f.options, { id: '', text: '', image: '' }] }))
                        }
                      >
                        + 加一个选项
                      </button>
                    )}

                    <div className="ballot-two">
                      <div>
                        <div className="report-label" style={{ marginTop: 12 }}>
                          截止时间
                        </div>
                        <input
                          type="datetime-local"
                          className="report-input"
                          value={form.deadline}
                          onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
                        />
                      </div>
                      <div>
                        <div className="report-label" style={{ marginTop: 12 }}>
                          结果怎么公开
                        </div>
                        <div className="seg">
                          {MODES.map((m) => (
                            <button
                              key={m.key}
                              type="button"
                              className={`seg-item ${form.resultMode === m.key ? 'on' : ''}`}
                              onClick={() => setForm((f) => ({ ...f, resultMode: m.key }))}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <button className="btn btn-primary" onClick={saveEdit} disabled={busy} style={{ marginTop: 14 }}>
                      {busy ? '保存中…' : '保存修改'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </>
  );
}
