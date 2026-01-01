import { defineConfig } from 'rollup'
import typescript from '@rollup/plugin-typescript'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import commonjs from '@rollup/plugin-commonjs'

export default [
  // 主入口文件
  defineConfig({
    input: 'src/index.ts',
    output: [
      {
        file: 'dist/index.js',
        format: 'cjs',
        exports: 'named'
      },
      {
        file: 'dist/index.esm.js',
        format: 'es'
      }
    ],
    plugins: [
      nodeResolve({
        preferBuiltins: true
      }),
      commonjs(),
      typescript({
        tsconfig: './tsconfig.json',
        declaration: true,
        declarationDir: 'dist',
        rootDir: 'src'
      })
    ],
    external: [
      'fs',
      'fs-extra',
      'path',
      'os',
      'perf_hooks',
      'events',
      'util',
      'chokidar'
    ]
  }),
  
  // 高级 API 入口
  defineConfig({
    input: 'src/advanced.ts',
    output: [
      {
        file: 'dist/advanced.js',
        format: 'cjs',
        exports: 'named'
      },
      {
        file: 'dist/advanced.esm.js',
        format: 'es'
      }
    ],
    plugins: [
      nodeResolve({
        preferBuiltins: true
      }),
      commonjs(),
      typescript({
        tsconfig: './tsconfig.json',
        declaration: true,
        declarationDir: 'dist',
        rootDir: 'src'
      })
    ],
    external: [
      'fs',
      'fs-extra',
      'path',
      'os',
      'perf_hooks',
      'events',
      'util',
      'chokidar'
    ]
  }),
  
  // 监控模块入口
  defineConfig({
    input: 'src/monitor.ts',
    output: [
      {
        file: 'dist/monitor.js',
        format: 'cjs',
        exports: 'named'
      },
      {
        file: 'dist/monitor.esm.js',
        format: 'es'
      }
    ],
    plugins: [
      nodeResolve({
        preferBuiltins: true
      }),
      commonjs(),
      typescript({
        tsconfig: './tsconfig.json',
        declaration: true,
        declarationDir: 'dist',
        rootDir: 'src'
      })
    ],
    external: [
      'fs',
      'fs-extra',
      'path',
      'os',
      'perf_hooks',
      'events',
      'util',
      'chokidar'
    ]
  })
]