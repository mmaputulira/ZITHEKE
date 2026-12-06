import React, { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { Plus, Edit3, Trash2, Eye, EyeOff, Search, AlertTriangle, ShoppingBag } from "lucide-react";
import { useAdminAccess } from "../../AdminRoutes/AdminAccessContext.jsx";
import { createDeal, deleteDeal, listDeals, searchDealAdverts, setDealActive, updateDeal } from "../../api/adminOperationsApi.js";
import { formatMoney } from "../../utils/currency.js";

/*
 * Weekly Deals. A deal is always an existing advert: its picture, title, seller
 * and normal price are read from the advert, never uploaded again or copied.
 * Staff set the deal price and the dates. While the deal runs, buyers are
 * charged the deal price, and the orders it brings in are counted here.
 */
const toLocalInput = (date) => {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const newDeal = () => {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  return { title: "", description: "", badge: "Weekly Deal", dealPrice: "", adId: null, ad: null, startsAt: toLocalInput(start), endsAt: toLocalInput(start.getTime() + 7 * 86_400_000), isActive: true, sortOrder: 0 };
};

const dealState = (d) => {
  const now = Date.now();
  if (!d.isActive) return ["Hidden", "bg-slate-100 text-slate-500"];
  if (new Date(d.endsAt).getTime() <= now) return ["Ended", "bg-slate-100 text-slate-500"];
  if (new Date(d.startsAt).getTime() > now) return ["Scheduled", "bg-blue-50 text-blue-700"];
  if (d.warning) return ["Not showing", "bg-amber-50 text-amber-700"];
  return ["Live", "bg-emerald-50 text-emerald-700"];
};

const discountFor = (price, dealPrice) => {
  const original = Number(price);
  const offer = Number(dealPrice);
  if (!(original > 0) || !(offer > 0) || offer >= original) return null;
  return { percent: Math.max(1, Math.floor(((original - offer) / original) * 100)), savings: original - offer };
};

const WeeklyDeals = () => {
  const { can } = useAdminAccess();
  const canWrite = can("site.write");
  const [deals, setDeals] = useState([]);
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(null);
  const [adQuery, setAdQuery] = useState("");
  const [adResults, setAdResults] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = () => listDeals().then(setDeals).catch((err) => Swal.fire("Not loaded", err?.response?.data?.message || err.message, "error"));
  useEffect(() => { load(); }, []);

  const totals = useMemo(() => deals.reduce((t, d) => ({
    orders: t.orders + Number(d.stats?.orders || 0),
    completed: t.completed + Number(d.stats?.completed || 0),
    value: t.value + Number(d.stats?.completedValue || 0),
  }), { orders: 0, completed: 0, value: 0 }), [deals]);

  const open = (deal = null) => {
    setEditing(deal?._id || null);
    setAdResults([]);
    setAdQuery("");
    setForm(deal
      ? { ...deal, ad: deal.adId && typeof deal.adId === "object" ? deal.adId : null, adId: deal.adId?._id || deal.adId || null, dealPrice: deal.dealPrice ?? "", startsAt: toLocalInput(deal.startsAt), endsAt: toLocalInput(deal.endsAt) }
      : newDeal());
  };

  const findAdverts = async () => {
    try { setAdResults(await searchDealAdverts(adQuery)); } catch { setAdResults([]); }
  };

  const pickAdvert = (ad) => {
    setForm((f) => ({ ...f, adId: ad._id, ad }));
    setAdResults([]);
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form.adId) {
      Swal.fire("Choose an advert", "Search for the advert this deal is for.", "info");
      return;
    }
    const payload = {
      title: form.title, description: form.description, badge: form.badge, dealPrice: form.dealPrice,
      adId: form.adId, isActive: form.isActive, sortOrder: form.sortOrder,
      startsAt: new Date(form.startsAt).toISOString(), endsAt: new Date(form.endsAt).toISOString(),
    };
    try {
      setBusy(true);
      const res = editing ? await updateDeal(editing, payload) : await createDeal(payload);
      setForm(null);
      load();
      Swal.fire("Saved", res?.message || "Deal saved.", "success");
    } catch (err) {
      Swal.fire("Not saved", err?.response?.data?.message || err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (deal) => {
    try {
      await setDealActive(deal._id, !deal.isActive);
      load();
    } catch (err) {
      Swal.fire("Not changed", err?.response?.data?.message || err.message, "error");
    }
  };

  const remove = async (deal) => {
    const c = await Swal.fire({ title: "Remove this deal?", text: "It disappears from the homepage straight away. The advert itself is not changed.", icon: "warning", showCancelButton: true });
    if (!c.isConfirmed) return;
    try { await deleteDeal(deal._id); load(); } catch (err) { Swal.fire("Not removed", err?.response?.data?.message || err.message, "error"); }
  };

  const formDiscount = form ? discountFor(form.ad?.price, form.dealPrice) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-[#2E3192]/60">Website</p>
          <h1 className="mt-2 text-3xl font-black text-[#1c2454]">Weekly Deals</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-500">Choose an existing advert and set its deal price and dates. The advert's own picture and details are used, so nothing is uploaded twice. Buyers are charged the deal price while it runs, and the deal is removed automatically when it ends.</p>
        </div>
        <button type="button" disabled={!canWrite} onClick={() => open()} className="inline-flex items-center gap-2 rounded-xl bg-[#2E3192] px-4 py-2.5 font-bold text-white disabled:opacity-50"><Plus size={17} />Add Deal</button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-white p-4"><p className="text-xs font-bold uppercase text-slate-400">Orders at deal prices</p><p className="mt-1 text-2xl font-black text-[#1c2454]">{totals.orders}</p></div>
        <div className="rounded-2xl border bg-white p-4"><p className="text-xs font-bold uppercase text-slate-400">Completed sales</p><p className="mt-1 text-2xl font-black text-[#1c2454]">{totals.completed}</p></div>
        <div className="rounded-2xl border bg-white p-4"><p className="text-xs font-bold uppercase text-slate-400">Completed sales value</p><p className="mt-1 text-2xl font-black text-[#1c2454]">{formatMoney(totals.value)}</p></div>
      </div>

      {deals.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {deals.map((d) => {
            const [state, tone] = dealState(d);
            const ad = d.adId && typeof d.adId === "object" ? d.adId : null;
            const image = ad?.images?.[0] || d.image || "";
            const pricing = d.pricing;
            return (
              <div key={d._id} className="overflow-hidden rounded-3xl border bg-white shadow-sm">
                <div className="relative aspect-[16/9] bg-slate-100">
                  {image ? <img src={image} alt="" className="h-full w-full object-cover" /> : null}
                  {pricing ? <span className="absolute right-3 top-3 rounded-lg bg-[#E63946] px-2.5 py-1 text-xs font-black text-white">{pricing.discountPercent}% OFF</span> : null}
                </div>
                <div className="p-5">
                  <div className="flex items-center justify-between gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{state}</span>{d.badge ? <span className="text-xs font-bold text-[#7A5600]">{d.badge}</span> : null}</div>
                  <h2 className="mt-3 text-lg font-black text-[#1c2454]">{d.title || ad?.title || "Untitled deal"}</h2>
                  {ad ? <p className="text-xs text-slate-400">Advert: {ad.title} · {ad.ownerName}</p> : null}
                  {pricing ? (
                    <p className="mt-1 text-sm"><span className="text-slate-400 line-through">{formatMoney(pricing.originalPrice)}</span> <strong className="text-[#2E3192]">{formatMoney(pricing.dealPrice)}</strong> <span className="text-xs text-emerald-700">saves {formatMoney(pricing.savings)}</span></p>
                  ) : d.dealPrice != null ? <p className="mt-1 text-sm font-bold text-[#2E3192]">{formatMoney(d.dealPrice)}</p> : null}
                  <p className="mt-2 text-xs text-slate-500">{new Date(d.startsAt).toLocaleString("en-GB")} to {new Date(d.endsAt).toLocaleString("en-GB")}</p>
                  {d.warning ? <p className="mt-2 flex items-start gap-1 rounded-xl bg-amber-50 p-2 text-xs text-amber-800"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{d.warning}</p> : null}
                  <p className="mt-2 flex items-center gap-1 text-xs text-slate-600"><ShoppingBag size={13} />{d.stats?.orders || 0} order{d.stats?.orders === 1 ? "" : "s"} · {d.stats?.completed || 0} completed ({formatMoney(d.stats?.completedValue || 0)}) · {d.stats?.open || 0} open</p>
                  <div className="mt-4 flex gap-2">
                    <button type="button" disabled={!canWrite} onClick={() => open(d)} className="flex-1 rounded-xl border px-3 py-2 text-sm font-bold"><Edit3 size={14} className="mr-1 inline" />Edit</button>
                    <button type="button" disabled={!canWrite} onClick={() => toggle(d)} title={d.isActive ? "Hide" : "Show"} className="rounded-xl border px-3 py-2">{d.isActive ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                    <button type="button" disabled={!canWrite} onClick={() => remove(d)} title="Remove" className="rounded-xl border border-red-200 px-3 py-2 text-red-600"><Trash2 size={15} /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : <div className="rounded-3xl border bg-white p-8 text-center text-sm text-slate-500">No deals yet. The homepage section stays hidden until a deal is live.</div>}

      {form ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={save} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <h2 className="text-2xl font-black text-[#1c2454]">{editing ? "Edit Deal" : "Add Deal"}</h2>

            <div className="mt-5 rounded-2xl border bg-slate-50 p-4">
              <p className="text-sm font-semibold">1. Advert</p>
              {form.ad ? (
                <div className="mt-2 flex items-center gap-3 text-sm">
                  {form.ad.images?.[0] ? <img src={form.ad.images[0]} alt="" className="h-14 w-20 rounded-lg object-cover" /> : null}
                  <div className="min-w-0 flex-1"><p className="font-semibold">{form.ad.title}</p><p className="text-xs text-slate-500">Normal price {formatMoney(form.ad.price)}{form.ad.ownerName ? ` · ${form.ad.ownerName}` : ""}</p></div>
                  <button type="button" onClick={() => setForm({ ...form, ad: null, adId: null })} className="text-xs font-semibold text-[#2E3192] underline">Change</button>
                </div>
              ) : (
                <div className="mt-2 flex gap-2">
                  <input value={adQuery} onChange={(e) => setAdQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); findAdverts(); } }} placeholder="Search approved adverts by title" className="flex-1 rounded-xl border px-3 py-2 text-sm" />
                  <button type="button" onClick={findAdverts} className="rounded-xl border bg-white px-3 py-2 text-sm"><Search size={14} /></button>
                </div>
              )}
              {adResults.length ? (
                <ul className="mt-2 max-h-56 overflow-y-auto rounded-xl border bg-white text-sm">
                  {adResults.map((ad) => (
                    <li key={ad._id}>
                      <button type="button" onClick={() => pickAdvert(ad)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50">
                        {ad.images?.[0] ? <img src={ad.images[0]} alt="" className="h-10 w-14 rounded object-cover" /> : null}
                        <span className="min-w-0 flex-1">{ad.title} <span className="text-xs text-slate-400">{ad.city}{ad.price ? ` · ${formatMoney(ad.price)}` : ""}</span></span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="mt-2 text-xs text-slate-500">The deal uses this advert's picture, title and seller. If the seller updates the picture, the deal shows the new one.</p>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold">2. Deal price (MWK)
                <input required type="number" min="1" value={form.dealPrice} onChange={(e) => setForm({ ...form, dealPrice: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" />
                <span className="mt-1 block text-xs font-normal">
                  {formDiscount ? <span className="text-emerald-700">{formDiscount.percent}% off · buyers save {formatMoney(formDiscount.savings)}</span> : form.ad ? <span className="text-amber-700">Must be lower than {formatMoney(form.ad.price)}</span> : <span className="text-slate-400">Choose the advert first</span>}
                </span>
              </label>
              <label className="text-sm font-semibold">Badge<input maxLength={24} value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="text-sm font-semibold">3. Starts<input required type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="text-sm font-semibold">Ends<input required type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="text-sm font-semibold sm:col-span-2">Headline (optional, the advert title is used if empty)<input maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={form.ad?.title || ""} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="text-sm font-semibold sm:col-span-2">Short description (optional)<textarea rows="2" maxLength={240} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="text-sm font-semibold">Order (lower shows first)<input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="flex items-end gap-2 pb-2 text-sm font-semibold"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Deal switched on</label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} className="rounded-xl border px-4 py-2">Cancel</button>
              <button disabled={busy} className="rounded-xl bg-[#2E3192] px-5 py-2 font-bold text-white disabled:opacity-50">Save Deal</button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
};

export default WeeklyDeals;
