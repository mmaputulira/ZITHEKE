import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { RefreshCw, Crown, Rocket, Users, Repeat } from "lucide-react";
import { getRevenueModelReport } from "../../api/adminOperationsApi.js";
import { formatMoney } from "../../utils/currency.js";

/*
 * Revenue by Service (revenue model spec, section 7): Seller Subscription and
 * Boost an Ad are reported separately. Only confirmed (paid) payments count.
 */
const SERIES = { subscription: { label: "Seller subscriptions", color: "#4A4FC4" }, boost: { label: "Advert boosts", color: "#D18A00" } };
const RANGES = [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["365", "Last 12 months"]];

const Stat = ({ label, value, hint, icon: Icon }) => (
  <div className="rounded-2xl border bg-white p-4 shadow-sm">
    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400">{Icon ? <Icon size={14} /> : null}{label}</div>
    <p className="mt-2 text-2xl font-black text-[#1c2454]">{value}</p>
    {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
  </div>
);

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((sum, p) => sum + Number(p.value || 0), 0);
  return (
    <div className="rounded-xl border bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-bold text-[#1c2454]">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="mt-1 flex items-center gap-2 text-slate-600">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
          {SERIES[p.dataKey]?.label}: <strong className="text-[#1c2454]">{formatMoney(p.value)}</strong>
        </p>
      ))}
      <p className="mt-1 border-t pt-1 text-slate-600">Total: <strong className="text-[#1c2454]">{formatMoney(total)}</strong></p>
    </div>
  );
};

