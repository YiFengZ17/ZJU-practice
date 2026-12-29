// Always test the public production bundle. Render tests also need source imports.
import { createServer, preview } from "vite";
const options = { host: "127.0.0.1", port: 0 };
const dev = await createServer({ server: options });
try {
  await dev.listen();
  process.env.BASE_URL = dev.resolvedUrls.local[0];
  await import("./render.mjs");
} finally {
  await dev.close();
}
const prod = await preview({ preview: options, build: { outDir: process.argv[2] || "dist" } });
try {
  process.env.BASE_URL = prod.resolvedUrls.local[0];
  await import("./browser.mjs");
  await import("./progress.mjs");
} finally {
  await prod.close();
}
