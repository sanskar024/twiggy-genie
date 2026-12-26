"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  ArrowRight,
  ArrowUp,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  CookingPot,
  Flame,
  Leaf,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  TriangleAlert,
  User,
  WifiOff,
  X,
} from "lucide-react";
import { initial, request, type Dish as MenuDish } from "./client";
import { Voice, Share } from "./extras";

const diets: Record<string, string> = {
  veg: "Vegetarian",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-vegetarian",
};
type Prefs = {
  city: string;
  address: string;
  budget: string;
  diet: string;
  allergies: string;
  lat: string;
  lng: string;
};
type Dish = MenuDish & { image?: string; spice: string; reason: string };
function present(d: MenuDish): Dish {
  const image = /chilli paneer/i.test(d.name)
    ? 0
    : /paneer/i.test(d.name)
      ? 1
      : /^dal /i.test(d.name)
        ? 2
        : null;
  return {
    ...d,
    image: image === null ? undefined : "/twiggy-dish-" + image + ".webp",
    spice: !d.spice_level
      ? "Spice unknown"
      : d.spice_level <= 2
        ? "Mild"
        : d.spice_level === 3
          ? "Medium"
          : "Hot",
    reason: d.allergens?.length
      ? "Contains " + d.allergens.join(", ").replaceAll("_", " ") + "."
      : "Matches your saved dietary preferences.",
  };
}
const rupees = (value: number) => "₹" + value.toLocaleString("en-IN");
type Message = {
  id: number;
  role: "diner" | "genie";
  text: string;
  results?: Dish[];
  tools?: string[];
};
type Totals = {
  count: number;
  rows: { dish: Dish; qty: number }[];
  eta: string;
  total: number;
  subtotal: number;
  delivery: number;
};

const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-chilli px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-chilli-deep disabled:cursor-not-allowed disabled:bg-sand disabled:text-muted";
const secondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm font-bold text-ink transition-colors hover:bg-peach disabled:cursor-not-allowed disabled:text-muted";
const iconButton =
  "grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-peach hover:text-ink";
const field =
  "mt-1.5 min-h-11 w-full rounded-xl border border-line bg-paper px-3 py-2 text-base text-ink";
const overlay = "fixed inset-0 z-30 bg-ink/45";
const stages = [
  "Placed",
  "Accepted",
  "Preparing",
  "Out for delivery",
  "Delivered",
];
const updates = [
  "Your demo order was placed.",
  "The restaurant has accepted your demo order.",
  "The kitchen is preparing your food.",
  "Your demo rider is on the way.",
  "Your demo order has been delivered.",
];
const prompts = [
  { text: "Spicy veg under ₹300", icon: Flame },
  { text: "High-protein dinner under ₹500", icon: Leaf },
  { text: "Something mild and ready fast", icon: Clock },
];

type Order = {
  number: string;
  step: number;
  cancelled?: boolean;
  total: number;
};
type Mode = "cart" | "review";

function ServingArt({ small = false }: { small?: boolean }) {
  if (small)
    return (
      <svg
        viewBox="0 0 108 87"
        fill="none"
        className="h-[81px] w-[101px]"
        aria-hidden="true"
      >
        <ellipse
          cx="54"
          cy="72"
          rx="39"
          ry="7"
          fill="var(--color-trim)"
          opacity=".55"
        />
        <path
          d="M28 35h49l5 34a4 4 0 0 1-4 5H27a4 4 0 0 1-4-5l5-34Z"
          fill="var(--color-peach)"
          stroke="var(--color-chilli)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M40 40V30a12 12 0 0 1 24 0v10M68 35l5-5 4 5M71 36l4 38"
          stroke="var(--color-chilli)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M46 53c3 5 9 6 13 0M19 43v6m-3-3h6m70 5v10m-5-5h10M82 20v10m-5-5h10"
          stroke="var(--color-chilli)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="29" cy="20" r="2" fill="var(--color-chilli)" />
        <circle cx="91" cy="36" r="1.7" fill="var(--color-chilli)" />
      </svg>
    );
  return (
    <svg
      viewBox="0 0 300 172"
      fill="none"
      className="pointer-events-none absolute right-3 top-1/2 hidden h-[173px] w-[230px] -translate-y-1/2 text-brass sm:block xl:right-7 xl:w-[276px]"
      aria-hidden="true"
    >
      <ellipse
        cx="156"
        cy="91"
        rx="98"
        ry="74"
        fill="currentColor"
        fillOpacity=".065"
        stroke="currentColor"
        strokeOpacity=".21"
      />
      <ellipse
        cx="156"
        cy="91"
        rx="90"
        ry="66"
        stroke="currentColor"
        strokeOpacity=".13"
        strokeDasharray="1 5"
      />
      <ellipse cx="158" cy="142" rx="88" ry="7" fill="#281218" opacity=".35" />
      <g
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d="M78 124h159c-3 7-9 11-18 11H95c-7 0-13-4-17-11Z"
          fill="currentColor"
          fillOpacity=".15"
        />
        <path
          d="M91 118c4-35 31-57 66-57s62 22 67 57H91Z"
          fill="currentColor"
          fillOpacity=".09"
        />
        <path d="M98 114c6-22 18-36 36-43m-20 23c3-6 7-10 12-13M200 91c5 5 9 13 12 22M148 61v-4a8.5 8.5 0 0 1 17 0v4M73 118h170M110 135l-6 7m99-7 6 7" />
        <path
          d="M145 38c-4-4-4-8 0-12 3-4 4-7 1-11m16 24c5-5 5-10 1-14-3-4-3-8 0-13m13 32c4-3 6-7 4-11"
          opacity=".8"
        />
        <path d="M64 52c0 9 4 13 13 13-9 0-13 4-13 13 0-9-4-13-13-13 9 0 13-4 13-13ZM233 33c0 11 5 16 16 16-11 0-16 5-16 16 0-11-5-16-16-16 11 0 16-5 16-16ZM256 81v12m-6-6h12M86 29v10m-5-5h10" />
        <path
          d="M46 96c9 2 15 6 19 13-8 0-17-3-19-13Zm19 13c0-10 4-18 9-22 2 10-1 18-9 22Zm0 0 6 9m173-15c6-6 13-8 20-7-4 7-11 10-20 7Z"
          stroke="#b6bea0"
        />
      </g>
      <g fill="currentColor">
        <circle cx="102" cy="49" r="2" />
        <circle cx="210" cy="46" r="2" />
        <circle cx="252" cy="68" r="1.7" />
        <circle cx="48" cy="81" r="1.7" />
        <circle cx="67" cy="131" r="1.7" />
      </g>
    </svg>
  );
}

