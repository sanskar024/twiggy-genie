"use client";
import { useEffect, useState, useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ShoppingBag,
  ArrowUp,
  MapPin,
  ChefHat,
  SlidersHorizontal,
  X,
  Clock3,
  Plus,
  Minus,
  Sparkles,
} from "lucide-react";
import { Voice, Share } from "./extras";
import Bowl from "./bowl";
import { initial, request, Dish } from "./client";
const money = (n: number) => "₹" + n.toLocaleString("en-IN");
export default function Home() {
  const [s, set] = useState(initial),
    [draft, write] = useState(""),
    [panel, open] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const [progress, stream] = useState("");
  const pending = useRef(false),
    end = useRef<HTMLDivElement>(null);
  async function run(action: string, data: Record<string, unknown> = {}) {
    if (pending.current) return;
    pending.current = true;
    wait(true);
    warn("");
    try {
      const next = await request(action, data, stream);
      set(next);
      if (action === "chat")
        write((current) => (current === draft ? "" : current));
      if (action === "features/memory") open("");
      if (["profile", "login", "signup", "logout"].includes(action)) open("");
      if ((next.preview && action !== "state") || action === "place")
        open("Your bag");
      if (action === "chat")
        setTimeout(() => end.current?.scrollIntoView({ block: "end" }), 100);
    } catch (e) {
      if (action === "place" || action === "chat") {
        try {
          set(await request("state"));
        } catch {}
      }
      warn(
        navigator.onLine
          ? (e as Error).message
          : "Offline. Reconnect and try again.",
      );
    } finally {
      stream("");
      wait(false);
      pending.current = false;
    }
  }
  useEffect(() => {
    run("state");
  }, []);
  useEffect(() => {
    if (s.mode === "Prototype") return;
    const events = new EventSource("/api/events");
    events.onmessage = (e) => {
      if (!pending.current) set(JSON.parse(e.data));
    };
    return () => events.close();
  }, [s.mode, s.guest]);
  const { items, profile: p, preview: q, order: o } = s;
  const send = (text: string) => text.trim() && run("chat", { text });
  function quantity(d: Dish) {
    const n = items.find((i) => i.id === d.id)?.quantity || 0;
    const change = (quantity: number) =>
      run("cart", { dish_id: d.id, id: d.id, quantity });
    return n ? (
      <div className="steps">
        <button aria-label={"Decrease " + d.name} onClick={() => change(n - 1)}>
          <Minus size={16} />
        </button>
        {n}
        <button aria-label={"Increase " + d.name} onClick={() => change(n + 1)}>
          <Plus size={16} />
        </button>
      </div>
    ) : (
      <button className="add" onClick={() => change(s.pending_count || 1)}>
        Add <Plus size={16} />
      </button>
    );
  }
  const cart = (
    <div className="cart">
      <h2>
        <ShoppingBag /> Your bag <small>{items.length}</small>
      </h2>
      <button onClick={() => open("Share bag")}>Share or join a bag</button>
      {items.map((d) => (
        <section key={d.id + "-" + d.quantity}>
          <strong>{d.name}</strong>
          <div className="row">
            {quantity(d)}
            {money(d.price * d.quantity!)}
          </div>
        </section>
      ))}
      {items.length ? (
        <>
          <div className="row">
            <b>Total</b>
            <b>{money(s.total)}</b>
          </div>
          {q ? (
            <>
              <p>
                {String(p.address)} · {q.eta} min
              </p>
              <p>
                {q.second
                  ? "Over ₹2,000. Confirm again to finish."
                  : "Check your items and delivery address."}
              </p>
              <button
                className="primary"
                onClick={() =>
                  run("place", {
                    confirmation_id: q.confirmation_id,
                    second: q.second,
                    approved: true,
                  })
                }
              >
                {q.second ? "Confirm again" : "Yes, place order"} ·{" "}
                {money(q.total)}
              </button>
              <button
                onClick={() => {
                  run("dismiss");
                  open("");
                }}
              >
                Edit cart
              </button>
            </>
          ) : (
            <button
              className="primary"
              onClick={() => (p.address ? run("preview") : open("Preferences"))}
            >
              {p.address ? "Review order" : "Set delivery address"}
            </button>
          )}
        </>
      ) : (
        !o && (
          <div className="empty">
            <ShoppingBag size={40} />
            <h3>Room for something good</h3>
            <p>Add a dish to see your total here.</p>
          </div>
        )
      )}
      {o && (
        <section>
          <b>Order · {o.status.replaceAll("_", " ")}</b>
          {o.status !== "CANCELLED" &&
            [
              "PLACED",
              "ACCEPTED",
              "PREPARING",
              "OUT_FOR_DELIVERY",
              "DELIVERED",
            ].map((x, i, a) => (
              <p key={x}>
                {i <= a.indexOf(o.status) ? "●" : "○"} {x.replaceAll("_", " ")}
              </p>
            ))}
          {["PLACED", "ACCEPTED"].includes(o.status) && (
            <button onClick={() => run("cancel", { order_id: o.id })}>
              Cancel order
            </button>
          )}
        </section>
      )}
      {!!s.history?.length && (
        <details>
          <summary>Past orders</summary>
          {s.history.map((h) => (
            <p key={h.id}>
              {h.status} · {money(h.total)}
            </p>
          ))}
        </details>
      )}
    </div>
  );
  if (s.mode === "Prototype")
    return (
      <div className="empty">
        {error || "Opening Twiggy Genie…"}
        {error && <button onClick={() => run("state")}>Retry</button>}
      </div>
    );
  return (
    <>
      <header>
        <nav>
          <b className="brand">
            <ChefHat /> Twiggy <em>Genie</em>
          </b>
          <button onClick={() => open("Preferences")}>
            <MapPin size={17} />
            {p.city}
          </button>
          <button onClick={() => open("Account")}>
            {s.guest ? "Sign in" : "Account"}
          </button>
        </nav>
      </header>
      <main>
        <article>
          <div className="chips">
            <button onClick={() => open("Preferences")}>
              <SlidersHorizontal size={16} /> {p.diet} ·{" "}
              {money(Number(p.budget))}{" "}
              {p.allergies ? "· Avoid " + p.allergies : ""}
            </button>
            <small>{s.mode}</small>
            <button onClick={() => run("features/suggest")}>
              Suggest for now
            </button>
          </div>
          {o && (
            <button
              className="orderUpdate"
              onClick={() => open("Your bag")}
              aria-live="polite"
            >
              Order update · {o.status.replaceAll("_", " ")}
            </button>
          )}
          {!s.messages.length && (
            <div className="hero">
              <div className="heroDish" aria-hidden="true">
                <Bowl seed={5} />
              </div>
              <span>
                <Sparkles size={20} /> YOUR FOOD COMPANION
              </span>
              <h1>
                What are you
                <br />
                <em>craving?</em>
              </h1>
              <p>Tell me your tastes, budget or dietary needs.</p>
              <div className="chips">
                {[
                  "Spicy veg under ₹300",
                  "Something light",
                  "Biryani for two",
                ].map((t) => (
                  <button key={t} onClick={() => send(t)}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
          {s.messages.map((m, i) => (
            <div key={i} className={i % 2 ? "reply" : "me"}>
              {m}
            </div>
          ))}
          {!!s.trace?.length && (
            <details>
              <summary>How Genie helped</summary>
              {s.trace.map((t, i) => (
                <p key={i}>{t}</p>
              ))}
            </details>
          )}
          <div className="cards">
            {s.results.map((d) => (
              <section key={d.id}>
                <Bowl seed={Number(d.id.slice(1))} />
                <div className="info">
                  <small>
                    {d.veg_type} ·{" "}
                    {d.spice_level
                      ? "Spice " + d.spice_level + "/5"
                      : "Spice unknown"}
                  </small>
                  <h3>{d.name}</h3>
                  <p>{d.restaurant}</p>
                  <span>
                    <Clock3 size={15} /> {d.eta} min
                  </span>
                  <div className="row">
                    <b>{money(d.price)}</b>
                    {quantity(d)}
                  </div>
                </div>
              </section>
            ))}
          </div>
          {!!s.results.length && <small>Illustrative images</small>}
          <div ref={end} />
          <footer>
            {!panel && error && <p role="alert">{error}</p>}
            {busy && <p role="status">{progress || "Working…"}</p>}
            <button className="mobile primary" onClick={() => open("Your bag")}>
              Your bag · {money(s.total)}
            </button>
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                send(draft);
              }}
            >
              <input
                aria-label="Message Genie"
                value={draft}
                onChange={(e) => write(e.target.value)}
                placeholder="Ask Genie for a meal…"
              />
              <Voice write={write} last={s.messages.at(-1) || ""} />
              <button aria-label="Send" disabled={busy || !draft.trim()}>
                <ArrowUp />
              </button>
            </form>
          </footer>
        </article>
        <aside>{cart}</aside>
      </main>
      <Dialog.Root open={!!panel} onOpenChange={(x) => !x && open("")}>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content aria-describedby={undefined} className="sheet">
            <Dialog.Title className="row">
              {panel}
              <Dialog.Close aria-label="Close">
                <X />
              </Dialog.Close>
            </Dialog.Title>
            {error && <p role="alert">{error}</p>}
            {panel === "Share bag" ? (
              <Share guest={!!s.guest} />
            ) : panel === "Your bag" ? (
              cart
            ) : panel === "Preferences" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    "profile",
                    Object.fromEntries(new FormData(e.currentTarget)),
                  );
                }}
              >
                {Object.entries(p).map(([k, v]) => (
                  <label key={k}>
                    {k === "allergies"
                      ? "Allergies (comma-separated)"
                      : k === "lat"
                        ? "Latitude (optional)"
                        : k === "lng"
                          ? "Longitude (optional)"
                          : k}
                    {["city", "diet"].includes(k) ? (
                      <select name={k} defaultValue={v}>
                        {(k === "diet"
                          ? ["veg", "jain", "eggetarian", "nonveg"]
                          : [
                              "Bengaluru",
                              "Mumbai",
                              "Chennai",
                              "Pune",
                              "Delhi",
                              "Hyderabad",
                            ]
                        ).map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        name={k}
                        defaultValue={v ?? ""}
                        type={k === "budget" ? "number" : "text"}
                      />
                    )}
                  </label>
                ))}
                <button className="primary">Save preferences</button>
                <button
                  type="button"
                  onClick={() =>
                    run("features/memory", { enabled: !s.remember })
                  }
                >
                  {s.remember
                    ? "Stop using past orders"
                    : "Use past orders for suggestions"}
                </button>
              </form>
            ) : s.guest ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    (
                      (e.nativeEvent as SubmitEvent)
                        .submitter as HTMLButtonElement
                    ).value,
                    Object.fromEntries(new FormData(e.currentTarget)),
                  );
                }}
              >
                <label>
                  Email
                  <input required type="email" name="email" />
                </label>
                <label>
                  Password
                  <input
                    required
                    minLength={8}
                    type="password"
                    name="password"
                  />
                </label>
                <button className="primary" value="login">
                  Sign in
                </button>
                <button value="signup">Create account</button>
              </form>
            ) : (
              <button onClick={() => run("logout")}>Sign out</button>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
