"use client";

import { useEffect, useState } from "react";

type Status = "checking" | "ready" | "waking" | "offline";

// a ready answer is trusted for this long, so moving around the console does not ask again
const READY_FOR_MS = 10 * 60 * 1000;
const READY_KEY = "docengine-worker-ready-at";
// while the free server wakes up, ask again every few seconds, then give up
const RETRY_EVERY_MS = 10 * 1000;
const MAX_TRIES = 12;

const LABELS: Record<Status, string> = {
  checking: "PDF renderer",
  ready: "PDF renderer",
  waking: "PDF renderer waking up",
  offline: "Renderer offline, retry",
};

const HINTS: Record<Status, string> = {
  checking: "Checking that the pdf renderer answers",
  ready: "The pdf renderer is running",
  waking: "The free server sleeps when idle. The first pdf can take about a minute",
  offline: "The pdf renderer did not answer. Click to check again",
};

// the old terminal spinner, one character turning while we wait
const SPINNER = ["|", "/", "-", "\\"];

// a small monospace marker like a boot log: a turning line while busy, "ok" when ready, "!" when down
function StatusMarker({ status }: { status: Status }) {
  const busy = status === "checking" || status === "waking";
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (!busy) return;
    // people who turn off motion get a still dash instead
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setFrame((value) => (value + 1) % SPINNER.length), 120);
    return () => clearInterval(timer);
  }, [busy]);

  const text = busy ? SPINNER[frame] : status === "ready" ? "ok" : "!";
  const color = status === "ready" ? "text-emerald-600 dark:text-emerald-400" : status === "offline" ? "text-red-500" : "text-muted";

  return (
    <span aria-hidden="true" className={`w-4 shrink-0 text-center font-mono text-[10px] font-semibold leading-none ${color}`}>
      {text}
    </span>
  );
}

async function askWorker() {
  try {
    const response = await fetch("/api/worker-status", { cache: "no-store" });
    const body = await response.json();
    return body.online === true;
  } catch {
    return false;
  }
}

// a small sidebar row showing whether the pdf worker is up. it checks once, keeps asking only
// while the server is waking, and stops as soon as it answers
export default function WorkerStatus() {
  const [status, setStatus] = useState<Status>("checking");
  // bumped by the retry button to start checking again
  const [round, setRound] = useState(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const check = async (tries: number) => {
      // checked recently in this tab: no need to ask the server again
      try {
        const readyAt = Number(sessionStorage.getItem(READY_KEY));
        if (readyAt && Date.now() - readyAt < READY_FOR_MS) {
          setStatus("ready");
          return;
        }
      } catch {}

      const online = await askWorker();
      if (stopped) return;

      if (online) {
        setStatus("ready");
        try {
          sessionStorage.setItem(READY_KEY, String(Date.now()));
        } catch {}
        return;
      }
      if (tries + 1 >= MAX_TRIES) {
        setStatus("offline");
        return;
      }
      setStatus("waking");
      timer = setTimeout(() => check(tries + 1), RETRY_EVERY_MS);
    };

    check(0);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [round]);

  const content = (
    <>
      <StatusMarker status={status} />
      <span className="app-sidebar-label flex-1 min-w-0 truncate text-left">{LABELS[status]}</span>
    </>
  );

  const className = "h-8 w-full flex items-center gap-3 px-2.5 rounded-md text-[11px] text-muted whitespace-nowrap";

  if (status === "offline") {
    return (
      <button
        type="button"
        title={HINTS.offline}
        onClick={() => {
          setStatus("checking");
          setRound((value) => value + 1);
        }}
        className={`${className} hover:text-primary hover:bg-surface-subtle/60 cursor-pointer transition-colors`}
      >
        {content}
      </button>
    );
  }

  return (
    <div role="status" title={HINTS[status]} className={className}>
      {content}
    </div>
  );
}
