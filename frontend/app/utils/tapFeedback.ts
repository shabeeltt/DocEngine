// a very short vibration, like a tap, on phones that support it (android chrome).
// does nothing on desktops and iphones.
export function tapFeedback() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(8);
  }
}
