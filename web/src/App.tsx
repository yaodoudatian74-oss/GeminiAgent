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
import Meetings from './pages/Meetings';
import Research from './pages/Research';
import Plans from './pages/Plans';
import Articles from './pages/Articles';
import QA from './pages/QA';
import Approval from './pages/Approval';
import Posting from './pages/Posting';
import Browser from './pages/Browser';
import { Marketing, Revenue } from './pages/Advisory';
import Analytics from './pages/Analytics';
import Knowledge from './pages/Knowledge';
import Schedule from './pages/Schedule';
import Images from './pages/Images';

interface NavDef { to: string; label: string; group: string; }

const NAV: NavDef[] = [
  { to: '/', label: 'ホーム', group: '経営' },
  { to: '/employees', label: 'AI社員一覧', group: '経営' },
  { to: '/tasks', label: 'タスク管理', group: '経営' },
  { to: '/meetings', label: '会議室 / 経営会議', group: '経営' },
  { to: '/research', label: 'リサーチ管理', group: '制作' },
  { to: '/plans', label: '記事企画', group: '制作' },
  { to: '/articles', label: '記事制作室 / 一覧', group: '制作' },
  { to: '/images', label: '画像制作室', group: '制作' },
  { to: '/qa', label: '品質管理室', group: '公開' },
  { to: '/approval', label: '公開承認室', group: '公開' },
  { to: '/posting', label: '投稿管理', group: '公開' },
  { to: '/browser', label: '内蔵ブラウザ / Bing検索', group: 'ツール' },
  { to: '/marketing', label: 'マーケティング', group: '成長' },
  { to: '/revenue', label: '収益管理', group: '成長' },
  { to: '/analytics', label: 'データ分析', group: '成長' },
  { to: '/knowledge', label: 'ナレッジ / メモリ', group: '基盤' },
  { to: '/schedule', label: 'スケジュール', group: '基盤' },
  { to: '/skills', label: 'スキル管理', group: '基盤' },
  { to: '/notifications', label: '通知', group: '基盤' },
  { to: '/settings', label: 'API設定 / 会社設定', group: '基盤' },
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
            <Route path="/meetings" element={<Meetings />} />
            <Route path="/research" element={<Research />} />
            <Route path="/plans" element={<Plans />} />
            <Route path="/articles" element={<Articles />} />
            <Route path="/images" element={<Images />} />
            <Route path="/qa" element={<QA />} />
            <Route path="/approval" element={<Approval />} />
            <Route path="/posting" element={<Posting />} />
            <Route path="/browser" element={<Browser />} />
            <Route path="/marketing" element={<Marketing />} />
            <Route path="/revenue" element={<Revenue />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/knowledge" element={<Knowledge />} />
            <Route path="/schedule" element={<Schedule />} />
            <Route path="/skills" element={<Skills />} />
            <Route path="/settings" element={<Settings onSaved={refresh} />} />
            <Route path="/notifications" element={<Notifications onChange={refresh} />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}
