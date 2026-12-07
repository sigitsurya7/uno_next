import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    ignores: ['.next/**', 'node_modules/**', 'tools/**', 'next-env.d.ts']
  },
  {
    rules: {
      // DiceBear SVG avatars with an initials fallback; next/image adds nothing for remote SVGs.
      '@next/next/no-img-element': 'off',
      '@typescript-eslint/no-explicit-any': 'error'
    }
  }
];

export default config;