function Photo({ dish }: { dish: Dish }) {
  const [failed, setFailed] = useState(false);
  return dish.image && !failed ? (
    <img
      src={dish.image}
      alt={dish.name}
      onError={() => setFailed(true)}
      className="h-full w-full object-cover object-center"
    />
  ) : (
    <div className="flex h-full items-center justify-center gap-2 bg-peach px-2 text-sm font-semibold text-muted">
      <CookingPot size={18} aria-hidden="true" /> No photo available
    </div>
  );
}

function Stepper({
  dish,
  quantity,
  update,
  disabled,
}: {
  dish: Dish;
  quantity: number;
  update: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="steps inline-flex h-11 shrink-0 items-center rounded-lg border border-trim bg-parchment text-chilli">
      <button
        type="button"
        disabled={disabled}
        aria-label={`Decrease ${dish.name} quantity`}
        onClick={() => update(quantity - 1)}
        className="grid h-11 w-11 place-items-center rounded-l-lg hover:bg-peach disabled:opacity-60"
      >
        <Minus size={15} />
      </button>
      <span
        className="min-w-4 text-center text-sm font-bold tabular-nums"
        aria-label={`${quantity} in cart`}
      >
        {quantity}
      </span>
      <button
        type="button"
        disabled={disabled || quantity >= 100}
        aria-label={`Increase ${dish.name} quantity`}
        onClick={() => update(quantity + 1)}
        className="grid h-11 w-11 place-items-center rounded-r-lg hover:bg-peach disabled:opacity-60"
      >
        <Plus size={15} />
      </button>
    </div>
  );
}

