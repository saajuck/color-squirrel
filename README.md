# Color Squirrel

Outil web personnel d'aide au choix des couleurs : roue chromatique de peintre (RJB) et harmonies, pipette sur image (upload, copier-coller, URL), palettes en onglets, moodboard par projet.

Specs : [Specs — Outil de choix de couleurs](https://claude.ai/artifact/1ZQmfpbz8xYtBwADiMXESz) (doc privé).

```bash
pnpm install
pnpm dev     # http://localhost:3000
pnpm check   # lint + typecheck + test + build
```

## Crédits

Catalogue de peintures (`data/paints.json`) : [Arcturus5404/miniature-paints](https://github.com/Arcturus5404/miniature-paints), licence MIT, © 2022 Rick Fleuren. Réimport : `node scripts/import-paints.mjs <chemin du dépôt cloné>`.
