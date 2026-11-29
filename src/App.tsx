import { useEffect, useState } from 'react';
import { supabase } from './supabase';

type Counts = { jobs: number; notes: number; versions: number };
export default function App() {
  const [email, setEmail] = useState('');
  const [user, setUser] = useState<string | null>(null);
  const [status, setStatus] = useState('در انتظار اتصال');
  const [counts, setCounts] = useState<Counts>({ jobs: 0, notes: 0, versions: 0 });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) { setStatus('تنظیمات Supabase وارد نشده'); return; }
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user.email ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user.email ?? null));
    return () => listener.subscription.unsubscribe();
  }, []);

  async function signIn() {
    if (!supabase || !email.trim()) return;
    setBusy(true); setStatus('در حال ارسال لینک ورود…');
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: window.location.origin } });
    setStatus(error ? `خطا: ${error.message}` : 'لینک ورود به ایمیل ارسال شد.'); setBusy(false);
  }
  async function refresh() {
    if (!supabase || !user) return;
    setBusy(true);
    const [j, n, v] = await Promise.all([
      supabase.from('research_jobs').select('id', { count: 'exact', head: true }),
      supabase.from('research_notes').select('id', { count: 'exact', head: true }),
      supabase.from('model_versions').select('id', { count: 'exact', head: true })
    ]);
    setCounts({ jobs: j.count ?? 0, notes: n.count ?? 0, versions: v.count ?? 0 });
    setStatus([j.error, n.error, v.error].filter(Boolean).length ? 'خطا در خواندن داده‌ها؛ جدول‌ها و RLS را بررسی کن.' : 'اتصال پایگاه داده برقرار است.');
    setBusy(false);
  }
  async function signOut() { await supabase?.auth.signOut(); }

  return <main className="shell">
    <header><div className="mark">EA</div><div><p className="eyebrow">AUTONOMOUS LEARNING LAB · PHASE 02</p><h1>EHSAN <span>AI</span></h1><p className="sub">آزمایشگاه یادگیری و تکامل کنترل‌شده</p></div><div className="pulse" title="وضعیت اتصال"/></header>
    <section className="hero"><p className="eyebrow">OPERATING POLICY</p><h2>استقلال در چارچوب امنیت</h2><div className="pills"><b>FULL-SAFE</b><b>CONTINUOUS*</b><b>AUTOMATIC*</b></div><p>* تحقیق زمان‌بندی‌شده و انتشار خودکار تا زمان پیکربندی و آزمون واقعی فعال محسوب نمی‌شوند.</p></section>
    <section className="grid"><article><small>وظایف تحقیق</small><strong>{counts.jobs}</strong></article><article><small>یادداشت‌های دانش</small><strong>{counts.notes}</strong></article><article><small>نسخه‌های مدل</small><strong>{counts.versions}</strong></article></section>
    <section className="panel"><h3>اتصال ابری</h3>{!supabase ? <p className="warn">ابتدا مقادیر فایل .env را تنظیم کن. کلید service_role را هرگز در مرورگر قرار نده.</p> : user ? <><p className="ok">وارد شده‌ای: {user}</p><div className="actions"><button onClick={refresh} disabled={busy}>{busy ? 'در حال بررسی…' : 'به‌روزرسانی وضعیت'}</button><button className="secondary" onClick={signOut}>خروج</button></div></> : <><p>برای مشاهده اطلاعات اختصاصی، با ایمیل وارد شو.</p><input type="email" placeholder="ایمیل" value={email} onChange={e=>setEmail(e.target.value)}/><button onClick={signIn} disabled={busy || !email.trim()}>{busy ? 'در حال ارسال…' : 'ارسال لینک ورود'}</button></>}
      <p className="status">{status}</p></section>
    <section className="panel"><h3>چرخه تکامل</h3><ol><li>تحقیق و جمع‌آوری منابع مجاز</li><li>استخراج دانش با حفظ منبع</li><li>آزمون و مقایسه با خط مبنا</li><li>ارتقای نسخه محدود در صورت موفقیت</li><li>بازگشت خودکار در صورت افت کیفیت</li></ol></section>
    <footer>این نسخه یک زیرساخت اولیه است؛ ابرهوش یا یادگیری شبانه‌روزی را ادعا نمی‌کند.</footer>
  </main>;
}
