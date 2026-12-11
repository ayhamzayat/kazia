import React from "react";
import ReactDOM from "react-dom/client";
import "./style.css";

const API = ((import.meta as any).env.VITE_API_URL || "").replace(/\/$/, "");
type User = { id: string; name: string; phone: string; role: string; isActive: boolean; phoneVerified?: boolean; commissionRate?: string | number; agentId?: string | null; wallet?: { balance: string; currency: string } };
type Service = { id: string; code: string; name: string; description?: string | null; category: string; provider: string; isActive: boolean; requiresPhone: boolean; price: string | number; costPrice?: string | number; denominations?: number[] | null };
type Order = { id: string; recipient: string; amount: string; sellPrice: string; status: string; createdAt: string; failureReason?: string | null; user: { name: string; phone: string }; service: { name: string; provider: string } };
type Overview = { users: number; services: number; orders: number; successfulOrders: number };
type SystemReadiness = { environment: string; database: string; customerPhoneVerification: string; carriers: { MTN: { adapter: string; authorizedCredentials: string; liveTopups: boolean }; SYRIATEL: { adapter: string; authorizedCredentials: string; liveTopups: boolean } }; providerCallbacks: string; productionMigrations: string; liveTopupsEnabled: boolean; blockers: string[] };
type LedgerEntry = { id: string; direction: "CREDIT" | "DEBIT"; type: string; amount: string; balanceAfter: string; description?: string | null; createdAt: string; wallet: { currency: string; user: { id: string; name: string; phone: string } } };
type CustomerWalletTransaction = { id: string; direction: "CREDIT" | "DEBIT"; type: string; amount: string; balanceAfter: string; description?: string | null; createdAt: string };
type FinancialReport = { period: string; from: string; to: string; currency: string; totals: { orders: number; sales: number; costs: number; grossProfit: number; commissions: number; netProfit: number }; rows: { period: string; orders: number; sales: string; costs: string; grossProfit: string; commissions: string; netProfit: string }[] };
type LedgerSummary = { credits: { amount: string; count: number }; debits: { amount: string; count: number }; wallets: { balance: string; count: number }; currency: string };
type AgentCustomerOrders = { customer: { id: string; name: string; phone: string; isActive: boolean }; orders: { id: string; recipient: string; amount: string; sellPrice: string; currency: string; status: string; failureReason?: string | null; createdAt: string; updatedAt: string; service: { name: string; provider: string; category: string } }[] };
type AgentStatement = { agent: { id: string; name: string; phone: string; commissionRate: string; isActive: boolean; customersCount: number }; customers?: { id: string; name: string; phone: string; isActive: boolean }[]; wallet: { balance: string; currency: string; updatedAt: string } | null; totals: { commissionAmount: string; grossProfitBase: string; commissionCount: number }; commissions: { id: string; amount: string; baseProfit: string; rate: string; createdAt: string; order: { id: string; recipient: string; sellPrice: string; costPrice: string; status: string; createdAt: string; service: { name: string; provider: string } } }[]; commissionLedger: { id: string; amount: string; balanceAfter: string; description?: string | null; createdAt: string }[]; currency: string };

