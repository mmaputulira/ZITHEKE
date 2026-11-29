import { useAdminAccess } from "../../AdminRoutes/AdminAccessContext.jsx";
import policy from "../../adminAccess.json";
import React,{useMemo,useState}from"react";import{NavLink,useNavigate}from"react-router-dom";import Swal from"sweetalert2";import{LayoutDashboard,WalletCards,CreditCard,BadgeDollarSign,Users,ListChecks,FolderOpen,Tags,Inbox,MessageSquare,AlertTriangle,LifeBuoy,BellRing,Shield,ScrollText,HeartPulse,Settings,LogOut,Menu,X,BarChart3,PanelBottom,FileText}from"lucide-react";
const AdminSidebar=()=>{const[mobile,setMobile]=useState(false);const navigate=useNavigate();const {admin:data,can:allowed}=useAdminAccess();const role=(data.roles||[]).map(value=>policy.labels[value]||value).join(" · ");const menus=useMemo(()=>[
{n:'Dashboard',i:LayoutDashboard,p:'/admin'},
{n:'Reconciliation',i:WalletCards,p:'/admin/reconciliation',r:['finance','reporting']},
{n:'Payment Verification',i:CreditCard,p:'/admin/payment-verification',r:['finance']},
{n:'Plans & Pricing',i:BadgeDollarSign,p:'/admin/plans-pricing',r:['marketplace']},
{n:'Buyer Purchases',i:ListChecks,p:'/admin/orders',r:['marketplace','support','reporting']},
{n:'Buyers & Merchants',i:Users,p:'/admin/users',r:['marketplace','support','finance','moderator']},
{n:'Advert Moderation',i:ListChecks,p:'/admin/ads',r:['marketplace','moderator']},
{n:'All Ads',i:FolderOpen,p:'/admin/ads-library',r:['marketplace','moderator']},
{n:'Categories',i:Tags,p:'/admin/categories',r:['marketplace']},
{n:'Website Pages',i:FileText,p:'/admin/website-pages',r:['marketplace','content']},
{n:'Website Footer',i:PanelBottom,p:'/admin/website-footer',r:['marketplace','content']},
{n:'Reported Listings',i:AlertTriangle,p:'/admin/reports',r:['marketplace','moderator','support']},
{n:'Support & Disputes',i:LifeBuoy,p:'/admin/support',r:['support','marketplace','moderator']},
{n:'Inbox',i:Inbox,p:'/admin/contact-inbox',r:['support']},
{n:'Messages',i:MessageSquare,p:'/admin/messages',r:['support','moderator']},
{n:'Risk & Fraud',i:Shield,p:'/admin/risk-flags',r:['marketplace','finance','moderator']},
{n:'Notifications',i:BellRing,p:'/admin/notifications',r:['support','marketplace']},
{n:'Audit Log',i:ScrollText,p:'/admin/audit-log',r:['reporting']},
{n:'System Health',i:HeartPulse,p:'/admin/system-health',r:['reporting']},
{n:'Admin Access',i:Shield,p:'/admin/admin-access',r:['admin']},
{n:'Analytics',i:BarChart3,p:'/admin/overview',r:['reporting','finance','marketplace']},
{n:'Settings',i:Settings,p:'/admin/settings'},
].filter(m=>allowed(policy.pages[m.p.replace(/^\/admin\/?/, '')])),[data]);const logout=async()=>{const c=await Swal.fire({title:'Logout?',text:'You will be signed out of Zitheke Administration.',icon:'warning',showCancelButton:true,confirmButtonColor:'#2E3192'});if(!c.isConfirmed)return;localStorage.removeItem('adminToken');localStorage.removeItem('adminData');sessionStorage.clear();navigate('/admin/login')};return <><button onClick={()=>setMobile(true)} className="fixed left-4 top-4 z-[60] rounded-xl bg-[#20256F] p-2.5 text-white shadow-lg lg:hidden"><Menu size={21}/></button>{mobile&&<button aria-label="Close admin navigation" onClick={()=>setMobile(false)} className="fixed inset-0 z-40 bg-black/40 lg:hidden"/>}<aside className={`fixed left-0 top-0 z-50 flex h-screen w-[260px] flex-col overflow-hidden bg-gradient-to-b from-[#20256F] via-[#262B78] to-[#171B59] text-white shadow-2xl transition-transform lg:translate-x-0 ${mobile?'translate-x-0':'-translate-x-full'}`}><div className="border-b border-white/10 px-5 py-5"><div className="flex items-center justify-between"><button onClick={()=>navigate('/admin')} className="flex items-center gap-3 text-left"><img src="/branding/zitheke.png" alt="Zitheke" className="h-11 w-11 rounded-xl bg-white p-1 object-contain"/><div><p className="font-black tracking-tight">Zitheke</p><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#F7C84B]">Administration</p></div></button><button onClick={()=>setMobile(false)} className="rounded-lg p-1 text-white/70 lg:hidden"><X size={20}/></button></div><div className="mt-4 rounded-xl bg-white/8 px-3 py-2"><p className="truncate text-xs font-semibold text-white/90">{data.email||'Administrator'}</p><p className="mt-0.5 text-[10px] leading-relaxed text-white/70">{role}</p></div></div><nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">{menus.map(m=><NavLink key={m.p} to={m.p} end={m.p==='/admin'} onClick={()=>setMobile(false)} className={({isActive})=>`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${isActive?'bg-white text-[#20256F] shadow':'text-white/76 hover:bg-white/10 hover:text-white'}`}><m.i size={18}/><span>{m.n}</span></NavLink>)}</nav><div className="border-t border-white/10 p-3"><div className="mb-3 rounded-xl bg-white/8 px-3 py-2.5"><p className="text-[9px] font-bold uppercase tracking-[.18em] text-white/45">Powered by</p><img src="/branding/restock-tech-white-lockup.png" alt="Restock Tech" className="mt-2 h-8 w-auto object-contain opacity-95"/></div><button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white/80 hover:bg-white/10"><LogOut size={18}/>Logout</button></div></aside></>};export default AdminSidebar;
