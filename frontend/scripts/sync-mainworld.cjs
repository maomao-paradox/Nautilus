/**
 * main-world 增量构建与产物同步脚本
 *
 * 流程：
 * 1. 基于「main-world 入口 + 递归解析出的跨包依赖（@nightingale/@shared/相对路径）」
 *    的内容 hash 判断源码是否变化；未变化且 dist 产物完整时跳过 webpack。
 * 2. 需要构建（或 --force）时先清空 packages/main-world/dist，再执行 webpack。
 * 3. 把 main-world/dist 的产物（js/static 等）拷贝到扩展主 dist。
 * 4. 将 mainworld-manifest.json 合并进主 dist/file-map.json（main-world 键覆盖）。
 *
 * 该脚本同时被 vite 的 generate-file-map 插件在 closeBundle 后调用，
 * 因此执行 `yarn build:crx` 即可自动完成「增量构建 → 拷贝 → 合并」。
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");

const EXTENSION_ROOT = path.resolve(__dirname, "..");
const MAIN_WORLD_DIR = path.join(EXTENSION_ROOT, "packages", "main-world");
const MAIN_WORLD_SRC = path.join(MAIN_WORLD_DIR, "src");
const MAIN_WORLD_DIST = path.join(MAIN_WORLD_DIR, "dist");
const NIGHTINGALE_SRC = path.join(
  EXTENSION_ROOT,
  "packages",
  "nightingale",
  "src",
);
const SHARED_SRC = path.join(EXTENSION_ROOT, "packages", "shared", "src");
const MAIN_DIST = path.join(EXTENSION_ROOT, "dist");

const HASH_FILE = path.join(MAIN_WORLD_DIST, ".build-hash");
const MANIFEST_NAME = "mainworld-manifest.json";
// 拷贝产物时排除：合并用 manifest 与增量 hash 标记
const COPY_EXCLUDE = new Set([MANIFEST_NAME, ".build-hash"]);

const SOURCE_EXTS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".scss", ".sass", ".css"];
const IMPORT_RE =
  /(?:\bfrom\s*|\bimport\s*|\brequire\s*\()\s*["']([^"']+)["']/g;
const SCSS_IMPORT_RE = /@(?:use|import)\s+["']([^"']+)["']/g;

/** 把 import 说明符解析为磁盘上的本地文件；第三方包返回 null */
function resolveLocalModule(specifier, importer) {
  // 去掉 ?inline 等 query 与 #hash
  const clean = specifier.split(/[?#]/)[0];
  if (!clean.startsWith(".") && !clean.startsWith("@")) return null;

  const aliasMap = [
    ["@nightingale/", NIGHTINGALE_SRC],
    ["@shared/", SHARED_SRC],
    ["@main-world/", MAIN_WORLD_SRC],
  ];
  let base;
  const alias = aliasMap.find(([prefix]) => clean.startsWith(prefix));
  if (alias) {
    base = path.join(alias[1], clean.slice(alias[0].length));
  } else if (clean.startsWith(".")) {
    base = path.resolve(path.dirname(importer), clean);
  } else {
    return null;
  }

  const candidates = [base, ...SOURCE_EXTS.map((ext) => base + ext)];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  // 目录导入：index.{ts,tsx,js,...}
  for (const ext of SOURCE_EXTS) {
    const indexFile = path.join(base, `index${ext}`);
    if (fs.existsSync(indexFile)) return indexFile;
  }
  return null;
}

function listSourceFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listSourceFiles(full));
    else if (SOURCE_EXTS.includes(path.extname(entry.name))) files.push(full);
  }
  return files;
}

