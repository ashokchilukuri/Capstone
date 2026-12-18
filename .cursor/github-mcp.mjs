import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const proxy = "C:\\Users\\Ashok CH\\AppData\\Local\\npm-cache\\_npx\\1a3c4333f3a90708\\node_modules\\mcp-remote\\dist\\proxy.js";

const token = execFileSync(
  "powershell.exe",
  [
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    "$OutputEncoding = [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); [Console]::Out.Write([Environment]::GetEnvironmentVariable('GITHUB_PERSONAL_ACCESS_TOKEN','User'))",
  ],
  { encoding: "utf8", windowsHide: true },
).replace(/^\uFEFF/, "").trim();

if (!token) {
  console.error("GitHub token is not saved for this Windows user.");
  process.exit(1);
}

const dir = join(process.env.LOCALAPPDATA || process.env.TEMP, "Capstone");
mkdirSync(dir, { recursive: true });
const headerFile = join(dir, "github-mcp.headers");
writeFileSync(headerFile, `Authorization: Bearer ${token}\n`, { encoding: "utf8" });

const child = spawn(
  process.execPath,
  [
    proxy,
    "https://api.githubcopilot.com/mcp/x/all",
    "--header-file",
    headerFile,
    "--no-oauth",
  ],
  { stdio: "inherit", windowsHide: true },
);

child.on("exit", (code) => process.exit(code ?? 1));
child.on("error", () => process.exit(1));
