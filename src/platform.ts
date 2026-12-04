/**
 * The hosted page's own services (kept studio, asking Claude, saving files, the owner's connectors).
 * Each is there only when the page is open inside Claude and allowed to use it: everything here answers null otherwise.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function use<T = any>(name: 'db' | 'sample' | 'downloads' | 'mcp'): Promise<T | null> {
  try {
    const claude = (window as any).claude;
    return claude ? ((await claude.use(name)) ?? null) : null;
  } catch {
    return null;
  }
}

/** A failure from one of those services: a plain object with a code, not an Error. */
export const codeOf = (e: unknown): string => (e && typeof e === 'object' && typeof (e as any).code === 'string' ? (e as any).code : '');

export const within = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('timeout')), ms);
    p.then(
      (v) => (clearTimeout(t), ok(v)),
      (e) => (clearTimeout(t), no(e)),
    );
  });
