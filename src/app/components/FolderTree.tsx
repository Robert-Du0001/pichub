import { useQuery } from "@tanstack/react-query";
import { api } from "@/app/lib/api";
import {
  ChevronRight,
  Folder,
  FolderOpen,
  ImageIcon,
  Star,
  Clock,
  Trash2,
} from "lucide-react";
import { useState } from "react";

export interface FolderNode {
  id: number | string;
  name: string;
  count?: number;
  children?: FolderNode[];
}

const virtualRoots = (
  stats: { total: number; starred: number; recent: number } | null,
): FolderNode[] => [
  { id: "starred", name: "已收藏", count: stats?.starred ?? 0, children: [] },
  { id: "recent", name: "最近上传", count: stats?.recent ?? 0, children: [] },
  { id: "all", name: "所有图片", count: stats?.total ?? 0, children: [] },
];

function buildTree(
  folders: { id: number; name: string; parentId: number }[],
): FolderNode[] {
  const map = new Map<number, FolderNode>();
  const roots: FolderNode[] = [];
  for (const f of folders)
    map.set(f.id, { id: f.id, name: f.name, children: [] });
  for (const f of folders) {
    const node = map.get(f.id)!;
    if (f.parentId && map.has(f.parentId)) {
      map.get(f.parentId)!.children!.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

function FolderItem({
  node,
  depth,
  selectedId,
  onSelect,
}: {
  node: FolderNode;
  depth: number;
  selectedId: string | number;
  onSelect: (id: number | string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children && node.children.length > 0;
  const isSelected = String(node.id) === String(selectedId);

  const specialIcons: Record<string, React.ReactNode> = {
    starred: <Star size={15} className="text-amber-400" />,
    recent: <Clock size={15} className="text-primary/70" />,
    all: <ImageIcon size={15} className="text-primary" />,
  };

  return (
    <div>
      <button
        onClick={() => {
          onSelect(node.id);
          if (hasChildren) setExpanded(!expanded);
        }}
        className={`w-full flex items-center gap-2 py-1.5 rounded-lg text-sm transition-all group ${
          isSelected
            ? "bg-secondary text-secondary-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        }`}
        style={{ paddingLeft: `${12 + depth * 16}px`, paddingRight: "12px" }}
      >
        {hasChildren ? (
          <ChevronRight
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
      {expanded && hasChildren && (
        <div>
          {node.children!.map((child) => (
            <FolderItem
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedId={selectedId}
              onSelect={onSelect}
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
}: {
  selectedId: string | number;
  onSelect: (id: number | string) => void;
  stats: {
    total: number;
    starred: number;
    recent: number;
    trash?: number;
  } | null;
}) {
  const { data: apiFolders = [] } = useQuery({
    queryKey: ["folders"],
    queryFn: async () => {
      const res = await api.fetch("/api/folders");
      if (!res.ok) throw new Error("获取目录列表失败");
      const json = await res.json();
      return json.data ?? [];
    },
  });

  const treeFolders = buildTree(apiFolders);
  const allFolders: FolderNode[] = [...virtualRoots(stats), ...treeFolders];

  return (
    <div className="flex flex-col h-full bg-sidebar">
      <div className="px-4 py-5 border-b border-sidebar-border">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
            <ImageIcon size={14} className="text-primary-foreground" />
          </div>
          <span className="font-semibold text-sidebar-foreground">
            图库管理
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
        {allFolders.map((node) => (
          <FolderItem
            key={node.id}
            node={node}
            depth={0}
            selectedId={selectedId}
            onSelect={onSelect}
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
    </div>
  );
}
