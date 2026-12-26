'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import { timeAgo } from '@/lib/format';

export default function AdminPage() {
  const [me, setMe] = useState(null);
  const [checked, setChecked] = useState(false);
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState('posts');
  const [posts, setPosts] = useState([]);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [notice, setNotice] = useState('');
  const [pinnedIds, setPinnedIds] = useState([]);
  const [mailInput, setMailInput] = useState('');
  const [mailInfo, setMailInfo] = useState(null);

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
  }, [loadMe]);

  const loadPosts = useCallback(async () => {
    try {
      const res = await fetch('/api/posts', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPosts(data.posts || []);
    } catch (e) {
      setNotice(e.message);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/users', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setUsers(data.users || []);
    } catch (e) {
      setNotice(e.message);
    }
  }, []);

  const loadReports = useCallback(async () => {
    try {
      const res = await fetch('/api/reports', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setReports(data.reports || []);
    } catch (e) {
      setNotice(e.message);
    }
  }, []);

  const loadPinned = useCallback(async () => {
    try {
      const res = await fetch('/api/pinned', { cache: 'no-store' });
      const data = await res.json();
      setPinnedIds(data.ids || []);
    } catch {
      /* 忽略 */
    }
  }, []);

  async function togglePin(post) {
    try {
      const res = await fetch('/api/pinned', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId: post.id })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '置顶失败');
      setPinnedIds(data.ids || []);
      setNotice(data.pinned ? '已置顶为公告' : '已取消置顶');
    } catch (e) {
      setNotice(e.message);
    }
  }

  const loadMail = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/report-email', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMailInfo(data);
      setMailInput((data.emails || []).join(', '));
    } catch (e) {
      setNotice(e.message);
    }
  }, []);

  async function bindEmail(user) {
    const input = window.prompt(`给「${user.username}」设置登录邮箱（留空＝解绑）`, user.email || '');
    if (input === null) return;
    try {
      const res = await fetch('/api/admin/users/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, email: input.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '绑定失败');
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, email: data.user.email } : u)));
      setNotice(data.user.email ? `已把 ${data.user.email} 绑给「${user.username}」，之后可以邮箱验证码登录` : '已解绑登录邮箱');
    } catch (e) {
      setNotice(e.message);
    }
  }

  async function saveMail() {
    try {
      const res = await fetch('/api/admin/report-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emails: mailInput })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '保存失败');
      setMailInfo((prev) => ({ ...(prev || {}), emails: data.emails }));
      setNotice(data.emails.length ? `已保存，举报会同时发到 ${data.emails.join('、')}` : '已清空举报邮箱');
    } catch (e) {
      setNotice(e.message);
    }
  }

  useEffect(() => {
    if (me?.role === 'admin') {
      loadPosts();
      loadUsers();
      loadReports();
      loadMail();
      loadPinned();
    }
  }, [me, loadPosts, loadUsers, loadReports, loadMail, loadPinned]);

  async function resolveReport(report, alsoDelete) {
    try {
      if (alsoDelete) {
        await fetch(`/api/posts/${report.postId}`, { method: 'DELETE' });
        setPosts((prev) => prev.filter((p) => p.id !== report.postId));
      }
      const res = await fetch('/api/reports', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: report.id })
      });
      if (!res.ok) throw new Error((await res.json()).error || '处理失败');
      setReports((prev) => prev.map((r) => (r.id === report.id ? { ...r, done: true } : r)));
      setNotice(alsoDelete ? '已删帖并处理举报' : '已标记处理');
    } catch (e) {
      setNotice(e.message);
    }
  }

  async function login(e) {
    e.preventDefault();
    if (busy) return;
    setErr('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '登录失败');
      setMe(data.user);
      setPassword('');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(user) {
    const nextRole = user.role === 'admin' ? 'user' : 'admin';
    const tip = nextRole === 'admin' ? `确定把「${user.username}」设为管理员吗？` : `确定取消「${user.username}」的管理员身份吗？`;
    if (!window.confirm(tip)) return;
    try {
      const res = await fetch(`/api/admin/users/${user.id}/role`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '操作失败');
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, role: data.user.role } : u)));
      setNotice(nextRole === 'admin' ? `已把 ${user.username} 设为管理员` : `已取消 ${user.username} 的管理员身份`);
    } catch (e) {
      setNotice(e.message);
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setMe(null);
    setPosts([]);
    setUsers([]);
  }

  async function deletePost(post) {
    if (!window.confirm('确定删除这条帖子？删除后无法恢复。')) return;
    try {
      const res = await fetch(`/api/posts/${post.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '删除失败');
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      setNotice('已删除该帖子');
    } catch (e) {
      setNotice(e.message);
    }
  }

  async function toggleMute(user) {
    const next = !user.is_muted;
    if (next && !window.confirm(`确定禁言「${user.username}」吗？禁言后 TA 将不能发帖和评论。`)) return;
    try {
      const res = await fetch(`/api/admin/users/${user.id}/mute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ muted: next })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '操作失败');
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, is_muted: data.user.is_muted } : u))
      );
      setNotice(next ? `已禁言 ${user.username}` : `已解除 ${user.username} 的禁言`);
    } catch (e) {
      setNotice(e.message);
    }
  }

  // 还没检查完登录态
  if (!checked) {
    return <div className="empty" style={{ paddingTop: 80 }}>正在检查登录状态…</div>;
  }

  // 未登录为管理员 -> 密码框
  if (!me || me.role !== 'admin') {
    return (
      <div className="auth-wrap">
        <div style={{ marginBottom: 20 }}>
          <Link className="brand" href="/">
            <span className="brand-logo">回</span>
            回声 · 管理后台
          </Link>
        </div>

        <div className="card auth-card">
          <h1 className="auth-title">管理员登录</h1>
          <p className="auth-sub">请输入管理员密码（在 Vercel 环境变量 ADMIN_PASSWORD 中配置）</p>

          {err && <div className="alert">{err}</div>}
          {me && me.role !== 'admin' && (
            <div className="alert">
              你当前登录的是普通账号「{me.username}」，请先退出再进入管理后台。
            </div>
          )}

          <form onSubmit={login}>
            <div className="field">
              <label>管理员密码</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="输入管理员密码"
                autoComplete="current-password"
              />
            </div>
            <button className="btn btn-primary" style={{ width: '100%', height: 44 }} disabled={busy}>
              {busy ? '验证中…' : '进入后台'}
            </button>
          </form>

          {me && (
            <div className="auth-foot">
              <button className="btn btn-ghost btn-mini" onClick={logout}>
                先退出当前账号
              </button>
            </div>
          )}

          <div className="auth-foot">
            <Link href="/">← 返回回声</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <SiteHeader me={me} onLogout={logout} />
      <main className="shell">
        <div className="hero">
          <h1>
            管理<span>后台</span>
          </h1>
          <p>删除违规帖子、禁言捣乱的账号。</p>
        </div>

        {notice && (
          <div className="alert ok" onClick={() => setNotice('')} style={{ cursor: 'pointer' }}>
            {notice}（点击关闭）
          </div>
        )}

        <div className="admin-tabs">
          <button className={tab === 'posts' ? 'active' : ''} onClick={() => setTab('posts')}>
            帖子管理
          </button>
          <button className={tab === 'users' ? 'active' : ''} onClick={() => setTab('users')}>
            用户管理
          </button>
          <button className={tab === 'reports' ? 'active' : ''} onClick={() => setTab('reports')}>
            举报箱{reports.filter((r) => !r.done).length > 0 ? ` (${reports.filter((r) => !r.done).length})` : ''}
          </button>
        </div>

        {tab === 'reports' && (
          <>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="row-title">举报接收邮箱</div>
            <p className="row-sub" style={{ marginTop: 4 }}>
              新的举报 / 投诉会同时发邮件到这里的地址，并用站内私信通知所有管理员。
              {mailInfo && !mailInfo.mailReady ? '（当前服务器没有配置发信密钥，邮件发不出去）' : ''}
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 220 }}
                placeholder="admin@example.com，多个用逗号隔开"
                value={mailInput}
                onChange={(e) => setMailInput(e.target.value)}
              />
              <button className="btn btn-primary btn-mini" onClick={saveMail}>
                保存
              </button>
            </div>
          </div>
          <div className="card">
            {reports.length === 0 ? (
              <div className="empty">还没有人举报</div>
            ) : (
              reports.map((r) => (
                <div className="row" key={r.id}>
                  <div className="row-main">
                    <div className="row-title">
                      <span className="ballot-state">{r.typeLabel || '举报'}</span> {r.category || ''} ·{' '}
                      {r.anonymous === false ? r.byName : '匿名'}
                      {r.done && <span className="tag-ok">已处理</span>}
                    </div>
                    <div className="row-sub">
                      对象：{r.targetLabel || (r.post ? `帖子：${(r.post.content || r.post.author_name || '').slice(0, 40)}` : '—')}
                      <br />
                      详情：{r.detail || r.reason || '（未填写）'}
                      {r.contact ? ` · 联系：${r.contact}` : ''}
                      <br />
                      <span style={{ opacity: 0.65 }}>
                        {r.id} · {r.delivered ? `邮件${r.delivered.email ? '✓' : '×'} 私信${r.delivered.dm ? '✓' : '×'}` : ''}
                      </span>
                    </div>
                  </div>
                  {!r.done && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      {r.postId && (
                        <button className="btn btn-danger btn-mini" onClick={() => resolveReport(r, true)}>
                          删帖
                        </button>
                      )}
                      <button className="btn btn-ghost btn-mini" onClick={() => resolveReport(r, false)}>
                        {r.postId ? '忽略' : '标记已处理'}
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
          </>
        )}

        {tab === 'posts' ? (
          <div className="card">
            {posts.length === 0 ? (
              <div className="empty">还没有帖子</div>
            ) : (
              posts.map((post) => (
                <div className="row" key={post.id}>
                  <div className="row-main">
                    <div className="row-title">
                      {post.author_name} · {timeAgo(post.created_at)}
                      {pinnedIds.includes(post.id) && <span className="tag-ok">已置顶</span>}
                    </div>
                    <div className="row-sub">
                      {post.content || '（纯图片帖）'}
                      {post.image_url ? (String(post.image_url).startsWith('video::') ? ' [含视频]' : ' [含图片]') : ''}
                    </div>
                  </div>
                  <button
                    className={pinnedIds.includes(post.id) ? 'btn btn-ghost btn-mini' : 'btn btn-primary btn-mini'}
                    onClick={() => togglePin(post)}
                  >
                    {pinnedIds.includes(post.id) ? '取消置顶' : '置顶'}
                  </button>
                  <button className="btn btn-danger btn-mini" onClick={() => deletePost(post)}>
                    删帖
                  </button>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="card">
            {users.length === 0 ? (
              <div className="empty">还没有注册用户</div>
            ) : (
              users.map((user) => (
                <div className="row" key={user.id}>
                  <div className="row-main">
                    <div className="row-title">
                      {user.username}{' '}
                      {user.role === 'admin' && <span className="badge-admin">管理员</span>}
                      {user.is_muted ? (
                        <span className="tag-muted">已禁言</span>
                      ) : (
                        <span className="tag-ok">正常</span>
                      )}
                    </div>
                    <div className="row-sub">
                      注册于 {timeAgo(user.created_at)}
                      {user.email ? ` · 邮箱 ${user.email}` : ' · 未绑邮箱'}
                    </div>
                  </div>
                  <button className="btn btn-ghost btn-mini" onClick={() => bindEmail(user)}>
                    {user.email ? '改邮箱' : '绑邮箱'}
                  </button>
                  <button className="btn btn-ghost btn-mini" onClick={() => changeRole(user)}>
                    {user.role === 'admin' ? '取消管理员' : '设为管理员'}
                  </button>
                  <button
                    className={`btn btn-mini ${user.is_muted ? 'btn-ghost' : 'btn-danger'}`}
                    onClick={() => toggleMute(user)}
                  >
                    {user.is_muted ? '解除禁言' : '禁言'}
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </>
  );
}
