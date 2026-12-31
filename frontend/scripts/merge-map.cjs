// scripts/merge-map.cjs
const fs = require("fs");
const path = require("path");

// main-world 产物已独立到 packages/main-world/dist；
// 完整的「增量构建 + 拷贝 + 合并」流程请使用 scripts/sync-mainworld.cjs。
const viteMapPath = path.resolve(__dirname, "../dist/file-map.json");
const mainWorldMapPath = path.resolve(
  __dirname,
  "../packages/main-world/dist/mainworld-manifest.json",
);
const outputPath = path.resolve(__dirname, "../dist/file-map.json");

if (!fs.existsSync(viteMapPath)) {
  console.error("找不到 Vite 生成的 map.json:", viteMapPath);
  process.exit(1);
}
if (!fs.existsSync(mainWorldMapPath)) {
  console.error("找不到 mainworld 映射文件:", mainWorldMapPath);
  process.exit(1);
}

const viteMap = JSON.parse(fs.readFileSync(viteMapPath, "utf8"));
const mainWorldMap = JSON.parse(fs.readFileSync(mainWorldMapPath, "utf8"));

// main-world 覆盖/补充；键不冲突时等价于合并
const merged = { ...viteMap, ...mainWorldMap };

fs.writeFileSync(outputPath, JSON.stringify(merged, null, 2));
// manifest 是 main-world 包的增量构建产物（含 .build-hash 缓存），不再删除

console.log(`✅ 合并完成，共 ${Object.keys(merged).length} 条映射`);