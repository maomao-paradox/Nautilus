// webpack.mainworld.config.js
const path = require("path");
const fs = require("fs");
const webpack = require("webpack");
const { DefinePlugin } = webpack;

function toArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function scanFiles(options) {
  const {
    dirPath,
    prefix,
    nameFilter = [],
    extFilter = [".js", ".ts", ".jsx", ".tsx"],
    exclude = [],
    useIndexFile = false,
    recursive = false,
    indexFileNames = ["index.ts", "index.tsx", "index.js", "index.jsx"],
  } = options;

  const nameFilters = toArray(nameFilter);
  const extFilters = toArray(extFilter);
  const excludeSet = new Set(exclude);
  const resolvedPath = path.resolve(__dirname, dirPath);
  const inputConfig = {};

  const shouldIncludeName = (name) =>
    nameFilters.length === 0 || nameFilters.includes(name);
  const isValidExt = (file) => extFilters.includes(path.extname(file));

  function walk(currentDir, keyPrefix) {
    let items;
    try {
      items = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch (e) {
      console.error(`读取目录失败: ${currentDir}`, e);
      return;
    }

    for (const item of items) {
      const fullPath = path.resolve(currentDir, item.name);

      if (item.isFile()) {
        if (excludeSet.has(item.name)) continue;
        if (!isValidExt(item.name)) continue;
        const ext = path.extname(item.name);
        const baseName = path.basename(item.name, ext);
        if (!shouldIncludeName(baseName)) continue;
        inputConfig[`${keyPrefix}/${baseName}`] = fullPath;
        continue;
      }

      if (!item.isDirectory()) continue;
      if (!shouldIncludeName(item.name)) continue;

      if (useIndexFile) {
        const indexFile = indexFileNames
          .map((f) => path.resolve(fullPath, f))
          .find((f) => fs.existsSync(f));
        if (indexFile) {
          inputConfig[`${keyPrefix}/${item.name}`] = indexFile;
          continue;
        }
      }

      if (recursive) walk(fullPath, `${keyPrefix}/${item.name}`);
    }
  }

  try {
    walk(resolvedPath, prefix);
  } catch (e) {
    console.error(`扫描${dirPath}失败:`, e);
  }
  return inputConfig;
}

const mainWorldEntries = scanFiles({
  // 本包源码根即 packages/main-world/src
  dirPath: "src",
  prefix: "main-world",
  useIndexFile: true,
  recursive: true,
});

// 产物统一输出到 workspace 根 dist，供根目录 merge-map 合并
const DIST_DIR = path.resolve(__dirname, "./dist");
const MAP_FILE = path.resolve(DIST_DIR, "mainworld-manifest.json");

class MainWorldManifestPlugin {
  apply(compiler) {
    compiler.hooks.done.tap("MainWorldManifestPlugin", (stats) => {
      const info = stats.toJson({
        all: false,
        entrypoints: true,
        assets: true,
      });
      if (!info.entrypoints) return;

      let map = {};
      if (fs.existsSync(MAP_FILE)) {
        try {
          map = JSON.parse(fs.readFileSync(MAP_FILE, "utf8"));
        } catch {}
      }

      for (const [name, ep] of Object.entries(info.entrypoints)) {
        if (!name.startsWith("main-world/")) continue;
        const jsAsset = (ep.assets || []).find((a) =>
          (a.name || a).endsWith(".js"),
        );
        if (!jsAsset) continue;
        const file = typeof jsAsset === "string" ? jsAsset : jsAsset.name;
        map[`js/${name}`] = `js/${path.basename(file)}`;
      }

      fs.mkdirSync(path.dirname(MAP_FILE), { recursive: true });
      fs.writeFileSync(MAP_FILE, JSON.stringify(map, null, 2));
    });
  }
}

module.exports = (env, argv) => {
  const isProduction = argv.mode === "production";

  return {
    mode: argv.mode || "production",
    entry: mainWorldEntries,
    output: {
      path: DIST_DIR,
      filename: (pathData) => {
        const name = pathData.chunk?.name || "";
        if (name.startsWith("main-world/")) return "js/[contenthash].iife.js";
        return "js/[contenthash].js";
      },
      chunkFilename: "js/chunk-[name]-[contenthash].js",
      assetModuleFilename: "static/[hash][ext]",
      clean: false,
      publicPath: "",
    },
    resolve: {
      alias: {
        // main-world 源码经 codemod 后引用 workspace 新别名
        // 注意：更具体的 @shared/icons 必须存在（物理目录是 assets/icons）
        "@shared/icons": path.resolve(
          __dirname,
          "../shared/src/assets/icons",
        ),
        "@shared": path.resolve(__dirname, "../shared/src"),
        "@nightingale": path.resolve(__dirname, "../nightingale/src"),
      },
      extensions: [".ts", ".tsx", ".js", ".jsx", ".json"],
    },
    module: {
      rules: [
        {
          test: /\.(ts|tsx|js|jsx)$/,
          exclude: /node_modules/,
          use: {
            loader: "esbuild-loader",
            options: {
              loader: "tsx",
              target: "es2022",
              minify: isProduction,
            },
          },
        },
        {
          test: /\.(png|jpg|jpeg|gif|svg|webp|mp3|wav|ogg|mp4|webm|eot|ttf|otf|woff|woff2)$/,
          type: "asset/resource",
        },
        // 处理 ?inline 的 scss：导出字符串，供 JS 内联到 shadow DOM
        {
          test: /\.(scss|sass)$/,
          resourceQuery: /inline/,
          use: [
            {
              loader: "css-loader",
              options: {
                exportType: "string",
              },
            },
            "sass-loader",
          ],
        },

        // 普通 scss
        {
          test: /\.(scss|sass)$/,
          resourceQuery: { not: [/inline/] },
          use: ["style-loader", "css-loader", "sass-loader"],
        },

        // 普通 css
        {
          test: /\.css$/,
          use: ["style-loader", "css-loader"],
        },
      ],
    },
    plugins: [
      new DefinePlugin({
        "process.env.NODE_ENV": JSON.stringify(argv.mode || "production"),
      }),
      new MainWorldManifestPlugin(),
    ],
    optimization: {
      minimize: isProduction,
      splitChunks: false,
      runtimeChunk: false,
      concatenateModules: true,
    },
    performance: { hints: false },
  };
};