function App() {
  const [tab, setTab] = React.useState<"store" | "customer" | "admin" | "agent">(() => sessionStorage.getItem("kazia_admin_token") ? "admin" : sessionStorage.getItem("kazia_agent_token") ? "agent" : sessionStorage.getItem("kazia_customer_token") ? "customer" : "store");
  const [customerToken, setCustomerToken] = React.useState(() => sessionStorage.getItem("kazia_customer_token") || "");
  const [customerUser, setCustomerUser] = React.useState<User | null>(null);
  const [customerPhone, setCustomerPhone] = React.useState("");
  const [customerPassword, setCustomerPassword] = React.useState("");
  const [customerName, setCustomerName] = React.useState("");
  const [customerRegister, setCustomerRegister] = React.useState(false);
  const [otpCode, setOtpCode] = React.useState("");
  const [otpSent, setOtpSent] = React.useState(false);
  const [otpChannel, setOtpChannel] = React.useState<"auto" | "whatsapp" | "sms">("auto");
  const [phoneVerificationToken, setPhoneVerificationToken] = React.useState("");
  const [customerOrders, setCustomerOrders] = React.useState<any[]>([]);
  const [selectedCustomerOrder, setSelectedCustomerOrder] = React.useState<any | null>(null);
  const [customerOrderDetailLoading, setCustomerOrderDetailLoading] = React.useState(false);
  const [customerTransactions, setCustomerTransactions] = React.useState<CustomerWalletTransaction[]>([]);
  const [customerProfileName, setCustomerProfileName] = React.useState("");
  const [customerCurrentPassword, setCustomerCurrentPassword] = React.useState("");
  const [customerNewPassword, setCustomerNewPassword] = React.useState("");
  const [agentToken, setAgentToken] = React.useState(() => sessionStorage.getItem("kazia_agent_token") || "");
  const [agentUser, setAgentUser] = React.useState<User | null>(null);
  const [agentLoginPhone, setAgentLoginPhone] = React.useState("");
  const [agentPassword, setAgentPassword] = React.useState("");
  const [agentStatementSelf, setAgentStatementSelf] = React.useState<AgentStatement | null>(null);
  const [agentLoading, setAgentLoading] = React.useState(false);
  const [agentCustomerOrders, setAgentCustomerOrders] = React.useState<AgentCustomerOrders | null>(null);
  const [agentCustomerOrdersLoading, setAgentCustomerOrdersLoading] = React.useState(false);
  const [apiStatus, setApiStatus] = React.useState("جارٍ فحص الخادم...");
  const [services, setServices] = React.useState<Service[]>([]);
  const [phone, setPhone] = React.useState("");
  const [network, setNetwork] = React.useState("");
  const [token, setToken] = React.useState(() => sessionStorage.getItem("kazia_admin_token") || "");
  const [adminUser, setAdminUser] = React.useState<User | null>(null);
  const [loginPhone, setLoginPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [overview, setOverview] = React.useState<Overview | null>(null);
  const [systemReadiness, setSystemReadiness] = React.useState<SystemReadiness | null>(null);
  const [users, setUsers] = React.useState<User[]>([]);
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [adminServices, setAdminServices] = React.useState<Service[]>([]);
  const [ledger, setLedger] = React.useState<LedgerEntry[]>([]);
  const [ledgerSummary, setLedgerSummary] = React.useState<LedgerSummary | null>(null);
  const [financialReport, setFinancialReport] = React.useState<FinancialReport | null>(null);
  const [agentStatement, setAgentStatement] = React.useState<AgentStatement | null>(null);
  const [agentStatementLoading, setAgentStatementLoading] = React.useState(false);
  const [reportPeriod, setReportPeriod] = React.useState<"day" | "month">("day");
  const [walletTarget, setWalletTarget] = React.useState<User | null>(null);
  const [walletDirection, setWalletDirection] = React.useState<"CREDIT" | "DEBIT">("CREDIT");
  const [walletAmount, setWalletAmount] = React.useState("");
  const [walletDescription, setWalletDescription] = React.useState("");
  const [adminSection, setAdminSection] = React.useState<"overview" | "services" | "users" | "orders" | "ledger" | "reports">("overview");
  const [editingService, setEditingService] = React.useState<Service | null>(null);
  const [serviceEditorOpen, setServiceEditorOpen] = React.useState(false);
  const [serviceForm, setServiceForm] = React.useState({ code: "", name: "", category: "اتصالات", provider: "MTN", description: "", price: "0", costPrice: "0", isActive: false, requiresPhone: true, denominations: "" });

  React.useEffect(() => {
    fetch(API + "/health").then(r => r.json()).then(d => setApiStatus(d.liveTopupsEnabled ? "الخادم متصل" : "الخادم متصل · الشحن المباشر متوقف بأمان")).catch(() => setApiStatus("الخادم غير متصل"));
    fetch(API + "/api/v1/services").then(r => r.ok ? r.json() : []).then(setServices).catch(() => setServices([]));
  }, []);

  async function api(path: string, init: RequestInit = {}) {
    const response = await fetch(API + path, { ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}), ...(init.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || data.message || "تعذر تنفيذ الطلب");
    return data;
  }

  async function customerApi(path: string, init: RequestInit = {}) {
    const response = await fetch(API + path, { ...init, headers: { "Content-Type": "application/json", ...(customerToken ? { Authorization: "Bearer " + customerToken } : {}), ...(init.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || data.message || "تعذر تنفيذ الطلب");
    return data;
  }

  async function requestCustomerOtp() {
    setError(""); setNotice(""); setPhoneVerificationToken(""); setOtpCode("");
    try {
      const response = await fetch(API + "/api/v1/auth/otp/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: customerPhone, channel: otpChannel }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || result.error || "تعذر إرسال رمز التحقق");
      setOtpSent(true); setNotice(result.message || "تم طلب رمز التحقق.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر إرسال رمز التحقق"); }
  }

  async function verifyCustomerOtp() {
    setError(""); setNotice("");
    try {
      const response = await fetch(API + "/api/v1/auth/otp/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: customerPhone, code: otpCode }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || result.error || "رمز التحقق غير صحيح");
      setPhoneVerificationToken(result.verificationToken); setNotice("تم تأكيد رقم الهاتف. أكمل إنشاء الحساب خلال 10 دقائق.");
    } catch (e) { setPhoneVerificationToken(""); setError(e instanceof Error ? e.message : "تعذر التحقق من الرمز"); }
  }

  async function loginCustomer(e: React.FormEvent) {
    e.preventDefault(); setError(""); setNotice("");
    try {
      const path = customerRegister ? "/api/v1/auth/register" : "/api/v1/auth/login";
      const payload = customerRegister
        ? { name: customerName.trim(), phone: customerPhone, password: customerPassword, ...(phoneVerificationToken ? { verificationToken: phoneVerificationToken } : {}) }
        : { phone: customerPhone, password: customerPassword };
      const response = await fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "تعذر تسجيل الدخول");
      setCustomerPassword("");
      if (result.user.role === "ADMIN") {
        sessionStorage.removeItem("kazia_customer_token"); sessionStorage.removeItem("kazia_agent_token");
        sessionStorage.setItem("kazia_admin_token", result.token);
        setCustomerToken(""); setAgentToken(""); setToken(result.token);
        setTab("admin"); setNotice("تم تسجيل الدخول كمدير. جارٍ فتح لوحة الإدارة.");
        return;
      }
      if (result.user.role === "AGENT") {
        sessionStorage.removeItem("kazia_customer_token"); sessionStorage.removeItem("kazia_admin_token");
        sessionStorage.setItem("kazia_agent_token", result.token);
        setCustomerToken(""); setToken(""); setAgentToken(result.token);
        setTab("agent"); setNotice("تم تسجيل الدخول كوكيل. جارٍ فتح لوحة الوكيل.");
        return;
      }
      if (result.user.role !== "CUSTOMER") throw new Error("نوع الحساب غير مدعوم.");
      sessionStorage.removeItem("kazia_admin_token"); sessionStorage.removeItem("kazia_agent_token");
      sessionStorage.setItem("kazia_customer_token", result.token);
      setCustomerToken(result.token); setCustomerUser(result.user);
      const headers = { Authorization: "Bearer " + result.token };
      const [meResponse, ordersResponse, transactionsResponse] = await Promise.all([
        fetch(API + "/api/v1/me", { headers }), fetch(API + "/api/v1/orders", { headers }), fetch(API + "/api/v1/wallet/transactions", { headers })
      ]);
      const [me, history, transactions] = await Promise.all([meResponse.json(), ordersResponse.json(), transactionsResponse.json()]);
      if (!meResponse.ok || !ordersResponse.ok || !transactionsResponse.ok) throw new Error("تم تسجيل الدخول لكن تعذر تحميل بيانات الحساب.");
      setCustomerUser(me); setCustomerOrders(Array.isArray(history) ? history : []); setCustomerTransactions(Array.isArray(transactions) ? transactions : []);
      setNotice(customerRegister ? "تم إنشاء حسابك بنجاح" : "أهلاً بعودتك");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تسجيل الدخول"); }
  }

  async function loadCustomer() {
    if (!customerToken) return;
    try {
      const [me, history, transactions] = await Promise.all([customerApi("/api/v1/me"), customerApi("/api/v1/orders"), customerApi("/api/v1/wallet/transactions")]);
      if (me.role !== "CUSTOMER") throw new Error("هذا الحساب ليس حساب زبون.");
      setCustomerUser(me); setCustomerProfileName(me.name || ""); setCustomerOrders(history); setCustomerTransactions(Array.isArray(transactions) ? transactions : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تحميل حسابك");
      sessionStorage.removeItem("kazia_customer_token"); setCustomerToken(""); setCustomerUser(null);
    }
  }

  async function loadCustomerOrderDetail(orderId: string) {
    setCustomerOrderDetailLoading(true); setSelectedCustomerOrder(null); setError("");
    try {
      const detail = await customerApi("/api/v1/orders/" + encodeURIComponent(orderId));
      setSelectedCustomerOrder(detail);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل تفاصيل الطلب."); }
    finally { setCustomerOrderDetailLoading(false); }
  }

  async function saveCustomerProfile(e: React.FormEvent) {
    e.preventDefault(); setError(""); setNotice("");
    try {
      const me = await customerApi("/api/v1/me", { method: "PATCH", body: JSON.stringify({ name: customerProfileName.trim() }) });
      setCustomerUser(me); setCustomerProfileName(me.name); setNotice("تم تحديث بيانات حسابك.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحديث البيانات."); }
  }

  async function changeCustomerPassword(e: React.FormEvent) {
    e.preventDefault(); setError(""); setNotice("");
    try {
      const result = await customerApi("/api/v1/me/password", { method: "POST", body: JSON.stringify({ currentPassword: customerCurrentPassword, newPassword: customerNewPassword }) });
      setCustomerCurrentPassword(""); setCustomerNewPassword(""); setNotice(result.message || "تم تغيير كلمة المرور.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تغيير كلمة المرور."); }
  }

  function logoutCustomer() {
    sessionStorage.removeItem("kazia_customer_token"); setCustomerToken(""); setCustomerUser(null); setCustomerOrders([]); setCustomerTransactions([]); setCustomerPassword(""); setNotice("تم تسجيل الخروج");
  }

  async function agentApi(path: string, init: RequestInit = {}) {
    const response = await fetch(API + path, { ...init, headers: { "Content-Type": "application/json", ...(agentToken ? { Authorization: "Bearer " + agentToken } : {}), ...(init.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || data.message || "تعذر تنفيذ الطلب");
    return data;
  }

  async function loginAgent(e: React.FormEvent) {
    e.preventDefault(); setError(""); setNotice("");
    try {
      const response = await fetch(API + "/api/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: agentLoginPhone, password: agentPassword }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "تعذر تسجيل الدخول");
      if (result.user.role !== "AGENT") throw new Error("هذا الحساب ليس حساب وكيل.");
      sessionStorage.setItem("kazia_agent_token", result.token);
      setAgentToken(result.token); setAgentUser(result.user); setAgentPassword("");
      setNotice("أهلاً بك في بوابة الوكيل");
    } catch (e) { setError(e instanceof Error ? e.message : "فشل تسجيل دخول الوكيل"); }
  }

  async function loadAgentPortal() {
    if (!agentToken) return;
    setAgentLoading(true);
    try {
      const [me, statement] = await Promise.all([agentApi("/api/v1/me"), agentApi("/api/v1/agent/statement?limit=100")]);
      if (me.role !== "AGENT" || statement.agent.id !== me.id) throw new Error("الحساب لا يملك صلاحية بوابة الوكيل");
      setAgentUser(me); setAgentStatementSelf(statement); setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تحميل بيانات الوكيل");
      sessionStorage.removeItem("kazia_agent_token"); setAgentToken(""); setAgentUser(null); setAgentStatementSelf(null);
    } finally { setAgentLoading(false); }
  }

  async function loadAgentCustomerOrders(customerId: string) {
    setAgentCustomerOrdersLoading(true); setAgentCustomerOrders(null); setError("");
    try {
      const result = await agentApi("/api/v1/agent/customers/" + encodeURIComponent(customerId) + "/orders?limit=50");
      setAgentCustomerOrders(result);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل طلبات الزبون"); }
    finally { setAgentCustomerOrdersLoading(false); }
  }

  function logoutAgent() {
    sessionStorage.removeItem("kazia_agent_token"); setAgentToken(""); setAgentUser(null); setAgentStatementSelf(null); setAgentCustomerOrders(null); setAgentPassword(""); setNotice("تم تسجيل خروج الوكيل");
  }

  async function login(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try {
      const result = await api("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ phone: loginPhone, password }) });
      if (result.user.role !== "ADMIN") throw new Error("هذا الحساب ليس حساب مدير.");
      sessionStorage.setItem("kazia_admin_token", result.token); setToken(result.token); setAdminUser(result.user); setPassword(""); setNotice("أهلاً بك في مركز تحكم كازية");
    } catch (e) { setError(e instanceof Error ? e.message : "فشل تسجيل الدخول"); }
  }

  async function loadAdmin() {
    try {
      const [me, stats, svc, usr, ord, statsLedger, financeSummary, readiness] = await Promise.all([
        api("/api/v1/me"), api("/api/v1/admin/overview"), api("/api/v1/admin/services"), api("/api/v1/admin/users"), api("/api/v1/admin/orders"), api("/api/v1/admin/ledger?limit=100"), api("/api/v1/admin/ledger/summary"), api("/api/v1/admin/system/readiness")
      ]);
      if (me.role !== "ADMIN") throw new Error("الحساب لا يملك صلاحية المدير");
      setAdminUser(me); setOverview(stats); setAdminServices(svc); setUsers(usr); setOrders(ord); setLedger(statsLedger); setLedgerSummary(financeSummary); setSystemReadiness(readiness); setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تحميل بيانات الإدارة");
      if (String(e).includes("تسجيل الدخول") || String(e).includes("مصرح")) { sessionStorage.removeItem("kazia_admin_token"); setToken(""); setAdminUser(null); }
    }
  }

  React.useEffect(() => { if (tab === "customer" && customerToken) void loadCustomer(); }, [tab, customerToken]);
  React.useEffect(() => { if (tab === "admin" && token) void loadAdmin(); }, [tab, token]);
  React.useEffect(() => { if (tab === "agent" && agentToken) void loadAgentPortal(); }, [tab, agentToken]);
  React.useEffect(() => { if (tab === "admin" && token && adminSection === "reports") void loadFinancialReport(); }, [tab, token, adminSection]);

  function openNewService() {
    setEditingService(null); setServiceEditorOpen(true);
    setServiceForm({ code: "", name: "", category: "اتصالات", provider: "MTN", description: "", price: "0", costPrice: "0", isActive: false, requiresPhone: true, denominations: "" });
  }
  function openEditService(s: Service) {
    setEditingService(s); setServiceEditorOpen(true);
    setServiceForm({ code: s.code, name: s.name, category: s.category, provider: s.provider, description: s.description || "", price: String(s.price), costPrice: String(s.costPrice ?? 0), isActive: s.isActive, requiresPhone: s.requiresPhone, denominations: Array.isArray(s.denominations) ? s.denominations.join(",") : "" });
  }
  async function saveService(e: React.FormEvent) {
    e.preventDefault(); setError(""); setNotice("");
    const payload = { ...(editingService ? {} : { code: serviceForm.code.trim() }), name: serviceForm.name.trim(), category: serviceForm.category.trim(), provider: serviceForm.provider, description: serviceForm.description, price: Number(serviceForm.price), costPrice: Number(serviceForm.costPrice), isActive: serviceForm.isActive, requiresPhone: serviceForm.requiresPhone, denominations: serviceForm.denominations.trim() ? serviceForm.denominations.split(",").map(x => Number(x.trim())).filter(Number.isFinite) : null };
    try {
      await api(editingService ? "/api/v1/admin/services/" + editingService.id : "/api/v1/admin/services", { method: editingService ? "PATCH" : "POST", body: JSON.stringify(payload) });
      setNotice(editingService ? "تم تحديث الخدمة" : "تمت إضافة الخدمة"); setEditingService(null); setServiceEditorOpen(false); await loadAdmin();
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ الخدمة"); }
  }
  async function disableService(s: Service) {
    if (!confirm("إيقاف الخدمة " + s.name + "؟")) return;
    try { await api("/api/v1/admin/services/" + s.id, { method: "DELETE" }); setNotice("تم إيقاف الخدمة"); await loadAdmin(); }
    catch (e) { setError(e instanceof Error ? e.message : "تعذر إيقاف الخدمة"); }
  }
  async function updateUser(u: User, changes: { role?: string; isActive?: boolean; commissionRate?: number }) {
    try { await api("/api/v1/admin/users/" + u.id, { method: "PATCH", body: JSON.stringify(changes) }); setNotice("تم تحديث حساب المستخدم"); await loadAdmin(); }
    catch (e) { setError(e instanceof Error ? e.message : "تعذر تحديث المستخدم"); }
  }
  async function loadAgentStatement(agentId: string) {
    setAgentStatementLoading(true); setAgentStatement(null); setError("");
    try {
      const result = await api("/api/v1/admin/agents/" + encodeURIComponent(agentId) + "/statement?limit=100");
      setAgentStatement(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تحميل كشف حساب الوكيل");
    } finally { setAgentStatementLoading(false); }
  }
  async function loadFinancialReport(period = reportPeriod) {
    try {
      const result = await api("/api/v1/admin/reports/financial?period=" + period);
      setFinancialReport(result);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل التقرير المالي"); }
  }
  async function adjustWallet(e: React.FormEvent) {
    e.preventDefault();
    if (!walletTarget) return;
    setError(""); setNotice("");
    try {
      await api("/api/v1/admin/wallets/" + walletTarget.id + "/adjust", {
        method: "POST",
        body: JSON.stringify({
          direction: walletDirection,
          amount: Number(walletAmount),
          idempotencyKey: "admin-adjust-" + crypto.randomUUID(),
          description: walletDescription.trim(),
        }),
      });
      setNotice(walletDirection === "CREDIT" ? "تمت إضافة الرصيد وتسجيل القيد المالي" : "تم سحب الرصيد وتسجيل القيد المالي");
      setWalletTarget(null); setWalletAmount(""); setWalletDescription("");
      await loadAdmin();
    } catch (e) { setError(e instanceof Error ? e.message : "تعذرت حركة المحفظة"); }
  }
  async function updateOrder(o: Order, status: string) {
    try { await api("/api/v1/admin/orders/" + o.id, { method: "PATCH", body: JSON.stringify({ status, failureReason: status === "FAILED" ? "تم الرفض من لوحة الإدارة" : null }) }); setNotice("تم تحديث حالة الطلب"); await loadAdmin(); }
    catch (e) { setError(e instanceof Error ? e.message : "تعذر تحديث الطلب"); }
  }
  function logout() { sessionStorage.removeItem("kazia_admin_token"); setToken(""); setAdminUser(null); setOverview(null); setNotice("تم تسجيل الخروج"); }
  function detect(value: string) {
    setPhone(value);
    const prefix = value.slice(0, 3);
    setNetwork(["093", "098", "099", "090"].includes(prefix) ? "سيرياتيل" : ["094", "095", "096"].includes(prefix) ? "MTN" : "");
  }

  return <div className="app-shell" dir="rtl">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark">ك</span><span>كازية<small>منصتك للخدمات الرقمية</small></span></a><nav><button className={tab==="store"?"active":""} onClick={()=>setTab("store")}>المتجر</button><button className={tab==="customer"?"active":""} onClick={()=>{setError("");setNotice("");setTab("customer");}}>دخول / حسابي</button>{token && <button className={tab==="admin"?"active":""} onClick={()=>setTab("admin")}>الإدارة</button>}{agentToken && <button className={tab==="agent"?"active":""} onClick={()=>{setError("");setNotice("");setTab("agent");}}>الموزّع</button>}</nav><span className="online"><i/> {apiStatus}</span></header>
    {tab === "store" ? <main>
      <section className="hero"><div><span className="eyebrow">منصة الشحن والخدمات الرقمية</span><h1>كل خدماتك الرقمية<br/><em>بمكان واحد.</em></h1><p>اشحن رصيدك، تابع طلباتك، وأدر محفظتك من تجربة واحدة سهلة وآمنة.</p><a className="primary" href="#services">استكشف الخدمات <b>←</b></a></div><div className="hero-art"><div className="orb orb-one"/><div className="orb orb-two"/><div className="phone-card"><div className="phone-head"><span>محفظة كازية</span><b>•••</b></div><small>الرصيد المتاح</small><strong>— — —</strong><div className="fake-bars"><i/><i/><i/><i/></div><div className="phone-foot"><span>خدماتك</span><span>الطلبات</span><span>المحفظة</span></div></div></div></section>
      <section className="status-banner"><span className="status-icon">i</span><div><b>المنصة قيد التجهيز</b><p>كتالوج الخدمات يعرض الخدمات المفعّلة إدارياً. تنفيذ الشحن الحقيقي متوقف إلى حين تأمين قناة تنفيذ رسمية ومصرّح بها.</p></div></section>
      <section id="services" className="section"><div className="section-heading"><div><span className="eyebrow">ابدأ من هنا</span><h2>خدمات الاتصالات</h2></div><span className="muted">{services.length} خدمة متاحة في الكتالوج</span></div>
        <div className="service-grid">{services.length ? services.map(s=><article className="service-card" key={s.id}><div className={"service-logo " + (s.provider==="MTN"?"mtn":"sy")}>{s.provider==="MTN"?"M":"S"}</div><h3>{s.name}</h3><p>{s.description || s.category}</p><span className="pill">{s.provider==="MTN"?"MTN":"سيرياتيل"} · {Number(s.price).toLocaleString("ar-SY")} ل.س</span></article>) : <div className="empty">لا توجد خدمات مفعّلة حالياً. ستظهر الخدمات هنا بعد إضافتها من لوحة الإدارة.</div>}</div>
      </section>
      <section className="section order-panel"><div><span className="eyebrow">شحن سريع</span><h2>ابدأ بطلب شحن</h2><p className="muted">تحديد الشبكة يتم تلقائياً من رقم المستلم عند إدخاله.</p></div><div className="form"><label>رقم المستلم</label><input value={phone} onChange={e=>detect(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="09xxxxxxxx" dir="ltr"/><div className="network-line">الشبكة المكتشفة: <b>{network || "بانتظار رقم صحيح"}</b></div><button disabled className="primary disabled">إنشاء الطلب غير متاح حتى تفعيل الشحن المباشر</button></div></section>
    </main> : tab === "customer" ? <main className="admin-main">
      {!customerToken ? <section className="login-card"><span className="eyebrow">حساب الزبون</span><h1>{customerRegister ? "إنشاء حساب زبون جديد" : "تسجيل الدخول إلى كازية"}</h1><p className="muted">استخدم نفس رقم الهاتف وكلمة المرور لحسابك في التطبيق أو الموقع. سيتم فتح الواجهة المناسبة تلقائياً حسب صلاحية حسابك.</p>{error && <div className="notice error">{error}</div>}{notice && <div className="notice">{notice}</div>}<form className="form" onSubmit={loginCustomer}>{customerRegister && <><label>الاسم</label><input value={customerName} onChange={e=>setCustomerName(e.target.value)} required minLength={2}/></>}<label>رقم الهاتف</label><input value={customerPhone} onChange={e=>setCustomerPhone(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="09xxxxxxxx" dir="ltr" required/><label>كلمة المرور</label><input type="password" value={customerPassword} onChange={e=>setCustomerPassword(e.target.value)} minLength={8} required/>{customerRegister && <><label>طريقة إرسال رمز التحقق</label><select value={otpChannel} onChange={e=>setOtpChannel(e.target.value as "auto" | "whatsapp" | "sms")}><option value="auto">واتساب أولاً، ثم SMS تلقائياً</option><option value="whatsapp">واتساب فقط</option><option value="sms">SMS فقط</option></select><button className="outline" type="button" onClick={()=>void requestCustomerOtp()} disabled={!/^09\d{8}$/.test(customerPhone)}>إرسال رمز التحقق</button>{otpSent && <><label>رمز التحقق</label><input value={otpCode} onChange={e=>setOtpCode(e.target.value.replace(/\D/g,"").slice(0,10))} inputMode="numeric" dir="ltr" placeholder="أدخل الرمز الذي وصلك"/><button className="outline" type="button" onClick={()=>void verifyCustomerOtp()} disabled={otpCode.length<4}>تأكيد رقم الهاتف</button></>}{phoneVerificationToken && <div className="notice">تم التحقق من رقم الهاتف</div>}</>}<button className="primary" type="submit">{customerRegister ? "إنشاء الحساب" : "تسجيل الدخول"}</button></form><button className="outline" onClick={()=>{setCustomerRegister(!customerRegister);setOtpCode("");setOtpSent(false);setPhoneVerificationToken("");setError("");setNotice("");}}>{customerRegister ? "لدي حساب بالفعل" : "إنشاء حساب زبون جديد"}</button></section> : <section className="admin-area"><div className="admin-title"><div><span className="eyebrow">حسابي</span><h1>أهلاً {customerUser?.name || "بك"}</h1><p className="muted">{customerUser?.phone}</p></div><div className="actions"><button className="outline" onClick={()=>void loadCustomer()}>تحديث</button><button className="outline" onClick={logoutCustomer}>تسجيل الخروج</button></div></div>{error && <div className="notice error">{error}</div>}{notice && <div className="notice">{notice}</div>}<div className="admin-grid"><div className="metric"><small>رصيد المحفظة</small><strong>{Number(customerUser?.wallet?.balance ?? 0).toLocaleString("ar-SY")} {customerUser?.wallet?.currency || "SYP"}</strong></div><div className="metric"><small>عدد الطلبات</small><strong>{customerOrders.length}</strong></div></div><section className="editor customer-profile-editor"><div className="table-head"><h2>البيانات الشخصية</h2></div><form className="editor-grid" onSubmit={saveCustomerProfile}><label>الاسم الكامل<input value={customerProfileName} onChange={e=>setCustomerProfileName(e.target.value)} minLength={2} maxLength={80} required/></label><label>رقم الهاتف<input value={customerUser?.phone || ""} readOnly dir="ltr"/><small className={customerUser?.phoneVerified ? "verified-phone" : "unverified-phone"}>{customerUser?.phoneVerified ? "✓ رقم الهاتف موثّق" : "رقم الهاتف غير موثّق في هذا الحساب"}</small></label><div className="actions wide"><button className="primary compact" type="submit">حفظ البيانات</button></div></form><div className="divider-line"/><form className="editor-grid" onSubmit={changeCustomerPassword}><label>كلمة المرور الحالية<input type="password" value={customerCurrentPassword} onChange={e=>setCustomerCurrentPassword(e.target.value)} required autoComplete="current-password"/></label><label>كلمة المرور الجديدة<input type="password" value={customerNewPassword} onChange={e=>setCustomerNewPassword(e.target.value)} minLength={8} maxLength={100} required autoComplete="new-password"/></label><div className="actions wide"><button className="outline" type="submit">تغيير كلمة المرور</button></div></form></section><div className="status-banner"><span className="status-icon">i</span><div><b>الشحن المباشر غير مفعّل حالياً</b><p>يمكنك متابعة رصيدك وطلباتك. لن يتم خصم أي مبلغ أو تسجيل عملية شحن قبل ربط مزوّد رسمي.</p></div></div><section className="agent-portal-section"><div className="table-head"><h2>طلباتي</h2></div><div className="data-list">{customerOrders.length ? customerOrders.map(order=><div className="data-row" key={order.id}><div><b>{order.service?.name || "خدمة"}</b><small>المستلم: {order.recipient} · {new Date(order.createdAt).toLocaleString("ar-SY")}</small></div><span className={"state " + (order.status==="SUCCESS"?"active-state":"")}>{order.status==="SUCCESS"?"ناجح":order.status==="FAILED"?"فاشل":order.status==="PROCESSING"?"قيد المعالجة":order.status==="REFUNDED"?"مسترد":"قيد الانتظار"}</span><strong>{Number(order.sellPrice).toLocaleString("ar-SY")} {order.currency || "SYP"}</strong><button className="outline small" onClick={()=>void loadCustomerOrderDetail(order.id)}>التفاصيل</button>{order.failureReason && <small className="order-failure">{order.failureReason}</small>}</div>) : <div className="empty">لا توجد طلبات مسجلة حتى الآن.</div>}</div>{customerOrderDetailLoading && <div className="empty">جارٍ تحميل تفاصيل الطلب...</div>}{selectedCustomerOrder && <div className="editor"><div className="table-head"><div><h3>تفاصيل الطلب</h3><small>رقم الطلب: {selectedCustomerOrder.id}</small></div><button className="outline small" onClick={()=>setSelectedCustomerOrder(null)}>إغلاق</button></div><div className="data-list"><div className="data-row"><b>الخدمة</b><span>{selectedCustomerOrder.service?.name || "—"}</span></div><div className="data-row"><b>الشبكة</b><span>{selectedCustomerOrder.service?.provider || "—"}</span></div><div className="data-row"><b>رقم المستلم</b><span>{selectedCustomerOrder.recipient}</span></div><div className="data-row"><b>الكمية</b><span>{String(selectedCustomerOrder.amount)}</span></div><div className="data-row"><b>المبلغ</b><span>{Number(selectedCustomerOrder.sellPrice).toLocaleString("ar-SY")} {selectedCustomerOrder.currency || "SYP"}</span></div><div className="data-row"><b>الحالة</b><span>{selectedCustomerOrder.status==="SUCCESS"?"ناجح":selectedCustomerOrder.status==="FAILED"?"فاشل":selectedCustomerOrder.status==="PROCESSING"?"قيد المعالجة":"قيد الانتظار"}</span></div><div className="data-row"><b>تاريخ الإنشاء</b><span>{new Date(selectedCustomerOrder.createdAt).toLocaleString("ar-SY")}</span></div>{selectedCustomerOrder.failureReason && <div className="data-row"><b>سبب الفشل</b><span className="order-failure">{selectedCustomerOrder.failureReason}</span></div>}</div></div>}</section><section className="agent-portal-section"><div className="table-head"><h2>حركات المحفظة</h2><span className="muted">آخر {customerTransactions.length} حركة</span></div><div className="data-list">{customerTransactions.length ? customerTransactions.map(tx=><div className="data-row" key={tx.id}><div><b>{tx.description || (tx.type==="COMMISSION"?"عمولة":tx.type==="TRANSFER"?"تحويل":"حركة رصيد")}</b><small>{new Date(tx.createdAt).toLocaleString("ar-SY")} · {tx.type==="COMMISSION"?"عمولة":tx.type==="TRANSFER"?"تحويل":"تسوية إدارية"}</small></div><strong className={tx.direction==="CREDIT"?"credit-value":"debit-value"}>{tx.direction==="CREDIT"?"+":"−"}{Number(tx.amount).toLocaleString("ar-SY")} {customerUser?.wallet?.currency || "SYP"}</strong><span>الرصيد بعد الحركة: {Number(tx.balanceAfter).toLocaleString("ar-SY")} {customerUser?.wallet?.currency || "SYP"}</span></div>) : <div className="empty">لا توجد حركات مالية مسجلة في محفظتك حتى الآن.</div>}</div><p className="muted">هذا السجل للعرض فقط، ويعرض الحركات المسجلة على محفظتك دون إمكانية تعديلها من حساب الزبون.</p></section></section>}
    </main> : tab === "agent" ? <main className="admin-main agent-main">
      {!agentToken ? <section className="login-card"><span className="eyebrow">بوابة مستقلة</span><h1>دخول الوكلاء</h1><p className="muted">سجّل الدخول بحساب الوكيل لعرض محفظتك وعمولاتك وزبائنك فقط.</p>{error && <div className="notice error">{error}</div>}{notice && <div className="notice">{notice}</div>}<form className="form" onSubmit={loginAgent}><label>رقم الهاتف</label><input value={agentLoginPhone} onChange={e=>setAgentLoginPhone(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="09xxxxxxxx" dir="ltr" required/><label>كلمة المرور</label><input type="password" value={agentPassword} onChange={e=>setAgentPassword(e.target.value)} required/><button className="primary" type="submit">دخول بوابة الوكيل</button></form></section> : <section className="admin-area">
        <div className="admin-title"><div><span className="eyebrow">الحساب الشخصي</span><h1>أهلاً {agentUser?.name || "بك"}</h1><p className="muted">بوابة الوكيل · {agentUser?.phone || ""}</p></div><div className="actions"><button className="outline" onClick={()=>void loadAgentPortal()}>تحديث البيانات</button><button className="outline" onClick={logoutAgent}>تسجيل الخروج</button></div></div>
        {error && <div className="notice error">{error}</div>}{notice && <div className="notice">{notice}</div>}
        {agentLoading ? <div className="empty">جارٍ تحميل كشف حسابك...</div> : agentStatementSelf ? <>
          <div className="status-banner"><span className="status-icon">✓</span><div><b>حساب الوكيل {agentStatementSelf.agent.isActive ? "فعّال" : "غير فعّال"}</b><p>نسبة عمولتك الحالية {Number(agentStatementSelf.agent.commissionRate).toLocaleString("ar-SY")}% · بياناتك خاصة بحسابك فقط.</p></div></div>
          <div className="admin-grid"><div className="metric"><small>رصيد محفظتك</small><strong>{Number(agentStatementSelf.wallet?.balance ?? 0).toLocaleString("ar-SY")} {agentStatementSelf.currency}</strong></div><div className="metric"><small>إجمالي العمولات</small><strong>{Number(agentStatementSelf.totals.commissionAmount).toLocaleString("ar-SY")} {agentStatementSelf.currency}</strong></div><div className="metric"><small>عدد العمولات</small><strong>{agentStatementSelf.totals.commissionCount}</strong></div><div className="metric"><small>الزبائن المرتبطون</small><strong>{agentStatementSelf.agent.customersCount}</strong></div></div>
          <section className="agent-portal-section"><div className="table-head"><h2>زبائني</h2><span className="muted">الزبائن المسجلون على حساب وكالتك</span></div><div className="data-list">{agentStatementSelf.customers?.length ? agentStatementSelf.customers.map(customer=><div className="data-row agent-customer-row" key={customer.id}><div><b>{customer.name}</b><small>{customer.phone}</small></div><span className={customer.isActive ? "state active-state" : "state"}>{customer.isActive ? "فعّال" : "متوقف"}</span><button className="outline small" onClick={()=>void loadAgentCustomerOrders(customer.id)}>طلبات الزبون</button></div>) : <div className="empty">لا يوجد زبائن مرتبطون بحسابك حالياً.</div>}</div>{agentCustomerOrdersLoading && <div className="editor"><b>جارٍ تحميل طلبات الزبون...</b></div>}{agentCustomerOrders && <section className="editor agent-customer-orders"><div className="table-head"><div><h3>طلبات {agentCustomerOrders.customer.name}</h3><small>{agentCustomerOrders.customer.phone} · آخر {agentCustomerOrders.orders.length} طلب</small></div><button className="outline small" onClick={()=>setAgentCustomerOrders(null)}>إغلاق</button></div><div className="data-list">{agentCustomerOrders.orders.length ? agentCustomerOrders.orders.map(order=><div className="data-row agent-order-row" key={order.id}><div><b>{order.service.name} · {order.service.provider}</b><small>المستلم: {order.recipient} · {new Date(order.createdAt).toLocaleString("ar-SY")}</small></div><span className={"state " + (order.status==="SUCCESS"?"active-state":"")}>{order.status==="SUCCESS"?"ناجح":order.status==="FAILED"?"فاشل":order.status==="PROCESSING"?"قيد المعالجة":order.status==="REFUNDED"?"مسترد":"قيد الانتظار"}</span><strong>{Number(order.sellPrice).toLocaleString("ar-SY")} {order.currency}</strong>{order.failureReason && <small className="order-failure">{order.failureReason}</small>}</div>) : <div className="empty">لا توجد طلبات مسجلة لهذا الزبون.</div>}</div><p className="muted">هذه البيانات للمتابعة فقط. الوكيل لا يستطيع تعديل الطلب أو تغيير حالته.</p></section>}</section>
          <section className="agent-portal-section"><div className="table-head"><h2>سجل العمولات</h2><span className="muted">آخر {agentStatementSelf.commissions.length} عمولة</span></div><div className="data-list">{agentStatementSelf.commissions.length ? agentStatementSelf.commissions.map(c=><div className="data-row agent-commission-row" key={c.id}><div><b>{c.order.service.name} · {c.order.service.provider}</b><small>المستلم: {c.order.recipient} · {new Date(c.createdAt).toLocaleString("ar-SY")}</small></div><span>الطلب: {c.order.status}</span><span>هامش الربح: {Number(c.baseProfit).toLocaleString("ar-SY")} {agentStatementSelf.currency}</span><strong className="credit-value">+{Number(c.amount).toLocaleString("ar-SY")} {agentStatementSelf.currency}</strong></div>) : <div className="empty">لم تُسجّل عمولات لحسابك بعد.</div>}</div></section>
          <p className="muted">العمولات تُضاف إلى المحفظة بعد تأكيد نجاح الطلب من قناة المزود الرسمية. الرصيد الحالي قد يتضمن حركات أخرى، وهذه البوابة للعرض فقط ولا تسمح بتعديل الرصيد أو العمولة.</p>
        </> : <div className="empty">لا توجد بيانات لعرضها.</div>}
      </section>}
    </main> : <main className="admin-main">
      {!token ? <section className="login-card"><span className="eyebrow">دخول آمن</span><h1>تسجيل دخول الإدارة</h1><p className="muted">استخدم حساباً يحمل صلاحية ADMIN للوصول إلى مركز التحكم.</p>{error && <div className="notice error">{error}</div>}{notice && <div className="notice">{notice}</div>}<form className="form" onSubmit={login}><label>رقم الهاتف</label><input value={loginPhone} onChange={e=>setLoginPhone(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="09xxxxxxxx" dir="ltr" required/><label>كلمة المرور</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/><button className="primary" type="submit">تسجيل الدخول</button></form></section> : <section className="admin-area">
        <div className="admin-title"><div><span className="eyebrow">مركز التحكم</span><h1>مرحباً {adminUser?.name || "بك"}</h1><p className="muted">إدارة منصة كازية المستقلة</p></div><button className="outline" onClick={logout}>تسجيل الخروج</button></div>
        <div className="admin-tabs">{[["overview","نظرة عامة"],["services","الخدمات والأسعار"],["users","المستخدمون والوكلاء"],["orders","الطلبات"],["ledger","الدفتر المالي"],["reports","التقارير المالية"]].map(([key,label])=><button key={key} className={adminSection===key?"selected":""} onClick={()=>setAdminSection(key as any)}>{label}</button>)}</div>
        {error && <div className="notice error">{error}</div>}{notice && <div className="notice">{notice}</div>}
        {adminSection==="overview" && <><div className="admin-grid">{[["المستخدمون",overview?.users],["الخدمات",overview?.services],["كل الطلبات",overview?.orders],["طلبات ناجحة",overview?.successfulOrders]].map(([label,value])=><div className="metric" key={String(label)}><small>{label}</small><strong>{value ?? "—"}</strong></div>)}</div><div className="status-banner"><span className="status-icon">!</span><div><b>تنفيذ الشحن متوقف بأمان</b><p>يمكن إدارة الكتالوج والحسابات ومراجعة الطلبات. لا يتم خصم أرصدة أو ادعاء نجاح شحن غير منفذ.</p></div></div><section className="editor"><div className="table-head"><div><h3>جاهزية النظام للإنتاج</h3><small className="muted">فحص مباشر لمتطلبات تشغيل كازية</small></div><button className="outline small" onClick={()=>void loadAdmin()}>تحديث الفحص</button></div><div className="admin-grid"><div className="metric"><small>بيئة التشغيل</small><strong>{systemReadiness?.environment || "—"}</strong></div><div className="metric"><small>قاعدة البيانات</small><strong>{systemReadiness?.database || "—"}</strong></div><div className="metric"><small>التحقق من الهاتف</small><strong>{systemReadiness?.customerPhoneVerification === "not_implemented" ? "غير مفعّل" : systemReadiness?.customerPhoneVerification || "—"}</strong></div><div className="metric"><small>الشحن المباشر</small><strong>{systemReadiness?.liveTopupsEnabled ? "مفعّل" : "متوقف بأمان"}</strong></div></div><h3>حالة شركات الاتصالات</h3><div className="data-list">{(["MTN","SYRIATEL"] as const).map(provider=><div className="data-row" key={provider}><b>{provider}</b><span>الموصل: {systemReadiness?.carriers[provider].adapter || "—"}</span><span>بيانات الاعتماد: {systemReadiness?.carriers[provider].authorizedCredentials || "—"}</span><span className="state">{systemReadiness?.carriers[provider].liveTopups ? "جاهز" : "غير جاهز"}</span></div>)}</div><h3>المتطلبات المتبقية</h3><div className="data-list">{systemReadiness?.blockers?.length ? systemReadiness.blockers.map((item,index)=><div className="data-row" key={index}><span>{index+1}.</span><span>{item}</span></div>) : <div className="empty">لم تصل بيانات فحص الجاهزية.</div>}</div></section></>}
        {adminSection==="services" && <><div className="table-head"><h2>الخدمات والأسعار</h2><button className="primary compact" onClick={openNewService}>إضافة خدمة +</button></div>{serviceEditorOpen ? <form className="editor" onSubmit={saveService}><h3>{editingService?"تعديل الخدمة":"خدمة جديدة"}</h3><div className="editor-grid">{!editingService && <label>رمز الخدمة<input value={serviceForm.code} onChange={e=>setServiceForm({...serviceForm,code:e.target.value.toUpperCase()})} required placeholder="MTN_UNITS"/></label>}<label>اسم الخدمة<input value={serviceForm.name} onChange={e=>setServiceForm({...serviceForm,name:e.target.value})} required/></label><label>الفئة<input value={serviceForm.category} onChange={e=>setServiceForm({...serviceForm,category:e.target.value})} required/></label><label>الشبكة<select value={serviceForm.provider} onChange={e=>setServiceForm({...serviceForm,provider:e.target.value})}><option value="MTN">MTN</option><option value="SYRIATEL">سيرياتيل</option></select></label><label>سعر البيع (ل.س)<input type="number" min="0" step="1" value={serviceForm.price} onChange={e=>setServiceForm({...serviceForm,price:e.target.value})} required/></label><label>تكلفة الخدمة (ل.س)<input type="number" min="0" step="1" value={serviceForm.costPrice} onChange={e=>setServiceForm({...serviceForm,costPrice:e.target.value})} required/></label><label className="wide">الوصف<input value={serviceForm.description} onChange={e=>setServiceForm({...serviceForm,description:e.target.value})}/></label><label className="wide">الفئات/القيم (افصل بينها بفاصلة)<input value={serviceForm.denominations} onChange={e=>setServiceForm({...serviceForm,denominations:e.target.value})} placeholder="1000, 2000, 5000"/></label></div><div className="checks"><label><input type="checkbox" checked={serviceForm.isActive} onChange={e=>setServiceForm({...serviceForm,isActive:e.target.checked})}/> إظهار الخدمة في المتجر</label><label><input type="checkbox" checked={serviceForm.requiresPhone} onChange={e=>setServiceForm({...serviceForm,requiresPhone:e.target.checked})}/> تتطلب رقم مستلم</label></div><div className="actions"><button className="primary compact" type="submit">حفظ</button><button className="outline" type="button" onClick={()=>{setEditingService(null);setServiceEditorOpen(false);}}>إلغاء</button></div></form> : null}<div className="data-list">{adminServices.map(s=><div className="data-row" key={s.id}><div><b>{s.name}</b><small>{s.code} · {s.provider==="MTN"?"MTN":"سيرياتيل"} · {s.category}</small></div><strong>{Number(s.price).toLocaleString("ar-SY")} ل.س</strong><span className={s.isActive?"state active-state":"state"}>{s.isActive?"مفعّلة":"متوقفة"}</span><div className="actions"><button className="outline small" onClick={()=>openEditService(s)}>تعديل</button><button className="outline small danger" onClick={()=>disableService(s)}>إيقاف</button></div></div>)}</div></>}
        {adminSection==="users" && <><div className="table-head"><h2>المستخدمون والوكلاء</h2><button className="outline" onClick={()=>void loadAdmin()}>تحديث</button></div><div className="data-list">{users.map(u=><div className="data-row" key={u.id}><div><b>{u.name}</b><small>{u.phone}</small></div><span className="state">{u.role==="ADMIN"?"مدير":u.role==="AGENT"?"وكيل":"زبون"}</span><span>{u.wallet?Number(u.wallet.balance).toLocaleString("ar-SY")+" "+u.wallet.currency:"—"}</span><select value={u.role} onChange={e=>updateUser(u,{role:e.target.value})}><option value="CUSTOMER">زبون</option><option value="AGENT">وكيل</option><option value="ADMIN">مدير</option></select>{u.role==="CUSTOMER" && <label className="commission-field">وكيل <select value={u.agentId ?? ""} onChange={e=>updateUser(u,{agentId:e.target.value || null} as any)}><option value="">بدون وكيل</option>{users.filter(agent=>agent.role==="AGENT"&&agent.isActive).map(agent=><option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label>}{u.role==="AGENT" && <label className="commission-field">العمولة % <input type="number" min="0" max="100" step="0.01" defaultValue={Number(u.commissionRate ?? 0)} onBlur={e=>{const value=Number(e.currentTarget.value);if(Number.isFinite(value)&&value>=0&&value<=100&&value!==Number(u.commissionRate??0))void updateUser(u,{commissionRate:value});}}/></label>}<button className="outline small" onClick={()=>{setWalletTarget(u);setWalletDirection("CREDIT");setWalletAmount("");setWalletDescription("");}}>حركة رصيد</button>{u.role==="AGENT" && <button className="outline small" onClick={()=>void loadAgentStatement(u.id)}>كشف الحساب</button>}<button className="outline small" onClick={()=>updateUser(u,{isActive:!u.isActive})}>{u.isActive?"تعطيل":"تفعيل"}</button></div>)}</div>{agentStatementLoading && <div className="editor"><b>جارٍ تحميل كشف حساب الوكيل...</b></div>}{agentStatement && <section className="editor agent-statement"><div className="table-head"><div><h3>كشف حساب: {agentStatement.agent.name}</h3><small>{agentStatement.agent.phone} · عمولة {Number(agentStatement.agent.commissionRate).toLocaleString("ar-SY")}% · {agentStatement.agent.customersCount} زبون مرتبط</small></div><button className="outline small" onClick={()=>setAgentStatement(null)}>إغلاق الكشف</button></div><div className="admin-grid"><div className="metric"><small>رصيد المحفظة الحالي</small><strong>{Number(agentStatement.wallet?.balance ?? 0).toLocaleString("ar-SY")} {agentStatement.currency}</strong></div><div className="metric"><small>إجمالي العمولات المسجلة</small><strong>{Number(agentStatement.totals.commissionAmount).toLocaleString("ar-SY")} {agentStatement.currency}</strong></div><div className="metric"><small>عدد العمولات</small><strong>{agentStatement.totals.commissionCount}</strong></div><div className="metric"><small>الربح الإجمالي الذي احتُسبت عليه</small><strong>{Number(agentStatement.totals.grossProfitBase).toLocaleString("ar-SY")} {agentStatement.currency}</strong></div></div><h3>تفاصيل العمولات والطلبات</h3><div className="data-list">{agentStatement.commissions.length ? agentStatement.commissions.map(c=><div className="data-row" key={c.id}><div><b>{c.order.service.name} · {c.order.service.provider}</b><small>المستلم: {c.order.recipient} · {new Date(c.createdAt).toLocaleString("ar-SY")}</small></div><span>الطلب: {c.order.status}</span><span>هامش الربح: {Number(c.baseProfit).toLocaleString("ar-SY")} ل.س</span><strong className="credit-value">+{Number(c.amount).toLocaleString("ar-SY")} ل.س</strong></div>) : <div className="empty">لا توجد عمولات مسجلة لهذا الوكيل بعد.</div>}</div><p className="muted">الرصيد الحالي قد يتضمن حركات أخرى غير العمولات. هذا الكشف يعرض العمولات المثبتة فقط ولا ينفّذ تسوية نقدية.</p></section>}{walletTarget && <form className="editor" onSubmit={adjustWallet}><h3>حركة محفظة: {walletTarget.name}</h3><div className="editor-grid"><label>نوع الحركة<select value={walletDirection} onChange={e=>setWalletDirection(e.target.value as "CREDIT" | "DEBIT")}><option value="CREDIT">إضافة رصيد</option><option value="DEBIT">سحب رصيد</option></select></label><label>المبلغ (ل.س)<input type="number" min="0.01" step="0.01" value={walletAmount} onChange={e=>setWalletAmount(e.target.value)} required/></label><label className="wide">السبب / الوصف<input value={walletDescription} onChange={e=>setWalletDescription(e.target.value)} minLength={3} maxLength={250} required placeholder="مثلاً: إيداع نقدي مستلم"/></label></div><div className="actions"><button className="primary compact" type="submit">تأكيد الحركة</button><button className="outline" type="button" onClick={()=>setWalletTarget(null)}>إلغاء</button></div><p className="muted">سيتم تسجيل الحركة في الدفتر المالي. السحب لا يتم إذا كان الرصيد غير كافٍ.</p></form>}</> }
        {adminSection==="orders" && <><div className="table-head"><h2>مراجعة الطلبات</h2><button className="outline" onClick={()=>void loadAdmin()}>تحديث</button></div><div className="data-list">{orders.length ? orders.map(o=><div className="data-row order-row" key={o.id}><div><b>{o.service.name}</b><small>{o.user.name} · {o.user.phone} · المستلم {o.recipient}</small></div><span>{Number(o.sellPrice).toLocaleString("ar-SY")} ل.س</span><span className="state">{o.status}</span><div className="actions">{o.status==="PENDING" && <><button className="outline small" onClick={()=>updateOrder(o,"PROCESSING")}>قيد المعالجة</button><button className="outline small danger" onClick={()=>updateOrder(o,"FAILED")}>رفض</button></>}</div></div>) : <div className="empty">لا توجد طلبات حالياً.</div>}</div><p className="muted">المراجعة اليدوية لا تنفذ شحناً ولا يجوز تحويل الطلب إلى ناجح من هذه الشاشة.</p></>}
        {adminSection==="ledger" && <><div className="table-head"><h2>الدفتر المالي</h2><button className="outline" onClick={()=>void loadAdmin()}>تحديث</button></div>{ledgerSummary && <div className="admin-grid"><div className="metric"><small>إجمالي الإضافات</small><strong>{Number(ledgerSummary.credits.amount).toLocaleString("ar-SY")} ل.س</strong><small>{ledgerSummary.credits.count} حركة</small></div><div className="metric"><small>إجمالي السحوبات</small><strong>{Number(ledgerSummary.debits.amount).toLocaleString("ar-SY")} ل.س</strong><small>{ledgerSummary.debits.count} حركة</small></div><div className="metric"><small>أرصدة المحافظ الحالية</small><strong>{Number(ledgerSummary.wallets.balance).toLocaleString("ar-SY")} ل.س</strong><small>{ledgerSummary.wallets.count} محفظة</small></div></div>}<div className="data-list">{ledger.length ? ledger.map(entry=><div className="data-row" key={entry.id}><div><b>{entry.wallet.user.name} · {entry.wallet.user.phone}</b><small>{entry.description || entry.type} · {new Date(entry.createdAt).toLocaleString("ar-SY")}</small></div><strong className={entry.direction==="CREDIT"?"credit-value":"debit-value"}>{entry.direction==="CREDIT"?"+":"−"}{Number(entry.amount).toLocaleString("ar-SY")} {entry.wallet.currency}</strong><span>الرصيد بعد الحركة: {Number(entry.balanceAfter).toLocaleString("ar-SY")}</span><span className="state">{entry.type==="TRANSFER"?"تحويل داخلي":entry.direction==="CREDIT"?"إضافة":"سحب"}</span></div>) : <div className="empty">لا توجد حركات مالية مسجلة بعد.</div>}</div><p className="muted">كل سطر قيد محفوظ بشكل مستقل. تصحيح أي حركة يكون بقيد عكسي جديد، وليس بتعديل السجل القديم.</p></>}
        {adminSection==="reports" && <><div className="table-head"><h2>التقارير المالية</h2><div className="actions"><select value={reportPeriod} onChange={e=>{const p=e.target.value as "day"|"month";setReportPeriod(p);void loadFinancialReport(p);}}><option value="day">يومي</option><option value="month">شهري</option></select><button className="outline" onClick={()=>void loadFinancialReport()}>تحديث</button></div></div>{financialReport && <><div className="admin-grid"><div className="metric"><small>المبيعات</small><strong>{financialReport.totals.sales.toLocaleString("ar-SY")} ل.س</strong></div><div className="metric"><small>التكلفة</small><strong>{financialReport.totals.costs.toLocaleString("ar-SY")} ل.س</strong></div><div className="metric"><small>الربح الإجمالي</small><strong>{financialReport.totals.grossProfit.toLocaleString("ar-SY")} ل.س</strong></div><div className="metric"><small>عمولات الوكلاء</small><strong>{financialReport.totals.commissions.toLocaleString("ar-SY")} ل.س</strong></div><div className="metric"><small>صافي الربح</small><strong>{financialReport.totals.netProfit.toLocaleString("ar-SY")} ل.س</strong></div></div><div className="data-list">{financialReport.rows.length ? financialReport.rows.map(row=><div className="data-row" key={row.period}><b>{new Date(row.period).toLocaleDateString("ar-SY")}</b><span>{row.orders} طلب</span><span>مبيعات {Number(row.sales).toLocaleString("ar-SY")}</span><span>صافي {Number(row.netProfit).toLocaleString("ar-SY")} ل.س</span></div>) : <div className="empty">لا توجد طلبات ناجحة ضمن الفترة المحددة.</div>}</div></>}</>}
      </section>}
    </main>}
    <footer><span>© {new Date().getFullYear()} كازية</span><span>منصة مستقلة للخدمات الرقمية</span></footer>
  </div>;
}

ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);
