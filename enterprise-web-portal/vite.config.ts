import tailwindcss from '@tailwindcss/vite';
import adapterNode from '@sveltejs/adapter-node';
import adapterStatic from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env || {};
const isStaticDemo = env.STATIC_DEMO === 'true';
const rawBase = env.BASE_PATH || '';
const basePath: '' | `/${string}` = rawBase.startsWith('/') ? (rawBase as `/${string}`) : '';

export default defineConfig({
  plugins: [
    tailwindcss(),
    sveltekit({
      preprocess: vitePreprocess(),
      alias: {
        $lib: 'src/lib'
      },
      paths: {
        base: basePath
      },
      adapter: isStaticDemo
        ? adapterStatic({
            pages: 'build',
            assets: 'build',
            fallback: '404.html'
          })
        : adapterNode({
            out: 'build',
            precompress: true
          })
    })
  ]
});
