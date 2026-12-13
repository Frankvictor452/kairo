export const LEVEL_LIMIT = 500;
export type PublicLevel = Readonly<{ id: number; revision: number }>;
export function buildCatalog(entries: readonly PublicLevel[]) {
  const levels = new Map<number, PublicLevel>();
  for (const entry of entries) {
    const { id, revision } = entry;
    if (!Number.isInteger(id) || id < 1 || id > LEVEL_LIMIT || levels.has(id))
      throw new RangeError("Invalid or duplicate level");
    if (
      !Number.isSafeInteger(revision) ||
      revision < 1 ||
      Object.keys(entry).some((k) => k !== "id" && k !== "revision")
    )
      throw new TypeError("Invalid public manifest");
    levels.set(id, Object.freeze({ id, revision }));
  }
  return Object.freeze({
    size: levels.size,
    get: (id: number) => levels.get(id),
  });
}
export const catalog = buildCatalog([{ id: 1, revision: 1 }]);