/** 从 main-world/src 全部入口出发，递归收集本地依赖（含跨包与 scss） */
function collectDependencyFiles() {
  const entries = listSourceFiles(MAIN_WORLD_SRC);
  const visited = new Set();
  const queue = [...entries];

  while (queue.length) {
    const file = queue.pop();
    if (visited.has(file)) continue;
    visited.add(file);

    let content;
    try {
      content = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const patterns = file.endsWith(".scss") || file.endsWith(".sass")
      ? [IMPORT_RE, SCSS_IMPORT_RE]
      : [IMPORT_RE];

    const specs = new Set();
    for (const re of patterns) {
      re.lastIndex = 0;
      let match;
      while ((match = re.exec(content)) !== null) specs.add(match[1]);
    }
    for (const specifier of specs) {
      const resolved = resolveLocalModule(specifier, file);
      if (resolved && !visited.has(resolved)) queue.push(resolved);
    }
  }
  return [...visited].sort();
}

/** 源码依赖 + webpack 配置 + 包清单的内容 hash */
function computeSourceHash() {
  const hash = crypto.createHash("sha256");
  const files = collectDependencyFiles();
  for (const file of files) {
    hash.update(path.relative(EXTENSION_ROOT, file));
    hash.update("\0");
    hash.update(fs.readFileSync(file));
    hash.update("\0");
  }
  for (const configFile of [
    path.join(MAIN_WORLD_DIR, "webpack.mainworld.config.cjs"),
    path.join(MAIN_WORLD_DIR, "package.json"),
  ]) {
    hash.update(path.basename(configFile));
    hash.update("\0");
    hash.update(fs.readFileSync(configFile));
    hash.update("\0");
  }
  return hash.digest("hex");
}

function hasValidBuildOutput() {
  return (
    fs.existsSync(path.join(MAIN_WORLD_DIST, MANIFEST_NAME)) &&
    fs.existsSync(path.join(MAIN_WORLD_DIST, "js"))
  );
}

/** 执行 main-world webpack 构建；构建前清空旧产物避免 contenthash 垃圾堆积 */
function runWebpackBuild() {
  fs.rmSync(MAIN_WORLD_DIST, { recursive: true, force: true });
  const result = spawnSync(
    "yarn",
    ["workspace", "main-world", "build"],
    { cwd: EXTENSION_ROOT, stdio: "inherit" },
  );
  if (result.status !== 0) {
    throw new Error(`main-world webpack 构建失败（exit ${result.status}）`);
  }
}

/** 递归拷贝产物，排除 manifest 与 hash 标记 */
function copyArtifacts(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (COPY_EXCLUDE.has(entry.name)) continue;
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      fs.cpSync(src, dest, { recursive: true });
    } else {
      fs.copyFileSync(src, dest);
    }
  }
}

/** main-world manifest 合并进 vite 生成的主 file-map（main-world 键覆盖） */
function mergeFileMaps(mainDistDir, mainWorldDistDir) {
  const viteMapPath = path.join(mainDistDir, "file-map.json");
  const manifestPath = path.join(mainWorldDistDir, MANIFEST_NAME);
  if (!fs.existsSync(viteMapPath)) {
    throw new Error(`找不到扩展 file-map.json: ${viteMapPath}（请先执行 crx 构建）`);
  }
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`找不到 main-world manifest: ${manifestPath}`);
  }
  const viteMap = JSON.parse(fs.readFileSync(viteMapPath, "utf8"));
  const mainWorldMap = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const merged = { ...viteMap, ...mainWorldMap };
  fs.writeFileSync(viteMapPath, JSON.stringify(merged, null, 2));
  return Object.keys(mainWorldMap).length;
}

function syncMainWorld({ force = false } = {}) {
  const currentHash = computeSourceHash();
  const cachedHash = fs.existsSync(HASH_FILE)
    ? fs.readFileSync(HASH_FILE, "utf8").trim()
    : null;

  if (!force && cachedHash === currentHash && hasValidBuildOutput()) {
    console.log("⏭️  main-world 源码未变化，跳过构建（使用 packages/main-world/dist 缓存）");
  } else {
    const reason = force
      ? "--force 强制构建"
      : cachedHash
        ? "检测到源码/配置变化"
        : "首次构建或产物缺失";
    console.log(`🔨 main-world ${reason}，开始 webpack 构建...`);
    runWebpackBuild();
    fs.writeFileSync(HASH_FILE, currentHash);
  }

  copyArtifacts(MAIN_WORLD_DIST, MAIN_DIST);
  const mergedCount = mergeFileMaps(MAIN_DIST, MAIN_WORLD_DIST);
  console.log(`✅ main-world 产物已同步到 dist 并合并 ${mergedCount} 条映射`);
}

if (require.main === module) {
  const force = process.argv.includes("--force");
  try {
    syncMainWorld({ force });
  } catch (error) {
    console.error("❌ main-world 同步失败:", error.message);
    process.exit(1);
  }
}

module.exports = {
  EXTENSION_ROOT,
  MAIN_WORLD_DIR,
  MAIN_WORLD_SRC,
  MAIN_WORLD_DIST,
  MAIN_DIST,
  NIGHTINGALE_SRC,
  SHARED_SRC,
  resolveLocalModule,
  collectDependencyFiles,
  computeSourceHash,
  hasValidBuildOutput,
  copyArtifacts,
  mergeFileMaps,
  syncMainWorld,
};
