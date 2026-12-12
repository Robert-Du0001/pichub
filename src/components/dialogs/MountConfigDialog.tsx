import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TrimApp } from "@trimjs/web-app";
import { cn } from "cn";
import {
  ChevronRight,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  Save,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FolderIndexResponseData } from "@/types/dto";
import { CreateFolderDialog } from "@/components/dialogs/CreateFolderDialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { ScanLayoutEnum } from "@/types/enums";

interface MountConfigDialogProps {
  open: boolean;
  onClose: () => void;
}

/** 单行挂载配置（对应 folders 表一行） */
interface MountRowValue {
  folder_id: number;
  path: string;
  scan_layout: number;
}

/** 扫描布局选项（原始卡片样式） */
const layoutOptions = [
  {
    value: ScanLayoutEnum.Tree,
    label: "按原文件目录布局",
    desc: "扫描后在对应目录下按目录结构创建子目录",
    icon: FolderInput,
  },
  {
    value: ScanLayoutEnum.Flat,
    label: "平铺扫描",
    desc: "所有图片直接导入对应目录",
    icon: LayoutGrid,
  },
];

/**
 * Trim 宿主（fnOS 原生环境）桥接。
 * `sdk` 由 `new TrimApp()` 构造；SDK 通过 `isStandaloneWeb` 判断是否运行在
 * 独立浏览器（无宿主桥，`pickUserFile` 等接口不可用）中。
 */
type TrimHostGlobals = {
  useAuthorizedFolders?: (folders: string[]) => void;
  refreshUserAccessibleFolders?: () => Promise<void>;
};

function trimGlobals(): TrimHostGlobals {
  return globalThis as unknown as TrimHostGlobals;
}

// 单例：SDK 只需实例化一次
let trimSdk: TrimApp | null = null;
function getTrimSdk(): TrimApp {
  if (!trimSdk) trimSdk = new TrimApp();
  return trimSdk;
}

// 是否运行在 Trim 宿主环境（缓存首次检测结果）
let hostCheckPromise: Promise<boolean> | null = null;
function hasTrimHost(): Promise<boolean> {
  hostCheckPromise ??= (async () => {
    const sdk = getTrimSdk();
    await sdk.ready();
    return !sdk.isStandaloneWeb;
  })();
  return hostCheckPromise;
}

/** 打开系统目录选择器，授权目录后返回第一个选中路径 */
async function pickAuthorizedFolder(): Promise<string | undefined> {
  const sdk = getTrimSdk();
  const result = await sdk.pickUserFile({
    directory: true,
    title: "选择扫描目录",
    okText: "确认授权",
    sidebarGroup: ["myFiles"],
  });
  const g = trimGlobals();
  if (result?.data?.length) {
    g.useAuthorizedFolders?.(result.data);
    await g.refreshUserAccessibleFolders?.();
    return result.data[0];
  }
  return undefined;
}

/** 当前目录的文件夹名映射（folder_id -> name） */
function useFolderNameMap(folders: FolderIndexResponseData[]) {
  return useMemo(() => {
    const m = new Map<number, string>();
    for (const f of folders) m.set(f.id, f.name);
    return m;
  }, [folders]);
}

/** 构建目录树，返回 { 节点映射, 根节点列表 } */
function buildFolderTree(folders: FolderIndexResponseData[]) {
  const map = new Map<number, any>();
  const roots: any[] = [];
  for (const f of folders) map.set(f.id, { ...f, children: [] });
  for (const f of folders) {
    const node = map.get(f.id)!;
    if (f.parent_id && map.has(f.parent_id))
      map.get(f.parent_id)!.children.push(node);
    else roots.push(node);
  }
  return { map, roots };
}

interface MountRowProps {
  value: MountRowValue;
  folders: FolderIndexResponseData[];
  /** 已挂载目录 ID（用于禁用重复选择） */
  usedFolderIds: Set<number>;
  onChange: (value: MountRowValue) => void;
  /** 打开新增目录弹框 */
  onOpenCreateFolder: () => void;
}

