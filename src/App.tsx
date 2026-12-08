import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CircleDollarSign, CreditCard, LogOut, Plus, RefreshCw, ShieldCheck, Wallet } from 'lucide-react'
import { accountApi, authApi, setAuthToken, transactionApi, type Account, type User } from './api'

type Notice = { kind: 'error' | 'success' | 'info'; text: string } | null

function money(value: unknown) {
  const n = Number(value ?? 0)
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number.isFinite(n) ? n : 0)
}
function makeKey() {
  return globalThis.crypto?.randomUUID?.() ?? `web-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [balances, setBalances] = useState<Record<string, number>>({})
  const [fromAccount, setFromAccount] = useState('')
  const [toAccount, setToAccount] = useState('')
  const [amount, setAmount] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  const totalBalance = useMemo(() => Object.values(balances).reduce((sum, n) => sum + n, 0), [balances])

  async function loadAccounts() {
    setRefreshing(true)
    try {
      const result = await accountApi.list()
      const list = result.accounts ?? []
      setAccounts(list)
      if (!fromAccount && list[0]?._id) setFromAccount(list[0]._id)
      const pairs = await Promise.all(list.map(async account => {
        try {
          const result = await accountApi.balance(account._id)
          return [account._id, Number(result.balance)] as const
        } catch {
          return [account._id, 0] as const
        }
      }))
      setBalances(Object.fromEntries(pairs))
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Could not load accounts.' })
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => {
    if (user) void loadAccounts()
    // load after successful authentication
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id])

  async function handleAuth(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setNotice(null)
    try {
      const result = mode === 'login'
        ? await authApi.login(email.trim(), password)
        : await authApi.register(name.trim(), email.trim(), password)
      setAuthToken(result.token)
      setUser(result.user)
      setPassword('')
      setNotice({ kind: 'success', text: mode === 'login' ? 'Signed in successfully.' : 'Your account has been registered.' })
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Authentication failed.' })
    } finally { setBusy(false) }
  }

  async function createAccount() {
    setBusy(true); setNotice(null)
    try {
      const result = await accountApi.create()
      setNotice({ kind: 'success', text: `Account created: ${result.account?._id ?? 'success'}` })
      await loadAccounts()
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Could not create account.' })
    } finally { setBusy(false) }
  }

  async function sendTransaction(event: FormEvent) {
    event.preventDefault()
    const value = Number(amount)
    if (!fromAccount || !toAccount.trim() || !Number.isFinite(value) || value <= 0) {
      setNotice({ kind: 'error', text: 'Choose a sender account, enter a recipient account ID, and enter an amount greater than zero.' })
      return
    }
    if (fromAccount === toAccount.trim()) {
      setNotice({ kind: 'error', text: 'Sender and recipient accounts must be different.' })
      return
    }
    if (!window.confirm(`Submit this educational transfer of ${money(value)}? Only continue if you recognize the recipient account.`)) return
    setBusy(true); setNotice(null)
    try {
      const result = await transactionApi.create(fromAccount, toAccount.trim(), value, makeKey())
      setNotice({ kind: 'success', text: result.message || 'Transaction request completed.' })
      setAmount(''); setToAccount('')
      await loadAccounts()
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Transaction failed.' })
    } finally { setBusy(false) }
  }

  async function logout() {
    setBusy(true)
    try { await authApi.logout() } catch { /* local session is still cleared */ }
    setAuthToken(null); setUser(null); setAccounts([]); setBalances({})
    setNotice({ kind: 'info', text: 'You have been signed out.' })
    setBusy(false)
  }

  if (!user) return (
    <main className="auth-shell">
      <section className="auth-aside">
        <div className="brand"><span className="brand-mark"><Wallet size={21}/></span> Northstar</div>
        <div className="aside-copy">
          <span className="eyebrow">EDUCATIONAL BANKING PROJECT</span>
          <h1>Your money,<br/><em>made clearer.</em></h1>
          <p>A simple dashboard connected to your own Node.js banking API.</p>
          <div className="aside-note"><ShieldCheck size={18}/> Test data only. No real funds.</div>
        </div>
        <div className="aside-foot">NORTHSTAR FINANCIAL · DEMO</div>
      </section>
      <section className="auth-main">
        <div className="auth-card">
          <div className="mobile-brand"><span className="brand-mark"><Wallet size={20}/></span> Northstar</div>
          <span className="eyebrow">{mode === 'login' ? 'WELCOME BACK' : 'GET STARTED'}</span>
          <h2>{mode === 'login' ? 'Sign in to your account' : 'Create your account'}</h2>
          <p className="muted">Use your banking project credentials.</p>
          {notice && <div className={`notice ${notice.kind}`}>{notice.text}</div>}
          <form onSubmit={handleAuth} className="form-stack">
            {mode === 'register' && <label>Full name<input value={name} onChange={e => setName(e.target.value)} autoComplete="name" required placeholder="Your name"/></label>}
            <label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required placeholder="you@example.com"/></label>
            <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={6} placeholder="Enter your password"/></label>
            <button className="primary full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
          </form>
          <p className="switch-mode">{mode === 'login' ? "Don't have an account?" : 'Already registered?'} <button className="text-button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setNotice(null) }}>{mode === 'login' ? 'Create one' : 'Sign in'}</button></p>
          <p className="tiny">Your password is sent directly to your configured backend over HTTPS. Never use a real banking password here.</p>
        </div>
      </section>
    </main>
  )

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark"><Wallet size={21}/></span> Northstar</div>
        <div className="nav-label">WORKSPACE</div>
        <div className="nav-item active"><Activity size={18}/> Overview</div>
        <div className="nav-item"><CreditCard size={18}/> Accounts</div>
        <div className="nav-item"><ArrowLeftRight size={18}/> Transfers</div>
        <div className="sidebar-bottom"><div className="avatar">{user.name?.slice(0,1).toUpperCase() || 'U'}</div><div className="user-meta"><strong>{user.name}</strong><span>{user.email}</span></div><button className="icon-button" title="Sign out" onClick={logout}><LogOut size={17}/></button></div>
      </aside>
      <section className="workspace">
        <header className="topbar"><div><span className="eyebrow">YOUR FINANCES</span><h1>Overview</h1></div><div className="top-actions"><span className="secure-label"><span/> Demo environment</span><button className="secondary" onClick={() => void loadAccounts()} disabled={refreshing}><RefreshCw size={15} className={refreshing ? 'spin' : ''}/> Refresh</button></div></header>
        {notice && <div className={`notice ${notice.kind}`}>{notice.text}<button onClick={() => setNotice(null)} aria-label="Dismiss">×</button></div>}
        <div className="welcome-line"><div><h2>Hello, {user.name?.split(' ')[0] || 'there'}.</h2><p>Here's a snapshot of your banking workspace.</p></div><span className="date-chip">PERSONAL DASHBOARD</span></div>
        <div className="summary-grid">
          <article className="balance-card"><div className="metric-label"><span>Total available balance</span><span className="metric-icon"><CircleDollarSign size={19}/></span></div><div className="big-balance">{money(totalBalance)}</div><div className="balance-foot">Combined balance across loaded accounts</div></article>
          <article className="stat-card"><div className="metric-label"><span>Your accounts</span><Wallet size={18}/></div><div className="stat-number">{accounts.length}</div><div className="stat-foot">Active account records</div></article>
          <article className="stat-card"><div className="metric-label"><span>Recent activity</span><Activity size={18}/></div><div className="stat-number">—</div><div className="stat-foot">History endpoint not available yet</div></article>
        </div>
        <div className="content-grid">
          <section className="panel">
            <div className="panel-heading"><div><h3>Your accounts</h3><p>Accounts associated with your profile</p></div><button className="primary small" onClick={createAccount} disabled={busy}><Plus size={15}/> New account</button></div>
            {accounts.length === 0 ? <div className="empty-state"><div className="empty-icon"><Wallet size={23}/></div><strong>No accounts yet</strong><p>Create an account to get started. Its initial balance may be zero.</p><button className="secondary" onClick={createAccount} disabled={busy}>Create your first account</button></div> :
              <div className="account-list">{accounts.map((account, index) => <div className="account-row" key={account._id}><div className="account-symbol"><CreditCard size={19}/></div><div className="account-info"><strong>Account {index + 1}</strong><span>{account._id}</span><small>{String(account.status || 'ACCOUNT')}</small></div><div className="account-balance"><strong>{money(balances[account._id] ?? 0)}</strong><span>Available balance</span></div></div>)}</div>}
          </section>
          <section className="panel transfer-panel">
            <div className="panel-heading"><div><h3>Make a transfer</h3><p>Send between existing project accounts</p></div><span className="transfer-icon"><ArrowLeftRight size={18}/></span></div>
            <form className="form-stack" onSubmit={sendTransaction}>
              <label>From account<select value={fromAccount} onChange={e => setFromAccount(e.target.value)} required><option value="">Select an account</option>{accounts.map((a, i) => <option key={a._id} value={a._id}>Account {i + 1} · {a._id.slice(-7)}</option>)}</select></label>
              <label>Recipient account ID<input value={toAccount} onChange={e => setToAccount(e.target.value)} placeholder="Paste recipient account ID" required/></label>
              <label>Amount (INR)<div className="amount-input"><span>₹</span><input type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" required/></div></label>
              <button className="primary full" disabled={busy || accounts.length === 0}><ArrowUpRight size={16}/> Review and submit</button>
            </form>
            <div className="form-hint"><ShieldCheck size={15}/> Your backend checks balances and account status. Use test accounts only.</div>
          </section>
        </div>
        <section className="info-strip"><div className="info-icon"><ArrowDownLeft size={18}/></div><div><strong>Transaction history</strong><p>Your current backend supports creating transactions, but does not yet provide an endpoint to list past transactions. This area will be available when that API is added.</p></div><span className="coming-soon">COMING SOON</span></section>
        <footer>Northstar is an educational demo interface. It is not a real bank or financial service.</footer>
      </section>
    </main>
  )
}