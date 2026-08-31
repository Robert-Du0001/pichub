import {
  Trash2,
  Star,
  StarOff,
  FolderInput,
  Download,
  X,
  CheckSquare,
  ChevronDown,
  Check,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FolderResource } from "@/types/folder";

// const folderOptions = [
//   { id: "work", name: "工作项目" },
//   { id: "work-brand", name: "品牌素材" },
//   { id: "travel", name: "旅行相册" },
//   { id: "travel-japan", name: "日本 2023" },
//   { id: "travel-paris", name: "巴黎 2024" },
//   { id: "personal", name: "个人收藏" },
//   { id: "personal-family", name: "家庭相册" },
//   { id: "personal-pets", name: "宠物" },
// ];

interface BatchToolbarProps {
  selectedCount: number;
  totalCount: number;
  allSelected: boolean;
  folders: FolderResource[];
  onSelectAll: () => void;
  onClearSelection: () => void;
  onDelete: () => void;
  onFavorite: () => void;
  onUnfavorite: () => void;
  onMove: (folderId: number) => void;
  onDownload: () => void;
}

export function BatchToolbar({
  selectedCount,
  totalCount,
  allSelected,
  folders,
  onSelectAll,
  onClearSelection,
  onDelete,
  onFavorite,
  onUnfavorite,
  onMove,
  onDownload,
}: BatchToolbarProps) {
  const [moveOpen, setMoveOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const moveRef = useRef<HTMLDivElement>(null);

  // 点击移动下拉框外部时关闭
  useEffect(() => {
    if (!moveOpen) return;
    const handler = (e: MouseEvent) => {
      if (moveRef.current && !moveRef.current.contains(e.target as Node)) {
        setMoveOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [moveOpen]);

  const handleDelete = () => {
    if (deleteConfirm) {
      onDelete();
      setDeleteConfirm(false);
    } else {
      setDeleteConfirm(true);
      setTimeout(() => setDeleteConfirm(false), 3000);
    }
  };

  return (
    <div className="flex items-center gap-2 sm:gap-3 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl shadow-lg shadow-primary/20 flex-wrap">
      {/* Select all / count */}
      <button
        onClick={onSelectAll}
        className="flex items-center gap-2 text-sm font-medium hover:opacity-80 transition-opacity shrink-0"
      >
        <div
          className={`w-4.5 h-4.5 rounded border-2 flex items-center justify-center transition-colors ${
            allSelected
              ? "bg-white border-white"
              : "border-primary-foreground/60"
          }`}
        >
          {allSelected && (
            <Check size={11} className="text-primary" strokeWidth={3} />
          )}
        </div>
        <span className="hidden sm:inline">
          {allSelected ? "取消全选" : "全选"}
        </span>
      </button>

      <div className="w-px h-5 bg-primary-foreground/20 shrink-0" />

      <span className="text-sm font-semibold shrink-0">
        已选 <span className="tabular-nums">{selectedCount}</span>
        <span className="text-primary-foreground/60 font-normal">
          {" "}
          / {totalCount}
        </span>
      </span>

      <div className="flex-1" />

      {/* Action buttons */}
      <div className="flex items-center gap-1 flex-wrap">
        {/* Favorite */}
        <button
          onClick={onFavorite}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm bg-primary-foreground/10 hover:bg-primary-foreground/20 transition-colors"
          title="批量收藏"
        >
          <Star size={15} />
          <span className="hidden sm:inline">收藏</span>
        </button>

        {/* Unfavorite */}
        <button
          onClick={onUnfavorite}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm bg-primary-foreground/10 hover:bg-primary-foreground/20 transition-colors"
          title="批量取消收藏"
        >
          <StarOff size={15} />
          <span className="hidden sm:inline">取消收藏</span>
        </button>

        {/* Download */}
        <button
          onClick={onDownload}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm bg-primary-foreground/10 hover:bg-primary-foreground/20 transition-colors"
          title="批量下载"
        >
          <Download size={15} />
          <span className="hidden sm:inline">下载</span>
        </button>

        {/* Move */}
        <div className="relative" ref={moveRef}>
          <button
            onClick={() => setMoveOpen(!moveOpen)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm bg-primary-foreground/10 hover:bg-primary-foreground/20 transition-colors"
            title="移动到"
          >
            <FolderInput size={15} />
            <span className="hidden sm:inline">移动</span>
            <ChevronDown
              size={13}
              className={`transition-transform ${moveOpen ? "rotate-180" : ""}`}
            />
          </button>
          {moveOpen && (
            <div className="absolute right-0 top-full mt-2 bg-popover text-popover-foreground rounded-xl shadow-xl border border-border py-1.5 z-50 min-w-44">
              <p className="px-3 py-1 text-xs text-muted-foreground font-medium">
                移动到文件夹
              </p>
              {folders.map((folder) => (
                <button
                  key={folder.id}
                  onClick={() => {
                    onMove(folder.id);
                    setMoveOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors flex items-center gap-2"
                >
                  <FolderInput
                    size={14}
                    className="text-muted-foreground shrink-0"
                  />
                  {folder.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Delete */}
        <button
          onClick={handleDelete}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm transition-all ${
            deleteConfirm
              ? "bg-red-500 text-white hover:bg-red-600 animate-pulse"
              : "bg-primary-foreground/10 hover:bg-red-500/80 transition-colors"
          }`}
          title={deleteConfirm ? "再次点击确认删除" : "批量删除"}
        >
          <Trash2 size={15} />
          <span className="hidden sm:inline">
            {deleteConfirm ? "确认删除" : "删除"}
          </span>
        </button>

        <div className="w-px h-5 bg-primary-foreground/20 mx-0.5 shrink-0" />

        {/* Clear selection */}
        <button
          onClick={onClearSelection}
          className="p-1.5 rounded-lg hover:bg-primary-foreground/20 transition-colors"
          title="取消选择"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

/* Floating batch entry button shown when NOT in batch mode */
export function BatchEntryButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sm text-muted-foreground hover:bg-accent hover:text-foreground border border-transparent hover:border-border transition-colors"
    >
      <CheckSquare size={15} />
      <span className="hidden sm:inline">批量管理</span>
    </button>
  );
}
