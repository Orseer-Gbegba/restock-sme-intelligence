import React, { useEffect, useMemo, useState } from 'react'
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Boxes,
  CheckCircle2, ChevronDown, CircleDollarSign, ClipboardList, Download,
  LayoutDashboard, Leaf, LogOut, Menu, PackagePlus, Plus, Search, Settings,
  ShoppingCart, Sparkles, Truck, Wallet, X
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { starterProducts, starterSales, starterPurchases, starterExpenses } from './data'
import { hasSupabaseConfig, supabase } from './supabase'

const money = n => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(Number(n || 0))
const uid = () => crypto.randomUUID()
const today = () => new Date().toISOString().slice(0,10)
const nav = [
  ['Overview', LayoutDashboard], ['Inventory', Boxes], ['Sales', ShoppingCart],
  ['Purchases', Truck], ['Expenses', Wallet], ['Insights', Sparkles]
]

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem('restock_'+key)) ?? fallback } catch { return fallback }
}
function save(key, value) { localStorage.setItem('restock_'+key, JSON.stringify(value)) }

export default function App() {
  const [page, setPage] = useState('Overview')
  const [products, setProducts] = useState(() => load('products', starterProducts))
  const [sales, setSales] = useState(() => load('sales', starterSales))
  const [purchases, setPurchases] = useState(() => load('purchases', starterPurchases))
  const [expenses, setExpenses] = useState(() => load('expenses', starterExpenses))
  const [business, setBusiness] = useState(() => load('business', { name: 'My Business', owner: '', sector: 'Retail', location: 'Nigeria' }))
  const [modal, setModal] = useState(null)
  const [query, setQuery] = useState('')
  const [toast, setToast] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(!hasSupabaseConfig)

  useEffect(() => { save('products', products) }, [products])
  useEffect(() => { save('sales', sales) }, [sales])
  useEffect(() => { save('purchases', purchases) }, [purchases])
  useEffect(() => { save('expenses', expenses) }, [expenses])
  useEffect(() => { save('business', business) }, [business])
  useEffect(() => {
    if (!supabase) return
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!alive) return
      setSession(nextSession)
      setAuthReady(true)
    })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user) return
    let alive = true
    ;(async () => {
      setSyncing(true)
      const tables = ['products','sales','purchases','expenses']
      const results = await Promise.all(tables.map(t => supabase.from(t).select('*').order('created_at', { ascending: false })))
      if (!alive) return
      if (results.every(r => !r.error)) {
        setProducts((results[0].data || []).map(dbProduct))
        setSales(results[1].data || [])
        setPurchases(results[2].data || [])
        setExpenses(results[3].data || [])
      } else notify('Could not load cloud records. Check your Supabase schema and RLS policies.')
      const { data: profile } = await supabase.from('business_profiles').select('*').maybeSingle()
      if (profile) setBusiness({ name: profile.business_name, owner: profile.owner_name || '', sector: profile.sector || 'Retail', location: profile.location || 'Nigeria' })
      setSyncing(false)
    })()
    return () => { alive = false }
  }, [session?.user?.id])


  const totals = useMemo(() => {
    const revenue = sales.reduce((a,s)=>a+Number(s.total || 0),0)
    const cogs = sales.reduce((a,s)=>a+Number(s.quantity || 0)*Number(s.unit_cost || 0),0)
    const operating = expenses.reduce((a,e)=>a+Number(e.amount || 0),0)
    const stockValue = products.reduce((a,p)=>a+Number(p.stock || 0)*Number(p.cost || p.unit_cost || 0),0)
    return { revenue, cogs, operating, gross: revenue-cogs, net: revenue-cogs-operating, margin: revenue ? (revenue-cogs)/revenue*100 : 0, stockValue }
  }, [sales, expenses, products])

  const alerts = useMemo(() => products.flatMap(p => {
    const out=[]
    if (Number(p.stock)<=Number(p.reorder)) out.push({ type:'stock', severity:'high', product:p, title:`${p.name} is at or below reorder level`, detail:`${p.stock} ${p.unit} left · reorder point ${p.reorder}` })
    if (p.expiry && new Date(p.expiry+'T23:59:59') <= new Date(Date.now()+30*86400000)) out.push({ type:'expiry', severity:'medium', product:p, title:`${p.name} is nearing expiry`, detail:`Expiry date: ${new Date(p.expiry).toLocaleDateString()}` })
    // Avoid judging newly added products before there is enough observation time.
    // Legacy starter products without created_at retain their supplied sold30 signal.
    const trackedDays = p.created_at ? Math.floor((Date.now() - new Date(p.created_at).getTime()) / 86400000) : 30
    const hasEnoughHistory = Number.isFinite(trackedDays) && trackedDays >= 14
    if (hasEnoughHistory && Number(p.sold30||0) <= 3 && Number(p.stock)>Number(p.reorder)*2) out.push({ type:'slow', severity:'low', product:p, title:`${p.name} may be slow-moving`, detail:`Tracked for ${trackedDays} days · ${p.stock} in stock · ${p.sold30||0} sold in the last 30 days` })
    return out
  }), [products])

  const filtered = products.filter(p => `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(query.toLowerCase()))
  const notify = msg => { setToast(msg); setTimeout(()=>setToast(''),2600) }

  async function persist(table, row, localSetter) {
    if (supabase && session?.user) {
      const { data, error } = await supabase.from(table).insert({ ...row, user_id:session.user.id }).select().single()
      if (error) { notify('Record not saved: '+error.message); return false }
      localSetter(old => [data, ...old]); notify('Saved and synced to Supabase.'); return true
    }
    localSetter(old => [row, ...old]); notify('Saved in this demo workspace.'); return true
  }

  async function addProduct(form) {
    const p = { sku:form.sku || `SKU-${Date.now().toString().slice(-5)}`, name:form.name.trim(), category:form.category||'General', unit:form.unit||'unit', cost:Number(form.cost), price:Number(form.price), stock:Number(form.stock), reorder:Number(form.reorder), expiry:form.expiry||null, sold30:0, created_at:new Date().toISOString() }
    if (supabase && session?.user) {
      const { data, error } = await supabase.from('products').insert({ ...p, user_id:session.user.id }).select().single()
      if (error) return notify('Product was not saved: '+error.message)
      setProducts(old=>[dbProduct(data),...old]); notify('Product added and synced.')
    } else {
      setProducts(old=>[{...p,id:uid(),created_at:new Date().toISOString()},...old]); notify('Product added to this demo workspace.')
    }
    setModal(null)
  }

  async function updateProduct(form) {
    const productId = modal?.product?.id
    if (!productId) return notify('Could not identify the product to update.')
    const changes = {
      sku: form.sku?.trim() || `SKU-${Date.now().toString().slice(-5)}`,
      name: form.name.trim(),
      category: form.category || 'General',
      unit: form.unit || 'unit',
      cost: Number(form.cost),
      price: Number(form.price),
      stock: Number(form.stock),
      reorder: Number(form.reorder),
      expiry: form.expiry || null
    }
    if (!changes.name || [changes.cost, changes.price, changes.stock, changes.reorder].some(v => !Number.isFinite(v) || v < 0)) {
      return notify('Please check the product name, prices and stock values.')
    }
    if (supabase && session?.user) {
      const { data, error } = await supabase.from('products').update(changes).eq('id', productId).select().single()
      if (error) return notify('Product was not updated: ' + error.message)
      setProducts(old => old.map(p => p.id === productId ? dbProduct(data) : p))
      notify('Product updated and synced to Supabase.')
    } else {
      setProducts(old => old.map(p => p.id === productId ? { ...p, ...changes } : p))
      notify('Product updated in this demo workspace.')
    }
    setModal(null)
  }

  async function addSale(form) {
    const p=products.find(x=>x.id===form.product_id); const qty=Number(form.quantity); const unitPrice=Number(form.unit_price || p?.price)
    if (!p || qty<=0 || qty>Number(p.stock) || unitPrice<0) return notify('Check the product, selling price and available quantity.')
    if (supabase && session?.user) {
      const { data, error } = await supabase.rpc('record_sale', { p_product_id:p.id, p_quantity:qty, p_unit_price:unitPrice })
      if (error) return notify('Sale not saved: '+error.message+'. Apply the latest Supabase migration first.')
      const row=typeof data==='string'?JSON.parse(data):data
      setSales(old=>[row,...old]); setProducts(old=>old.map(x=>x.id===p.id?{...x,stock:Number(x.stock)-qty,sold30:Number(x.sold30||0)+qty}:x))
      notify('Sale recorded and stock updated in Supabase.')
    } else {
      const row={id:uid(),product_id:p.id,product_name:p.name,quantity:qty,unit_price:unitPrice,unit_cost:Number(p.cost||0),total:qty*unitPrice,created_at:new Date().toISOString()}
      setProducts(old=>old.map(x=>x.id===p.id?{...x,stock:Number(x.stock)-qty,sold30:Number(x.sold30||0)+qty}:x)); setSales(old=>[row,...old]); notify('Sale recorded in this demo workspace.')
    }
    setModal(null)
  }
  async function addPurchase(form) {
    const p=products.find(x=>x.id===form.product_id); const qty=Number(form.quantity); const unitCost=Number(form.unit_cost || p?.cost)
    if (!p || qty<=0 || unitCost<0) return notify('Choose a product and enter a valid quantity and unit cost.')
    if (supabase && session?.user) {
      const { data, error } = await supabase.rpc('record_purchase', { p_product_id:p.id, p_quantity:qty, p_unit_cost:unitCost, p_supplier:form.supplier||'Not specified' })
      if (error) return notify('Purchase not saved: '+error.message+'. Apply the latest Supabase migration first.')
      const row=typeof data==='string'?JSON.parse(data):data
      setPurchases(old=>[row,...old]); setProducts(old=>old.map(x=>x.id===p.id?{...x,stock:Number(x.stock)+qty,cost:unitCost}:x))
      notify('Purchase recorded and stock updated in Supabase.')
    } else {
      const row={id:uid(),product_id:p.id,product_name:p.name,quantity:qty,unit_cost:unitCost,total:qty*unitCost,supplier:form.supplier||'Not specified',created_at:new Date().toISOString()}
      setProducts(old=>old.map(x=>x.id===p.id?{...x,stock:Number(x.stock)+qty}:x)); setPurchases(old=>[row,...old]); notify('Purchase recorded in this demo workspace.')
    }
    setModal(null)
  }

  async function addExpense(form) {
    const row={id:uid(),category:form.category,description:form.description,amount:+form.amount,created_at:new Date().toISOString()}
    const saved=await persist('expenses',row,setExpenses); if(saved) setModal(null)
  }

  const chartData = useMemo(()=> {
    const days=[]
    for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const key=d.toISOString().slice(0,10);days.push({day:d.toLocaleDateString('en',{weekday:'short'}), revenue:sales.filter(s=>(s.created_at||'').slice(0,10)===key).reduce((a,s)=>a+Number(s.total||0),0)})}
    return days
  },[sales])

  if (hasSupabaseConfig && !authReady) return <div className="auth-screen"><div className="auth-card"><div className="brand-mark">R</div><h1>ReStock</h1><p>Preparing your secure workspace…</p></div></div>
  if (hasSupabaseConfig && !session) return <AuthScreen notify={notify}/>

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav?'show':''}`}>
      <div className="brand"><div className="brand-mark">R</div><div><strong>ReStock</strong><small>SME INTELLIGENCE</small></div><button className="close-nav" onClick={()=>setMobileNav(false)}><X size={18}/></button></div>
      <div className="business-switch"><div className="avatar">{business.name.slice(0,1).toUpperCase()}</div><div className="biz-text"><b>{business.name}</b><small>{business.sector} · {business.location}</small></div><ChevronDown size={16}/></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{nav.map(([label,Icon])=><button key={label} className={page===label?'nav-item active':'nav-item'} onClick={()=>{setPage(label);setMobileNav(false)}}><Icon size={18}/><span>{label}</span>{label==='Insights'&&<span className="nav-new">NEW</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><Leaf size={17}/></div><b>Waste less. Grow more.</b><p>Make smarter stock and money decisions with ReStock.</p></div><button className="nav-item" onClick={()=>setModal({type:'business'})}><Settings size={18}/><span>Business settings</span></button><div className="user-row"><div className="avatar user">RS</div><div><b>Business owner</b><small>{hasSupabaseConfig?'Cloud-ready account':'Local demo workspace'}</small></div><button className="logout-btn" title="Sign out" onClick={async()=>{if(supabase) await supabase.auth.signOut();setSession(null)}}><LogOut size={16}/></button></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="menu-btn" onClick={()=>setMobileNav(!mobileNav)}><Menu/></button><div className="crumb">Workspace <span>/</span> <b>{page}</b></div><div className="top-actions"><span className="sync-status"><i className={syncing?'pulse':''}></i>{syncing?'Syncing':hasSupabaseConfig?'Supabase configured':'Demo mode'}</span><button className="icon-btn" title="Search"><Search size={18}/></button><div className="avatar top-avatar">RS</div></div></header>
      <div className="content">
        {page==='Overview'&&<Overview business={business} totals={totals} products={products} sales={sales} alerts={alerts} chartData={chartData} setPage={setPage} setModal={setModal}/>}
        {page==='Inventory'&&<Inventory products={filtered} query={query} setQuery={setQuery} setModal={setModal} setProducts={setProducts}/>}
        {page==='Sales'&&<Ledger title="Sales" subtitle="Track sales and understand the revenue your products generate." rows={sales} kind="sales" setModal={setModal}/>}
        {page==='Purchases'&&<Ledger title="Purchases" subtitle="Record stock purchases and supplier spending." rows={purchases} kind="purchases" setModal={setModal}/>}
        {page==='Expenses'&&<Ledger title="Operating expenses" subtitle="Keep operating costs visible so you can understand profitability." rows={expenses} kind="expenses" setModal={setModal}/>}
        {page==='Insights'&&<Insights alerts={alerts} products={products} totals={totals}/>}
      </div>
      {toast&&<div className="toast"><CheckCircle2 size={17}/>{toast}</div>}
    </main>
    {modal&&<Modal modal={modal} session={session} products={products} business={business} setBusiness={setBusiness} close={()=>setModal(null)} addProduct={addProduct} addSale={addSale} addPurchase={addPurchase} addExpense={addExpense} updateProduct={updateProduct}/>}
  </div>
}


function AuthScreen() {
  const [mode,setMode]=useState('login')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [form,setForm]=useState({email:'',password:'',business_name:'',owner_name:'',sector:'Retail',location:'Nigeria'})
  const change=e=>setForm(f=>({...f,[e.target.name]:e.target.value}))
  async function submit(e){
    e.preventDefault(); setBusy(true); setMessage('')
    try {
      if(mode==='signup'){
        const {data,error}=await supabase.auth.signUp({email:form.email,password:form.password,options:{data:{business_name:form.business_name,owner_name:form.owner_name,sector:form.sector,location:form.location}}})
        if(error) throw error
        if(data.session){
          const {error:profileError}=await supabase.from('business_profiles').upsert({user_id:data.user.id,business_name:form.business_name,owner_name:form.owner_name,sector:form.sector,location:form.location})
          if(profileError) throw profileError
        }
        setMessage(data.session?'Account created. Opening your workspace…':'Account created. Check your email to confirm your address, then sign in.')
        if(!data.session) setMode('login')
      } else {
        const {error}=await supabase.auth.signInWithPassword({email:form.email,password:form.password})
        if(error) throw error
      }
    } catch(err){setMessage(err.message||'Authentication failed. Please try again.')}
    finally{setBusy(false)}
  }
  return <div className="auth-screen"><div className="auth-card"><div className="auth-brand"><div className="brand-mark">R</div><div><b>ReStock</b><small>SMART SME INTELLIGENCE</small></div></div><span className="eyebrow">YOUR BUSINESS WORKSPACE</span><h1>{mode==='login'?'Welcome back':'Create your account'}</h1><p className="auth-intro">{mode==='login'?'Sign in to manage your inventory and business performance.':'Set up your ReStock workspace. Your business data is private to your account.'}</p><form onSubmit={submit}>
    {mode==='signup'&&<><Field label="Business name" name="business_name" value={form.business_name} onChange={change} required/><Field label="Owner name" name="owner_name" value={form.owner_name} onChange={change} required/><div className="form-grid"><label className="field"><span>Business sector</span><select name="sector" value={form.sector} onChange={change}>{['Retail','Food & Grocery','Agriculture','Wholesale','Other'].map(x=><option key={x}>{x}</option>)}</select></label><Field label="Location" name="location" value={form.location} onChange={change}/></div></>}
    <Field label="Email address" name="email" type="email" value={form.email} onChange={change} required/><Field label="Password" name="password" type="password" value={form.password} onChange={change} required/>
    {message&&<div className="auth-message">{message}</div>}
    <button className="btn auth-submit" disabled={busy}>{busy?'Please wait…':mode==='login'?'Sign in':'Create account'}</button>
  </form><div className="auth-switch">{mode==='login'?"New to ReStock?":"Already have an account?"} <button onClick={()=>{setMode(mode==='login'?'signup':'login');setMessage('')}}>{mode==='login'?'Create an account':'Sign in'}</button></div><small className="auth-security">Protected by Supabase authentication and row-level database policies.</small></div></div>
}

function PageHeading({eyebrow,title,subtitle,action}) { return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div> }
function Button({children,onClick,secondary=false,type='button'}) {return <button type={type} className={secondary?'btn secondary':'btn'} onClick={onClick}>{children}</button>}
function Metric({label,value,change,icon:Icon,tone='blue',sub}) {return <div className="metric-card"><div className="metric-top"><span>{label}</span><div className={`metric-icon ${tone}`}><Icon size={18}/></div></div><div className="metric-value">{value}</div><div className="metric-foot">{change&&<span className={change.startsWith('+')?'positive':'muted'}>{change}</span>}<span>{sub}</span></div></div>}

function Overview({business,totals,products,sales,alerts,chartData,setPage,setModal}) {
  const low=products.filter(p=>Number(p.stock)<=Number(p.reorder)).length
  return <>
    <PageHeading eyebrow="BUSINESS OVERVIEW" title={`Good morning, ${business.owner||'there'} 👋`} subtitle="Here’s what’s happening across your business today." action={<Button onClick={()=>setModal({type:'sale'})}><Plus size={17}/> Record a sale</Button>}/>
    <div className="metrics-grid">
      <Metric label="Total revenue" value={money(totals.revenue)} icon={CircleDollarSign} tone="orange" change="+ Recorded sales" sub="All recorded sales"/>
      <Metric label="Gross profit" value={money(totals.gross)} icon={ArrowUpRight} tone="green" sub={`${totals.margin.toFixed(1)}% gross margin`}/>
      <Metric label="Operating expenses" value={money(totals.operating)} icon={Wallet} tone="purple" sub="Expenses recorded"/>
      <Metric label="Inventory value" value={money(totals.stockValue)} icon={Boxes} tone="blue" sub={`${products.length} products tracked`}/>
    </div>
    <div className="overview-grid">
      <section className="panel chart-panel"><div className="panel-heading"><div><h3>Revenue activity</h3><p>Daily sales recorded · last 7 days</p></div><span className="period-pill">Last 7 days <ChevronDown size={13}/></span></div><div className="chart-summary"><strong>{money(totals.revenue)}</strong><span>Total recorded revenue</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{top:8,right:10,left:0,bottom:0}}><defs><linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f28c28" stopOpacity={0.22}/><stop offset="100%" stopColor="#f28c28" stopOpacity={0.01}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f3"/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fill:'#89939d',fontSize:12}}/><YAxis hide/><Tooltip formatter={v=>money(v)}/><Area type="monotone" dataKey="revenue" stroke="#f28c28" strokeWidth={2.5} fill="url(#revFill)"/></AreaChart></ResponsiveContainer></div></section>
      <section className="panel alert-panel"><div className="panel-heading"><div><h3>Attention needed</h3><p>Items that may need your action</p></div><span className="count-badge">{alerts.length}</span></div>{alerts.length===0?<div className="empty-small"><CheckCircle2/><b>All clear</b><span>No stock or expiry alerts right now.</span></div>:<div className="alert-list">{alerts.slice(0,4).map((a,i)=><div className="alert-row" key={i}><div className={`alert-symbol ${a.severity}`}><AlertTriangle size={16}/></div><div><b>{a.title}</b><small>{a.detail}</small></div></div>)}</div>}<button className="text-link" onClick={()=>setPage('Insights')}>View all insights <ArrowUpRight size={15}/></button></section>
    </div>
    <div className="bottom-grid">
      <section className="panel"><div className="panel-heading"><div><h3>Inventory snapshot</h3><p>Products that need attention</p></div><button className="text-link" onClick={()=>setPage('Inventory')}>View inventory <ArrowUpRight size={15}/></button></div><div className="mini-table"><div className="mini-head"><span>PRODUCT</span><span>STOCK LEVEL</span><span>STATUS</span></div>{products.slice(0,4).map(p=><div className="mini-row" key={p.id}><div><b>{p.name}</b><small>{p.sku}</small></div><span>{p.stock} {p.unit}</span><span className={p.stock<=p.reorder?'status low':'status healthy'}>{p.stock<=p.reorder?'Low stock':'Healthy'}</span></div>)}</div></section>
      <section className="panel quick-panel"><div className="panel-heading"><div><h3>Quick actions</h3><p>Keep your records up to date</p></div></div><div className="quick-actions"><button onClick={()=>setModal({type:'product'})}><span className="quick-icon orange"><PackagePlus/></span><b>Add product</b><small>Update your inventory</small></button><button onClick={()=>setModal({type:'purchase'})}><span className="quick-icon blue"><Truck/></span><b>Record purchase</b><small>Add received stock</small></button><button onClick={()=>setModal({type:'expense'})}><span className="quick-icon purple"><Wallet/></span><b>Add expense</b><small>Track operating costs</small></button></div></section>
    </div>
    <div className="prototype-note"><Sparkles size={16}/><span><b>Prototype data:</b> This workspace starts with illustrative sample records. Replace them with your business records before using figures for decisions.</span></div>
  </>
}

function Inventory({products,query,setQuery,setModal,setProducts}) {
  return <><PageHeading eyebrow="PRODUCT MANAGEMENT" title="Inventory" subtitle="Manage your products, stock levels, prices and expiry dates." action={<Button onClick={()=>setModal({type:'product'})}><Plus size={17}/> Add product</Button>}/>
    <div className="toolbar"><div className="search-box"><Search size={17}/><input placeholder="Search product, SKU or category..." value={query} onChange={e=>setQuery(e.target.value)}/></div><span className="results-count">{products.length} products</span></div>
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>UNIT COST</th><th>SELLING PRICE</th><th>AVAILABLE STOCK</th><th>REORDER LEVEL</th><th>EXPIRY</th><th></th></tr></thead><tbody>{products.map(p=><tr key={p.id}><td><div className="product-cell"><div className="product-thumb">{p.name.slice(0,1)}</div><div><b>{p.name}</b><small>{p.sku}</small></div></div></td><td>{p.category}</td><td>{money(p.cost||p.unit_cost)}</td><td>{money(p.price)}</td><td><b>{p.stock}</b> <small>{p.unit}</small></td><td>{p.reorder}</td><td>{p.expiry?new Date(p.expiry+'T00:00:00').toLocaleDateString():'—'}</td><td><button className="table-action" onClick={()=>setModal({type:'editProduct',product:p})} aria-label={`Edit ${p.name}`} title="Edit product">Edit</button></td></tr>)}</tbody></table>{products.length===0&&<div className="empty-state">No matching products. Try another search or add a product.</div>}</div></section>
    <div className="footnote">Stock adjustment shortcut: use the +1 control to add one unit. Full purchase records should be entered under Purchases.</div>
  </>
}

function Ledger({title,subtitle,rows,kind,setModal}) {
  const config={sales:{label:'Record sale',icon:ShoppingCart},purchases:{label:'Record purchase',icon:Truck},expenses:{label:'Add expense',icon:Wallet}}[kind]
  const Icon=config.icon
  const total=rows.reduce((a,r)=>a+Number(kind==='expenses'?r.amount:r.total||0),0)
  return <><PageHeading eyebrow="BUSINESS RECORDS" title={title} subtitle={subtitle} action={<Button onClick={()=>setModal({type:kind==='sales'?'sale':kind==='purchases'?'purchase':'expense'})}><Plus size={17}/>{config.label}</Button>}/>
    <div className="metrics-grid single-metric"><Metric label={kind==='sales'?'Recorded sales value':kind==='purchases'?'Recorded purchase value':'Total expenses'} value={money(total)} icon={Icon} tone="orange" sub={`${rows.length} records`}/></div>
    <section className="panel table-panel"><div className="panel-heading"><div><h3>Recent {title.toLowerCase()}</h3><p>Latest entries first</p></div></div><div className="table-scroll"><table><thead><tr>{(kind==='sales'?['DATE','PRODUCT','QUANTITY','UNIT PRICE','TOTAL']:kind==='purchases'?['DATE','PRODUCT','SUPPLIER','QUANTITY','UNIT COST','TOTAL']:['DATE','CATEGORY','DESCRIPTION','AMOUNT']).map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{new Date(r.created_at).toLocaleDateString()}</td>{kind==='sales'?<><td><b>{r.product_name}</b></td><td>{r.quantity}</td><td>{money(r.unit_price)}</td><td><b>{money(r.total)}</b></td></>:kind==='purchases'?<><td><b>{r.product_name}</b></td><td>{r.supplier}</td><td>{r.quantity}</td><td>{money(r.unit_cost)}</td><td><b>{money(r.total)}</b></td></>:<><td>{r.category}</td><td>{r.description}</td><td><b>{money(r.amount)}</b></td></>}</tr>)}</tbody></table>{rows.length===0&&<div className="empty-state">No records yet. Use the action above to add your first entry.</div>}</div></section>
  </>
}

