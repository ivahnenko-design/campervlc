// Wires the guest places to the real Blob store and the guest session.
import checked from "../../src/data/service-places.json" with { type: "json" };
import { authSecret } from "./auth-secret.js";
import { createPlacesUgc, createUgcStore } from "./places-ugc.js";
import { createPlacesHandler } from "./places-ugc-handlers.js";

export const placesUgc = createPlacesUgc({
  store: createUgcStore(),
  knownIds: new Set(checked.places.map((p) => p.id)),
});
export const placesHandler = createPlacesHandler({ ugc: placesUgc, secret: authSecret() });
