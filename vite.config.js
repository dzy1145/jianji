import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    uni(),
  ],
  server: {
    watch: {
      // HBuilderX 保存时会在源目录里建临时文件/临时目录，Vite 去 watch 它们会抛
      // EBUSY（Windows 文件占用）把 dev server 直接打挂。只忽略点开头的临时目录，
      // 正常源码改动照样热更新。
      ignored: ['**/.*.tmpdir/**', '**/.*.tmp/**', '**/node_modules/**', '**/unpackage/**']
    }
  },
})