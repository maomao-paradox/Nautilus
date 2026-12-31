import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import { createManifest, type ManifestPageFlags } from "./src/manifest.config";
import { loadEnv } from "vite";
import path from "path";
import encryptFileMapPlugin from "./scripts/encrypt-file-map";
import scanFiles from "./scripts/scan-input-file.js";
import generateFileMapPlugin from "./scripts/generate-file-map";
import checkSwSafe from "./scripts/vite-plugin-check-sw-safe";
import tailwindcss from "@tailwindcss/vite"; // 导入插件
import { resolveAppDomains } from "./src/modules";

export default ({
  mode,
  command,
  isSsrBuild,
  isPreview,
}: {
  mode: string;
  command: string;
  isSsrBuild: boolean;
  isPreview: boolean;
}) => {
  const env = loadEnv(mode, process.cwd(), "");
  const appDomains = resolveAppDomains(env.VITE_APP_DOMAIN);
  const isEnvEnabled = (key: string, defaultValue = true): boolean =>
    env[key] === undefined ? defaultValue : env[key].toLowerCase() !== "false";
  const pages: ManifestPageFlags = {
    popup: isEnvEnabled("VITE_BUILD_POPUP") || true, // 弹窗默认启用
    options: isEnvEnabled("VITE_BUILD_OPTIONS"),
    sidepanel: isEnvEnabled("VITE_BUILD_SIDEPANEL"),
    devtools: isEnvEnabled("VITE_BUILD_DEVTOOLS"),
  };
  console.table({
    脚本: env.VITE_CONTENT_DOMAIN.split(","),
    模组: appDomains,
    页面: [
      "_POPUP", // 弹窗默认启用
      isEnvEnabled("VITE_BUILD_OPTIONS") ? "_OPTIONS" : undefined,
      isEnvEnabled("VITE_BUILD_SIDEPANEL") ? "_SIDEPANEL" : undefined,
      isEnvEnabled("VITE_BUILD_DEVTOOLS") ? "_DEVTOOLS" : undefined,
    ].filter(Boolean),
  });

  const isEncryptEnabled = isEnvEnabled("ENCRYPT_FILE_MAP");
  const isGenerateSourceMaps = isEnvEnabled("GENERATE_SOURCE_MAPS");
  const isChunkAnonymous = isEnvEnabled("CHUNK_ANONYMOUS");
  const isProduction = env.NODE_ENV === "production";

  return defineConfig({
    // 开发服务器配置：监听所有网络接口，支持远程访问
    server: {
      host: "0.0.0.0",
      port: 5432,
      strictPort: false,
    },
    resolve: {
      alias: [
        // 更具体的 shared 别名必须在 @shared 兜底之前
        {
          find: "@shared/types",
          replacement: path.resolve(__dirname, "../shared/src/types"),
        },
        {
          find: "@shared/icons",
          replacement: path.resolve(
            __dirname,
            "../shared/src/assets/icons",
          ),
        },
        {
          find: "@shared/components",
          replacement: path.resolve(__dirname, "../shared/src/components"),
        },
        {
          find: "@shared",
          replacement: path.resolve(__dirname, "../shared/src"),
        },
        {
          find: "@main-world",
          replacement: path.resolve(__dirname, "../main-world/src"),
        },
        {
          find: "@nightingale",
          replacement: path.resolve(__dirname, "./src"),
        },
      ],
    },
    root: "src/",
    // public 位于包根（src 的上级），crx 插件按 vite root 解析
    publicDir: "../public",
    envDir: ".",
    cacheDir: "../../node_modules/.vite",
    plugins: [
      react(),
      tailwindcss(), // 添加插件
      crx({
        manifest: createManifest(pages),
        contentScripts: {
          injectCss: false,
        },
      }),
      checkSwSafe({
        entryPattern: /service-worker\/background\.(ts|js)$/,
        failOnError: true,
        reportInsideFunction: true,
      }),
      generateFileMapPlugin(),
      isEncryptEnabled
        ? encryptFileMapPlugin(env.VITE_FILE_MAP_KEY)
        : undefined,
      {
        name: "post-build-actions", // 插件名称
        closeBundle: () => {
          console.log("✅ 构建完成，dist 目录已生成！");
          // 在这里调用你的打包脚本或执行任何 Node.js 代码
          // 例如：
          // execSync('npm run zip');
          // 或执行你之前的打包逻辑
          // console.log("📦 开始执行打包压缩...");
          // ... 你的打包逻辑
        },
      },
    ].filter(Boolean) as any,
    esbuild: {
      // 只标记 console.log 为纯函数，生产构建时移除
      pure: mode === "production" ? ["console.log", "console.info"] : [],
      // 如果你也想删除 debugger 语句，可以同时保留 drop
      drop: mode === "production" ? ["debugger"] : [],
      minifyIdentifiers: true,
      minifySyntax: true,
      minifyWhitespace: true,
      mangleQuoted: true,
    },
    build: {
      // 统一输出到 workspace 根 dist，保持 main-world/merge-map 与既有产物布局不变
      outDir: path.resolve(__dirname, "../../dist"),
      emptyOutDir: true,
      modulePreload: false,
      minify: "esbuild",
      manifest: true,

      chunkSizeWarningLimit: 1024,
      sourcemap: isGenerateSourceMaps,
      cssCodeSplit: true,
      rollupOptions: {
        onwarn(warning, warn) {
          // 过滤所有提到的警告
          const ignored = [
            "contains an annotation that Rollup cannot interpret",
            // 'Use of eval'
          ];
          if (ignored.some((msg) => warning.message.includes(msg))) {
            return;
          }
          warn(warning);
        },
        input: isProduction
          ? {
              ...(pages.devtools
                ? scanFiles({
                    dirPath: "src/pages/devtools",
                    prefix: "devtools",
                    extFilter: ".html",
                  })
                : {}),
              ...scanFiles({
                dirPath: "src/modules",
                prefix: "modules",
                useIndexFile: true,
                recursive: true,
                nameFilter: appDomains,
              }),
              ...scanFiles({
                dirPath: "src/content",
                prefix: "content",
                exclude: ["main.ts"],
                nameFilter: [
                  ...env.VITE_CONTENT_DOMAIN.toLowerCase()
                    .split(",")
                    .map((item) => "content-" + item.trim()),
                ],
              }),
              // ...scanFiles({
              //   dirPath: "src/main-world",
              //   prefix: "main-world",
              //   useIndexFile: true,
              //   recursive: true,
              // }),
            }
          : {},
        output: {
          manualChunks: isProduction
            ? {
                // DOM 工具 - 仅限有 DOM 访问权限的上下文使用
                "infrastructure-chrome": [
                  "@nightingale/service-worker/chrome-api",
                ],
                // DOM 工具 - 仅限有 DOM 访问权限的上下文使用
                "infrastructure-document": ["@nightingale/document-api"],
                // react: ["react", "react-dom/client"],
                antd: ["antd", "@ant-design/icons"],
                message: ["@nightingale/message"],
                "content-runtime": ["@nightingale/content/runtime"],
                // 基础设施 - 纯函数工具，可在 Service Worker 中使用
                "infrastructure-utils": ["@nightingale/utils"],
              }
            : undefined,
          chunkFileNames: (chunkInfo: any) => {
            // console.log(chunkInfo.name);
            return `js/chunk-${isChunkAnonymous ? "" : "[name]-"}[hash].js`;
          },
          assetFileNames: (assetInfo: any) => {
            // console.log(assetInfo.names);
            const fileExtname = path.extname(assetInfo.names?.[0] || "");
            if ([".ttf", ".otf", ".woff", ".woff2"].includes(fileExtname)) {
              return `fonts/[hash].[ext]`;
            } else if (
              [".png", ".jpg", ".jpeg", ".gif", ".svg"].includes(fileExtname)
            ) {
              return `imgs/[hash].[ext]`;
            } else if (
              [
                ".webp",
                ".mp3",
                ".wav",
                ".ogg",
                ".mp4",
                ".webm",
                ".eot",
              ].includes(fileExtname)
            ) {
              return `static/[hash].[ext]`;
            } else if ([".md"].includes(fileExtname)) {
              return `docs/[hash].[ext]`;
            } else if (fileExtname === ".css") {
              return `css/[hash].[ext]`;
            } else if (fileExtname === ".js") {
              return `js/[hash].[ext]`;
            }
            return `[hash].[ext]`;
          },
          entryFileNames: (entryInfo: any) => {
            // console.log(entryInfo.name);
            const chunkName = entryInfo.name || "";
            if (chunkName.startsWith("content/")) {
              return `js/content-[hash].js`;
            } else if (chunkName.startsWith("modules/")) {
              return `js/modules-[hash].js`;
            } else if (chunkName.startsWith("devtools/")) {
              return `js/devtools-[hash].js`;
            } else {
              return `js/[hash].js`;
            }
          },
        },
      },
    },
    optimizeDeps: {
      include: ["react", "react-dom/client"],
      esbuildOptions: {
        target: "es2022",
      },
    },
  });
};