function Insights({alerts,products,totals}) {
  const tied=products.reduce((a,p)=>a+(Number(p.stock)||0)*(Number(p.cost)||0),0)
  const slow=products.filter(p=>{const trackedDays=p.created_at?Math.floor((Date.now()-new Date(p.created_at).getTime())/86400000):30;return Number.isFinite(trackedDays)&&trackedDays>=14&&Number(p.sold30||0)<=3&&Number(p.stock)>Number(p.reorder)*2})
  const expiry=products.filter(p=>p.expiry&&new Date(p.expiry+'T23:59:59')<=new Date(Date.now()+30*86400000))
  const recs=alerts.map(a=>({title:a.title,body:a.type==='stock'?`Consider replenishing ${a.product.name}. Suggested minimum order to reach 2× reorder level: ${Math.max(0,2*Number(a.product.reorder)-Number(a.product.stock))} ${a.product.unit}.`:a.type==='expiry'?'Prioritise selling, redistributing or reviewing this stock before its expiry date.':'Review demand and consider reducing future orders to avoid tying up working capital.'}))
  return <><PageHeading eyebrow="DECISION SUPPORT" title="Smart insights" subtitle="Practical, explainable signals to help reduce waste and improve working-capital decisions."/>
    <div className="insight-metrics"><Metric label="Capital tied in stock" value={money(tied)} icon={CircleDollarSign} tone="blue" sub="Current stock × unit cost"/><Metric label="Low-stock products" value={products.filter(p=>p.stock<=p.reorder).length} icon={AlertTriangle} tone="orange" sub="At or below reorder point"/><Metric label="Expiry watch" value={expiry.length} icon={Activity} tone="purple" sub="Expiry within 30 days"/><Metric label="Slow-moving watch" value={slow.length} icon={Leaf} tone="green" sub="Low sales with high stock"/></div>
    <section className="panel insights-panel"><div className="panel-heading"><div><h3><Sparkles size={18}/> ReStock recommendations</h3><p>Generated from the product, stock, expiry and sales information entered in this workspace.</p></div><span className="pill">Rule-based MVP</span></div>{recs.length?recs.map((r,i)=><div className="recommendation" key={i}><div className="rec-number">{String(i+1).padStart(2,'0')}</div><div><b>{r.title}</b><p>{r.body}</p></div></div>):<div className="empty-small"><CheckCircle2/><b>No urgent recommendations</b><span>Keep your stock and sales records updated for useful insights.</span></div>}</section>
    <section className="panel sustainability"><div className="sustain-icon"><Leaf size={22}/></div><div><h3>Sustainability & responsible stock management</h3><p>ReStock highlights inventory that may be exposed to expiry or overstocking. This helps teams ask better questions about procurement, storage, markdowns and redistribution.</p><div className="sustain-stats"><span><b>{expiry.length}</b> products on expiry watch</span><span><b>{slow.length}</b> slow-moving products</span><span><b>{money(tied)}</b> stock value tracked</span></div><small>These are operational indicators, not measured waste reductions. Do not report waste avoided unless you establish and document a baseline.</small></div></section>
    <div className="prototype-note"><AlertTriangle size={16}/><span>Insights currently use transparent business rules, not a trained machine-learning model. Recommendation quality depends on the accuracy and completeness of your records.</span></div>
  </>
}

