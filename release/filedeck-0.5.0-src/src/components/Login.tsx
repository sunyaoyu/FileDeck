import { useState } from 'react';
import { api } from '../api';
import { LockIcon } from './Icons';

export default function Login({ appName, onSuccess }: { appName: string; onSuccess: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.login(password);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-logo">
          <LockIcon size={26} />
        </div>
        <h1>{appName}</h1>
        <p className="login-sub">输入访问密码，查看这台机器的文件</p>
        <input
          type="password"
          autoFocus
          value={password}
          placeholder="访问密码"
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <div className="login-error">{error}</div>}
        <button className="btn primary" type="submit" disabled={busy || !password}>
          {busy ? '验证中…' : '进入'}
        </button>
        <p className="login-hint">密码在服务器 config.json 中，可用编辑器修改</p>
      </form>
    </div>
  );
}
