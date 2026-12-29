import { resolve } from 'path';
import tsconfigPaths from 'vite-tsconfig-paths';

import { configDefaults, defineConfig } from 'vitest/config';

const presetInputs = [ '.env.example', 'configs/envs/.env.main' ].map((file) => resolve(__dirname, file).replaceAll('\\', '/'));

export default defineConfig({
  plugins: [
    tsconfigPaths({
      ignoreConfigErrors: true,
    }),
  ],
  test: {
    // Preset tests read these files from disk, outside the module graph used by --changed.
    forceRerunTriggers: [ ...configDefaults.forceRerunTriggers, ...presetInputs ],
    globalSetup: [ './vitest/global-setup.ts' ],
    setupFiles: [ './vitest/setup.ts' ],
    include: [ '**/*.spec.ts', '**/*.spec.tsx' ],
    exclude: [ '**/node_modules/**', '**/node_modules_linux/**' ],
  },
});
