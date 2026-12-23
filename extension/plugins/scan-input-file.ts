import path from "path";
import fs from "fs";

interface ScanFilesOptions {
  dirPath: string;
  prefix: string;
  nameFilter?: string | string[];
  extFilter?: string | string[];
  exclude?: string[];
  useIndexFile?: boolean;
  recursive?: boolean;
  indexFileNames?: string[]; // 新增：支持 index.ts / index.tsx / index.js
}

function toArray(value?: string | string[]): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function scanFiles(options: ScanFilesOptions): Record<string, string> {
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
  const resolvedPath = path.resolve(__dirname, "..", dirPath);
  const inputConfig: Record<string, string> = {};

  const shouldIncludeName = (name: string) =>
    nameFilters.length === 0 || nameFilters.includes(name);

  const isValidExt = (file: string) =>
    extFilters.includes(path.extname(file));

  /**
   * 递归扫描目录
   * @param currentDir 当前目录绝对路径
   * @param keyPrefix 当前目录对应的入口前缀
   * @param depth 当前深度（用于控制是否只处理一次 recursive）
   */
  function walk(currentDir: string, keyPrefix: string, depth: number) {
    let items: fs.Dirent[];
    try {
      items = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch (error) {
      console.error(`读取目录失败: ${currentDir}`, error);
      return;
    }

    for (const item of items) {
      const fullPath = path.resolve(currentDir, item.name);

      if (item.isFile()) {
        if (excludeSet.has(item.name)) continue;
        if (!isValidExt(item.name)) continue;

        const ext = path.extname(item.name);
        const baseName = path.basename(item.name, ext);

        // 文件级 nameFilter：只在当前目录检查
        if (!shouldIncludeName(baseName)) continue;

        // 保持原来的扁平 key 风格：prefix/文件名
        // 如果想保留子目录层级，可改为 inputConfig[`${keyPrefix}/${baseName}`]
        inputConfig[`${keyPrefix}/${baseName}`] = fullPath;
        continue;
      }

      if (!item.isDirectory()) continue;

      // 目录级 nameFilter
      if (!shouldIncludeName(item.name)) continue;

      // useIndexFile：优先找 index.*
      if (useIndexFile) {
        const indexFile = indexFileNames
          .map((f) => path.resolve(fullPath, f))
          .find((f) => fs.existsSync(f));

        if (indexFile) {
          inputConfig[`${keyPrefix}/${item.name}`] = indexFile;
          // 找到 index 后是否还继续递归？
          // 通常不继续，避免重复入口；如需继续可去掉 continue
          continue;
        }
      }

      // recursive：递归子目录
      if (recursive) {
        walk(fullPath, `${keyPrefix}/${item.name}`, depth + 1);
      }
    }
  }

  try {
    walk(resolvedPath, prefix, 0);
  } catch (error) {
    console.error(`扫描${dirPath}目录文件失败:`, error);
  }

  return inputConfig;
}

export default scanFiles;