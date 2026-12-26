export type Dish = {
  id: string;
  name: string;
  restaurant: string;
  price: number;
  eta: number;
  veg_type: string;
  spice_level: number;
  allergens: string[] | null;
  quantity?: number;
};
export type State = {
  items: Dish[];
  version?: number;
  results: Dish[];
  reorder_ids?: string[];
  reorder_id?: string | null;
  menu_name?: string | null;
  total: number;
  profile: Record<string, string | number>;
  messages: string[];
  trace?: string[];
  preview?: {
    confirmation_id: string;
    expires: number;
    total: number;
    second: boolean;
    eta: number;
  };
  order?: { id: string; status: string; total: number };
  history?: { id: string; status: string; total: number }[];
  rules?: { diet?: string; avoid?: string[]; max_eta?: number; cap?: number };
  mode: string;
  remember?: boolean;
  guest?: boolean;
  pending_count?: number;
};
export const initial: State = {
  items: [],
  results: [],
  total: 0,
  profile: {
    city: "Bengaluru",
    diet: "veg",
    budget: 500,
    allergies: "",
    address: "",
  },
  messages: [],
  mode: "Prototype",
};
export async function request(
  action: string,
  data: Record<string, unknown> = {},
  progress?: (v: string) => void,
): Promise<State> {
  const routes: Record<string, string> = {
    signup: "auth/signup",
    login: "auth/login",
    logout: "auth/logout",
    guest: "auth/guest",
    preview: "orders/preview",
    place: "orders",
    cancel: "orders/" + data.order_id,
  };
  const method =
    action === "state" ? "GET" : action === "cancel" ? "DELETE" : "POST";
  const res = await fetch("/api/" + (routes[action] || action), {
    method,
    headers: { "Content-Type": "application/json", "X-Twiggy": "1" },
    body: method === "POST" ? JSON.stringify(data) : undefined,
    cache: "no-store",
  });
  if (action === "state" && [401, 400].includes(res.status))
    return request("guest");
  if (action === "chat" && res.ok && res.body) {
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const parts = buffer.split("\n\n");
      buffer = parts.pop()!;
      for (const part of parts) {
        const event = JSON.parse(part.slice(6));
        if (event.detail) throw Error(event.detail);
        if (event.progress) progress?.(event.progress);
        else return event;
      }
    }
    throw Error("Connection interrupted. Refresh to check your bag.");
  }
  const result = await res.json();
  if (!res.ok) {
    if (action === "place" && result.detail?.includes("expired"))
      throw Error("Preview expired. Edit the bag and review again.");
    if (["cart", "preview"].includes(action)) {
      if (
        !data.allow_budget &&
        result.detail?.startsWith("Over your saved") &&
        confirm(result.detail)
      )
        return request(action, { ...data, allow_budget: true });
      if (
        !data.switch &&
        result.detail?.startsWith("Switch restaurants") &&
        confirm(result.detail)
      )
        return request(action, { ...data, switch: true });
    }
    throw Error(result.detail || "Please retry.");
  }
  if (action === "logout") return request("guest");
  if (action === "cancel") return request("state");
  return result;
}
