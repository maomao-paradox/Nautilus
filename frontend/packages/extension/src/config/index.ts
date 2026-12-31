/**
 * @author Zero
 * @version v1.0.0
 * @license MIT
 * @sequence X
 * @file src/config/index.ts
 * @date 2026-02-05T02:38:01.693Z
 */

import { resolveAppDomains } from "@nightingale/modules";
import { getAssetsAbstractPath } from "@nightingale/utils";
import { ModuleOption } from "@nightingale/document-api/esm-module-loader";


// 公共配置
const getContentScriptUrl = async (domain: string) =>
  await getAssetsAbstractPath(`js/content/content-${domain}`);
const getAppEntryUrl = async (appName: string) =>
  await getAssetsAbstractPath(`js/modules/${appName}`);

export const contentDomains = import.meta.env.VITE_CONTENT_DOMAIN?.split(
  ",",
) || [
  "Radius",
  "Zentao",
  "Mria",
  "Qapro",
  "Teach",
  "Lanhuapp",
  "Portainer",
  "Alweb",
];

export const contentModules: Map<string, ModuleOption> = contentDomains.reduce(
  (acc: Map<string, ModuleOption>, domain: string) =>
    acc.set(domain, {
      domainKey: `content${domain}Domains`,
      flag: `__CONTENT_SCRIPT_${domain.toUpperCase()}`,
      path: getContentScriptUrl(domain.toLowerCase()),
    }),
  new Map(),
);

export const appDomains = resolveAppDomains(import.meta.env.VITE_APP_DOMAIN);

export const appModules = appDomains.reduce(
  (acc: Map<string, ModuleOption>, domain: string) =>
    acc.set(domain, {
      flag: `__APP_${domain.toUpperCase()}`,
      path: getAppEntryUrl(domain),
    }),
  new Map<string, ModuleOption>(),
);
