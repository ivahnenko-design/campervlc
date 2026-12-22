// View / preview / apply a change. Needs the token from /api/manage-booking.
// GET ?pay=... : the link to pay the balance of a booking by card.
import { handlers, pay } from "./_lib/wire.js";

export default (req, res) => (req.method === "GET" && req.query?.pay ? pay(req, res) : handlers.change(req, res));
