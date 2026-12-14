import { useCallback, useEffect, useRef, useState } from "react";
import { confirmationUrl } from "../lib/bitable";
import { request } from "../lib/api";
import { Mark } from "./SamoArt";

type Action = "query" | "status" | "confirm";

export function SamoConfirmation({ snapshot, subject }: { snapshot: { key: string; activityPeriodId: number; period: string }; subject: string }) {
  const [confirmed, setConfirmed] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef<Action | null>(null);
  const sequence = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const sync = useCallback(async (action: Action) => {
    if (pending.current && !(action === "confirm" && pending.current === "status")) return;
    const id = ++sequence.current;
    pending.current = action;
    setSaving(action === "confirm");
    try {
      const { data: status } = await request<{ data: { confirmed: boolean; queried: boolean } }>(confirmationUrl(), {
        action, 项目: "SAMO", 期次: String(snapshot.activityPeriodId), UID: snapshot.key,
      });
      if (!status?.queried || typeof status.confirmed !== "boolean" || (action === "confirm" && !status.confirmed)) throw new Error();
      if (id !== sequence.current) return;
      setConfirmed(status.confirmed);
      setError("");
      if (status.confirmed) dialog.current?.close?.();
    } catch {
      if (id !== sequence.current) return;
      dialog.current?.close?.();
      setError(action === "confirm" ? "未收到确认结果，请重新同步" : "确认状态暂不可用");
    } finally {
      if (id === sequence.current) {
        pending.current = null;
        setSaving(false);
      }
    }
  }, [snapshot.activityPeriodId, snapshot.key]);

  useEffect(() => {
    void sync("query");
    const refresh = () => {
      if (!document.hidden) void sync("status");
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
  }, [sync]);

  return (
    <footer className="samo-confirm">
      <div className="samo-action" aria-live="polite">
        {error ? <div className="samo-sync"><p role="alert">{error}</p><button onClick={() => void sync("query")}>重新同步</button></div>
          : confirmed === null ? <span>正在同步确认状态…</span>
          : confirmed ? <strong><Mark name="check"/>已确认</strong>
          : <button disabled={saving} onClick={() => {
            if (dialog.current?.showModal) dialog.current.showModal();
            else if (window.confirm(`确认 ${snapshot.period} 的${subject}？\n创作者UID ${snapshot.key}\n提交后无法在此页面撤销。`)) void sync("confirm");
          }}><Mark name="check"/>{saving ? "提交中…" : "确认数据"}</button>}
      </div>
      <dialog ref={dialog} aria-labelledby="samo-title">
        <h2 id="samo-title">确认本期数据？</h2>
        <p>{snapshot.period} · 创作者UID {snapshot.key}</p>
        <p>请核对本期{subject}。提交后无法在此页面撤销。</p>
        <div>
          <button disabled={saving} onClick={() => dialog.current?.close()}>返回核对</button>
          <button disabled={saving} onClick={() => void sync("confirm")}>{saving ? "提交中…" : "确认提交"}</button>
        </div>
      </dialog>
    </footer>
  );
}
