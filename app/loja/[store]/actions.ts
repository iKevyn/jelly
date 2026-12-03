"use server";
import { requireStore } from "@/lib/dal";
import { elementDetail } from "@/lib/stats";
import { parseDays } from "@/lib/format";

export async function loadDetail(store: string, key: string, d: number) {
  await requireStore(store); // client can only load their own store
  return elementDetail(store, key, parseDays(d));
}