const RevenueByService = () => {
  const [days, setDays] = useState("30");
  const [groupBy, setGroupBy] = useState("day");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setReport(await getRevenueModelReport({ days, groupBy }));
      setError("");
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to load the report.");
    } finally {
      setLoading(false);
    }
  }, [days, groupBy]);

  useEffect(() => { load(); }, [load]);

  const totals = report?.totals;
  const sellers = report?.sellers;
  const services = report?.services;
  const byPackage = useMemo(() => report?.byPackage || [], [report]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-[#2E3192]/60">Revenue model</p>
          <h1 className="mt-2 text-3xl font-black text-[#1c2454]">Revenue by Service</h1>
          <p className="mt-2 text-sm text-slate-500">Seller subscriptions and advert boosts, reported separately. Confirmed payments only, by the date they were paid.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={days} onChange={(e) => setDays(e.target.value)} className="rounded-xl border bg-white px-3 py-2 text-sm">
            {RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} className="rounded-xl border bg-white px-3 py-2 text-sm">
            <option value="day">By day</option><option value="week">By week</option><option value="month">By month</option>
          </select>
          <button type="button" onClick={load} className="inline-flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm font-semibold"><RefreshCw size={14} className={loading ? "animate-spin" : ""} />Refresh</button>
        </div>
      </div>

      {error ? <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div> : null}

      {report ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={Crown} label="Subscription revenue" value={formatMoney(totals.subscription.revenue)} hint={`${totals.subscription.payments} payment${totals.subscription.payments === 1 ? "" : "s"}`} />
            <Stat icon={Rocket} label="Boost revenue" value={formatMoney(totals.boost.revenue)} hint={`${totals.boost.payments} payment${totals.boost.payments === 1 ? "" : "s"}`} />
            <Stat label="Total revenue" value={formatMoney(totals.total.revenue)} hint={`${totals.total.payments} confirmed payments`} />
            <Stat icon={Users} label="Subscribed sellers" value={`${sellers.subscribedSellers} of ${sellers.totalSellers}`} hint={`${sellers.nonSubscribedSellers} sellers without a subscription`} />
          </div>

          <div className="rounded-3xl border bg-white p-5 shadow-sm">
            <h2 className="text-lg font-black text-[#1c2454]">Revenue over time</h2>
            {report.timeline.length ? (
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.timeline} barCategoryGap="20%">
                    <CartesianGrid vertical={false} stroke="#EEF1F6" />
                    <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={{ stroke: "#CBD5E1" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={false} width={70} tickFormatter={(v) => Number(v).toLocaleString("en-GB")} />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: "#F1F5F9" }} />
                    <Legend formatter={(key) => <span className="text-xs text-slate-600">{SERIES[key]?.label}</span>} />
                    <Bar dataKey="subscription" stackId="rev" fill={SERIES.subscription.color} stroke="#fff" strokeWidth={2} />
                    <Bar dataKey="boost" stackId="rev" fill={SERIES.boost.color} stroke="#fff" strokeWidth={2} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="mt-3 text-sm text-slate-500">No confirmed payments in this period.</p>}
            {report.timeline.length ? (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-[#2E3192]">Show as a table</summary>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs uppercase text-slate-400"><tr><th className="py-2">Period</th><th>Subscriptions</th><th>Boosts</th><th>Total</th></tr></thead>
                    <tbody>{report.timeline.map((r) => <tr key={r.period} className="border-t"><td className="py-2">{r.period}</td><td>{formatMoney(r.subscription)}</td><td>{formatMoney(r.boost)}</td><td className="font-semibold">{formatMoney(r.subscription + r.boost)}</td></tr>)}</tbody>
                  </table>
                </div>
              </details>
            ) : null}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-3xl border bg-white p-5 shadow-sm">
              <h2 className="text-lg font-black text-[#1c2454]">Revenue by package</h2>
              {byPackage.length ? (
                <table className="mt-3 w-full text-left text-sm">
                  <thead className="text-xs uppercase text-slate-400"><tr><th className="py-2">Package</th><th>Service</th><th>Payments</th><th>Revenue</th></tr></thead>
                  <tbody>{byPackage.map((r, i) => <tr key={`${r.service}-${r.planId || i}`} className="border-t"><td className="py-2 font-semibold">{r.name}</td><td>{SERIES[r.service]?.label}</td><td>{r.payments}</td><td>{formatMoney(r.revenue)}</td></tr>)}</tbody>
                </table>
              ) : <p className="mt-3 text-sm text-slate-500">No package sales in this period.</p>}
            </div>

            <div className="rounded-3xl border bg-white p-5 shadow-sm">
              <h2 className="text-lg font-black text-[#1c2454]">Services right now</h2>
              <table className="mt-3 w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-400"><tr><th className="py-2">Service</th><th>Active</th><th>Expired</th><th>Pending</th><th>Upgraded</th></tr></thead>
                <tbody>
                  {["subscription", "boost"].map((k) => (
                    <tr key={k} className="border-t"><td className="py-2 font-semibold">{SERIES[k].label}</td><td>{services[k].active}</td><td>{services[k].expired}</td><td>{services[k].pending}</td><td>{services[k].upgraded}</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Adverts boosted now</p><p className="text-lg font-black text-[#1c2454]">{sellers.boostedAdverts}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Sellers boosting now</p><p className="text-lg font-black text-[#1c2454]">{sellers.sellersBoosting}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Sellers using both</p><p className="text-lg font-black text-[#1c2454]">{sellers.sellersUsingBoth}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="flex items-center gap-1 text-xs text-slate-500"><Repeat size={12} />Renewal rate</p><p className="text-sm font-bold text-[#1c2454]">Subscriptions {report.renewal.subscription.rate}% · Boosts {report.renewal.boost.rate}%</p></div>
              </div>
              <p className="mt-2 text-xs text-slate-400">Renewal rate: share of sellers (subscriptions) or adverts (boosts) that bought the service more than once, all time.</p>
            </div>
          </div>

          <div className="rounded-3xl border bg-white p-5 shadow-sm">
            <h2 className="text-lg font-black text-[#1c2454]">Top paying sellers in this period</h2>
            {report.topSpenders.length ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-slate-400"><tr><th className="py-2">Seller</th><th>Subscriptions</th><th>Boosts</th><th>Total</th><th>Payments</th></tr></thead>
                  <tbody>{report.topSpenders.map((r) => <tr key={String(r.userId)} className="border-t"><td className="py-2"><p className="font-semibold">{r.name}</p><p className="text-xs text-slate-400">{r.email}</p></td><td>{formatMoney(r.subscriptionSpend)}</td><td>{formatMoney(r.boostSpend)}</td><td className="font-semibold">{formatMoney(r.total)}</td><td>{r.payments}</td></tr>)}</tbody>
                </table>
              </div>
            ) : <p className="mt-3 text-sm text-slate-500">No paying sellers in this period.</p>}
          </div>
        </>
      ) : loading ? <div className="h-64 animate-pulse rounded-3xl border bg-white" /> : null}
    </div>
  );
};

export default RevenueByService;