/** 单行挂载目录：挂载路径 + 对应目录 + 扫描布局（内联编辑） */
function MountRow({
  value,
  folders,
  usedFolderIds,
  onChange,
  onOpenCreateFolder,
}: MountRowProps) {
  const nameMap = useFolderNameMap(folders);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const { map, roots } = useMemo(() => buildFolderTree(folders), [folders]);

  const folderName = value.folder_id
    ? (nameMap.get(value.folder_id) ?? "请选择")
    : "请选择";

  const [picking, setPicking] = useState(false);

  // 是否处于 Trim 宿主环境（决定是否显示「选择授权目录」按钮）
  const [inHost, setInHost] = useState(false);
  useEffect(() => {
    let alive = true;

    hasTrimHost().then((ok) => {
      if (alive) setInHost(ok);
    });
    return () => {
      alive = false;
    };
  }, []);
  const handlePickFolder = async () => {
    setPicking(true);
    try {
      const path = await pickAuthorizedFolder();
      if (path) onChange({ ...value, path });
    } catch {
      toast.add({
        type: "error",
        description: "选择授权目录失败",
        priority: "high",
      });
    } finally {
      setPicking(false);
    }
  };

  // 禁用原因：已被其他挂载使用 / 已有图片 / 已有子目录
  const disabledReason = (id: number): string => {
    if (usedFolderIds.has(id) && id !== value.folder_id)
      return "该目录已被其他挂载使用";
    const folder = map.get(id);
    if (folder && (folder.picture_count ?? 0) > 0)
      return "该目录下已有图片，不能选择";
    if (folder && folder.children.length > 0)
      return "该目录下已有子目录，不能选择";
    return "";
  };

  function renderNodes(nodes: any[], depth: number): React.ReactNode[] {
    return nodes.map((n) => {
      const reason = disabledReason(n.id);
      const hasChildren = n.children.length > 0;
      return (
        <div key={n.id}>
          <button
            type="button"
            title={reason || undefined}
            onClick={() => {
              // 被禁用的目录不能选中，但仍允许展开/收起子目录
              if (hasChildren) {
                setExpanded((prev) => {
                  const next = new Set(prev);
                  if (prev.has(n.id)) next.delete(n.id);
                  else next.add(n.id);
                  return next;
                });
              }
              if (reason) return;
              onChange({ ...value, folder_id: n.id });
              if (!hasChildren) {
                setDropdownOpen(false);
              }
            }}
            className={cn(
              "w-full flex items-center gap-2 px-3 py-1.5 text-sm transition-colors",
              reason
                ? "opacity-50 cursor-not-allowed"
                : n.id === value.folder_id
                  ? "bg-primary/10 text-primary"
                  : "text-foreground hover:bg-accent",
            )}
            style={{ paddingLeft: `${12 + depth * 16}px` }}
          >
            {hasChildren ? (
              <ChevronRight
                size={12}
                className={`shrink-0 transition-transform ${expanded.has(n.id) ? "rotate-90" : ""}`}
              />
            ) : (
              <span className="w-3.5 shrink-0" />
            )}
            {hasChildren && expanded.has(n.id) ? (
              <FolderOpen size={14} className="shrink-0 text-primary/70" />
            ) : (
              <Folder size={14} className="shrink-0 text-muted-foreground/60" />
            )}
            <span className="truncate">{n.name}</span>
          </button>
          {expanded.has(n.id) &&
            hasChildren &&
            renderNodes(n.children, depth + 1)}
        </div>
      );
    });
  }

  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
      {/* 挂载路径 */}
      <div>
        <label className="flex items-center justify-between text-xs text-muted-foreground mb-1">
          <span>挂载路径</span>
          {inHost && (
            <button
              type="button"
              onClick={handlePickFolder}
              disabled={picking}
              title="通过系统目录选择器选择并授权目录"
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
            >
              <FolderInput size={12} />
              {picking ? "选择中..." : "选择授权目录"}
            </button>
          )}
        </label>
        <input
          type="text"
          value={value.path}
          readOnly={inHost}
          onClick={inHost ? handlePickFolder : undefined}
          onChange={(e) => onChange({ ...value, path: e.target.value })}
          placeholder="/vol/1000/app/pichub/data"
          className={`w-full px-2.5 py-1.5 rounded-lg bg-background border border-border focus:border-primary/30 focus:outline-none focus:ring-2 focus:ring-primary/10 text-sm text-foreground placeholder:text-muted-foreground transition-all ${
            inHost ? "cursor-pointer" : ""
          }`}
        />
      </div>

      {/* 对应目录（不提供根目录；禁用已挂载/已关联图片的目录） */}
      <div>
        <label className="block text-xs text-muted-foreground mb-1">
          对应目录
        </label>
        <div className="relative">
          <button
            type="button"
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-background border border-border text-sm text-foreground hover:bg-accent transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Folder size={14} className="shrink-0 text-muted-foreground/60" />
              <span className="truncate">{folderName}</span>
            </span>
            <ChevronRight
              size={14}
              className={`shrink-0 transition-transform ${dropdownOpen ? "rotate-90" : ""}`}
            />
          </button>
          {dropdownOpen && (
            <div className="absolute left-0 right-0 top-full mt-1 bg-popover text-popover-foreground rounded-xl shadow-lg border border-border z-50 overflow-hidden">
              <div className="max-h-48 overflow-y-auto py-1.5">
                {renderNodes(roots, 0)}
              </div>

              {/* 底部新增目录按钮 */}
              <div className="border-t border-border p-1.5 bg-popover">
                <button
                  onClick={() => {
                    setDropdownOpen(false);
                    onOpenCreateFolder();
                  }}
                  type="button"
                  className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-primary hover:bg-accent transition-colors"
                >
                  <FolderPlus size={14} className="text-muted-foreground" />
                  <span>新增目录</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 扫描布局（每个挂载独立配置，原始卡片样式） */}
      <div>
        <label className="block text-xs text-muted-foreground mb-1">
          扫描布局
        </label>
        <div className="grid grid-cols-2 gap-2">
          {layoutOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange({ ...value, scan_layout: opt.value })}
              className={cn(
                "h-auto w-full flex items-start gap-3 rounded-xl p-3 text-left transition-colors",
                value.scan_layout === opt.value
                  ? "border border-primary/50 bg-primary/5"
                  : "border border-transparent hover:bg-muted",
              )}
            >
              <opt.icon
                size={16}
                className={cn(
                  "mt-0.5 shrink-0",
                  value.scan_layout === opt.value
                    ? "text-primary"
                    : "text-muted-foreground",
                )}
              />
              <span className="min-w-0">
                <span className="block text-sm text-foreground">
                  {opt.label}
                </span>
                <span className="block text-xs text-muted-foreground mt-0.5">
                  {opt.desc}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function MountConfigDialog({ open, onClose }: MountConfigDialogProps) {
  const queryClient = useQueryClient();

  // 当前文件夹（含 path、scan_layout、图片数量）
  const { data: folders = [] } = useQuery({
    queryKey: ["folders"],
    queryFn: async () => {
      const res = await api.get<FolderIndexResponseData[]>("/folders");
      return res.data;
    },
  });

  const [mount, setMount] = useState<MountRowValue>({
    folder_id: 0,
    path: "",
    scan_layout: ScanLayoutEnum.Tree,
  });
  const prevOpen = useRef(false);
  const [createFolderOpen, setCreateFolderOpen] = useState(false);

  // 打开弹框时重置为单个新的空挂载（非批量）
  useEffect(() => {
    if (open && !prevOpen.current) {
      setMount({ folder_id: 0, path: "", scan_layout: ScanLayoutEnum.Tree });
    }
    prevOpen.current = open;
  }, [open]);

  // 已挂载目录 ID（对应目录选择时禁用重复挂载）
  const usedFolderIds = useMemo(() => {
    const set = new Set<number>();
    for (const f of folders) {
      if (f.path.trim() !== "") set.add(f.id);
    }
    return set;
  }, [folders]);

  // 校验：路径非空、必须选择对应目录
  const validate = (): string => {
    const p = mount.path.trim();
    if (!p) return "挂载路径不能为空";
    if (!mount.folder_id) return "请选择对应目录";
    return "";
  };

  // 保存挂载目录（写入 folders 表，单个新增）
  const saveMutation = useMutation({
    mutationFn: async () => {
      return await api.post<unknown>("/folders/mounts", mount);
    },
    onSuccess: () => {
      toast.add({ type: "success", description: "挂载目录已保存" });
      queryClient.invalidateQueries({ queryKey: ["folders"] });
      onClose();
    },
    onError: (e: any) =>
      toast.add({
        type: "error",
        description: e.message || "保存失败",
        priority: "high",
      }),
  });

  const handleSave = () => {
    const err = validate();
    if (err) {
      toast.add({ type: "error", description: err, priority: "high" });
      return;
    }
    saveMutation.mutate();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* 遮罩层 */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-card rounded-xl shadow-xl border border-border w-full max-w-md mx-4 p-6 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-foreground flex items-center gap-2">
            <FolderInput size={16} className="text-muted-foreground" />
            挂载目录
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* 挂载目录（挂载路径 + 对应目录 + 扫描布局） */}
        <MountRow
          value={mount}
          folders={folders}
          usedFolderIds={usedFolderIds}
          onChange={setMount}
          onOpenCreateFolder={() => setCreateFolderOpen(true)}
        />

        {/* 保存 */}
        <div className="flex justify-end gap-2 mt-5">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            className="h-10 px-5"
          >
            取消
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={saveMutation.isPending}
            className="h-10 px-5"
          >
            <Save size={14} />
            {saveMutation.isPending ? "保存中..." : "保存"}
          </Button>
        </div>
      </div>

      {/* 新增目录弹框 */}
      <CreateFolderDialog
        open={createFolderOpen}
        onClose={() => setCreateFolderOpen(false)}
        parentId={0}
        parentName="根目录"
        folders={folders}
        onCreated={(folder) =>
          setMount((m) => ({ ...m, folder_id: folder.id }))
        }
      />
    </div>
  );
}
