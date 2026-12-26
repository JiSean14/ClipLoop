import { transformFileSync } from '@babel/core';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const caller = {
  name: 'metro', platform: 'android', bundler: 'metro', engine: 'hermes', isDev: false, supportsReactCompiler: true,
};

/**
 * React Compiler moves a small function out of the code around it. When that code runs while a finger moves, the phone
 * cannot call what was moved out, and closes the app. Neither a browser nor the other tests show it.
 */
test('code that runs while a finger moves calls nothing that was moved out of it', () => {
  const files = readdirSync(__dirname, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
    .map((file) => join(__dirname, file))
    // `runOnJS` keeps a gesture's code where such a call is fine.
    .filter((file) => !readFileSync(file, 'utf8').includes('runOnJS: true'));

  let seen = 0;
  const faults = files.flatMap((filename) => {
    const { code } = transformFileSync(filename, { presets: ['babel-preset-expo'], caller, envName: 'production' })!;
    const captured = [...code!.matchAll(/__closure\s*=\s*\[([^\]]*)\]/g)].map(([, names]) => names.split(','));
    seen += captured.length;
    return captured
      .flat()
      .map((name) => name.trim())
      .filter((name) => /^_temp\d*$/.test(name) && code!.includes(`function ${name}(`))
      .map((name) => `${filename}: ${name}`);
  });
  expect(faults).toEqual([]);
  expect(seen).toBeGreaterThan(20); // Otherwise this looked at the wrong thing.
}, 60_000);
