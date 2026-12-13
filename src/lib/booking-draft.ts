// The unfinished booking, kept in this browser tab only, so coming back from the
// payment page does not empty the calendar and the guest form. Cleared after payment.
const KEY = "booking-draft";

export function readDraft<T extends object>(): Partial<T> {
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY) || "{}") as Partial<T>;
  } catch {
    return {};
  }
}

export function saveDraft(patch: object) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ ...readDraft(), ...patch }));
  } catch {
    // storage blocked: the form simply starts empty next time
  }
}

export function clearDraft() {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}