function DishCard({
  dish,
  qty,
  onChange,
  repeat,
  locked,
}: {
  dish: Dish;
  qty: number;
  onChange: (n: number) => void;
  repeat?: boolean;
  locked: boolean;
}) {
  const actions = useRef<HTMLDivElement>(null);
  const restoreAction = useRef(false);
  useEffect(() => {
    if (!restoreAction.current) return;
    restoreAction.current = false;
    actions.current
      ?.querySelector<HTMLButtonElement>(qty ? "button:last-of-type" : "button")
      ?.focus({ preventScroll: true });
  }, [qty]);
  const change = (next: number) => {
    restoreAction.current =
      Boolean(actions.current?.contains(document.activeElement)) &&
      (next === 0 || qty === 0);
    onChange(next);
  };
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-card">
      <div
        className={
          dish.image
            ? "relative h-[142px] bg-peach sm:h-[105px] xl:h-[116px]"
            : "relative flex min-h-11 items-center bg-parchment px-3.5 text-chilli"
        }
      >
        {dish.image ? (
          <Photo key={dish.id} dish={dish} />
        ) : (
          <CookingPot size={19} aria-hidden="true" />
        )}
        <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-paper px-2 py-1 text-xs font-bold text-leaf shadow-sm">
          <span className="grid size-3 place-items-center rounded-[2px] border border-leaf">
            <span className="size-1.5 rounded-full bg-leaf" />
          </span>
          <span className="sr-only">Diet: </span>
          {dish.veg_type === "veg"
            ? "Veg"
            : dish.veg_type === "egg"
              ? "Egg"
              : "Non-veg"}
        </span>
      </div>
      <div className="flex flex-1 flex-col px-3.5 pb-3 pt-2.5">
        <h3 className="text-base font-bold leading-tight">{dish.name}</h3>
        <p className="mt-0.5 text-sm text-muted">{dish.restaurant}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-muted">
          <span className="inline-flex items-center gap-1">
            <Clock size={14} />
            {dish.eta} min
          </span>
          <span
            className={`inline-flex items-center gap-1 ${dish.spice === "Mild" ? "text-leaf" : "text-chilli"}`}
          >
            <Flame size={14} />
            {dish.spice}
          </span>
        </div>
        <div className="mb-2 mt-1.5">
          <p className="text-sm leading-snug text-muted">{dish.reason}</p>
          {dish.allergens === null && (
            <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-warning">
              <TriangleAlert size={13} className="shrink-0" />
              Allergens unknown
            </p>
          )}
        </div>
        <div
          ref={actions}
          className="mt-auto flex flex-wrap items-center justify-between gap-1 border-t border-line pt-2.5"
        >
          <span className="text-xl font-bold tracking-[-0.035em] text-mahogany">
            {rupees(dish.price)}
          </span>
          {qty > 0 ? (
            <Stepper
              dish={dish}
              quantity={qty}
              update={change}
              disabled={locked}
            />
          ) : (
            <button
              type="button"
              onClick={() => change(1)}
              disabled={locked}
              aria-label={`${repeat ? "Add again" : "Add"} ${dish.name}`}
              className="add inline-flex min-h-11 items-center gap-1 rounded-lg border border-trim bg-parchment px-3 text-sm font-bold text-chilli hover:bg-peach disabled:text-muted"
            >
              <Plus size={15} />
              {repeat ? "Add again" : "Add"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function ToolDetails({ tools }: { tools: NonNullable<Message["tools"]> }) {
  return (
    <details className="group mt-1 text-sm text-muted">
      <summary className="inline-flex min-h-11 list-none items-center gap-2 rounded-lg px-1 font-semibold hover:text-ink [&::-webkit-details-marker]:hidden">
        <SlidersHorizontal size={15} /> Tool activity{" "}
        <span className="text-sm font-medium">· {tools.length} checks</span>
        <ChevronDown size={15} className="group-open:rotate-180" />
      </summary>
      <ul className="mb-2 rounded-xl border border-line bg-paper px-3">
        {tools.map((text, i) => (
          <li className="py-2" key={i}>
            {text}
          </li>
        ))}
      </ul>
    </details>
  );
}
function Preferences({
  error,
  prefs,
  initialField,
  close,
  save,
  restore,
}: {
  error: string;
  prefs: Prefs;
  initialField: keyof Prefs;
  close: () => void;
  save: (p: Prefs) => void;
  restore: React.RefObject<HTMLElement | null>;
}) {
  const [values, setValues] = useState(prefs);
  const change = (key: keyof Prefs, value: string) =>
    setValues((old) => ({ ...old, [key]: value }));
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} />
        <Dialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            document.getElementById(`pref-${initialField}`)?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restore.current?.focus();
          }}
          className="fixed left-1/2 top-1/2 z-40 max-h-[90dvh] w-[calc(100%-2rem)] max-w-[460px] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl border border-line bg-paper p-5 shadow-xl sm:p-6"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <Dialog.Title className="font-display text-2xl font-semibold">
                Delivery preferences
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted">
                Set what works for you. Update the filters used for your orders.
              </Dialog.Description>
            </div>
            <Dialog.Close className={iconButton} aria-label="Close preferences">
              <X size={19} />
            </Dialog.Close>
          </div>
          <form
            className="mt-4 grid gap-3.5"
            onSubmit={(event) => {
              event.preventDefault();
              save({
                ...values,
                address: values.address.trim(),
                allergies: values.allergies.trim(),
              });
            }}
          >
            <label className="text-sm font-bold">
              Delivery address
              <textarea
                id="pref-address"
                name="address"
                rows={2}
                className={field}
                value={values.address}
                onChange={(event) => change("address", event.target.value)}
              />
            </label>
            <label className="text-sm font-bold">
              Diet
              <select
                id="pref-diet"
                className={field}
                value={values.diet}
                onChange={(event) => change("diet", event.target.value)}
              >
                {Object.entries(diets).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-bold">
              Allergies
              <input
                id="pref-allergies"
                className={field}
                placeholder="e.g. dairy, peanuts"
                value={values.allergies}
                onChange={(event) => change("allergies", event.target.value)}
              />
              <span className="mt-1 block font-normal text-muted">
                Separate allergies with commas. Dishes with unknown information
                are excluded.
              </span>
            </label>
            <label className="text-sm font-bold">
              Order budget (₹)
              <input
                required
                id="pref-budget"
                type="number"
                min="1"
                max="100000"
                inputMode="numeric"
                className={field}
                placeholder="No limit"
                value={values.budget}
                onChange={(event) => change("budget", event.target.value)}
              />
            </label>
            <label className="text-sm font-bold">
              City
              <select
                className={field}
                value={values.city}
                onChange={(e) => change("city", e.target.value)}
              >
                {[
                  "Bengaluru",
                  "Chennai",
                  "Delhi",
                  "Hyderabad",
                  "Mumbai",
                  "Pune",
                ].map((city) => (
                  <option key={city}>{city}</option>
                ))}
              </select>
            </label>
            <details>
              <summary className="min-h-11 py-3 text-sm font-bold">
                Optional delivery coordinates
              </summary>
              {(["lat", "lng"] as const).map((k) => (
                <label key={k}>
                  {k === "lat" ? "Latitude" : "Longitude"}
                  <input
                    className={field}
                    type="number"
                    step="any"
                    value={values[k]}
                    onChange={(e) => change(k, e.target.value)}
                  />
                </label>
              ))}
            </details>
            {error && (
              <p role="alert" className="text-chilli">
                {error}
              </p>
            )}
            <button type="submit" className={primary}>
              Save preferences <ArrowRight size={16} />
            </button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CartContent({
  totals,
  mode,
  order,
  address,
  changed,
  locked,
  online,
  expired,
  approved,
  signIn,
  change,
  review,
  edit,
  refresh,
  approve,
  place,
  cancel,
  reset,
}: {
  totals: Totals;
  mode: Mode;
  order: Order | null;
  address: string;
  changed: string;
  locked: boolean;
  online: boolean;
  expired: boolean;
  approved: boolean;
  signIn?: () => void;
  change: (id: string, n: number) => void;
  review: () => void;
  edit: () => void;
  refresh: () => void;
  approve: () => void;
  place: () => void;
  cancel: () => void;
  reset: () => void;
}) {
  const amount = (paise: number) => rupees(paise / 100);
  if (order)
    return (
      <div className="p-4 sm:p-5">
        <div className="rounded-xl bg-leaf-wash p-3 text-sm text-leaf">
          <p className="font-bold">Demo order #{order.number}</p>
          <p className="mt-1" role="status">
            {order.cancelled
              ? "Your demo order was cancelled."
              : updates[order.step]}
          </p>
        </div>
        {!order.cancelled && (
          <ol aria-label="Delivery timeline" className="my-4 grid gap-0.5">
            {stages.map((stage, index) => (
              <li
                aria-current={index === order.step ? "step" : undefined}
                key={stage}
                className={`relative flex min-h-10 items-center gap-3 text-sm ${index === order.step ? "font-bold text-ink" : "text-muted"}`}
              >
                <span
                  className={`z-10 grid size-6 shrink-0 place-items-center rounded-full border text-xs ${index <= order.step ? "border-leaf bg-leaf text-white" : "border-line bg-paper"}`}
                >
                  {index < order.step ? <Check size={13} /> : index + 1}
                </span>
                {index < stages.length - 1 && (
                  <span
                    className={`absolute left-[11px] top-6 h-6 w-px ${index < order.step ? "bg-leaf" : "bg-line"}`}
                  />
                )}
                <span>{stage}</span>
                {index === order.step && (
                  <span className="ml-auto text-xs font-bold text-leaf">
                    Current
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
        <p className="mt-2 text-sm font-bold">
          Order total <span className="float-right">{amount(order.total)}</span>
        </p>
        {!order.cancelled && order.step < 2 && (
          <button
            className={`${secondary} mt-4 w-full`}
            onClick={cancel}
            disabled={locked || !online}
          >
            Cancel demo order
          </button>
        )}
        <button className={`${primary} mt-4 w-full`} onClick={reset}>
          Back to cart
        </button>
      </div>
    );
  return (
    <>
      {totals.count === 0 ? (
        <div className="flex flex-col items-center px-5 pb-6 pt-6 text-center">
          <div className="grid size-[88px] place-items-center rounded-full bg-parchment">
            <ServingArt small />
          </div>
          <p className="mt-3 font-display text-xl font-semibold">
            Your cart is empty
          </p>
          <p className="mt-1 max-w-[238px] text-sm leading-relaxed text-muted">
            Add something delicious from the conversation to get started.
          </p>
        </div>
      ) : (
        <div className="px-4 pb-3 pt-2 sm:px-5">
          {mode === "review" && (
            <div className="mt-2 rounded-xl bg-parchment p-3 text-sm">
              <div className="flex gap-2">
                <MapPin size={16} className="mt-0.5 shrink-0 text-chilli" />
                <div>
                  <p className="font-bold">Deliver to</p>
                  <p className="break-words text-muted">{address}</p>
                </div>
              </div>
              <p className="mt-2 flex items-center gap-2 font-semibold">
                <Clock size={16} className="text-chilli" /> Estimated arrival:{" "}
                {totals.eta}
              </p>
            </div>
          )}
          <ul className="mt-1 divide-y divide-line">
            {totals.rows.map(({ dish, qty }) => (
              <li
                key={dish.id}
                className="relative isolate flex flex-wrap items-center justify-between gap-x-2 gap-y-1 py-2 text-sm"
              >
                {changed.startsWith(`${dish.id}:`) && (
                  <span
                    key={changed}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -z-10 animate-cart-flash rounded-sm"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-bold leading-snug">
                    {mode === "review" && `${qty} × `}
                    {dish.name}
                  </p>
                  <p className="mt-1 text-muted">
                    {amount(dish.price * 100 * qty)}
                  </p>
                </div>
                {mode === "cart" && (
                  <Stepper
                    dish={dish}
                    quantity={qty}
                    update={(n) => change(dish.id, n)}
                    disabled={locked}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="border-t border-line px-4 pb-4 pt-3 sm:px-5 sm:pb-5">
        <dl className="grid gap-1.5 text-sm text-muted">
          {(
            [
              ["Subtotal", totals.subtotal],
              ["Delivery fee", totals.delivery],
            ] as [string, number][]
          ).map(([label, value]) => (
            <div key={label} className="flex justify-between">
              <dt>{label}</dt>
              <dd className="font-semibold tabular-nums">
                {!totals.count && label !== "Subtotal" ? "—" : amount(value)}
              </dd>
            </div>
          ))}
          <div className="mt-1 flex items-center justify-between border-t border-line pt-2.5 text-mahogany">
            <dt className="text-base font-bold">
              {mode === "review" ? "Final payable" : "Total"}
            </dt>
            <dd className="text-[22px] font-bold tracking-tight tabular-nums">
              {amount(totals.total)}
            </dd>
          </div>
        </dl>
        {mode === "cart" ? (
          <button
            className={`${primary} mt-3 w-full`}
            disabled={!totals.count || locked || !online}
            onClick={review}
          >
            Review order <ArrowRight size={16} />
          </button>
        ) : (
          <>
            {expired && (
              <p
                role="alert"
                className="mt-3 rounded-lg bg-peach p-2 text-sm font-semibold text-warning"
              >
                This order preview expired. Refresh the quote before approving.
              </p>
            )}
            {!online && (
              <p className="mt-2 text-sm font-semibold text-muted">
                Reconnect to approve this order.
              </p>
            )}
            {!expired && totals.total > 200000 && (
              <p className="mt-3 rounded-lg bg-peach p-2 text-sm text-ink">
                {approved
                  ? "High-value approval recorded. Confirm below to place the order."
                  : "Orders above ₹2,000 require a separate approval."}
              </p>
            )}
            {expired ? (
              <button
                className={`${primary} mt-3 w-full`}
                onClick={refresh}
                disabled={!online}
              >
                <RotateCcw size={16} /> Refresh preview
              </button>
            ) : signIn ? (
              <button className={`${primary} mt-3 w-full`} onClick={signIn}>
                Sign in to continue
              </button>
            ) : totals.total > 200000 && !approved ? (
              <button
                className={`${primary} mt-3 w-full`}
                onClick={approve}
                disabled={!online || locked}
              >
                Approve amount above ₹2,000
              </button>
            ) : (
              <button
                className={`${primary} mt-3 w-full`}
                onClick={place}
                disabled={locked || !online || !totals.count}
              >
                {locked
                  ? "Placing demo order…"
                  : `Yes, place order · ${amount(totals.total)}`}
              </button>
            )}
            <button
              className={`${secondary} mt-2 w-full`}
              onClick={edit}
              disabled={locked}
            >
              Edit cart
            </button>
          </>
        )}
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-sm text-muted">
          <ShieldCheck size={15} className="shrink-0 text-leaf" />
          {mode === "review"
            ? "Demo only. You won’t be charged."
            : "You approve before we place an order."}
        </p>
      </div>
    </>
  );
}

function MealSuggestion({ disabled, suggest }: {
  disabled: boolean;
  suggest: () => void;
}) {
  const [label, setLabel] = useState("Suggest for now");
  useEffect(() => {
    const clock = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hourCycle: "h23",
    });
    function update() {
      const hour = Number(clock.format(new Date()));
      const meal = hour < 11 ? "breakfast" : hour < 16 ? "lunch" : hour < 18 ? "snack" : "dinner";
      setLabel(`Show ${meal} ideas`);
    }
    update();
    const timer = window.setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={suggest}
      className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-brass px-4 text-sm font-bold text-mahogany hover:bg-cream disabled:opacity-60"
    >
      <Clock size={16} /> {label} <ArrowRight size={16} />
    </button>
  );
}

export default function App() {
  const [state, setState] = useState(initial);
  const [prefField, setPrefField] = useState<keyof Prefs | null>(null);
  const [inviteCode, setInviteCode] = useState("");
  const [panel, open] = useState("");
  const signingUp = panel === "Create account";
  const confirmation = useRef<HTMLInputElement>(null);
  const [sheet, setSheet] = useState(false);
  const [draft, setDraft] = useState("");
  const [online, setOnline] = useState(true);
  const [expired, setExpired] = useState(false);
  const [changed, setChanged] = useState("");
  const [progress, stream] = useState("");
  const [error, warn] = useState("");
  const [actionName, setAction] = useState("");
  const [hiddenOrder, hide] = useState("");
  const [viewport, setViewport] = useState<number>();
  const composer = useRef<HTMLTextAreaElement>(null);
  const voice = useRef<{ stop(): void }>(null);
  const submitting = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const restore = useRef<HTMLElement | null>(null);
  const cartFocus = useRef(false);
  const profile = useRef<HTMLButtonElement>(null);
  const pending = !!actionName;
  const loading = actionName === "chat" || actionName === "features/suggest";
  const prefs = Object.fromEntries(
    Object.entries(state.profile).map(([k, v]) => [k, String(v ?? "")]),
  ) as Prefs;
  const rules = state.rules;
  const limits = [
    rules?.diet && diets[rules.diet],
    rules?.avoid?.length &&
      "Avoid " + rules.avoid.join(", ").replaceAll("_", " "),
    rules?.cap && "Up to " + rupees(rules.cap),
    rules?.max_eta && "Within " + rules.max_eta + " min",
  ]
    .filter(Boolean)
    .join(" · ");
  const area = prefs.address || prefs.city;
  const q = state.preview;
  const mode: Mode = q ? "review" : "cart";
  const expiry = (q?.expires || 0) * 1000;
  const current = state.order;
  const order: Order | null =
    current && !state.items.length && hiddenOrder !== current.id
      ? {
          number: current.id.slice(-6),
          step: stages.findIndex(
            (x) => x.toUpperCase().replaceAll(" ", "_") === current.status,
          ),
          cancelled: current.status === "CANCELLED",
          total: current.total * 100,
        }
      : null;
  const totals: Totals = {
    count: state.items.reduce((n, d) => n + d.quantity!, 0),
    rows: state.items.map((d) => ({ dish: present(d), qty: d.quantity! })),
    total: state.total * 100,
    subtotal: state.total * 100,
    delivery: 0,
    eta: q?.eta + " min",
  };
  const cart = Object.fromEntries(state.items.map((d) => [d.id, d.quantity!]));
  const messages: Message[] = state.messages.map((text, i) => ({
    id: i + 1,
    role: i % 2 ? "genie" : "diner",
    text,
    ...(i === state.messages.length - 1
      ? { results: state.results.map(present), tools: state.trace }
      : {}),
  }));
  async function run(action: string, data: Record<string, unknown> = {}) {
    if (submitting.current) return;
    submitting.current = true;
    setAction(action);
    warn("");
    try {
      const next = await request(action, data, stream);
      setState(next);
      if (action === "chat") setDraft((v) => (v === data.text ? "" : v));
      if (
        [
          "signup",
          "login",
          "logout",
          "features/memory",
          "features/suggest",
        ].includes(action)
      )
        open("");
      if (action === "profile") setPrefField(null);
      if (action === "cart" || action === "chat") {
        const row = next.items.find((d) => d.quantity !== cart[d.id]);
        if (row) setChanged(row.id + ":" + Date.now());
      }
      if (
        (next.preview &&
          action !== "state" &&
          !(
            action === "chat" &&
            next.menu_name &&
            next.version !== state.version
          )) ||
        action === "place"
      ) {
        cartFocus.current = true;
        if (!matchMedia("(min-width: 1024px)").matches) setSheet(true);
      }
    } catch (e) {
      if (action === "place" || action === "chat")
        try {
          setState(await request("state"));
        } catch {}
      warn(
        navigator.onLine
          ? (e as Error).message
          : "Offline. Reconnect and try again.",
      );
    } finally {
      stream("");
      setAction("");
      submitting.current = false;
    }
  }
  useEffect(() => {
    run("state");
    const code = new URLSearchParams(location.hash.slice(1)).get("invite");
    if (code && /^[A-Za-z0-9_-]{32}$/.test(code)) {
      setInviteCode(code);
      history.replaceState(history.state, "", location.pathname + location.search);
      open("Share cart");
    }
  }, []);
  useEffect(() => {
    if (state.mode === "Prototype") return;
    const events = new EventSource("/api/events");
    events.onmessage = (e) => {
      if (!submitting.current) setState(JSON.parse(e.data));
    };
    return () => events.close();
  }, [state.mode, state.guest]);
  useEffect(() => setExpired(false), [expiry]);
  useEffect(() => {
    const onNet = () => setOnline(navigator.onLine);
    const view = window.visualViewport;
    const onResize = () =>
      setViewport(
        view && window.innerHeight - view.height > 80 ? view.height : undefined,
      );
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onDesktop = () => {
      if (desktop.matches) setSheet(false);
    };
    onNet();
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    view?.addEventListener("resize", onResize);
    desktop.addEventListener("change", onDesktop);
    return () => {
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
      view?.removeEventListener("resize", onResize);
      desktop.removeEventListener("change", onDesktop);
    };
  }, []);

  useEffect(() => {
    if (!messages.length && !loading && !state.menu_name) return;
    const container = scroller.current;
    const current = container?.querySelector<HTMLElement>("[data-latest]");
    if (!container || !current) return;
    const gap =
      current.getBoundingClientRect().top -
      container.getBoundingClientRect().top;
    container.scrollTo({
      top: container.scrollTop + gap - 13,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [state.messages.length, loading, state.menu_name]);

  useEffect(() => {
    if (mode !== "review" || !expiry || pending) return;
    const timer = window.setTimeout(
      () => setExpired(true),
      Math.max(expiry - Date.now(), 0),
    );
    return () => clearTimeout(timer);
  }, [expiry, mode, pending]);

  useEffect(() => {
    if (!cartFocus.current) return;
    document
      .querySelector<HTMLElement>(
        sheet ? "[data-sheet-title]" : "[data-cart-title]",
      )
      ?.focus();
    cartFocus.current = false;
  }, [mode, sheet, order?.number]);

  function openPrefs(
    fieldName: keyof Prefs,
    element: HTMLElement | null = document.activeElement as HTMLElement | null,
  ) {
    if (submitting.current) return;
    restore.current = element;
    setPrefField(fieldName);
  }

  const send = (text: string) => {
    voice.current?.stop();
    if (text.trim()) run("chat", { text });
  };
  function change(dish_id: string, quantity: number) {
    run("cart", { dish_id, quantity });
  }
  function review() {
    if (!prefs.address.trim()) {
      setSheet(false);
      openPrefs("address");
      return;
    }
    run("preview");
  }
  function place() {
    if (q)
      run("place", {
        confirmation_id: q.confirmation_id,
        second: q.second,
        approved: true,
      });
  }
  const cartProps = {
    totals,
    mode,
    order,
    address: prefs.address,
    changed,
    locked: pending,
    online,
    expired,
    approved: !!q?.second,
    signIn: state.guest ? () => {
      setSheet(false);
      open("Account");
    } : undefined,
    change,
    review,
    edit: () => run("dismiss"),
    refresh: review,
    approve: place,
    place,
    cancel: () => run("cancel", { order_id: current?.id }),
    reset: () => {
      hide(current!.id);
      setSheet(false);
    },
  };
  const cartTitle = order ? "Order tracking" : q ? "Review order" : "Your cart";
  const welcome: Message = {
    id: 0,
    role: "genie",
    text: state.results.length
      ? "Here are a few local favourites to get you started."
      : "No safe matches right now. Try another cuisine, price range or delivery time.",
    results: state.results.map(present),
  };
  if (state.mode === "Prototype")
    return (
      <main className="grid min-h-dvh place-content-center gap-3 text-center font-display text-2xl text-chilli">
        {error || "Opening Twiggy Genie…"}
        {error && (
          <button className={primary} onClick={() => run("state")}>
            Retry
          </button>
        )}
      </main>
    );
  function renderMessage(message: Message, latest: boolean) {
    if (message.role === "diner")
      return (
        <div
          key={message.id}
          className="flex justify-end"
          data-latest={latest || undefined}
        >
          <p className="max-w-[90%] break-words rounded-2xl rounded-br-md border border-line bg-rose-wash px-3.5 py-2 text-sm font-semibold text-mahogany">
            {message.text}
          </p>
        </div>
      );
    const results = message.results ?? [];
    const repeat = results.find((d) => d.id === state.reorder_id);
    const prior = new Set(repeat ? state.reorder_ids ?? [repeat.id] : []);
    const repeats = results.filter((d) => prior.has(d.id));
    const others = results.filter((d) => !prior.has(d.id));
    const menu = results.length ? state.menu_name : null;
    const card = (dish: Dish) => (
      <DishCard
        key={dish.id}
        dish={dish}
        repeat={prior.has(dish.id)}
        qty={cart[dish.id] || 0}
        onChange={(n) =>
          change(
            dish.id,
            !cart[dish.id] && n === 1 ? state.pending_count || 1 : n,
          )
        }
        locked={pending}
      />
    );
    return (
      <section
        key={message.id}
        data-latest={latest || undefined}
        aria-label="Twiggy Genie message"
        className="min-w-0"
      >
        <div className="mb-3 flex items-start gap-2.5">
          <div className="grid size-9 shrink-0 place-items-center rounded-[11px] border border-trim bg-parchment text-chilli">
            <Sparkles size={17} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold">Twiggy Genie</p>
            <p className="mt-0.5 break-words text-sm leading-relaxed text-muted">
              {menu &&
              (message.id === 0 ||
                message.text.startsWith("You ordered") ||
                message.text.startsWith("These match"))
                ? "You can add more dishes from the same restaurant."
                : message.text}
            </p>
          </div>
        </div>
        {!!message.tools?.length && <ToolDetails tools={message.tools} />}
        {repeat && (
          <section
            aria-label="Order again"
            className="mb-5 mt-3 rounded-2xl border border-trim bg-parchment p-3"
          >
            <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-semibold text-mahogany">
              <RotateCcw size={17} />
              Order again
            </h2>
            <div className="cards grid gap-3 sm:grid-cols-2">
              {repeats.map(card)}
              <div className="flex flex-col items-start justify-center gap-2 text-sm text-muted sm:p-3">
                <p>
                  Say “yes” to add the first dish, or choose “Add again” on any dish. You’ll review the total
                  before placing the order.
                </p>
                <button
                  className={secondary}
                  disabled={pending}
                  onClick={() => send("No thanks")}
                >
                  No thanks
                </button>
              </div>
            </div>
          </section>
        )}
        {!!others.length && (
          <>
            {(menu || repeat || others.length > 3) && (
              <div className="mb-3 mt-4 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-xl font-semibold text-mahogany">
                  {menu
                    ? `Menu from ${menu}`
                    : repeat
                      ? "Other options"
                      : "Available now"}
                </h2>
                <span className="text-sm text-muted">
                  {others.length} {others.length === 1 ? "dish" : "dishes"}
                </span>
              </div>
            )}
            <div className="cards grid grid-cols-1 gap-3 sm:grid-cols-[repeat(3,minmax(0,1fr))]">
              {others.map(card)}
            </div>
          </>
        )}
        {!!results.length && (
          <p className="mt-2 text-xs text-muted">
            Illustrative photos · Check allergens before ordering.
          </p>
        )}
      </section>
    );
  }
  return (
    <div
      className="flex h-dvh min-h-0 flex-col overflow-hidden bg-ivory"
      style={viewport ? { height: viewport } : undefined}
    >
      <header className="shrink-0 border-b border-line bg-paper pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-[62px] max-w-[1312px] items-center justify-between gap-2 px-4 sm:h-[68px] sm:px-7 xl:px-8">
          <div
            className="flex shrink-0 items-center gap-2 sm:gap-2.5"
            aria-label="Twiggy Genie"
          >
            <span className="grid size-[36px] shrink-0 place-items-center rounded-[11px] bg-mahogany text-brass sm:size-[39px]">
              <ChefHat size={21} strokeWidth={1.85} />
            </span>
            <span className="font-display text-[20px] font-semibold leading-none tracking-[-0.045em] sm:text-[26px]">
              Twiggy <span className="text-chilli">Genie</span>
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-1 sm:gap-4">
            <span className="hidden min-h-7 items-center rounded-full border border-line bg-parchment px-2.5 text-xs font-bold text-muted sm:inline-flex">
              {state.mode}
            </span>
            <button
              className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg px-1 text-left text-ink hover:bg-ivory sm:gap-2 sm:px-2"
              onClick={(event) => openPrefs("address", event.currentTarget)}
            >
              <span className="sr-only">Change delivery location</span>
              <MapPin size={17} className="shrink-0 text-chilli" />
              <span className="min-w-0">
                <span className="hidden text-xs font-medium leading-tight text-muted sm:block">
                  Delivering to
                </span>
                <span className="block max-w-[85px] truncate text-sm font-bold sm:max-w-[230px]">
                  {area}
                </span>
              </span>
              <ChevronDown
                size={14}
                className="hidden shrink-0 text-muted sm:block"
              />
            </button>
            <Menu.Root>
              <Menu.Trigger
                ref={profile}
                aria-label="Profile menu"
                className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-parchment text-chilli hover:bg-peach"
              >
                <User size={19} />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content
                  align="end"
                  sideOffset={8}
                  className="z-40 min-w-[218px] rounded-xl border border-line bg-paper p-1.5 shadow-lg"
                >
                  <Menu.Label className="px-3 py-2 text-sm font-bold text-muted">
                    {state.guest ? "Guest" : "Signed in"} · {state.mode}
                  </Menu.Label>
                  <Menu.Item
                    className="flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm font-semibold outline-none data-highlighted:bg-peach"
                    onSelect={() => openPrefs("address", profile.current)}
                  >
                    Delivery preferences
                  </Menu.Item>
                  <Menu.Item
                    className="flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm font-semibold outline-none data-highlighted:bg-peach"
                    onSelect={() => open("Account")}
                  >
                    {state.guest ? "Sign in or create account" : "Account"}
                  </Menu.Item>
                  {[
                    "Share cart",
                    "Order history",
                    "Suggest for now",
                    state.remember
                      ? "Stop using past orders"
                      : "Use past orders for suggestions",
                  ].map((name, i) => (
                    <Menu.Item
                      key={name}
                      className="flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm font-semibold outline-none data-highlighted:bg-peach"
                      onSelect={() =>
                        i === 2
                          ? run("features/suggest")
                          : i === 3
                            ? run("features/memory", {
                                enabled: !state.remember,
                              })
                            : open(name)
                      }
                    >
                      {name}
                    </Menu.Item>
                  ))}
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
          </div>
        </div>
      </header>

      <main className="mx-auto grid min-h-0 w-full max-w-[1312px] flex-1 grid-cols-1 gap-7 px-4 sm:px-7 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-8 xl:px-8">
        <section
          aria-label="Food ordering conversation"
          className="flex min-h-0 min-w-0 flex-col"
        >
          <div
            ref={scroller}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 pt-4 [scrollbar-width:thin] lg:pt-6"
          >
            <div className="relative isolate overflow-hidden rounded-[20px] border border-mahogany bg-mahogany px-4 py-5 text-cream shadow-hero sm:px-7 sm:py-5 xl:px-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[5px] rounded-[14px] border border-brass/30"
              />
              <ServingArt />
              <div className="relative sm:max-w-[calc(100%-210px)] xl:max-w-[calc(100%-245px)]">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold tracking-[0.13em] text-brass">
                  <Sparkles size={14} /> YOUR AI FOOD ASSISTANT
                </p>
                <h1 className="font-display text-[36px] font-semibold leading-[1.02] tracking-[-0.047em] sm:text-[43px] xl:text-[52px]">
                  What are you craving?
                </h1>
                <MealSuggestion
                  disabled={pending || !online}
                  suggest={() => run("features/suggest")}
                />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1.5 border-b border-line pb-3 sm:gap-x-2">
              <span className="mr-1 inline-flex items-center gap-1.5 text-sm font-bold text-muted">
                <SlidersHorizontal size={15} />{" "}
                <span className="hidden xl:inline">Preferences</span>
                <span className="sr-only xl:hidden">Preferences</span>
              </span>
              {(
                [
                  ["address", "Location", MapPin],
                  ["diet", diets[prefs.diet], Leaf],
                  [
                    "allergies",
                    prefs.allergies || "No allergies set",
                    ShieldCheck,
                  ],
                  [
                    "budget",
                    prefs.budget
                      ? `Under ${rupees(Number(prefs.budget))}`
                      : "No budget set",
                    null,
                  ],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  onClick={(event) => openPrefs(key, event.currentTarget)}
                  aria-label={`Edit ${key === "address" ? "delivery address" : key}: ${label}`}
                  className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 text-sm font-semibold text-ink hover:bg-peach sm:px-3"
                >
                  {Icon ? (
                    <Icon
                      size={15}
                      className={`shrink-0 ${key === "diet" ? "text-leaf" : "text-muted"}`}
                    />
                  ) : (
                    <span className="text-sm font-bold text-muted">₹</span>
                  )}
                  <span className="truncate">{label}</span>
                  <ChevronDown size={12} className="shrink-0 text-muted" />
                </button>
              ))}
              <label className="relative inline-flex min-h-11 items-center rounded-full border border-line bg-paper text-sm font-semibold text-ink hover:bg-peach">
                <Clock size={15} className="pointer-events-none absolute left-3 text-muted" />
                <select
                  aria-label="Maximum delivery time"
                  className="min-h-11 appearance-none rounded-full bg-transparent pl-9 pr-8"
                  value={state.profile.delivery_minutes || ""}
                  disabled={pending}
                  onChange={(event) => run("profile", {
                    delivery_minutes: Number(event.target.value) || null,
                  })}
                >
                  <option value="">Any delivery time</option>
                  {[15, 20, 25, 30, 40, 45, 60, 90].map((minutes) => (
                    <option key={minutes} value={minutes}>Within {minutes} min</option>
                  ))}
                </select>
                <ChevronDown size={13} className="pointer-events-none absolute right-3 text-muted" />
              </label>
            </div>

            {limits && (
              <div className="flex items-center justify-between gap-2 text-sm text-muted">
                <span>For this order · {limits}</span>
                {state.items.length ? (
                  <span>Empty cart to reset</span>
                ) : (
                  <button
                    className="min-h-11 min-w-11 font-bold text-chilli"
                    disabled={pending}
                    onClick={() => run("reset_constraints")}
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
            <div className="mb-4 mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <span className="mr-0.5 hidden text-sm font-bold text-muted xl:inline">
                Try asking:
              </span>
              {prompts.map(({ text, icon: Icon }) => (
                <button
                  key={text}
                  disabled={loading || pending}
                  onClick={() => send(text)}
                  className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border border-trim bg-parchment px-2.5 text-left text-sm font-semibold text-chilli-deep hover:bg-peach disabled:text-muted sm:px-3"
                >
                  <Icon size={15} className="shrink-0" /> {text}
                </button>
              ))}
            </div>

            <div
              aria-live="polite"
              aria-relevant="additions"
              className="grid gap-4"
            >
              {!messages.length &&
                renderMessage(welcome, !!state.menu_name && !loading)}
              {messages.map((message, index) =>
                renderMessage(
                  message,
                  !loading && index === messages.length - 1,
                ),
              )}
              {loading && (
                <div
                  data-latest
                  className="flex min-h-11 items-center gap-2 text-sm font-semibold text-muted"
                  role="status"
                >
                  <Sparkles size={17} className="animate-pulse text-chilli" />{" "}
                  {progress || "Checking the menu…"}
                </div>
              )}
            </div>
          </div>

          <div className="z-10 shrink-0 border-t border-line bg-ivory pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2.5 sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {!online && !error && (
              <p
                role="status"
                className="mb-2 flex items-center gap-2 rounded-lg bg-peach px-3 py-2 text-sm font-semibold text-warning"
              >
                <WifiOff size={16} /> You’re offline. Reconnect to search or
                order.
              </p>
            )}
            {error && !panel && !sheet && !prefField && (
              <p role="alert" className="py-2 text-sm font-bold text-chilli">
                {error}
              </p>
            )}
            <Dialog.Root open={sheet} onOpenChange={setSheet}>
              <Dialog.Trigger className="mobile mb-2 flex min-h-11 w-full items-center gap-2 rounded-xl border border-trim bg-parchment px-3 text-left text-sm font-bold text-mahogany hover:bg-peach lg:hidden">
                <ShoppingBag size={17} className="shrink-0 text-chilli" />
                <span className="min-w-0 flex-1">
                  {order
                    ? "Track your demo order"
                    : totals.count
                      ? `Cart · ${totals.count} ${totals.count === 1 ? "item" : "items"}`
                      : "Cart · Empty"}
                </span>
                {!order && (
                  <span className="tabular-nums">
                    {rupees(totals.total / 100)}
                  </span>
                )}
                <ChevronUp size={17} />
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className={`${overlay} lg:hidden`} />
                <Dialog.Content className="sheet fixed inset-x-0 bottom-0 z-40 max-h-[min(82dvh,680px)] overflow-auto overscroll-contain rounded-t-[22px] border border-line bg-paper pb-[env(safe-area-inset-bottom)] shadow-xl lg:hidden">
                  <div className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-parchment px-4 py-1.5 text-mahogany">
                    <Dialog.Title
                      data-sheet-title
                      tabIndex={-1}
                      className="font-display text-2xl font-semibold"
                    >
                      {cartTitle}
                    </Dialog.Title>
                    <Dialog.Close
                      className={iconButton}
                      aria-label="Close cart"
                    >
                      <X size={20} />
                    </Dialog.Close>
                  </div>
                  <Dialog.Description className="sr-only">
                    Review your cart, approve your total, or track your demo
                    order.
                  </Dialog.Description>
                  {error && (
                    <p role="alert" className="px-4 text-chilli">
                      {error}
                    </p>
                  )}
                  <CartContent {...cartProps} />
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
            <form
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                send(draft);
              }}
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-trim bg-paper p-1.5 pl-2.5 shadow-card focus-within:border-chilli sm:pl-3.5"
            >
              <Sparkles
                size={19}
                className="hidden shrink-0 text-chilli sm:block"
                aria-hidden="true"
              />
              <textarea
                ref={composer}
                rows={1}
                value={draft}
                onChange={(event) => {
                  voice.current?.stop();
                  setDraft(event.target.value);
                }}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    send(draft);
                  }
                }}
                aria-label="Message Twiggy Genie"
                placeholder="Ask for a dish…"
                className="min-h-11 min-w-0 flex-1 resize-none rounded-lg px-1 py-2.5 text-base leading-6 placeholder:text-muted"
              />
              <Voice
                ref={voice}
                keyboard={() => composer.current?.focus()}
                write={(text) => setDraft((draft) => [draft.trim(), text].filter(Boolean).join(" "))}
                last={state.messages.at(-1) || ""}
              />
              <button
                type="submit"
                aria-label="Send message"
                disabled={!draft.trim() || loading || pending}
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-chilli text-white hover:bg-chilli-deep disabled:bg-sand disabled:text-muted"
              >
                <ArrowUp size={20} strokeWidth={2.3} />
              </button>
            </form>
            <p className="px-1 pt-1.5 text-center text-sm text-muted">
              <span className="font-bold">Demo mode.</span> No real orders or
              payments.
            </p>
          </div>
        </section>

        <aside
          aria-label="Cart and checkout"
          className="hidden min-h-0 overflow-y-auto pb-5 pt-6 [scrollbar-width:thin] lg:block"
        >
          <section className="overflow-hidden rounded-[20px] border border-line bg-paper shadow-card">
            <div className="flex min-h-[68px] items-center justify-between gap-2 border-b border-line bg-parchment px-5 text-mahogany">
              <h2
                data-cart-title
                tabIndex={-1}
                className="flex items-center gap-2.5 font-display text-[25px] font-semibold tracking-tight"
              >
                <ShoppingBag size={20} className="shrink-0 text-chilli" />{" "}
                {cartTitle}
              </h2>
              {!order && (
                <span className="whitespace-nowrap rounded-full bg-sand px-2.5 py-1 text-xs font-bold text-muted">
                  {totals.count} {totals.count === 1 ? "item" : "items"}
                </span>
              )}
            </div>
            <CartContent {...cartProps} />
          </section>
          {!order && (
            <section className="mt-4 flex gap-3 rounded-2xl border border-line bg-parchment px-4 py-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sand text-chilli">
                <Sparkles size={17} />
              </span>
              <div>
                <h3 className="font-display text-base font-semibold">
                  Make it yours
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  You can say “make it two” or “swap it for something milder” to
                  edit your cart.
                </p>
              </div>
            </section>
          )}
        </aside>
      </main>

      {prefField && (
        <Preferences
          prefs={prefs}
          initialField={prefField}
          close={() => setPrefField(null)}
          error={error}
          save={(p) => run("profile", p)}
          restore={restore}
        />
      )}
      <Dialog.Root
        open={!!panel}
        onOpenChange={(v) => {
          if (!v) {
            open("");
            warn("");
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className={overlay} />
          <Dialog.Content
            aria-describedby={undefined}
            className="options fixed left-1/2 top-1/2 z-40 max-h-[90dvh] w-[calc(100%-2rem)] max-w-[460px] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl border border-line bg-paper p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <Dialog.Title className="font-display text-2xl text-ink">
                {panel}
              </Dialog.Title>
              <Dialog.Close aria-label="Close" className={iconButton}>
                <X />
              </Dialog.Close>
            </div>
            {error && (
              <p role="alert" className="text-chilli">
                {error}
              </p>
            )}
            {panel === "Share cart" ? (
              <Share initialCode={inviteCode} guest={!!state.guest} />
            ) : panel === "Order history" ? (
              state.history?.length ? (
                state.history.map((o) => (
                  <div
                    className="flex justify-between border-b border-line py-2"
                    key={o.id}
                  >
                    <span>{o.status.replaceAll("_", " ")}</span>
                    <strong>{rupees(o.total)}</strong>
                  </div>
                ))
              ) : (
                <p>No past orders yet.</p>
              )
            ) : state.guest ? (
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const password = data.get("password");
                  if (signingUp && password !== confirmation.current?.value) {
                    warn("Passwords don’t match. Please re-enter your confirmation.");
                    confirmation.current?.focus();
                    return;
                  }
                  run(signingUp ? "signup" : "login", {
                    email: data.get("email"),
                    password,
                  });
                }}
                onInput={() => error && warn("")}
              >
                <label>
                  Email
                  <input required type="email" name="email" autoComplete="username" />
                </label>
                <label>
                  Password
                  <input
                    required
                    minLength={8}
                    type="password"
                    name="password"
                    autoComplete={signingUp ? "new-password" : "current-password"}
                  />
                </label>
                {signingUp && (
                  <label>
                    Confirm password
                    <input
                      ref={confirmation}
                      required
                      type="password"
                      autoComplete="new-password"
                    />
                  </label>
                )}
                {state.items.length > 0 && (
                  <p>Create an account to keep this cart. Signing in loads your saved cart. Review it before ordering.</p>
                )}
                <button className="primary" type="submit" disabled={pending}>
                  {signingUp ? "Create account" : "Sign in"}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    warn("");
                    open(signingUp ? "Account" : "Create account");
                  }}
                >
                  {signingUp ? "Back to sign in" : "Create account"}
                </button>
              </form>
            ) : (
              <button onClick={() => run("logout")}>Sign out</button>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
