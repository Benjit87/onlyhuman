# Manual regression test for import aliases

Run this in a disposable project with the current OnlyHuman skill. The agent performs regeneration, so the Node suite checks the expected file formats separately.

1. Copy the Workspace example from [Import aliases](../doc/DETAILS.md#import-aliases) into `spec/workspace.human`. Give both storage files an `@Storage` header with a child. Add `$Record` and `?Ready` headers with children to the file storage spec.
2. Ask the agent to `regen` workspace. Check that both import paths still end in `.human` and each mode still uses its original qualified service.
3. In the test fixture, create `spec/storage/cache.bot` defining another `@Storage`. Seed the existing workspace bot with `import storage/cache.bot as @Cache` and a fallback child using `@Cache.Storage`. Give `@Workspace` a same-line pointer to a real implementation in the project.
4. Add `- when @File.?Ready -> read @File.$Record` under `@Workspace` in the human file. Ask for `regen` again. Verify that the new references, all three distinct imports and service references, and the original workspace pointer are present.
5. Lint both files. Run `onlyhuman def '@Cache.Storage' spec/workspace.bot` and check that it opens the cache spec. Check the other service names against their original human files and use Go to Definition on the workspace bot header to verify the code pointer.
