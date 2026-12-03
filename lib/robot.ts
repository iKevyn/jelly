import "server-only";
import { timingSafeEqual } from "node:crypto";

export function robotOk(req: Request) {
  const token = process.env.ROBOT_TOKEN;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || !got) return false;
  const a = Buffer.from(token), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}
