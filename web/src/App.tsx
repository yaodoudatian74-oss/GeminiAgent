import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { api, type Dashboard } from './lib/api';
import Home from './pages/Home';
import Employees from './pages/Employees';
import EmployeeDetail from './pages/EmployeeDetail';
import Tasks from './pages/Tasks';
import Skills from './pages/Skills';
import Settings from './pages/Settings';
import Notifications from './pages/Notifications';
import Placeholder from './pages/Placeholder';

interface NavDef { to: string; label: string; group: string; done?: boolean; }

const NAV: NavDef[] = [
  { to: '/', label: 'ホーム', group: '経営', done: true },
  { to: '/employees', label: 'AI社員一覧', group: '経営', done: true },
  { to: '/tasks', label: 'タスク管理', group: '経営', done: true },
  { to: '/meetings', label: '会議室 / 経営会議', group: '経営' },
  { to: '/research', label: 'リサーチ管理', group: '制作' },
  { to: '/plans', label: '記事企画', group: '制作' },
  { to: '/articles', label: '記事制作室 / 一覧', group: '制作' },
  { to: '/images', label: '画像制作室', group: '制作' },
  { to: '/qa', label: '品質管理室', group: '公開' },
  { to: '/approval', label: '公開承認室', group: '公開' },
  { to: '/posting', label: '投稿管理', group: '公開' },
  { to: '/search', label: 'Bing検索', group: 'ツール' },
  { to: '/browser', label: '内蔵ブラウザ', group: 'ツール' },
  { to: '/marketing', label: 'マーケティング', group: '成長' },
  { to: '/revenue', label: '収益管理', group: '成長' },
  { to: '/analytics', label: 'データ分析', group: '成長' },
  { to: '/knowledge', label: 'ナレッジ / メモリ', group: '基盤' },
  { to: '/schedule', label: 'スケジュール', group: '基盤' },
  { to: '/skills', label: 'スキル管理', group: '基盤', done: true },
  { to: '/notifications', label: '通知', group: '基盤', done: true },
  { to: '/settings', label: 'API設定 / 会社設定', group: '基盤', done: true },
];

const GROUPS = ['経営', '制作', '公開', 'ツール', '成長', '基盤'];

export default function App() {
  const [dash, setDash] = useState<Dashboard | null>(null);
  const loc = useLocation();

  const refresh = () => api.get<Dashboard>('/company/dashboard').then(setDash).catch(() => {});
  useEffect(() => { refresh(); }, [loc.pathname]);

  const title = NAV.find((n) => n.to === loc.pathname)?.label
    ?? (loc.pathname.startsWith('/employees/') ? '社員詳細' : 'NOTE AI COMPANY');

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          NOTE AI COMPANY<small>ULTIMATE / AI自律運用会社</small>
        </div>
        {GROUPS.map((g) => (
          <div key={g}>
            <div className="nav-group">{g}</div>
            {NAV.filter((n) => n.group === g).map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'}
                className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
                <span>{n.label}</span>
                {!n.done && <span className="tag" style={{ marginLeft: 'auto' }}>開発中</span>}
                {n.to === '/notifications' && dash && dash.notificationsUnread > 0 && (
                  <span className="badge">{dash.notificationsUnread}</span>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </aside>

      <div className="main">
        <header className="topbar">
          <h1>{title}</h1>
          <div className="spacer" />
          <span className={'pill ' + (dash?.apiConfigured ? 'ok' : 'off')}>
            Gemini: {dash?.apiConfigured ? '接続設定済み' : '未設定'}
          </span>
          <span className="pill">稼働人数 {dash?.activeHeadcount ?? '-'}/10</span>
        </header>
        <div className="content">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/employees" element={<Employees />} />
            <Route path="/employees/:id" element={<EmployeeDetail />} />
            <Route path="/tasks" element={<Tasks />} />
            <Route path="/skills" element={<Skills />} />
            <Route path="/settings" element={<Settings onSaved={refresh} />} />
            <Route path="/notifications" element={<Notifications onChange={refresh} />} />
            {NAV.filter((n) => !n.done).map((n) => (
              <Route key={n.to} path={n.to} element={<Placeholder title={n.label} />} />
            ))}
          </Routes>
        </div>
      </div>
    </div>
  );
}
