export type Store = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * One JSON object kept in localStorage under `sodthis:<slug>:save`. Never throws: if storage is blocked, full or
 * corrupt, the game carries on in memory. `store` is a function because just touching localStorage can throw.
 */
export class SaveSlot {
  readonly key: string;

  /** `oldKey` is where the game saved before it joined Sod This, or null if it never did. */
  constructor(
    slug: string,
    private readonly oldKey: string | null,
    private readonly store: () => Store,
  ) {
    this.key = `sodthis:${slug}:save`;
  }

  /** What was saved, unchecked, or an empty object. */
  read(): Record<string, unknown> {
    try {
      const raw: unknown = JSON.parse(this.text() ?? '{}');
      return typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  write(data: object): void {
    try {
      this.store().setItem(this.key, JSON.stringify(data));
    } catch {
      // Progress lasts until the page closes.
    }
  }

  /** Copies the old save across once. Anything already under the new key is newer, so it wins. */
  private text(): string | null {
    const store = this.store();
    const saved = store.getItem(this.key);
    if (saved !== null || this.oldKey === null) return saved;
    const old = store.getItem(this.oldKey);
    if (old !== null) {
      try {
        store.setItem(this.key, old);
      } catch {
        // Storage is full. The old save still works, and is tried again next time.
      }
    }
    return old;
  }
}
