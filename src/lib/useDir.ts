import { useCallback, useEffect, useState } from "react";
import { bridge } from "./bridge";
import { classify, KIND_LABEL } from "./classify";
import type { Classified } from "./types";

let rootsCache: { name: string; path: string }[] | null = null;
export function useRoots() {
  const [roots, setRoots] = useState(rootsCache ?? []);
  useEffect(() => {
    if (rootsCache) return;
    bridge.fs.roots().then((r) => {
      rootsCache = r;
      setRoots(r);
    });
  }, []);
  return roots;
}

export function sortEntries(list: Classified[], key: "name" | "size" | "kind" | "date" = "name"): Classified[] {
  const l = [...list];
  const byName = (a: Classified, b: Classified) => a.name.localeCompare(b.name, "tr", { numeric: true });
  l.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    if (key === "size") return b.size - a.size || byName(a, b);
    if (key === "date") return b.mtime - a.mtime;
    if (key === "kind") return KIND_LABEL[a.kind].localeCompare(KIND_LABEL[b.kind], "tr") || byName(a, b);
    return byName(a, b);
  });
  return l;
}

export function useDir(dir: string | undefined) {
  const [entries, setEntries] = useState<Classified[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!dir) return;
    setLoading(true);
    try {
      setEntries((await bridge.fs.list(dir)).map(classify));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [dir]);
  useEffect(() => {
    load();
    let t: number | undefined;
    const off = bridge.fs.onChange(() => {
      window.clearTimeout(t);
      t = window.setTimeout(load, 200);
    });
    return () => {
      off();
      window.clearTimeout(t);
    };
  }, [load]);
  return { entries, loading, error, reload: load };
}