function Modal({modal,session,products,business,setBusiness,close,addProduct,addSale,addPurchase,addExpense,updateProduct}) {
  const editingProduct = modal.type === 'editProduct' ? modal.product : null
  const [form,setForm]=useState({category:'General',unit:'unit',quantity:1,unit_price:'',unit_cost:'',amount:'',...(modal.type==='business' ? business : {}),...(editingProduct ? {...editingProduct, cost:editingProduct.cost??editingProduct.unit_cost, price:editingProduct.price??editingProduct.selling_price} : {})})
  const change=e=>setForm(f=>({...f,[e.target.name]:e.target.value}))
  const submit=async e=>{e.preventDefault();if(modal.type==='product')await addProduct(form);if(modal.type==='editProduct')await updateProduct(form);if(modal.type==='sale')await addSale(form);if(modal.type==='purchase')await addPurchase(form);if(modal.type==='expense')await addExpense(form);if(modal.type==='business'){const next={name:form.name,owner:form.owner,sector:form.sector,location:form.location};if(supabase&&session?.user){const {error}=await supabase.from('business_profiles').upsert({user_id:session.user.id,business_name:next.name,owner_name:next.owner,sector:next.sector,location:next.location});if(error){alert('Business profile was not saved: '+error.message);return}}setBusiness(next);close()}}
  const title={product:'Add a product',editProduct:'Edit product',sale:'Record a sale',purchase:'Record a purchase',expense:'Add an expense',business:'Business settings'}[modal.type]
  const selected=products.find(p=>p.id===form.product_id)
  return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&close()}><div className="modal"><div className="modal-head"><div><span className="eyebrow">RESTOCK WORKSPACE</span><h2>{title}</h2></div><button className="icon-btn" onClick={close}><X/></button></div><form onSubmit={submit}>
    {(modal.type==='product'||modal.type==='editProduct')&&<><Field label="Product name" name="name" value={form.name||''} onChange={change} required/><div className="form-grid"><Field label="SKU" name="sku" value={form.sku||''} onChange={change}/><Field label="Category" name="category" value={form.category} onChange={change}/><Field label="Unit" name="unit" value={form.unit} onChange={change}/><Field label="Unit cost (₦)" name="cost" type="number" value={form.cost||''} onChange={change} required/><Field label="Selling price (₦)" name="price" type="number" value={form.price||''} onChange={change} required/><Field label="Current stock" name="stock" type="number" value={form.stock??''} onChange={change} required/><Field label="Reorder level" name="reorder" type="number" value={form.reorder??''} onChange={change} required/><Field label="Expiry date (optional)" name="expiry" type="date" value={form.expiry||''} onChange={change}/></div></>}
    {(modal.type==='sale'||modal.type==='purchase')&&<><label className="field"><span>Product</span><select name="product_id" value={form.product_id||''} onChange={e=>{const p=products.find(x=>x.id===e.target.value);setForm(f=>({...f,product_id:e.target.value,unit_price:p?.price||'',unit_cost:p?.cost||''}))}} required><option value="">Select product</option>{products.map(p=><option value={p.id} key={p.id}>{p.name} · {p.stock} in stock</option>)}</select></label>{selected&&<div className="inline-hint">Available: {selected.stock} {selected.unit} · {modal.type==='sale'?`Selling price: ${money(selected.price)}`:`Unit cost: ${money(selected.cost)}`}</div>}<div className="form-grid"><Field label="Quantity" name="quantity" type="number" min="1" value={form.quantity} onChange={change} required/>{modal.type==='sale'?<Field label="Unit selling price (₦)" name="unit_price" type="number" value={form.unit_price} onChange={change} required/>:<><Field label="Unit cost (₦)" name="unit_cost" type="number" value={form.unit_cost} onChange={change} required/><Field label="Supplier" name="supplier" value={form.supplier||''} onChange={change}/></>}</div></>}
    {modal.type==='expense'&&<><div className="form-grid"><label className="field"><span>Category</span><select name="category" value={form.category||'Transport'} onChange={change}>{['Rent','Transport','Electricity','Staff','Packaging','Marketing','Repairs','Other'].map(x=><option key={x}>{x}</option>)}</select></label><Field label="Amount (₦)" name="amount" type="number" value={form.amount} onChange={change} required/></div><Field label="Description" name="description" value={form.description||''} onChange={change} required/></>}
    {modal.type==='business'&&<><Field label="Business name" name="name" value={form.name||''} onChange={change} required/><div className="form-grid"><Field label="Owner name" name="owner" value={form.owner||''} onChange={change}/><Field label="Sector" name="sector" value={form.sector||''} onChange={change}/><Field label="Location" name="location" value={form.location||''} onChange={change}/></div></>}
    <div className="modal-actions"><Button secondary onClick={close}>Cancel</Button><button className="btn" type="submit">Save record</button></div>
  </form></div></div>
}
function Field({label,name,value,onChange,type='text',required=false,min}) {return <label className="field"><span>{label}</span><input name={name} type={type} value={value} onChange={onChange} required={required} min={min} step={type==='number'?'any':undefined}/></label>}
function dbProduct(p) { return {...p,cost:p.cost??p.unit_cost,price:p.price??p.selling_price} }
