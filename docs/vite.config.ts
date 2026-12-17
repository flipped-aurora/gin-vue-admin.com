import { defineConfig } from 'vite'
import { resolve } from 'path'

export default defineConfig({
  ssr: {
    format: 'cjs'
  },
  legacy: {
    buildSsrCjsExternalHeuristics: true
  },
  server: {
    host: '0.0.0.0',
    port: 5000,
    proxy: {
      // 开发时定制表单只发往本地插件市场，避免将测试联系方式和文件提交到线上。
      '/pluginApi/customRequirement/': {
        target: 'http://127.0.0.1:8888',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/pluginApi/, '')
      },
      // 统一插件接口代理：/pluginApi/* -> https://plugin.gin-vue-admin.com/api/*
      // 前缀 pluginApi 仅用于路由匹配，转发时会去除。
      // 仅在 vitepress dev 生效；生产需由部署层(nginx)做同样的转发
      '/pluginApi': {
        target: 'https://plugin.gin-vue-admin.com/api',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/pluginApi/, '')
      }
    }
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, '.')  // @ 指向 docs/
    }
  }
})
