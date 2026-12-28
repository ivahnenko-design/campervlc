// Wires the guest-account handler to Blob, Resend, Google and SimpleWebAuthn.
import * as webauthn from "@simplewebauthn/server";
import { createUserStore, verifyGoogleCredential } from "./auth.js";
import { authSecret } from "./auth-secret.js";
import { createManagerStore } from "./managers.js";
import { createAuthHandlers } from "./auth-handlers.js";
import { sendLoginCodeEmail } from "./auth-email.js";
import { clientIp, hit } from "./rate-limit.js";

const googleClientId = process.env.GOOGLE_CLIENT_ID || "";

export const authHandler = createAuthHandlers({
  users: createUserStore(),
  managers: createManagerStore(),
  webauthn,
  verifyGoogle: (credential) => verifyGoogleCredential(credential, { clientId: googleClientId }),
  sendCode: (email, code, lang) => sendLoginCodeEmail(email, code, lang),
  secret: authSecret(),
  googleClientId,
  allow: (key, opts) => hit(key, opts),
  ipOf: clientIp,
});
