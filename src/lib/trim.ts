import { TrimApp } from "@trimjs/web-app";

/**
 * Trim 宿主（fnOS 原生环境）桥接。
 * `sdk` 由 `new TrimApp()` 构造；SDK 通过 `isStandaloneWeb` 判断是否运行在
 * 独立浏览器（无宿主桥，`pickUserFile` 等接口不可用）中。
 */
type TrimHostGlobals = {
  useAuthorizedFolders?: (folders: string[]) => void;
  refreshUserAccessibleFolders?: () => Promise<void>;
};

export function trimGlobals(): TrimHostGlobals {
  return globalThis as unknown as TrimHostGlobals;
}

// 单例：SDK 只需实例化一次
let trimSdk: TrimApp | null = null;
export function getTrimSdk(): TrimApp {
  if (!trimSdk) trimSdk = new TrimApp();
  return trimSdk;
}

// 是否运行在 Trim 宿主环境（缓存首次检测结果）
let hostCheckPromise: Promise<boolean> | null = null;
export function hasTrimHost(): Promise<boolean> {
  hostCheckPromise ??= (async () => {
    const sdk = getTrimSdk();
    await sdk.ready();
    return !sdk.isStandaloneWeb;
  })();
  return hostCheckPromise;
}

export type TrimUserACL = {
  readable?: boolean;
  writable?: boolean;
  deletable?: boolean;
};

/**
 * 通过飞牛前端 SDK 查询当前用户对文件路径的 ACL（trim.file.checkUserACL）。
 * 仅在飞牛宿主环境可用；不在宿主中、宿主不支持或返回异常时返回 null。
 */
export async function checkUserFileACL(
  path: string,
  uid?: number,
): Promise<TrimUserACL | null> {
  const sdk = getTrimSdk();
  await sdk.ready();
  if (sdk.isStandaloneWeb) return null;

  try {
    const res = (await sdk.query({
      req: "trim.file.checkUserACL",
      data: uid ? { uid, path } : { path },
    })) as unknown as {
      result?: string;
      code?: number;
      data?: unknown;
    };
    if (res?.result && res.result !== "succ") return null;
    if (typeof res?.code === "number" && res.code !== 0) return null;

    const data = res?.data;
    const list = Array.isArray(data) ? data : data ? [data] : [];
    const item = (list.find(
      (x) => x && typeof x === "object" && (!("path" in x) || x.path === path),
    ) ?? list[0]) as Record<string, unknown> | undefined;
    if (!item) return null;

    return {
      readable: typeof item.readable === "boolean" ? item.readable : undefined,
      writable: typeof item.writable === "boolean" ? item.writable : undefined,
      deletable:
        typeof item.deletable === "boolean" ? item.deletable : undefined,
    };
  } catch {
    return null;
  }
}
