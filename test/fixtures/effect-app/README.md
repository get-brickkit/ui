The least that Effect UI, Vite and Tailwind CSS need. `components.json` and
`src/index.css` come from `content/snippets/effect`, so the check installs into
what the Installation page tells people to write. `scripts/check-install.ts`
copies all of it to a temporary folder, adds every item, and builds it.
