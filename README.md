# A junction that appears during a snapshot

One scenario for [pingdotgg/t3code](https://github.com/pingdotgg/t3code) on Windows. While T3 Code takes a snapshot of a project, one of the project's folders is replaced with a junction to a folder outside the project. Then the project is reverted to that snapshot, as **Revert files too** does. The question is what happens to the files outside.

- `junction-during-snapshot.ts` is the scenario. It uses the checkout's own Git driver with the real Git, real junctions and the real clock, in new temporary folders.
- `summary.mjs` puts the results of several checkouts in one table.
- The workflow runs the scenario on `main`, on the same `main` plus the fix, and on the pull request's head. The table is in the job summary.

## Result

Copied from [this run](https://github.com/Mort1d/t3code/actions/runs/52453901711) on `windows-latest`, commit `d7684e5` of this branch. GitHub shows its summary and log only after sign-in. `review.md` and `private.md` are two dummy files in the folder outside the project.

| The junction appears | main `3c531e1b75` | The same main plus the fix | Pull request `7da51d4b12` |
| --- | --- | --- | --- |
| 100 ms into the snapshot | ✅ both files kept, 3 of 3 | ✅ both files kept, 3 of 3 | ✅ both files kept, 3 of 3 |
| 200 ms into the snapshot | ❌ `review.md` overwritten 3 of 3<br>❌ `private.md` deleted 3 of 3 | ✅ both files kept, 3 of 3 | ✅ both files kept, 3 of 3 |
| 300 ms into the snapshot | ❌ `review.md` overwritten 3 of 3<br>❌ `private.md` deleted 3 of 3 | ✅ both files kept, 3 of 3 | ✅ both files kept, 3 of 3 |
| 400 ms into the snapshot | ❌ `review.md` overwritten 3 of 3<br>❌ `private.md` deleted 3 of 3 | ✅ both files kept, 3 of 3 | ✅ both files kept, 3 of 3 |
| 600 ms into the snapshot | ❌ `review.md` overwritten 3 of 3<br>❌ `private.md` deleted 3 of 3 | ✅ both files kept, 3 of 3 | ✅ both files kept, 3 of 3 |
| 900 ms into the snapshot | ❌ `review.md` overwritten 3 of 3<br>❌ `private.md` deleted 3 of 3 | ✅ both files kept, 3 of 3 | ✅ both files kept, 3 of 3 |
| **Reverts that lost files** | **15 of 18** | **0 of 18** | **0 of 18** |

A snapshot took 2.9 to 11.8 s. In 10 of 54 cases the junction came before Git had read the folder, so it is part of the snapshot.

## Run it yourself

In a T3 Code checkout on Windows with dependencies installed:

```sh
curl.exe -fsSL -o apps/server/src/vcs/junction-during-snapshot.ts https://raw.githubusercontent.com/Mort1d/t3code/lab/junction-during-snapshot/junction-during-snapshot.ts && node apps/server/src/vcs/junction-during-snapshot.ts
```
