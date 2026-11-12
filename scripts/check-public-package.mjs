import { execFileSync } from "node:child_process";

// Inspect the exact staged package, rather than local databases or ignored files.
const git = (...args) =>
  execFileSync("git", args, { maxBuffer: 32 * 1024 * 1024 });
const files = git("ls-files", "--cached", "-z")
  .toString()
  .split("\0")
  .filter(Boolean);
const privatePath =
  /^(?:data|backups|artifacts|uploads|photos|node_modules|\.next[^/]*)(?:\/|$)|\.(?:db|sqlite|sqlite3)(?:-[^/]*)?$|(?:^|\/)\.DS_Store$/i;
const patterns = [
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  [
    "GitHub token",
    /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/,
  ],
  ["AWS access key", /\bAKIA[A-Z0-9]{16}\b/],
  ["OpenAI project key", /\bsk-proj-[A-Za-z0-9_-]{40,}\b/],
];
const problems = [];
for (const file of files) {
  if (
    privatePath.test(file) ||
    (/(^|\/)\.env(?:\.|$)/.test(file) && file !== ".env.example")
  ) {
    problems.push(`${file}: private or generated file`);
    continue;
  }
  const contents = git("show", `:${file}`).toString("utf8");
  for (const [name, pattern] of patterns) {
    if (pattern.test(contents)) problems.push(`${file}: ${name}`);
  }
}
if (problems.length) {
  console.error(
    "Staged package check failed (matching values are hidden):\n" +
      problems.join("\n"),
  );
  process.exitCode = 1;
} else {
  console.log(
    `Staged package check passed: ${files.length} files; no blocked private paths or recognizable credential formats.`,
  );
}
