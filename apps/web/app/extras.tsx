import {
  useState,
  useEffect,
  useRef,
  useImperativeHandle,
  type Ref,
} from "react";
import { Mic, MicOff, Volume2 } from "lucide-react";
import type { Dish } from "./client";
type Speech = {
  lang: string;
  start(): void;
  abort(): void;
  onstart: () => void;
  onend: () => void;
  onresult: (e: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: (event?: { error: string }) => void;
};
type Recognition = new () => Speech;
export function Voice({
  ref,
  keyboard,
  write,
  last,
}: {
  ref: Ref<{ stop(): void }>;
  keyboard: () => void;
  write: (v: string) => void;
  last: string;
}) {
  const [hint, setHint] = useState("");
  const timeout = useRef<number | undefined>(undefined);
  const [audio, sound] = useState(false);
  const active = useRef<Speech | null>(null);
  const [listening, setListening] = useState(false);
  function stop() {
    window.clearTimeout(timeout.current);
    setHint("");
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
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    sound("speechSynthesis" in window);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, []);
  const keyboardHint =
    "Tap the microphone on your keyboard. On iPhone, enable Dictation in Settings → General → Keyboard if it’s missing.";
  function openKeyboard() {
    stop();
    keyboard();
    setHint(keyboardHint);
  }
  function listen() {
    if (active.current) return stop();
    const MicInput = recognition();
    if (!MicInput) return openKeyboard();
    const apple =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const unavailable = apple
      ? "Safari couldn’t start dictation. Check that Siri is enabled or use the keyboard mic."
      : "Voice input couldn’t start. Try your keyboard mic.";
    let input: Speech;
    try {
      if (window.speechSynthesis?.speaking) window.speechSynthesis.cancel();
      input = new MicInput();
      // Let Safari use the device's configured speech language.
      input.lang = apple ? navigator.language : "en-IN";
    } catch {
      setHint(unavailable);
      return;
    }
    active.current = input;
    setListening(true);
    setHint("Starting microphone… Allow access if prompted.");
    function fail(message: string) {
      if (active.current !== input) return;
      stop();
      setHint(message);
    }
    timeout.current = window.setTimeout(() => fail(unavailable), 15000);
    input.onstart = () => {
      if (active.current !== input) return;
      setHint("Listening… Tap the mic to stop.");
      window.clearTimeout(timeout.current);
      timeout.current = window.setTimeout(
        () => fail("Dictation timed out. Tap the mic to retry."),
        45000,
      );
    };
    const silent =
      "No speech detected. Tap the mic and speak after it starts listening.";
    input.onresult = (e) => {
      if (active.current !== input) return;
      const text = Array.from(e.results, (r) => r[0]?.transcript)
        .join(" ")
        .trim();
      if (!text) return fail(silent);
      stop();
      write(text);
    };
    input.onend = () => {
      if (active.current !== input) return;
      window.clearTimeout(timeout.current);
      active.current = null;
      setListening(false);
      setHint(silent);
    };
    input.onerror = (event) => {
      const errors: Record<string, string> = {
        "not-allowed": apple
          ? "In Safari, open the page menu → Website Settings → Microphone, choose Allow, then retry."
          : "Allow microphone access in your browser’s site settings, then retry.",
        "audio-capture":
          "Microphone unavailable. Close other apps using it and try again.",
        "no-speech": silent,
        network:
          "Speech recognition couldn’t connect. Check your connection or use the keyboard mic.",
        "language-not-supported":
          "Speech recognition doesn’t support this language. Try the keyboard mic.",
      };
      fail(errors[event?.error || ""] || unavailable);
    };
    try {
      input.start();
    } catch {
      fail(unavailable);
    }
  }
  return (
    <>
      {hint && (
        <div className="order-first w-full basis-full px-2 text-sm text-mahogany">
          <span role="status">{hint}</span>{" "}
          {hint !== keyboardHint && (
            <button
              type="button"
              className="font-bold text-chilli underline"
              onClick={openKeyboard}
            >
              Use keyboard mic
            </button>
          )}
        </div>
      )}
      <button
        aria-label={listening ? "Stop dictation" : "Dictate message"}
        aria-pressed={listening}
        type="button"
        onClick={listen}
        className={listening ? "bg-peach" : ""}
      >
        {listening ? <MicOff size={18} /> : <Mic size={18} />}
      </button>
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
export function Share({
  guest,
  initialCode,
}: {
  guest: boolean;
  initialCode: string;
}) {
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
        Invite someone to add dishes or change quantities for 15 minutes. Only
        you can check out.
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
              <input
                readOnly
                onFocus={(e) => e.target.select()}
                value={location.origin + "/#invite=" + invite}
              />
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      location.origin + "/#invite=" + invite,
                    );
                    warn("Link copied.");
                  } catch {
                    warn("Select the link and copy it manually.");
                  }
                }}
              >
                Copy link
              </button>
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
                <button
                  key={d.id}
                  onClick={() =>
                    call("edit", {
                      dish_id: d.id,
                      quantity: 1,
                      version: bag.version,
                    })
                  }
                >
                  + {d.name} · ₹{d.price}
                </button>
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
