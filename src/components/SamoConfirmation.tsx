import { useCallback, useEffect, useRef, useState } from "react";
import { confirmationUrl } from "../lib/bitable";
import { request } from "../lib/api";
import { isDataConfirmationMonth } from "../lib/samoPeriod";
import { Mark } from "./SamoArt";

type Action = "query_daily" | "query_data" | "query_bonus" | "status" | "confirm_data" | "confirm_bonus";
type Status = { data_queries: number; bonus_queries: number; data_confirmed: boolean; bonus_confirmed: boolean };

export function SamoConfirmation({ snapshot, kind, subject }: { snapshot: { key: string; activityPeriodId: number; period: string }; kind: "data" | "bonus"; subject: string }) {
  const label = kind === "bonus" ? "奖金" : "数据";
  const canConfirm = useCallback(() => kind === "bonus" || isDataConfirmationMonth(snapshot.period), [kind, snapshot.period]);
  const [available, setAvailable] = useState(canConfirm);
  const initialQuery = useRef<Action>(kind === "bonus" ? "query_bonus" : available ? "query_data" : "query_daily");
  const started = useRef(false);
  const [confirmed, setConfirmed] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef<Action | null>(null);
  const sequence = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const sync = useCallback(async (action: Action) => {
    const submitting = action === "confirm_data" || action === "confirm_bonus";
    if (submitting && !canConfirm()) { setAvailable(false); return; }
    if (pending.current && !(submitting && pending.current === "status")) return;
    const id = ++sequence.current;
    pending.current = action;
    setSaving(submitting);
    try {
      const { data: status } = await request<{ data: Status }>(confirmationUrl(), {
        action, 项目: "SAMO", 期次: String(snapshot.activityPeriodId), UID: snapshot.key,
      });
      if (action === "query_daily") return;
      const done = kind === "bonus" ? status?.bonus_confirmed : status?.data_confirmed;
      const queries = kind === "bonus" ? status?.bonus_queries : status?.data_queries;
      if (!(queries > 0) || typeof done !== "boolean" || (submitting && !done)) throw new Error();
      if (id !== sequence.current) return;
      setConfirmed(done);
      setError("");
      if (done) dialog.current?.close?.();
    } catch {
      if (id !== sequence.current) return;
      dialog.current?.close?.();
      setError(submitting ? "未收到确认结果，请重新同步" : "确认状态暂不可用");
    } finally {
      if (id === sequence.current) {
        pending.current = null;
        setSaving(false);
      }
    }
  }, [snapshot.activityPeriodId, snapshot.key, kind, canConfirm]);

  useEffect(() => {
    // Only a new result counts. StrictMode, polls and retries must never increment counters.
    if (!started.current) {
      started.current = true;
      void sync(initialQuery.current);
    }
    if (initialQuery.current === "query_daily") return;
    const refresh = () => {
      if (document.hidden) return;
      const open = canConfirm();
      setAvailable(open);
      if (open) void sync("status");
    };
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [sync, canConfirm]);

  if (!available) return null;
  const submit = () => void sync(kind === "bonus" ? "confirm_bonus" : "confirm_data");
  return (
    <footer className="samo-confirm">
      <div className="samo-action" aria-live="polite">
        {error ? <div className="samo-sync"><p role="alert">{error}</p><button onClick={() => void sync("status")}>重新同步</button></div>
          : confirmed === null ? <span>正在同步确认状态…</span>
          : confirmed ? <strong><Mark name="check"/>{label}已确认</strong>
          : <button disabled={saving} onClick={() => {
            if (dialog.current?.showModal) dialog.current.showModal();
            else if (window.confirm(`确认 ${snapshot.period} 的${subject}？\n创作者UID ${snapshot.key}\n提交后无法在此页面撤销。`)) submit();
          }}><Mark name="check"/>{saving ? "提交中…" : `确认${label}`}</button>}
      </div>
      <dialog ref={dialog} aria-labelledby="samo-title">
        <h2 id="samo-title">确认本期{label}？</h2>
        <p>{snapshot.period} · 创作者UID {snapshot.key}</p>
        <p>请核对本期{subject}。提交后无法在此页面撤销。</p>
        <div>
          <button disabled={saving} onClick={() => dialog.current?.close()}>返回核对</button>
          <button disabled={saving} onClick={submit}>{saving ? "提交中…" : "确认提交"}</button>
        </div>
      </dialog>
    </footer>
  );
}
