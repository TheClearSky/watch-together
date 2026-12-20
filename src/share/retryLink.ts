/**
 * Tries the direct connections again at once, instead of after their pause.
 * The room takes the browser's "online" for a sign that the network may have
 * changed: it measures it afresh, forgets the failures so far, and asks the
 * other side to do the same. Saying it by hand costs nothing more than that.
 */
function retryLink(): void {
  window.dispatchEvent(new Event('online'));
}

export { retryLink };
