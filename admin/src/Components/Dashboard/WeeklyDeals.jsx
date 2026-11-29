import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { Plus, Edit3, Trash2, Eye, EyeOff, Search, Upload } from "lucide-react";
import { useAdminAccess } from "../../AdminRoutes/AdminAccessContext.jsx";
import { createDeal, deleteDeal, listDeals, searchDealAdverts, updateDeal, uploadDealImage } from "../../api/adminOperationsApi.js";
import { formatMoney } from "../../utils/currency.js";

/*
 * Weekly Deals (revenue model spec, section 6). Deals show on the homepage between
 * their start and end dates and disappear on their own when they end.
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
  return { title: "", description: "", badge: "Weekly deal", dealPrice: "", adId: null, ad: null, image: "", linkUrl: "", startsAt: toLocalInput(start), endsAt: toLocalInput(start.getTime() + 7 * 86_400_000), isActive: true, sortOrder: 0 };
};

const dealState = (d) => {
  const now = Date.now();
  if (!d.isActive) return ["Hidden", "bg-slate-100 text-slate-500"];
  if (new Date(d.endsAt).getTime() <= now) return ["Ended", "bg-slate-100 text-slate-500"];
  if (new Date(d.startsAt).getTime() > now) return ["Scheduled", "bg-blue-50 text-blue-700"];
  return ["Live", "bg-emerald-50 text-emerald-700"];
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
    setForm((f) => ({ ...f, adId: ad._id, ad, title: f.title || ad.title, linkUrl: f.linkUrl || "" }));
    setAdResults([]);
  };

  const upload = async (file) => {
    if (!file) return;
    try {
      setBusy(true);
      const image = await uploadDealImage(file);
      setForm((f) => ({ ...f, image }));
    } catch (err) {
      Swal.fire("Upload failed", err?.response?.data?.message || err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    const payload = {
      title: form.title, description: form.description, badge: form.badge, dealPrice: form.dealPrice,
      adId: form.adId || null, image: form.image, linkUrl: form.linkUrl, isActive: form.isActive, sortOrder: form.sortOrder,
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
      await updateDeal(deal._id, { ...deal, adId: deal.adId?._id || deal.adId || null, isActive: !deal.isActive });
      load();
    } catch (err) {
      Swal.fire("Not changed", err?.response?.data?.message || err.message, "error");
    }
  };

  const remove = async (deal) => {
    const c = await Swal.fire({ title: "Remove this deal?", text: "It disappears from the homepage straight away.", icon: "warning", showCancelButton: true });
    if (!c.isConfirmed) return;
    try { await deleteDeal(deal._id); load(); } catch (err) { Swal.fire("Not removed", err?.response?.data?.message || err.message, "error"); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-[#2E3192]/60">Website</p>
          <h1 className="mt-2 text-3xl font-black text-[#1c2454]">Weekly Deals</h1>
          <p className="mt-2 text-sm text-slate-500">Deals show on the homepage between their start and end dates, and are removed automatically when they end.</p>
        </div>
        <button type="button" disabled={!canWrite} onClick={() => open()} className="inline-flex items-center gap-2 rounded-xl bg-[#2E3192] px-4 py-2.5 font-bold text-white disabled:opacity-50"><Plus size={17} />Add Deal</button>
      </div>

      {deals.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {deals.map((d) => {
            const [state, tone] = dealState(d);
            const image = d.image || d.adId?.images?.[0] || "";
            return (
              <div key={d._id} className="overflow-hidden rounded-3xl border bg-white shadow-sm">
                <div className="aspect-[16/9] bg-slate-100">{image ? <img src={image} alt="" className="h-full w-full object-cover" /> : null}</div>
                <div className="p-5">
                  <div className="flex items-center justify-between gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{state}</span>{d.badge ? <span className="text-xs font-bold text-[#7A5600]">{d.badge}</span> : null}</div>
                  <h2 className="mt-3 text-lg font-black text-[#1c2454]">{d.title}</h2>
                  {d.adId?.title ? <p className="text-xs text-slate-400">Advert: {d.adId.title}{d.adId.status !== "Approved" ? " (not approved, hidden)" : ""}</p> : null}
                  {d.dealPrice != null ? <p className="mt-1 font-bold text-[#2E3192]">{formatMoney(d.dealPrice)}</p> : null}
                  <p className="mt-2 text-xs text-slate-500">{new Date(d.startsAt).toLocaleString("en-GB")} to {new Date(d.endsAt).toLocaleString("en-GB")}</p>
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
              <p className="text-sm font-semibold">Advert (optional)</p>
              {form.ad ? (
                <div className="mt-2 flex items-center justify-between gap-2 text-sm"><span>{form.ad.title}{form.ad.price ? ` · ${formatMoney(form.ad.price)}` : ""}</span><button type="button" onClick={() => setForm({ ...form, ad: null, adId: null })} className="text-xs font-semibold text-red-600 underline">Remove</button></div>
              ) : (
                <div className="mt-2 flex gap-2">
                  <input value={adQuery} onChange={(e) => setAdQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); findAdverts(); } }} placeholder="Search approved adverts by title" className="flex-1 rounded-xl border px-3 py-2 text-sm" />
                  <button type="button" onClick={findAdverts} className="rounded-xl border bg-white px-3 py-2 text-sm"><Search size={14} /></button>
                </div>
              )}
              {adResults.length ? (
                <ul className="mt-2 max-h-48 overflow-y-auto rounded-xl border bg-white text-sm">
                  {adResults.map((ad) => <li key={ad._id}><button type="button" onClick={() => pickAdvert(ad)} className="w-full px-3 py-2 text-left hover:bg-slate-50">{ad.title} <span className="text-xs text-slate-400">{ad.city}{ad.price ? ` · ${formatMoney(ad.price)}` : ""}</span></button></li>)}
                </ul>
              ) : null}
              <p className="mt-2 text-xs text-slate-500">A deal linked to an advert opens that advert and uses its photo unless you upload one.</p>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold sm:col-span-2">Title<input required maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="text-sm font-semibold sm:col-span-2">Short description<textarea rows="2" maxLength={240} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="text-sm font-semibold">Badge<input maxLength={24} value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="text-sm font-semibold">Deal price (MWK, optional)<input type="number" min="0" value={form.dealPrice} onChange={(e) => setForm({ ...form, dealPrice: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="text-sm font-semibold">Starts<input required type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="text-sm font-semibold">Ends<input required type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="text-sm font-semibold sm:col-span-2">Link (optional, starts with / or https://)<input maxLength={300} value={form.linkUrl} onChange={(e) => setForm({ ...form, linkUrl: e.target.value })} placeholder="/category/electronics" className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <div className="text-sm font-semibold sm:col-span-2">Picture
                <div className="mt-1 flex items-center gap-3">
                  {form.image ? <img src={form.image} alt="" className="h-16 w-24 rounded-lg object-cover" /> : null}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 font-normal"><Upload size={14} />{busy ? "Uploading…" : form.image ? "Replace picture" : "Upload picture"}<input type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0])} /></label>
                  {form.image ? <button type="button" onClick={() => setForm({ ...form, image: "" })} className="text-xs text-red-600 underline">Remove</button> : null}
                </div>
              </div>
              <label className="text-sm font-semibold">Order (lower shows first)<input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} className="mt-1 w-full rounded-xl border px-3 py-2.5" /></label>
              <label className="flex items-end gap-2 pb-2 text-sm font-semibold"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Show on the homepage</label>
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
