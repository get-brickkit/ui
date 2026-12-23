# Dither engine

A copy of [dithercn](https://dithercn.dev)'s `dither-core`, under the MIT license in [LICENSE](LICENSE), as `npx shadcn@latest add https://dithercn.dev/r/dither-core.json` writes it. The items get it from there, and this copy is for the site and the tests.

These lines are different:

- `diffuse.ts` allows for `noUncheckedIndexedAccess`.
- In `motion.ts`, the first frame after a start or a pause counts the time since then. It counted as a tenth of a second, so the field jumped.
- In `shader.tsx`, a field that does not compile no longer leaves a shader and a program behind.
- In `shader.tsx`, `levels` goes to 257 and not 256, so blue noise draws every tone it has by default.
