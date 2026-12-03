// Cloudflare entry: the OpenNext app plus a nightly cron that trims old raw events.
// @ts-ignore built by `opennextjs-cloudflare build`
import app from "./.open-next/worker.js";

export default {
  fetch: app.fetch,
  async scheduled(_event: unknown, env: { ROBOT_TOKEN: string }, ctx: { waitUntil(p: Promise<unknown>): void }) {
    const req = new Request("https://jelly.internal/api/robot/limpar", {
      method: "POST",
      headers: { authorization: `Bearer ${env.ROBOT_TOKEN}` },
    });
    ctx.waitUntil(app.fetch(req, env, ctx));
  },
};
