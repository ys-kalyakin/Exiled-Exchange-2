import fs from "node:fs";
import type { ProxyResponse } from "./host";

function readJson<T>(relativePath: string): T {
  return JSON.parse(
    fs.readFileSync(new URL(relativePath, import.meta.url), "utf8"),
  ) as T;
}

const tradeItems = readJson<unknown>("../../specs/data/items.json");
const tradeStats = readJson<unknown>("../../specs/data/stats.json");
const itemDrop = readJson<unknown>("../../public/data/item-drop.json");
const fetchResponses = readJson<{ result: unknown[] }>(
  "../../specs/docs/fetchResponses.json",
);

const leagues = {
  result: [
    { id: "Standard", text: "Standard" },
    { id: "Hardcore", text: "Hardcore" },
    { id: "Fate of the Vaal", text: "Fate of the Vaal" },
  ],
};

const searchResult = {
  id: "test-query",
  result: ["test-result"],
  total: 1,
  inexact: false,
};

const fetchResult = { result: [fetchResponses.result[0]] };

/** Minimal PoE trade responses for the UI suite. */
export function tradeProxy(url: string): ProxyResponse | undefined {
  if (url.includes("/api/trade2/data/leagues")) return { json: leagues };
  if (url.includes("/api/trade2/data/items")) return { json: tradeItems };
  if (url.includes("/api/trade2/data/stats")) return { json: tradeStats };
  if (url.includes("/api/trade2/search/")) return { json: searchResult };
  if (url.includes("/api/trade2/fetch/")) return { json: fetchResult };
  if (url.includes("/proxy/data/item-drop.json")) return { json: itemDrop };
  if (url.includes("/proxy/data/namespaceMap.json")) {
    return { json: { schemaVersion: 1, map: [] } };
  }
  if (url.includes("/overviewData.json")) {
    return { json: { rates: { exalted: 10, div: 1 }, type: "Currency" } };
  }
  return undefined;
}
