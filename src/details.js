// Extra event details for the shelf (Wikipedia intro, connections, deaths…),
// kept out of events.json so startup stays light. scripts/build-events.mjs
// writes them into public/data/details/<shard>.json; the browser loads one
// shard the first time an event in it is opened.

export const DETAIL_SHARDS = 64;

/** Which shard file holds an event's details (null for ids without any). */
export function shardOf(id) {
  const m = /^Q(\d+)$/.exec(id);
  return m ? Number(m[1]) % DETAIL_SHARDS : null;
}

const shards = new Map(); // shard → Promise<object>

/** Details for one event, or null. Never throws: the shelf works without them. */
export async function loadDetails(id) {
  const shard = shardOf(id);
  if (shard == null) return null;
  if (!shards.has(shard)) {
    const url = `/data/details/${shard}.json`;
    shards.set(shard, fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => {
      shards.delete(shard); // try again next time
      return {};
    }));
  }
  return (await shards.get(shard))[id] ?? null;
}
