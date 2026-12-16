import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import {
  ChevronRight,
  Clock,
  Edit,
  Folder,
  FolderOpen,
  ImageIcon,
  MoreVertical,
  Star,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import type { FolderIndexResponseData } from "@/types/dto";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { RenameFolderDialog } from "@/components/dialogs/RenameFolderDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";

export interface StatsProps {
  total: number;
  starred: number;
  recent: number;
  trash: number;
}

interface UserShowResponseData {
  user_id: number;
  is_admin: boolean;
  user_name: string;
}

interface FolderTreeProps {
  selectedId: string | number;
  onSelect: (id: number | string) => void;
  stats: StatsProps;
  /** 进入个人详情页 */
  onEnterProfile?: () => void;
}

interface FolderNode {
  id: number | string;
  name: string;
  /** 父级目录ID，虚拟目录固定为 -1（不参与排序） */
  parentId: number;
  count?: number;
  children?: FolderNode[];
}

interface FolderItemProps {
  node: FolderNode;
  depth: number;
  selectedId: string | number;
  onSelect: (id: number | string) => void;
  /** 重命名回调 */
  onRename: (node: FolderNode) => void;
  /** 删除回调 */
  onDelete: (node: FolderNode) => void;
  /** 当前被拖拽的目录 id 与父级，用于判断是否允许放下 */
  draggingId?: number;
  draggingParentId?: number;
  /** 拖拽悬停的目标与插入位置（before 上 / after 下） */
  dropTarget?: { id: number | string; position: "before" | "after" } | null;
  onDragStartNode: (node: FolderNode) => void;
  onDragOverNode: (node: FolderNode, position: "before" | "after") => void;
  onDragLeaveNode: (node: FolderNode) => void;
  onDropNode: (node: FolderNode, position: "before" | "after") => void;
  onDragEnd: () => void;
  /** 菜单上移 / 下移 */
  onMove: (node: FolderNode, direction: -1 | 1) => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}

/** 虚拟目录（用户快捷筛选数据） */
const virtualRoots = (
  stats: { total: number; starred: number; recent: number } | null,
): FolderNode[] => [
  {
    id: "starred",
    name: "已收藏",
    parentId: -1,
    count: stats?.starred ?? 0,
    children: [],
  },
  {
    id: "recent",
    name: "最近上传",
    parentId: -1,
    count: stats?.recent ?? 0,
    children: [],
  },
  {
    id: "all",
    name: "所有图片",
    parentId: -1,
    count: stats?.total ?? 0,
    children: [],
  },
];

/**
 * 把数据处理成树状结构（保持后端返回的同级顺序）
 */
function buildTree(folders: FolderIndexResponseData[]): FolderNode[] {
  const map = new Map<number, FolderNode>();
  const roots: FolderNode[] = [];
  for (const f of folders)
    map.set(f.id, {
      id: f.id,
      name: f.name,
      parentId: f.parent_id,
      children: [],
    });
  for (const f of folders) {
    const node = map.get(f.id)!;
    if (f.parent_id && map.has(f.parent_id)) {
      map.get(f.parent_id)!.children!.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

/**
 * 目录项
 */
function FolderItem({
  node,
  depth,
  selectedId,
  onSelect,
  onRename,
  onDelete,
  draggingId,
  draggingParentId,
  dropTarget,
  onDragStartNode,
  onDragOverNode,
  onDragLeaveNode,
  onDropNode,
  onDragEnd,
  onMove,
  canMoveUp,
  canMoveDown,
}: FolderItemProps) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children && node.children.length > 0;
  const isSelected = String(node.id) === String(selectedId);
  // 仅真实目录（数字 id）提供重命名/删除/排序操作，虚拟目录（starred/recent/all）不提供
  const isRealFolder = typeof node.id === "number";
  const isDragging = isRealFolder && draggingId === node.id;
  const isDropTarget = dropTarget?.id === node.id;

  const specialIcons: Record<string, React.ReactNode> = {
    starred: <Star size={15} className="text-amber-400" />,
    recent: <Clock size={15} className="text-primary/70" />,
    all: <ImageIcon size={15} className="text-primary" />,
  };

  return (
    <div>
      <div
        draggable={isRealFolder}
        onDragStart={(event) => {
          if (!isRealFolder) return;
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", String(node.id));
          onDragStartNode(node);
        }}
        onDragOver={(event) => {
          // 只允许同一父级内排序：父级不同时不接收，浏览器显示禁止光标
          if (!isRealFolder || draggingParentId !== node.parentId) return;
          if (draggingId === node.id) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          const rect = event.currentTarget.getBoundingClientRect();
          const position =
            event.clientY < rect.top + rect.height / 2 ? "before" : "after";
          onDragOverNode(node, position);
        }}
        onDragLeave={(event) => {
          if (
            !event.currentTarget.contains(event.relatedTarget as Node | null)
          ) {
            onDragLeaveNode(node);
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          const position =
            isDropTarget && dropTarget ? dropTarget.position : "before";
          onDropNode(node, position);
        }}
        onDragEnd={onDragEnd}
        className={cn(
          // 1. 基础布局与字号
          "relative w-full flex items-center gap-1.5 min-w-0 py-1.5 pr-2 rounded-lg text-sm transition-all select-none group",
          // 2. 选中状态与 Hover 交互 (推荐优先使用 sidebar 专属变量)
          isSelected
            ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
            : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
          isDragging && "opacity-50",
        )}
        style={{ paddingLeft: `${12 + depth * 16}px` }}
      >
        {/* 拖拽插入位置指示线 */}
        {isDropTarget && dropTarget && (
          <span
            className={cn(
              "pointer-events-none absolute left-2 right-2 h-0.5 rounded-full bg-primary",
              dropTarget.position === "before" ? "-top-px" : "-bottom-px",
            )}
          />
        )}
        {/* 主点击区：选择目录 / 展开折叠 */}
        <button
          type="button"
          onClick={() => {
            onSelect(node.id);
          }}
          className="flex items-center gap-2 min-w-0 flex-1 text-left py-0.5"
        >
          {hasChildren ? (
            <ChevronRight
              onClick={() => {
                setExpanded(!expanded);
              }}
              size={14}
              className={`shrink-0 text-muted-foreground/60 transition-transform ${expanded ? "rotate-90" : ""}`}
            />
          ) : (
            <span className="w-3.5 shrink-0" />
          )}

          <span className="shrink-0">
            {specialIcons[String(node.id)] ||
              (expanded && hasChildren ? (
                <FolderOpen size={15} className="text-primary/70" />
              ) : (
                <Folder
                  size={15}
                  className={
                    isSelected
                      ? "text-primary"
                      : "text-muted-foreground/60 group-hover:text-primary/60"
                  }
                />
              ))}
          </span>

          <span className="flex-1 text-left truncate">{node.name}</span>

          {node.count !== undefined && (
            <span
              className={`text-xs px-1.5 py-0.5 rounded-full shrink-0 ${
                isSelected
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground/50"
              }`}
            >
              {node.count}
            </span>
          )}
        </button>

        {/* 操作菜单：重命名 / 删除（仅真实目录，悬停显示） */}
        {isRealFolder && (
          <DropdownMenu>
            <DropdownMenuTrigger
              className="shrink-0 p-1 rounded-md text-muted-foreground/70 hover:bg-sidebar-accent hover:text-foreground opacity-0 group-hover:opacity-100 aria-expanded:opacity-100 transition-opacity"
              aria-label="目录操作"
            >
              <MoreVertical size={14} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={6}>
              <DropdownMenuItem
                disabled={!canMoveUp}
                onClick={() => {
                  onMove(node, -1);
                }}
              >
                上移
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!canMoveDown}
                onClick={() => {
                  onMove(node, 1);
                }}
              >
                下移
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  onRename(node);
                }}
              >
                重命名
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => {
                  onDelete(node);
                }}
              >
                删除
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {expanded && hasChildren && (
        <div>
          {node.children!.map((child, index) => (
            <FolderItem
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedId={selectedId}
              onSelect={onSelect}
              onRename={onRename}
              onDelete={onDelete}
              draggingId={draggingId}
              draggingParentId={draggingParentId}
              dropTarget={dropTarget}
              onDragStartNode={onDragStartNode}
              onDragOverNode={onDragOverNode}
              onDragLeaveNode={onDragLeaveNode}
              onDropNode={onDropNode}
              onDragEnd={onDragEnd}
              onMove={onMove}
              canMoveUp={index > 0}
              canMoveDown={index < node.children!.length - 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function FolderTree({
  selectedId,
  onSelect,
  stats,
  onEnterProfile,
}: FolderTreeProps) {
  const queryClient = useQueryClient();
  const [renameTarget, setRenameTarget] = useState<FolderNode | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FolderNode | null>(null);
  // 拖拽排序：记录被拖目录与其父级，只有同父级的节点才能作为落点
  const [dragging, setDragging] = useState<{
    id: number;
    parentId: number;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: number | string;
    position: "before" | "after";
  } | null>(null);

  // 删除目录（仅当目录及其下级无图片、无回收站图片时后端才允许）
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return await api.delete(`/folders/${id}`);
    },
    onSuccess: ({ msg }, id) => {
      toast.add({ type: "success", description: msg });
      queryClient.invalidateQueries({ queryKey: ["folders"] });
      // 若删除的是当前选中的目录，回到「所有图片」
      if (String(selectedId) === String(id)) {
        onSelect("all");
      }
    },
    onError: (err: Error) => {
      toast.add({
        type: "error",
        title: "删除失败",
        description: err.message,
        priority: "high",
      });
    },
  });

  // 同级排序：后端会校验传入的目录必须属于同一个父级且覆盖全部同级目录
  const sortMutation = useMutation({
    mutationFn: async ({
      parentId,
      ids,
    }: {
      parentId: number;
      ids: number[];
    }) => {
      return await api.put("/folders/sort", { parent_id: parentId, ids });
    },
    onSuccess: ({ msg }) => {
      toast.add({ type: "success", description: msg });
      queryClient.invalidateQueries({ queryKey: ["folders"] });
    },
    onError: (err: Error) => {
      toast.add({
        type: "error",
        title: "排序失败",
        description: err.message,
        priority: "high",
      });
    },
  });

  const { data: folders = [] } = useQuery({
    queryKey: ["folders"],
    queryFn: async () => {
      try {
        const res = await api.get<FolderIndexResponseData[]>("/folders");
        return res.data;
      } catch (err: any) {
        toast.add({
          type: "error",
          description: err.message || "获取目录失败",
        });
        throw err;
      }
    },
  });

  // 当前用户信息
  const { data: user } = useQuery({
    queryKey: ["user"],
    queryFn: async () => {
      try {
        const res = await api.get<UserShowResponseData>("/user");
        return res.data;
      } catch (err: any) {
        toast.add({
          type: "error",
          description: err.message || "获取用户信息失败",
          priority: "high",
        });
        throw err;
      }
    },
  });
  const userName = user?.user_name ?? "";

  const handleDragStart = (node: FolderNode) => {
    if (typeof node.id !== "number") return;
    setDragging({ id: node.id, parentId: node.parentId });
    setDropTarget(null);
  };

  const handleDragOver = (node: FolderNode, position: "before" | "after") => {
    setDropTarget((prev) =>
      prev?.id === node.id && prev.position === position
        ? prev
        : { id: node.id, position },
    );
  };

  const handleDragLeave = (node: FolderNode) => {
    setDropTarget((prev) => (prev?.id === node.id ? null : prev));
  };

  const handleDragEnd = () => {
    setDragging(null);
    setDropTarget(null);
  };

  // 放下：只有同父级才处理，把被拖目录插到目标的前 / 后
  const handleDrop = (target: FolderNode, position: "before" | "after") => {
    const drag = dragging;
    handleDragEnd();
    if (!drag || drag.parentId !== target.parentId || drag.id === target.id) {
      return;
    }

    const ids = folders
      .filter((folder) => folder.parent_id === target.parentId)
      .map((folder) => folder.id);
    const from = ids.indexOf(drag.id);
    if (from < 0) return;

    const next = ids.filter((id) => id !== drag.id);
    let to = next.indexOf(target.id as number);
    if (to < 0) return;
    if (position === "after") to += 1;
    next.splice(to, 0, drag.id);

    if (next.every((id, index) => id === ids[index])) return;
    sortMutation.mutate({ parentId: target.parentId, ids: next });
  };

  // 菜单上移 / 下移：与相邻的同级目录交换位置
  const handleMove = (node: FolderNode, direction: -1 | 1) => {
    const ids = folders
      .filter((folder) => folder.parent_id === node.parentId)
      .map((folder) => folder.id);
    const index = ids.indexOf(node.id as number);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) return;

    const next = [...ids];
    [next[index], next[target]] = [next[target], next[index]];
    sortMutation.mutate({ parentId: node.parentId, ids: next });
  };

  const treeFolders = buildTree(folders);

  return (
    <div className="flex flex-col h-full bg-sidebar">
      <div className="px-4 py-5 border-b border-sidebar-border">
        <div className="flex items-center gap-2 mb-1">
          {/* 头像：用户名第一个字符 */}
          {userName ? (
            <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center shrink-0">
              <span className="text-primary-foreground text-sm font-semibold leading-none">
                {userName.charAt(0).toUpperCase()}
              </span>
            </div>
          ) : (
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
              <ImageIcon size={14} className="text-primary-foreground" />
            </div>
          )}
          <span className="flex-1 min-w-0 font-semibold text-sidebar-foreground truncate">
            {userName || "图库管理"}
          </span>
          {/* 进入详情页按钮 */}
          <button
            type="button"
            onClick={() => onEnterProfile?.()}
            title="进入详情页"
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground transition-colors shrink-0"
          >
            <Edit size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
        {virtualRoots(stats).map((node) => (
          <FolderItem
            key={node.id}
            node={node}
            depth={0}
            selectedId={selectedId}
            onSelect={onSelect}
            onRename={(n) => setRenameTarget(n)}
            onDelete={(n) => setDeleteTarget(n)}
            draggingId={dragging?.id}
            draggingParentId={dragging?.parentId}
            dropTarget={dropTarget}
            onDragStartNode={handleDragStart}
            onDragOverNode={handleDragOver}
            onDragLeaveNode={handleDragLeave}
            onDropNode={handleDrop}
            onDragEnd={handleDragEnd}
            onMove={handleMove}
            canMoveUp={false}
            canMoveDown={false}
          />
        ))}
        {treeFolders.map((node, index) => (
          <FolderItem
            key={node.id}
            node={node}
            depth={0}
            selectedId={selectedId}
            onSelect={onSelect}
            onRename={(n) => setRenameTarget(n)}
            onDelete={(n) => setDeleteTarget(n)}
            draggingId={dragging?.id}
            draggingParentId={dragging?.parentId}
            dropTarget={dropTarget}
            onDragStartNode={handleDragStart}
            onDragOverNode={handleDragOver}
            onDragLeaveNode={handleDragLeave}
            onDropNode={handleDrop}
            onDragEnd={handleDragEnd}
            onMove={handleMove}
            canMoveUp={index > 0}
            canMoveDown={index < treeFolders.length - 1}
          />
        ))}
      </div>

      <div className="px-3 py-3 border-t border-sidebar-border space-y-1">
        <button
          onClick={() => onSelect("trash")}
          className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors ${
            String(selectedId) === "trash"
              ? "bg-red-50 dark:bg-red-950/30 text-red-500"
              : "text-muted-foreground hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-500"
          }`}
        >
          <Trash2 size={15} />
          <span className="flex-1 text-left">回收站</span>
          {stats?.trash !== undefined && stats.trash > 0 && (
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-red-100 dark:bg-red-900/30 text-red-500">
              {stats.trash}
            </span>
          )}
        </button>
      </div>

      {/* 重命名弹框 */}
      <RenameFolderDialog
        open={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        folder={
          renameTarget
            ? { id: renameTarget.id as number, name: renameTarget.name }
            : null
        }
      />

      {/* 删除确认弹框 */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id as number);
          setDeleteTarget(null);
        }}
        title="删除目录"
        description={
          deleteTarget
            ? `确定要删除「${deleteTarget.name}」及其所有下级目录吗？删除后不可恢复。`
            : ""
        }
        confirmText="删除"
      />
    </div>
  );
}
