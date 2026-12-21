import { useState, useEffect } from "react";
import { Mic, Volume2 } from "lucide-react";
import type { Dish } from "./client";
type Speech = {
  lang: string;
  start(): void;
  onresult: (e: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: () => void;
};
type Recognition = new () => Speech;
export function Voice({
  write,
  last,
}: {
  write: (v: string) => void;
  last: string;
}) {
  const [supported, enable] = useState(false),
    [audio, sound] = useState(false);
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
  }, []);
  function listen() {
    const MicInput = recognition();
    if (!MicInput) return;
    const input = new MicInput();
    input.lang = "en-IN";
    input.onresult = (e) => write(e.results[0][0].transcript);
    input.onerror = () =>
      alert("Voice input unavailable. Type your request instead.");
    input.start();
  }
  return (
    <>
      {supported && (
        <button aria-label="Dictate message" type="button" onClick={listen}>
          <Mic size={18} />
        </button>
      )}
      {audio && last && (
        <button
          type="button"
          aria-label="Read reply aloud"
          onClick={() => {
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
type Bag = { items: Dish[]; total: number; version: number };
export function Share({ guest }: { guest: boolean }) {
  const [code, change] = useState(""),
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
        Invite someone to change quantities for 15 minutes. Only you can check
        out.
      </p>
      {guest ? (
        <p>Sign in to create an invitation.</p>
      ) : (
        <>
          <button className="primary" onClick={() => call("create")}>
            Create invite code
          </button>
          {invite && <code style={{ overflowWrap: "anywhere" }}>{invite}</code>}
          <button onClick={() => call("revoke")}>Revoke access</button>
        </>
      )}
      <label>
        Join another bag
        <input
          value={code}
          onChange={(e) => {
            change(e.target.value.trim());
            set(undefined);
          }}
          placeholder="Paste invite code"
        />
      </label>
      <button className="primary" onClick={() => call("read")}>
        View shared bag
      </button>
      {error && <p role="alert">{error}</p>}
      {bag && (
        <>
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
