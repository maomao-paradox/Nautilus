import path from "path";
import fs from "fs";
import { spawnSync } from "child_process";

function generateFileMap() {
  // 插件位于 packages/nightingale/plugins，产物统一输出到 workspace 根 dist
  // plugins -> nightingale -> packages -> extension/dist（三级回退）
  const outDir = path.resolve(__dirname, "..", "..", "..", "dist");
  const fileMap: Record<string, string> = {};

  try {
    const manifestPath = path.join(outDir, ".vite", "manifest.json");
    if (fs.existsSync(manifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

      for (const [originalPath, entry] of Object.entries(manifest)) {
        const entryData = entry as any;
        if (
          originalPath.includes("/manifest") ||
          originalPath.startsWith("_")
        ) {
          // 处理共享 chunk 的 CSS：如果该 chunk 只被单一 app 动态引用，
          // 则将其 CSS 记录为 css/{appName}，与其他 app 命名规则一致
          if (
            originalPath.startsWith("_") &&
            entryData.css &&
            Array.isArray(entryData.css)
          ) {
            const dynImports = entryData.dynamicImports || [];
            if (dynImports.length > 0) {
              const appNames = new Set<string>();
              dynImports.forEach((imp: string) => {
                const match = imp.match(/^modules\/([^/]+)/);
                if (match) appNames.add(match[1]);
              });
              if (appNames.size === 1) {
                const appName = [...appNames][0];
                entryData.css.forEach((cssFile: string) => {
                  const cssKey = `css/${appName}`;
                  if (!fileMap[cssKey]) {
                    fileMap[cssKey] = cssFile;
                  }
                });
              }
            }
          }
          continue;
        }

        if (originalPath.includes("main-world/")) {
          const originalFilePath = `js/${entryData.name}`;
          fileMap[originalFilePath] = entryData.file;
        } else if (
          originalPath.includes("modules/") ||
          originalPath.includes("content/")
        ) {
          const originalFilePath = `js/${entryData.name}`;
          fileMap[originalFilePath] = entryData.file;

          if (entryData.css && Array.isArray(entryData.css)) {
            const parts = entryData.name.split("/");
            const fileName = parts[parts.length - 1];
            entryData.css.forEach((cssFile: string) => {
              const originalCssPath = `css/${fileName}`;
              if (!fileMap[originalCssPath]) {
                fileMap[originalCssPath] = cssFile;
              }
            });
          }
        } else if (entryData.css && Array.isArray(entryData.css)) {
          entryData.css.forEach((cssFile: string) => {
            let originalFileName = path.basename(cssFile);
            let originalFilePath = `css/${originalFileName}`;

            if (originalPath.includes("modules/")) {
              const parts = originalPath.split("/");
              const appName = parts[parts.length - 2];
              originalFileName = `${appName}`;
              originalFilePath = `css/${originalFileName}`;
            } else if (entryData.name) {
              let appName = entryData.name;
              if (appName.includes("/")) {
                const nameParts = appName.split("/");
                appName = nameParts[nameParts.length - 1];
              }
              originalFileName = `${appName}`;
              originalFilePath = `css/${originalFileName}`;
            } else if (originalPath.includes("/")) {
              const parts = originalPath.split("/");
              const dirName = parts[parts.length - 2];
              originalFileName = `${dirName}`;
              originalFilePath = `css/${originalFileName}`;
            }

            if (!fileMap[originalFilePath]) {
              fileMap[originalFilePath] = cssFile;
            }
          });
        }
      }
    }
    const mapPath = path.join(outDir, "file-map.json");
    fs.writeFileSync(mapPath, JSON.stringify(fileMap, null, 2));
    fs.unlinkSync(manifestPath);
    console.log("✅ file-map.json saved");

    // file-map 已生成，同步 main-world：
    // 源码未变化时直接复用 packages/main-world/dist，否则增量 webpack 构建，
    // 然后拷贝产物到主 dist 并合并 mainworld-manifest.json。
    // plugins -> nightingale -> packages -> extension/scripts
    const syncScript = path.resolve(
      __dirname,
      "..",
      "..",
      "..",
      "scripts",
      "sync-mainworld.cjs",
    );
    const result = spawnSync(process.execPath, [syncScript], {
      cwd: path.resolve(__dirname, "..", "..", ".."),
      stdio: "inherit",
    });
    if (result.status !== 0) {
      throw new Error(
        `main-world 同步失败（exit ${result.status ?? "unknown"}）`,
      );
    }
  } catch (error) {
    console.error("Error reading manifest file:", error);
    throw error;
  }
}

function generateFileMapPlugin() {
  return {
    name: "generate-file-map",

    apply: "build",

    async closeBundle() {
      generateFileMap();
    },
  };
}

export default generateFileMapPlugin;
