/** 按书卷懒加载并记住（失败不记住，下次翻章再取）。神学课与神学提示共用，避免两份一样的缓存代码 */
export function createBookLoaderCache<T>(loaders: Record<string, () => Promise<T>>): (bookId: string) => Promise<T> {
  const pending = new Map<string, Promise<T>>();
  return (bookId: string): Promise<T> => {
    const id = bookId.trim().toUpperCase();
    const hit = pending.get(id);
    if (hit) return hit;
    const p = loaders[id]().catch((err: unknown) => {
      pending.delete(id);
      throw err;
    });
    pending.set(id, p);
    return p;
  };
}
