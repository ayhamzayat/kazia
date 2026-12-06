import React from "react";
import ReactDOM from "react-dom/client";
import "./style.css";

function App() {
  const [tab, setTab] = React.useState<"store" | "admin">("store");
  const [phone, setPhone] = React.useState("");
  const [network, setNetwork] = React.useState("");
  const [status, setStatus] = React.useState("هذه نسخة تأسيسية للمنصة. الشحن الحقيقي غير مفعّل قبل ربط مزوّد معتمد.");
  const [apiStatus, setApiStatus] = React.useState("جارٍ فحص الخادم...");
  React.useEffect(() => {
    fetch(`${(import.meta as any).env.VITE_API_URL || "http://localhost:8080"}/health`)
      .then(r => r.json()).then(data => setApiStatus(data.liveTopupsEnabled ? "بوابة الشحن متصلة" : "الخادم يعمل — بوابة الشحن غير مفعّلة"))
      .catch(() => setApiStatus("الخادم غير متصل حالياً"));
  }, []);
  function detect(value: string) {
    setPhone(value);
    const prefix = value.slice(0, 3);
    setNetwork(["093", "098", "099", "090"].includes(prefix) ? "سيرياتيل" :
      ["094", "095", "096"].includes(prefix) ? "MTN" : "");
  }
  return <div className="app-shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark">ك</span><span>كازية<small>منصتك للخدمات الرقمية</small></span></a><nav><button className={tab==="store"?"active":""} onClick={()=>setTab("store")}>المتجر</button><button className={tab==="admin"?"active":""} onClick={()=>setTab("admin")}>لوحة الإدارة</button></nav><span className="online"><i/> {apiStatus}</span></header>
    {tab === "store" ? <main>
      <section className="hero"><div><span className="eyebrow">منصة الشحن والخدمات الرقمية</span><h1>كل خدماتك الرقمية<br/><em>بمكان واحد.</em></h1><p>اشحن رصيدك، تابع طلباتك، وأدر محفظتك من تجربة واحدة سهلة وآمنة.</p><a className="primary" href="#services">استكشف الخدمات <b>←</b></a></div><div className="hero-art"><div className="orb orb-one"/><div className="orb orb-two"/><div className="phone-card"><div className="phone-head"><span>محفظة كازية</span><b>•••</b></div><small>الرصيد المتاح</small><strong>— — —</strong><div className="fake-bars"><i/><i/><i/><i/></div><div className="phone-foot"><span>خدماتك</span><span>الطلبات</span><span>المحفظة</span></div></div></div></section>
      <section className="status-banner"><span className="status-icon">i</span><div><b>المنصة قيد التجهيز</b><p>{status}</p></div></section>
      <section id="services" className="section"><div className="section-heading"><div><span className="eyebrow">ابدأ من هنا</span><h2>خدمات الاتصالات</h2></div><span className="muted">سيتم تفعيل الخدمات بعد ربط مزود الشحن</span></div>
        <div className="service-grid"><article className="service-card"><div className="service-logo sy">S</div><h3>سيرياتيل</h3><p>شحن وحدات وباقات سيرياتيل</p><span className="pill">قريباً</span></article><article className="service-card"><div className="service-logo mtn">M</div><h3>MTN</h3><p>شحن وحدات وباقات MTN</p><span className="pill">قريباً</span></article><article className="service-card"><div className="service-logo wallet">◈</div><h3>المحفظة</h3><p>إدارة رصيدك وحركات حسابك</p><span className="pill">قريباً</span></article></div>
      </section>
      <section className="section order-panel"><div><span className="eyebrow">شحن سريع</span><h2>ابدأ بطلب شحن</h2><p className="muted">تحديد الشبكة يتم تلقائياً من رقم المستلم عند إدخاله.</p></div><div className="form"><label>رقم المستلم</label><input value={phone} onChange={e=>detect(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="09xxxxxxxx" dir="ltr"/><div className="network-line">الشبكة المكتشفة: <b>{network || "بانتظار رقم صحيح"}</b></div><button disabled className="primary disabled">الشحن غير متاح حالياً</button></div></section>
    </main> : <main><section className="section admin-welcome"><span className="eyebrow">مركز التحكم</span><h1>لوحة إدارة كازية</h1><p>إدارة المنصة والخدمات والطلبات والمحافظ من مكان واحد.</p><div className="admin-grid">{[["المستخدمون","—"],["الطلبات","—"],["الخدمات","2"],["عمليات ناجحة","—"]].map(([label,value])=><div className="metric" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><div className="status-banner"><span className="status-icon">!</span><div><b>لوحة الإدارة التأسيسية</b><p>سيتم تفعيل أدوات الإدارة بعد إعداد حساب المدير وربط قاعدة البيانات. لا توجد بيانات مبيعات وهمية.</p></div></div></section></main>}
    <footer><span>© {new Date().getFullYear()} كازية</span><span>منصة مستقلة للخدمات الرقمية</span></footer>
  </div>;
}

ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);
