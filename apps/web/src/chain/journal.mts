import { check, matches, next, type Profile } from "../game/rules.mts";
type Status = readonly [bigint, number, number];
export function reconcile(
  confirmed: Status,
  latest: Status,
  previous?: Profile,
) {
  const [nonce, runs, room] = confirmed;
  const state = { nonce, runs, room };
  check(
    matches(state, latest) && (!previous || matches(next(previous), confirmed)),
  );
  return state;
}
export function journal(
  store: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  key: string,
) {
  const pending = () => store.getItem(key) as `0x${string}` | null;
  return {
    pending,
    record(hash: `0x${string}`) {
      store.setItem(key, hash);
    },
    release(hash: string | null) {
      if (hash && pending() === hash) store.removeItem(key);
    },
    async guard<T>(
      p: Profile,
      status: () => Promise<Status>,
      action: () => Promise<T>,
    ) {
      const submit = async () => {
        check(matches(p, await status()) && !pending());
        return action();
      };
      if (!navigator.locks) return submit();
      return navigator.locks.request(key, { ifAvailable: true }, (lock) => {
        check(lock);
        return submit();
      });
    },
  };
}
