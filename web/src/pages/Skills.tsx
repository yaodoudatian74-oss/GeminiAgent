import { useEffect, useState } from 'react';
import { api, type Skill } from '../lib/api';

export default function Skills() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [desc, setDesc] = useState('');

  const load = () => api.get<Skill[]>('/skills').then(setSkills);
  useEffect(() => { load(); }, []);

  async function add() {
    if (!name.trim()) return;
    await api.post('/skills', { name, category, description: desc });
    setName(''); setCategory(''); setDesc('');
    load();
  }
  async function toggle(s: Skill) {
    await api.patch(`/skills/${s.id}`, { enabled: !s.enabled });
    load();
  }
  async function remove(s: Skill) {
    await api.del(`/skills/${s.id}`);
    load();
  }

  const byCat = skills.reduce<Record<string, Skill[]>>((acc, s) => {
    (acc[s.category] ??= []).push(s); return acc;
  }, {});

  return (
    <div>
      <h2 className="section-title">スキル管理</h2>
      <p className="section-desc">社員が使う専門スキル。追加・無効化・削除ができます。</p>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>スキル追加</h3>
        <div className="row">
          <div style={{ flex: 2 }}><label>名称</label><input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div style={{ flex: 1 }}><label>カテゴリ</label><input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="リサーチ 等" /></div>
        </div>
        <div className="field" style={{ marginTop: 10 }}><label>説明</label><input value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
        <button className="btn" onClick={add}>追加</button>
      </div>

      {Object.entries(byCat).map(([cat, list]) => (
        <div className="card" key={cat} style={{ marginBottom: 12 }}>
          <h3>{cat}</h3>
          <table>
            <tbody>
              {list.map((s) => (
                <tr key={s.id}>
                  <td style={{ width: 160, fontWeight: 600 }}>{s.name}</td>
                  <td className="muted">{s.description}</td>
                  <td style={{ width: 90 }}>
                    <span className={'status-badge ' + (s.enabled ? 'status-稼働中' : 'status-停止')}>
                      {s.enabled ? '有効' : '無効'}
                    </span>
                  </td>
                  <td style={{ width: 150 }} className="row">
                    <button className="btn secondary sm" onClick={() => toggle(s)}>{s.enabled ? '無効化' : '有効化'}</button>
                    <button className="btn ghost sm" onClick={() => remove(s)}>削除</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
