import type { ModuleConfigMap } from "@shared/types";
import { contentModules, appModules } from "@nightingale/config";
import { ESMModuleLoader } from "@nightingale/document-api/esm-module-loader";
import { resolveHovermenuConfig } from "@nightingale/modules";

type DomainPermissionChecker = (configKey: string) => boolean;
type RuntimeModule = Record<string, any>;

export interface ContentModuleManager {
  loadContentScripts: () => Promise<void>;
  toggleApp: (moduleName: string, open: boolean) => Promise<void>;
  applyConfig: (config: ModuleConfigMap | null | undefined) => Promise<void>;
  getOrLoadModule: (moduleName: string) => Promise<RuntimeModule | null>;
  updateModuleTools: (moduleName: string, tools: any) => Promise<boolean>;
}

export const createModuleManager = (
  ctx: AppContext,
  domainPermissionChecker: DomainPermissionChecker,
): ContentModuleManager => {
  const moduleLoader = new ESMModuleLoader(ctx);
  const moduleInstanceMap = new Map<string, RuntimeModule>();

  const getOrLoadModule = async (
    moduleName: string,
    options?: any,
  ): Promise<RuntimeModule | null> => {
    if (moduleInstanceMap.has(moduleName)) {
      return moduleInstanceMap.get(moduleName) || null;
    }

    const module = appModules.get(moduleName);
    if (!module) {
      maLogger.warn(`未找到模块配置: ${moduleName}`);
      return null;
    }

    const moduleInstance = await moduleLoader.load(module, options);
    moduleInstanceMap.set(moduleName, moduleInstance);
    return moduleInstance;
  };

  const loadContentScripts = async (): Promise<void> => {
    if (ctx !== ctx.top) {
      return;
    }

    for (const [domain, config] of contentModules.entries()) {
      try {
        const hasPermission = domain ? domainPermissionChecker(domain) : true;
        if (!hasPermission) {
          continue;
        }

        if (ctx.hasOwnProperty(config.flag)) {
          continue;
        }

        try {
          await moduleLoader.load(config);
          // maLogger.info(`成功加载脚本: ${config.flag}`);
        } catch (msgError) {
          maLogger.error(`动态加载脚本失败: ${config.flag}`, msgError);
        }
      } catch (error) {
        maLogger.error(`加载脚本失败: ${config.flag}`, error);
      }
    }
  };

  const toggleApp = async (
    moduleName: string,
    enabled: boolean,
    options?: any,
  ): Promise<void> => {
    const moduleConfig = appModules.get(moduleName);
    if (!moduleConfig) {
      maLogger.warn(`未找到模块配置: ${moduleName}`);
      return;
    }

    if (enabled) {
      try {
        const moduleInstance = await getOrLoadModule(moduleName, options);
        if (moduleInstance && typeof moduleInstance.enable === "function") {
          moduleInstance.enable(options);
        }
      } catch (error) {
        maLogger.error(`加载${moduleConfig.flag}模块失败:`, error);
      }
      return;
    }

    const moduleInstance = moduleInstanceMap.get(moduleName);
    if (moduleInstance && typeof moduleInstance.disable === "function") {
      moduleInstance.disable();
      // maLogger.info(`${moduleConfig.flag}模块已禁用`);
    }
  };

  const applyConfig = async (
    config: ModuleConfigMap | null | undefined,
  ): Promise<void> => {
    if (ctx !== ctx.top || !config) {
      return;
    }

    // maLogger.table(config);
    for (const [moduleName, { enabled, options }] of Object.entries(config)) {
      // 上帝模式只接受当前 DevTools 会话控制，忽略旧版全局开关。
      if (moduleName === "textSelectionToolbar" || moduleName === "godMode") continue;
      if (moduleName === "sidebarTools" && config.hovermenu) continue;
      if (moduleName === "hovermenu" || moduleName === "sidebarTools") {
        const hovermenu = resolveHovermenuConfig(config);
        await toggleApp(hovermenu.id, hovermenu.enabled, hovermenu.options);
      } else {
        await toggleApp(moduleName, enabled, options);
      }
    }
  };

  const updateModuleTools = async (
    moduleName: string,
    tools: any,
  ): Promise<boolean> => {
    const module = await getOrLoadModule(moduleName);
    if (!module || typeof module.updateTools !== "function") {
      return false;
    }

    module.updateTools(tools);
    return true;
  };

  return {
    loadContentScripts,
    toggleApp,
    applyConfig,
    getOrLoadModule,
    updateModuleTools,
  };
};
