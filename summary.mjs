// Puts the results of several checkouts side by side:
//   node summary.mjs "<column title>=<results.json>=<loses|keeps>" ...
// Exits with 1 unless every checkout did what its last word says.
import { appendFileSync, readFileSync } from "node:fs";

const columns = process.argv.slice(2).map((argument) => {
  const [title, file, expected] = argument.split("=");
  return { title, expected, results: JSON.parse(readFileSync(file, "utf8")) };
});
const offsets = [...new Set(columns.flatMap(({ results }) => results.map((r) => r.offset)))];

const fates = (results, key) => {
  const count = (fate) => results.filter((result) => result[key] === fate).length;
  return ["deleted", "overwritten", "kept"]
    .filter((fate) => count(fate) > 0)
    .map((fate) => `${fate === "kept" ? "✅" : "❌"} ${fate} ${count(fate)}/${results.length}`)
    .join(", ");
};
const range = (values) => `${Math.min(...values)}–${Math.max(...values)} ms`;
const all = columns.flatMap(({ results }) => results);
const deleted = ({ results }) => results.filter((result) => result.private === "deleted").length;

const lines = [
  "## Files outside the project after “Revert files too”",
  "",
  "While T3 Code takes a snapshot, the project's `skills` folder is replaced with a junction to a folder outside the project. Then the project is reverted to that snapshot. The folder outside holds two dummy files: `review.md`, whose name the project has too, and `private.md`, which exists nowhere else.",
  "",
  `| The junction appears | File outside | ${columns.map(({ title }) => title).join(" | ")} |`,
  `| --- | --- | ${columns.map(() => "---").join(" | ")} |`,
  ...offsets.flatMap((offset) =>
    ["review", "private"].map((key) => {
      const cells = columns.map(({ results }) =>
        fates(
          results.filter((result) => result.offset === offset),
          key,
        ),
      );
      return `| ${offset} ms into the snapshot | \`${key}.md\` | ${cells.join(" | ")} |`;
    }),
  ),
  `| **All ${columns[0].results.length} reverts** | \`private.md\` | ${columns.map((column) => `**deleted ${deleted(column)} times**`).join(" | ")} |`,
  "",
  `A snapshot took ${range(all.map((result) => result.snapshotTook))}. Where main keeps both files, Git had not read the folder yet when the junction appeared, so the junction is part of the snapshot.`,
  "",
];
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n"));
}

const wrong = columns.filter(({ expected, ...column }) =>
  expected === "loses"
    ? deleted(column) === 0
    : column.results.some((result) => result.review !== "kept" || result.private !== "kept"),
);
for (const { title, expected } of wrong) console.error(`${title}: expected that it ${expected} files.`);
process.exitCode = wrong.length > 0 ? 1 : 0;
