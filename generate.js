// generate.js
const fs = require("fs-extra");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = process.cwd();
const TEMPLATE_DIR = path.join(ROOT, "template");
const CSV_FILE = path.join(ROOT, "websites.csv");
const OUTPUT_BASE = path.join(ROOT, "build");
const TMP_BASE = path.join(ROOT, ".tmp_sites");

function parseCSV(csvText) {
  // Simple CSV parser for this format - handles quoted fields with newlines
  const rows = [];
  let cur = "";
  let inQuote = false;
  const records = [];
  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (ch === '"') {
      inQuote = !inQuote;
      cur += ch;
    } else if (ch === "\n" && !inQuote) {
      records.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim() !== "") records.push(cur);

  const parsed = records.map((line) => {
    const cols = [];
    let buffer = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"' && line[i - 1] !== "\\") {
        quoted = !quoted;
        continue;
      }
      if (c === "," && !quoted) {
        cols.push(buffer);
        buffer = "";
      } else {
        buffer += c;
      }
    }
    cols.push(buffer);
    return cols.map((c) => c.trim());
  });

  return parsed;
}

function normalizeHeadingText(text) {
  // find [[ a | b | c ]] and pick first option (trimmed)
  const re = /\[\[\s*([^\]]+)\s*\]\]/;
  const m = text.match(re);
  if (!m) return text;
  const parts = m[1].split("|").map((p) => p.trim());
  const choice = parts[0] || "";
  return text.replace(re, choice);
}

async function main() {
  console.log("Reading CSV:", CSV_FILE);
  const csvText = await fs.readFile(CSV_FILE, "utf8");
  const parsed = parseCSV(csvText).filter((r) => r.length > 1);

  // header
  const header = parsed[0].map((h) => h.toLowerCase());
  const rows = parsed.slice(1).map((cols) => {
    const obj = {};
    header.forEach((h, i) => (obj[h] = cols[i] || ""));
    return obj;
  });

  // cleanup
  await fs.remove(TMP_BASE);
  await fs.remove(OUTPUT_BASE);
  await fs.ensureDir(TMP_BASE);
  await fs.ensureDir(OUTPUT_BASE);

  for (const row of rows) {
    const domain = row.domain;
    console.log("\n---");
    console.log("Processing:", domain);

    const siteTmp = path.join(TMP_BASE, domain);
    // copy template
    await fs.copy(TEMPLATE_DIR, siteTmp);
    // replace placeholders in specific files
    // 1) Heading.jsx: replace [[ ... ]] with first choice
    const headingPath = path.join(siteTmp, "src", "components", "Heading.jsx");
    let headingText = await fs.readFile(headingPath, "utf8");
    headingText = normalizeHeadingText(headingText);
    await fs.writeFile(headingPath, headingText, "utf8");

    // 2) Contact.jsx: replace {{ phone }} and {{ address }}
    const contactPath = path.join(siteTmp, "src", "components", "Contact.jsx");
    let contactText = await fs.readFile(contactPath, "utf8");
    contactText = contactText.replace(/\{\{\s*phone\s*\}\}/g, row.phone || "");
    // Address might contain newlines — convert to single-line
    const addressSingle = (row.address || "").replace(/\r?\n/g, ", ").replace(/,+\s*/, ", ").trim();
    contactText = contactText.replace(/\{\{\s*address\s*\}\}/g, addressSingle);
    await fs.writeFile(contactPath, contactText, "utf8");

    // 3) Optionally we can update title/description in index.html or App.jsx — minimal for now
    // Build the site
    console.log("Installing dependencies for", domain, "(this runs npm install inside the template) ...");
    try {
      execSync("npm install", { cwd: siteTmp, stdio: "inherit" });
    } catch (err) {
      console.error("npm install failed for", domain);
      throw err;
    }

    console.log("Building site for", domain);
    try {
      // Vite's build output by default is dist; we'll copy dist -> ../build/<domain>
      execSync("npm run build", { cwd: siteTmp, stdio: "inherit" });
    } catch (err) {
      console.error("Build failed for", domain);
      throw err;
    }

    const distSrc = path.join(siteTmp, "dist"); // vite default
    const outDir = path.join(OUTPUT_BASE, domain);
    await fs.ensureDir(outDir);
    await fs.copy(distSrc, outDir);
    console.log("Built and copied to", outDir);
    // optionally cleanup node_modules for this temp site to save space
    await fs.remove(path.join(siteTmp, "node_modules"));
    await fs.remove(path.join(siteTmp, "dist"));
  }

  console.log("\nAll done. Final build folders inside:", OUTPUT_BASE);
  console.log("Structure example:");
  console.log("/build");
  rows.forEach((r) => console.log(" -", r.domain));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
