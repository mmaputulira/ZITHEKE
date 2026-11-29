import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { RotateCcw, Save, Search } from "lucide-react";
import { useAdminAccess } from "../../AdminRoutes/AdminAccessContext.jsx";
import { getRankingSettings, previewRanking, saveRankingSettings } from "../../api/adminOperationsApi.js";
import { formatMoney } from "../../utils/currency.js";

/*
 * Promotion Ranking (revenue model spec, section 5). Management sets how much each
 * factor counts when listings are ordered. A subscription never marks an advert as
 * boosted; only a boost bought for that advert gives the boost lift.
 */
const GROUPS = [
  { title: "Advert boost (this advert only)", keys: ["boostActive", "boostPackage", "boostAmount"] },
  { title: "Seller subscription (seller level)", keys: ["subscriptionActive", "subscriptionTier"] },
  { title: "Buyer and listing", keys: ["relevance", "quality", "recency", "unavailablePenalty"] },
];

const HELP = {
  boostActive: "Points for an advert with a running paid boost.",
  boostPackage: "Points per package level (Starter 1, Standard 2, Plus 3, Max 4).",
  boostAmount: "Points per MWK 1,000 paid for the boost.",
  subscriptionActive: "Points for every advert of a seller with an active paid subscription.",
  subscriptionTier: "Points per subscription tier level.",
  relevance: "Points when the title matches the buyer's search words.",
  quality: "Up to this many points for photos, description and price.",
  recency: "Up to this many points for new adverts, fading over the freshness period.",
  unavailablePenalty: "Points taken away from reserved adverts, so they are never promoted.",
};

const PromotionRanking = () => {
  const { can } = useAdminAccess();
  const canWrite = can("plans.write");
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [placement, setPlacement] = useState("homepage");
  const [q, setQ] = useState("");
  const [preview, setPreview] = useState([]);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    getRankingSettings()
      .then((res) => { setData(res); setForm(res.settings); })
      .catch((err) => Swal.fire("Not loaded", err?.response?.data?.message || err.message, "error"));
  }, []);

  const runPreview = async () => {
    try {
      setPreviewLoading(true);
      setPreview(await previewRanking({ placement, q }));
    } catch (err) {
      Swal.fire("Preview failed", err?.response?.data?.message || err.message, "error");
    } finally {
      setPreviewLoading(false);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { runPreview(); }, [placement]);

  const setWeight = (key, value) => setForm((f) => ({ ...f, weights: { ...f.weights, [key]: value } }));

  const save = async () => {
    try {
      setSaving(true);
      const res = await saveRankingSettings(form);
      setForm(res.settings);
      setData((d) => ({ ...d, settings: res.settings, updatedAt: res.updatedAt, updatedBy: res.updatedBy }));
      Swal.fire("Saved", res.message || "Ranking saved.", "success");
      runPreview();
    } catch (err) {
      Swal.fire("Not saved", err?.response?.data?.message || err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (!form || !data) return <div className="h-64 animate-pulse rounded-3xl border bg-white" />;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.2em] text-[#2E3192]/60">Commercial Controls</p>
        <h1 className="mt-2 text-3xl font-black text-[#1c2454]">Promotion Ranking</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-500">Set how much each factor counts when adverts are ordered on the homepage, category pages and search. Changes apply within a minute, with no code deployment.</p>
        {data.updatedAt ? <p className="mt-1 text-xs text-slate-400">Last changed {new Date(data.updatedAt).toLocaleString("en-GB")}{data.updatedBy ? ` by ${data.updatedBy}` : ""}</p> : <p className="mt-1 text-xs text-slate-400">Using the default weights.</p>}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {GROUPS.map((group) => (
          <div key={group.title} className="rounded-3xl border bg-white p-5 shadow-sm">
            <h2 className="font-black text-[#1c2454]">{group.title}</h2>
            <div className="mt-3 space-y-4">
              {group.keys.map((key) => (
                <label key={key} className="block text-sm">
                  <span className="flex items-center justify-between font-semibold text-[#1c2454]">
                    {data.labels?.[key] || key}
                    <span className="text-xs font-normal text-slate-400">Default {data.defaults.weights[key]}</span>
                  </span>
                  <input type="number" min="0" max={data.maxWeight} step="0.5" disabled={!canWrite} value={form.weights[key]} onChange={(e) => setWeight(key, e.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
                  <span className="mt-1 block text-xs text-slate-500">{HELP[key]}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-3xl border bg-white p-5 shadow-sm">
        <label className="text-sm font-semibold text-[#1c2454]">Freshness period (days)
          <input type="number" min="1" max="365" disabled={!canWrite} value={form.recencyDays} onChange={(e) => setForm((f) => ({ ...f, recencyDays: e.target.value }))} className="mt-1 block w-40 rounded-xl border px-3 py-2" />
        </label>
        <div className="ml-auto flex gap-2">
          <button type="button" disabled={!canWrite} onClick={() => setForm({ ...data.defaults, weights: { ...data.defaults.weights } })} className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-50"><RotateCcw size={15} />Restore defaults</button>
          <button type="button" disabled={!canWrite || saving} onClick={save} className="inline-flex items-center gap-2 rounded-xl bg-[#2E3192] px-5 py-2 text-sm font-bold text-white disabled:opacity-50"><Save size={15} />{saving ? "Saving…" : "Save ranking"}</button>
        </div>
      </div>

      <div className="rounded-3xl border bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-lg font-black text-[#1c2454]">Preview (saved weights)</h2>
            <p className="text-sm text-slate-500">The first 15 adverts buyers see for a placement.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select value={placement} onChange={(e) => setPlacement(e.target.value)} className="rounded-xl border px-3 py-2 text-sm">
              <option value="homepage">Homepage</option><option value="category">Category pages</option><option value="search">Search results</option>
            </select>
            <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && runPreview()} placeholder="Search words (optional)" className="rounded-xl border px-3 py-2 text-sm" />
            <button type="button" onClick={runPreview} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold"><Search size={14} />Preview</button>
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400"><tr><th className="py-2">#</th><th>Advert</th><th>Seller</th><th>Boost</th><th>Premium Seller</th><th className="text-right">Score</th></tr></thead>
            <tbody>
              {previewLoading ? <tr><td colSpan="6" className="py-6 text-center text-slate-400">Loading…</td></tr> : preview.map((ad, i) => (
                <tr key={ad._id} className="border-t">
                  <td className="py-2 text-slate-400">{i + 1}</td>
                  <td><p className="font-semibold text-[#1c2454]">{ad.title}</p><p className="text-xs text-slate-400">{ad.category}{ad.price ? ` · ${formatMoney(ad.price)}` : ""}</p></td>
                  <td>{ad.ownerName}</td>
                  <td>{ad.promotion?.isBoosted ? <span className="rounded-full bg-[#FFF7E2] px-2 py-0.5 text-xs font-bold text-[#7A5600]">{ad.boostPackageName || "Boosted"}</span> : "—"}</td>
                  <td>{ad.promotion?.premiumSeller ? "Yes" : "—"}</td>
                  <td className="text-right font-mono">{Number(ad.promoScore || 0).toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default PromotionRanking;
