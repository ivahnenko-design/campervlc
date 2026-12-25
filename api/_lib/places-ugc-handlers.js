// /api/contract?scope=places&action=...
//   GET  public                      approved entries, no sign-in
//   GET  mine                        the guest's own entries with their status
//   POST review | check | place      a new entry, hidden until the owner approves it
//   POST delete { id } | delete-all  the guest takes their entries back
// The owner's side is view=places-ugc in contract-handlers.js.
import { sessionFromRequest } from "./auth.js";
import { ContractError } from "./contracts.js";

const GET = ["public", "mine"];
const POST = ["review", "check", "place", "delete", "delete-all"];

export function createPlacesHandler({ ugc, secret, now = () => Date.now() }) {
  const reply = (res, status, code) => res.status(status).json({ error: code, code });
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    try {
      const action = String(req.query?.action || "");
      if (!GET.includes(action) && !POST.includes(action)) return reply(res, 400, "bad_input");
      if (req.method !== (GET.includes(action) ? "GET" : "POST")) return reply(res, 405, "method_not_allowed");
      if (action === "public") {
        const view = await ugc.publicView();
        res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=600");
        return res.status(200).json(view);
      }
      // Cookie-authenticated changes must come from our own page (JSON fetch), not a cross-site form.
      if (req.method === "POST" && !/application\/json/i.test(String(req.headers?.["content-type"] || ""))) {
        return reply(res, 415, "bad_content_type");
      }
      const session = sessionFromRequest(req, secret, now());
      if (!session) return reply(res, 401, "login_required");
      if (action === "mine") return res.status(200).json({ items: await ugc.mine(session.userId) });
      if (action === "delete") {
        await ugc.remove(session.userId, req.body?.id);
        return res.status(200).json({ ok: true });
      }
      if (action === "delete-all") {
        await ugc.removeAll(session.userId);
        return res.status(200).json({ ok: true });
      }
      return res.status(200).json({ item: await ugc.submit(session, action, req.body) });
    } catch (err) {
      if (err instanceof ContractError) return reply(res, err.status, err.code);
      console.error("places handler failed:", err);
      return reply(res, 500, "internal");
    }
  };
}
