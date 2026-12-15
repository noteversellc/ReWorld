import {build} from 'vite'
import {resolve} from 'node:path'
await build({configFile:false,publicDir:false,esbuild:{jsx:'automatic'},build:{
 ssr:resolve('brand/site.tsx'),outDir:'output/brand-render',
 rollupOptions:{output:{entryFileNames:'render.mjs'}}
}})
await import('../output/brand-render/render.mjs')
