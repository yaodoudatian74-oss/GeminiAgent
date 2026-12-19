import { useEffect, useState } from 'react';

interface SecretField { configured: boolean; masked: string; }
type SettingsMap = Record<string, any>;

export default function Settings({ onSaved }: { onSaved?: () => void }) {
  const [s, setS] = useState<SettingsMap>({});
  const [apiKey, setApiKey] = useState('');
  const [msg, setMsg] = useState('');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const res = await fetch('/api/company/settings');
    setS(await res.json());
  };
  useEffect(() => { load(); }, []);

  function field(key: string, val: string) {
    setS((prev) => ({ ...prev, [key]: val }));
  }

  async function save() {
    setSaving(true); setMsg('');
    const payload: SettingsMap = {
      company_name: s.company_name,
      note_account: s.note_account,
      company_policy: s.company_policy,
      gemini_model: s.gemini_model,
      active_headcount: s.active_headcount,
    };
    if (apiKey.trim()) payload.gemini_api_key = apiKey.trim();
    try {
      const res = await fetch('/api/company/settings', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('保存に失敗しました');
      setApiKey('');
      await load();
      setMsg('保存しました。');
      onSaved?.();
    } catch (e) { setMsg((e as Error).message); }
    finally { setSaving(false); }
  }

  async function testGemini() {
    setTesting(true); setMsg('');
    try {
      const res = await fetch('/api/company/settings/test-gemini', { method: 'POST' });
      const data = await res.json();
      setMsg((data.ok ? '✅ ' : '❌ ') + data.message);
      onSaved?.();
    } catch (e) { setMsg((e as Error).message); }
    finally { setTesting(false); }
  }

  const geminiSecret: SecretField | undefined = s.gemini_api_key;

  return (
    <div>
      <h2 className="section-title">API設定 / 会社設定</h2>
      <p className="section-desc">APIキーはサーバー側に安全に保管され、画面にはマスク表示されます。</p>

      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h3>Gemini API</h3>
          <div className="field">
            <label>APIキー {geminiSecret?.configured && <span className="muted">(登録済み: {geminiSecret.masked})</span>}</label>
            <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)}
              placeholder={geminiSecret?.configured ? '変更する場合のみ入力' : 'AIza... を入力'} />
          </div>
          <div className="field">
            <label>既定モデル</label>
            <select value={s.gemini_model ?? 'gemini-2.0-flash'} onChange={(e) => field('gemini_model', e.target.value)}>
              <option value="gemini-2.0-flash">gemini-2.0-flash</option>
              <option value="gemini-2.0-flash-lite">gemini-2.0-flash-lite</option>
              <option value="gemini-1.5-flash">gemini-1.5-flash</option>
              <option value="gemini-1.5-pro">gemini-1.5-pro</option>
            </select>
          </div>
          <div className="row">
            <button className="btn secondary" onClick={testGemini} disabled={testing}>
              {testing ? <><span className="spin" /> テスト中</> : '接続テスト'}
            </button>
          </div>
          <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>
            キーは <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>Google AI Studio</a> で取得できます。
          </p>
        </div>

        <div className="card">
          <h3>会社設定</h3>
          <div className="field"><label>会社名</label>
            <input value={s.company_name ?? ''} onChange={(e) => field('company_name', e.target.value)} /></div>
          <div className="field"><label>運用noteアカウント (URL または @ID)</label>
            <input value={s.note_account ?? ''} onChange={(e) => field('note_account', e.target.value)} placeholder="https://note.com/xxxx" /></div>
          <div className="field"><label>稼働人数 (1〜10)</label>
            <input type="number" min={1} max={10} value={s.active_headcount ?? 10}
              onChange={(e) => field('active_headcount', e.target.value)} /></div>
          <div className="field"><label>会社方針</label>
            <textarea value={s.company_policy ?? ''} onChange={(e) => field('company_policy', e.target.value)} /></div>
        </div>
      </div>

      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn" onClick={save} disabled={saving}>{saving ? '保存中…' : '設定を保存'}</button>
        {msg && <span className="muted">{msg}</span>}
      </div>
    </div>
  );
}
