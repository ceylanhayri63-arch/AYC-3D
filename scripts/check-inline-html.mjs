import { readFileSync } from "node:fs";

for (const file of ["admin.html", "siparis-takip.html"]) {
  const html = readFileSync(file, "utf8");
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  for (const [index, match] of scripts.entries()) {
    try {
      new Function(match[1]);
    } catch (error) {
      console.error(file + " inline script " + (index + 1) + ": " + error.message);
      process.exitCode = 1;
    }
  }
}
