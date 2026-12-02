/** One owner for listeners, workers and async generations. Cleanup is idempotent and LIFO. */
export class ResourceScope {
  readonly controller = new AbortController();
  readonly #cleanups: (() => void)[] = [];
  #disposed = false;
  get signal(): AbortSignal {
    return this.controller.signal;
  }
  own(cleanup: () => void): void {
    if (this.#disposed) cleanup();
    else this.#cleanups.push(cleanup);
  }
  listen(
    target: EventTarget,
    event: string,
    listener: EventListener,
    options?: AddEventListenerOptions,
  ): void {
    target.addEventListener(event, listener, options);
    this.own(() => target.removeEventListener(event, listener, options));
  }
  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.controller.abort();
    for (const cleanup of this.#cleanups.splice(0).reverse()) {
      try {
        cleanup();
      } catch {
        /* Release the remaining owners even if one adapter fails. */
      }
    }
  }
}
