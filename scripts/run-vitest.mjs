// En Windows, Vitest falla ("Cannot read properties of undefined (reading 'config')") cuando la
// carpeta actual llega con la letra de unidad en minúscula ("c:\..."), algo habitual en terminales
// de VS Code y Git Bash. Se vuelve a lanzar con la letra en mayúscula.
import {spawnSync} from 'node:child_process';

const cwd = process.cwd().replace(/^[a-z]:/, m => m.toUpperCase());
const result = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2)], {
  cwd,
  stdio: 'inherit'
});
process.exit(result.status ?? 1);
