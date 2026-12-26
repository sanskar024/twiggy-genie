import { useState, useEffect, useRef, useImperativeHandle, type Ref } from "react";
import { Mic, MicOff, Volume2 } from "lucide-react";
import type { Dish } from "./client";
type Speech = {
  lang: string;
  start(): void;
  abort(): void;
  onend: () => void;
  onresult: (e: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: () => void;
};
type Recognition = new () => Speech;
export function Voice({
  ref,
  write,
  last,
}: {
  ref: Ref<{ stop(): void }>;
  write: (v: string) => void;
  last: string;
}) {
  const [supported, enable] = useState(false),
    [audio, sound] = useState(false);
  const active = useRef<Speech | null>(null);
  const [listening, setListening] = useState(false);
  function stop() {
    const input = active.current;
    if (!input) return;
    // Ignore any events queued by the previous recognition session.
    active.current = null;
    setListening(false);
    input.abort();
  }
  useImperativeHandle(ref, () => ({ stop }), []);
  const recognition = () => {
    const w = window as Window & {
      SpeechRecognition?: Recognition;
      webkitSpeechRecognition?: Recognition;
    };
    return w.SpeechRecognition || w.webkitSpeechRecognition;
  };
  useEffect(() => {
    enable(!!recognition());
    sound("speechSynthesis" in window);
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, []);
  function listen() {
    if (active.current) return stop();
    const MicInput = recognition();
    if (!MicInput) return;
    const input = new MicInput();
    input.lang = "en-IN";
    active.current = input;
    setListening(true);
    input.onresult = (e) => {
      if (active.current !== input) return;
      stop();
      write(e.results[0][0].transcript);
    };
    input.onend = () => {
      if (active.current !== input) return;
      active.current = null;
      setListening(false);
    };
    input.onerror = () => {
      if (active.current !== input) return;
      stop();
      alert("Voice input unavailable. Type your request instead.");
    };
    try {
      input.start();
    } catch {
      input.onerror();
    }
  }
  return (
    <>
      {supported && (
        <button
          aria-label={listening ? "Stop dictation" : "Dictate message"}
          aria-pressed={listening}
          type="button"
          onClick={listen}
        >
          {listening ? <MicOff size={18} /> : <Mic size={18} />}
        </button>
      )}
      {audio && last && (
        <button
          type="button"
          aria-label="Read reply aloud"
          onClick={() => {
            stop();
            speechSynthesis.cancel();
            const msg = new SpeechSynthesisUtterance(last);
            msg.lang = "en-IN";
            speechSynthesis.speak(msg);
          }}
        >
          <Volume2 size={18} />
        </button>
      )}
    </>
  );
}
type Bag = { menu?: Dish[]; items: Dish[]; total: number; version: number };
export function Share({ guest, initialCode }: { guest: boolean; initialCode: string }) {
  const [code, change] = useState(initialCode),
    [invite, show] = useState(""),
    [bag, set] = useState<Bag>(),
    [error, warn] = useState("");
  async function call(op: string, data: Record<string, unknown> = {}) {
    try {
      const r = await fetch("/api/features/share", {
        method: "POST",
        headers: { "Content-type": "application/json", "x-twiggy": "1" },
        body: JSON.stringify({ code, op, ...data }),
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.detail);
      warn("");
      if (op === "create" || op === "revoke") show(result.code || "");
      else if (op === "edit") await call("read");
      else set(result);
    } catch (e) {
      warn((e as Error).message);
      if (op === "read") set(undefined);
    }
  }
  useEffect(() => {
    if (!bag) return;
    const t = setInterval(() => call("read"), 4000);
    return () => clearInterval(t);
  }, [bag, code]);
  return (
    <>
      <p>
        Invite someone to add dishes or change quantities for 15 minutes. Only you can check
        out.
      </p>
      {guest ? (
        <p>Sign in to create an invitation.</p>
      ) : (
        <>
          <button className="primary" onClick={() => call("create")}>
            Create invite link
          </button>
          {invite && (
            <label>
              Share this link
              <input readOnly onFocus={(e) => e.target.select()}
                value={location.origin + "/#invite=" + invite} />
              <button onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.origin + "/#invite=" + invite);
                  warn("Link copied.");
                } catch { warn("Select the link and copy it manually."); }
              }}>Copy link</button>
            </label>
          )}
          <button onClick={() => call("revoke")}>Revoke access</button>
        </>
      )}
      <label>
        Join another bag
        <input
          value={code}
          onChange={(e) => {
            change(e.target.value.trim().split("#invite=").pop() || "");
            set(undefined);
          }}
          placeholder="Paste invite link or code"
        />
      </label>
      <button className="primary" onClick={() => call("read")}>
        View shared bag
      </button>
      {error && <p role="alert">{error}</p>}
      {bag && (
        <>
          {bag.menu?.length ? (
            <details>
              <summary>Add a dish from this restaurant</summary>
              {bag.menu.map((d) => (
                <button key={d.id} onClick={() => call("edit", {
                  dish_id: d.id, quantity: 1, version: bag.version,
                })}>+ {d.name} · ₹{d.price}</button>
              ))}
            </details>
          ) : null}
          <p>Shared total · ₹{bag.total}</p>
          {bag.items.map((i) => (
            <div key={i.id}>
              {i.name}
              <div className="steps">
                {[-1, 1].map((n) => (
                  <button
                    key={n}
                    onClick={() =>
                      call("edit", {
                        dish_id: i.id,
                        quantity: i.quantity! + n,
                        version: bag.version,
                      })
                    }
                  >
                    {n === 1 ? "+" : "−"}
                  </button>
                ))}{" "}
                Qty {i.quantity}
              </div>
            </div>
          ))}
        </>
      )}
    </>
  );
}
