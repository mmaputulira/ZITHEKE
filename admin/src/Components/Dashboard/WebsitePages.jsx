import React, { useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import { Bold, ExternalLink, Eye, Heading2, Heading3, Italic, Link2, List, ListOrdered, LoaderCircle, PencilLine, RotateCcw, Save } from "lucide-react";
import { getWebsitePages, restoreWebsitePage, saveWebsitePage } from "../../api/adminOperationsApi.js";
import { useAdminAccess } from "../../AdminRoutes/AdminAccessContext.jsx";
import RichText from "../Common/RichText.jsx";

const input = "w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-[#2E3192]/40 focus:ring-4 focus:ring-[#2E3192]/10 disabled:bg-gray-50";
const card = "rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5";
const WEBSITE = (import.meta.env.VITE_PUBLIC_SITE_URL || "https://zitheke.com").replace(/\/+$/, "");

const same = (a, b) => a && b && a.title === b.title && (a.intro || "") === (b.intro || "") && a.body === b.body;

// Formatting buttons. Each one wraps the selected text or starts the selected lines.
const TOOLS = [
  { key: "h2", label: "Heading", icon: Heading2, line: "## " },
  { key: "h3", label: "Sub-heading", icon: Heading3, line: "### " },
  { key: "bold", label: "Bold", icon: Bold, wrap: ["**", "**"], sample: "bold text" },
  { key: "italic", label: "Italic", icon: Italic, wrap: ["*", "*"], sample: "italic text" },
  { key: "ul", label: "Bullet list", icon: List, line: "- " },
  { key: "ol", label: "Numbered list", icon: ListOrdered, line: "1. " },
  { key: "link", label: "Link", icon: Link2, link: true },
];

function Toolbar({ textareaRef, value, onChange, disabled }) {
  const apply = async (tool) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end);
    let next = value;
    let caretStart = start;
    let caretEnd = end;

    if (tool.wrap) {
      const text = selected || tool.sample;
      next = value.slice(0, start) + tool.wrap[0] + text + tool.wrap[1] + value.slice(end);
      caretStart = start + tool.wrap[0].length;
      caretEnd = caretStart + text.length;
    } else if (tool.line) {
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const block = value.slice(lineStart, end);
      const prefixed = block
        .split("\n")
        .map((line) => (line.trim() ? tool.line + line.replace(/^(#{2,3}\s+|[-*]\s+|\d+[.)]\s+)/, "") : line))
        .join("\n");
      next = value.slice(0, lineStart) + (prefixed || tool.line) + value.slice(end);
      caretStart = lineStart;
      caretEnd = lineStart + (prefixed || tool.line).length;
    } else if (tool.link) {
      const { value: url } = await Swal.fire({
        title: "Add a link",
        input: "text",
        inputLabel: "Web address",
        inputPlaceholder: "https://… or /contact",
        showCancelButton: true,
        confirmButtonColor: "#2E3192",
        inputValidator: (v) => (!/^(\/(?!\/)|https?:\/\/|mailto:|tel:)\S+$/i.test(String(v || "").trim()) ? "Start with https://, /, mailto: or tel:" : undefined),
      });
      if (!url) return;
      const text = selected || "link text";
      const piece = `[${text}](${url.trim()})`;
      next = value.slice(0, start) + piece + value.slice(end);
      caretStart = start + 1;
      caretEnd = caretStart + text.length;
    }
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caretStart, caretEnd);
    });
  };

  return (
    <div className="flex flex-wrap gap-1 rounded-t-xl border border-b-0 border-gray-200 bg-[#F8FAFF] p-1.5">
      {TOOLS.map((tool) => (
        <button key={tool.key} type="button" disabled={disabled} title={tool.label} aria-label={tool.label} onClick={() => apply(tool)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#2E3192] hover:bg-white disabled:opacity-40">
          <tool.icon size={15} /> <span className="hidden sm:inline">{tool.label}</span>
        </button>
      ))}
    </div>
  );
}

export default function WebsitePages() {
  const { can } = useAdminAccess();
  const canEdit = can("site.write");
  const [pages, setPages] = useState([]);
  const [active, setActive] = useState("about");
  const [draft, setDraft] = useState(null);
  const [view, setView] = useState("edit");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const bodyRef = useRef(null);

  useEffect(() => {
    getWebsitePages()
      .then((data) => setPages(data.pages || []))
      .catch((e) => setError(e.response?.data?.message || "Unable to load the website pages."));
  }, []);

  const current = useMemo(() => pages.find((p) => p.slug === active), [pages, active]);
  useEffect(() => {
    if (current) setDraft({ title: current.title, intro: current.intro || "", body: current.body });
  }, [current]);

  const dirty = draft && current && !same(draft, current);

  const switchPage = async (slug) => {
    if (slug === active) return;
    if (dirty) {
      const answer = await Swal.fire({ icon: "warning", title: "Leave without publishing?", text: "Your changes to this page are not published yet.", showCancelButton: true, confirmButtonText: "Leave page", cancelButtonText: "Stay", confirmButtonColor: "#2E3192" });
      if (!answer.isConfirmed) return;
    }
    setError("");
    setView("edit");
    setActive(slug);
  };

  const replacePage = (page) => setPages((rows) => rows.map((row) => (row.slug === page.slug ? page : row)));

  const publish = async () => {
    setSaving(true); setError("");
    try {
      const data = await saveWebsitePage(active, draft);
      replacePage(data.page);
      Swal.fire({ toast: true, position: "top-end", timer: 2600, showConfirmButton: false, icon: "success", title: data.message || "Page published" });
    } catch (e) {
      setError(e.response?.data?.message || "Unable to publish the page.");
    } finally { setSaving(false); }
  };

  const restore = async () => {
    const answer = await Swal.fire({ icon: "question", title: `Bring back the original ${current?.label}?`, text: "The website goes back to the wording this page had before it was edited. Your edits are removed.", showCancelButton: true, confirmButtonText: "Restore original", confirmButtonColor: "#2E3192" });
    if (!answer.isConfirmed) return;
    setSaving(true); setError("");
    try {
      const data = await restoreWebsitePage(active);
      replacePage(data.page);
      Swal.fire({ toast: true, position: "top-end", timer: 2200, showConfirmButton: false, icon: "success", title: "Original restored" });
    } catch (e) {
      setError(e.response?.data?.message || "Unable to restore the page.");
    } finally { setSaving(false); }
  };

  if (!pages.length) return <div className="flex items-center gap-2 p-6 text-gray-500">{error ? <p role="alert" className="text-red-600">{error}</p> : <><LoaderCircle className="h-4 w-4 animate-spin" /> Loading pages…</>}</div>;

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-24">
      <header>
        <h1 className="text-2xl font-bold text-[#2E3192] sm:text-3xl">Website pages</h1>
        <p className="mt-1 text-sm text-gray-500">Edit About Us, Privacy Policy, Terms & Conditions and Contact Support. Press <strong>Publish</strong> and the website shows the new wording within a minute.</p>
      </header>

      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Pages">
        {pages.map((page) => (
          <button key={page.slug} type="button" onClick={() => switchPage(page.slug)} className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${page.slug === active ? "bg-[#2E3192] text-white shadow" : "border border-[#D8DEFF] bg-white text-[#2E3192] hover:bg-[#EEF2FF]"}`}>
            {page.label}{page.edited ? " •" : ""}
          </button>
        ))}
      </nav>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {draft && current && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500">
            <span>
              {current.edited
                ? `Last published ${new Date(current.updatedAt).toLocaleString()}${current.updatedBy ? ` by ${current.updatedBy}` : ""}.`
                : "Showing the original wording. It has not been edited yet."}
            </span>
            <a href={`${WEBSITE}${current.path}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#2E3192] hover:underline">
              Open on website <ExternalLink size={13} />
            </a>
          </div>

          <section className={card}>
            <label className="block space-y-1 text-xs font-medium text-gray-600">
              <span>Page title</span>
              <input disabled={!canEdit} maxLength={120} className={input} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </label>
            <label className="mt-3 block space-y-1 text-xs font-medium text-gray-600">
              <span>Short introduction (under the title, also used by Google as the page description)</span>
              <textarea disabled={!canEdit} rows={2} maxLength={600} className={input} value={draft.intro} onChange={(e) => setDraft({ ...draft, intro: e.target.value })} />
            </label>
          </section>

          <section className={card}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-semibold text-[#1A1D64]">Page text</h2>
              <div className="flex rounded-xl border border-gray-200 p-0.5 text-xs font-semibold">
                <button type="button" onClick={() => setView("edit")} className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 ${view === "edit" ? "bg-[#2E3192] text-white" : "text-gray-600"}`}><PencilLine size={14} /> Write</button>
                <button type="button" onClick={() => setView("preview")} className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 ${view === "preview" ? "bg-[#2E3192] text-white" : "text-gray-600"}`}><Eye size={14} /> Preview</button>
              </div>
            </div>
            {view === "edit" ? (
              <>
                {canEdit && <Toolbar textareaRef={bodyRef} value={draft.body} onChange={(body) => setDraft({ ...draft, body })} disabled={!canEdit} />}
                <textarea ref={bodyRef} disabled={!canEdit} rows={22} className={`${input} ${canEdit ? "rounded-t-none" : ""} font-mono text-[13px] leading-6`} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
                <p className="mt-2 text-xs leading-5 text-gray-400">
                  Select text and use the buttons, or type: <code>## Heading</code>, <code>### Sub-heading</code>, <code>- bullet</code>, <code>1. numbered</code>, <code>**bold**</code>, <code>*italic*</code>, <code>[link text](https://…)</code>. Leave an empty line between paragraphs.
                  {active === "contact" ? " On Contact Support, each “### Heading” becomes a card (for example ### Email Support, ### Phone, ### Office Address). The message form stays below the cards." : ""}
                </p>
              </>
            ) : (
              <div className="rounded-xl border border-gray-100 bg-[#F8FAFF] p-5 sm:p-8">
                <h1 className="mb-2 text-2xl font-bold text-[#2E3192] sm:text-3xl">{draft.title}</h1>
                {draft.intro ? <p className="mb-6 text-gray-600">{draft.intro}</p> : null}
                <RichText source={draft.body} />
              </div>
            )}
          </section>

          {canEdit && (
            <div className="sticky bottom-4 z-10 flex flex-wrap justify-end gap-2">
              {current.edited && (
                <button type="button" disabled={saving} onClick={restore} className="inline-flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-600 shadow hover:bg-gray-50 disabled:opacity-60">
                  <RotateCcw size={16} /> Restore original
                </button>
              )}
              {dirty && (
                <button type="button" disabled={saving} onClick={() => setDraft({ title: current.title, intro: current.intro || "", body: current.body })} className="inline-flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-600 shadow hover:bg-gray-50 disabled:opacity-60">
                  Discard changes
                </button>
              )}
              <button type="button" disabled={saving || !dirty} onClick={publish} className="inline-flex items-center gap-2 rounded-2xl bg-[#2E3192] px-6 py-3 text-sm font-semibold text-white shadow-xl hover:bg-[#242678] disabled:opacity-60">
                {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save size={16} />} {saving ? "Publishing…" : dirty ? "Publish" : "Published"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
