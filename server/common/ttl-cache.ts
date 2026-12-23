const registry = new Set<{ clear(): void }>();

/** 进程内 TTL 缓存（含并发合并），仅用于非权威展示数据；写档案后由 clearInMemoryCaches 统一失效。 */
export class TtlCache<T> {
  private readonly values = new Map<string, { expires: number; value: T }>();
  private readonly pending = new Map<string, Promise<T>>();

  constructor(private readonly ttlMs: number, private readonly maxSize = 200) {
    registry.add(this);
  }

  async get(key: unknown, load: () => Promise<T>): Promise<T> {
    const id = typeof key === 'string' ? key : JSON.stringify(key);
    const hit = this.values.get(id);
    if (hit && hit.expires > Date.now()) return hit.value;
    const pending = this.pending.get(id);
    if (pending) return pending;
    const promise = load()
      .then((value) => {
        if (this.values.size >= this.maxSize) this.values.clear();
        this.values.set(id, { expires: Date.now() + this.ttlMs, value });
        return value;
      })
      .finally(() => this.pending.delete(id));
    this.pending.set(id, promise);
    return promise;
  }

  clear(): void {
    this.values.clear();
    this.pending.clear();
  }
}

export function clearInMemoryCaches(): void {
  for (const cache of registry) cache.clear();
}
