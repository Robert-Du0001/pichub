import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  MoreHorizontal,
  Pencil,
  Star,
  Trash2,
  Undo2,
  ZoomIn,
  Check,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FolderIndexResponseData, PictureIndexItem } from "@/types/dto";
import { AuthImage } from "@/components/auth/AuthImage";
import { DownloadButton } from "@/components/auth/DownloadButton";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { EditDialog } from "@/components/dialogs/EditDialog";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { formatSize, getTypeName } from "@/lib/utils";

interface ImageGridProps {
  image: PictureIndexItem;
  viewMode: "grid" | "list";
  batchMode: boolean;
  onZoom: () => void;
  folders: FolderIndexResponseData[];
  isTrash?: boolean;
  selected: boolean;
  onToggleSelect: (id: number) => void;
}

export function ImageCard({
  image,
  viewMode,
  batchMode,
  onZoom,
  folders,
  selected,
  isTrash,
  onToggleSelect,
}: ImageGridProps) {
  const [starred, setStarred] = useState(image.starred);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [forceConfirmOpen, setForceConfirmOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const fallbackSrc = image.thumb_url || image.file_url;
  const queryClient = useQueryClient();

  const Checkbox = ({
    variant = "image",
    className = "",
  }: {
    variant?: "image" | "card";
    className?: string;
  }) => (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onToggleSelect(image.id);
      }}
      className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all shrink-0 ${
        selected
          ? "bg-primary border-primary"
          : variant === "image"
            ? "border-white/80 bg-black/20 backdrop-blur-sm hover:border-white"
            : "border-border bg-transparent hover:border-primary"
      } ${className}`}
    >
      {selected && <Check size={12} className="text-white" strokeWidth={3} />}
    </button>
  );

  // 点击菜单外部时关闭
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  useEffect(() => {
    setStarred(image.starred);
  }, [image.id, image.starred]);

  const starMutation = useMutation({
    mutationFn: async () => {
      return await api.put<{ starred: boolean }>(`/pictures/${image.id}/star`);
    },
    onMutate: () => setStarred((prev) => !prev),
    onError: (e: Error) => {
      setStarred(image.starred);
      toast.add({ type: "error", description: e.message, priority: "high" });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["pictures"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      return await api.delete(`/pictures/${image.id}`);
    },
    onSuccess: () => {
      toast.add({ type: "success", description: "已删除" });
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
    },
    onError: (e: Error) =>
      toast.add({ type: "error", description: e.message, priority: "high" }),
  });

  const handleDelete = () => setConfirmOpen(true);

  // 点击卡片外部取消选中（非批量模式下）
  useEffect(() => {
    if (!selected || batchMode) return;
    const handler = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        onToggleSelect(image.id);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [selected, batchMode, image.id, onToggleSelect]);

  const restoreMutation = useMutation({
    mutationFn: async () => {
      return await api.put(`/pictures/${image.id}/restore`);
    },
    onSuccess: () => {
      toast.add({ type: "success", description: "已恢复" });
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
    },
    onError: (e: Error) =>
      toast.add({ type: "error", description: e.message, priority: "high" }),
  });

  const forceDeleteMutation = useMutation({
    mutationFn: async () => {
      return await api.delete(`/pictures/${image.id}/force`);
    },
    onSuccess: () => {
      toast.add({ type: "success", description: "已彻底删除" });
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
    },
    onError: (e: Error) =>
      toast.add({ type: "error", description: e.message, priority: "high" }),
  });

  if (viewMode === "list") {
    return (
      <div
        className="flex items-center gap-3 sm:gap-4 px-3 sm:px-4 py-3 bg-card rounded-xl border border-border hover:border-primary/30 hover:shadow-sm transition-all group"
        onMouseLeave={() => setMenuOpen(false)}
      >
        {batchMode && (
          <div className="shrink-0">
            <Checkbox variant="card" />
          </div>
        )}
        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg overflow-hidden shrink-0 bg-muted">
          <AuthImage
            src={fallbackSrc}
            alt={image.title}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm text-card-foreground truncate">
            {image.title}
          </p>
          <div className="flex items-center gap-2 mt-0.5">
            <p className="text-xs text-muted-foreground">
              {image.date} · {formatSize(image.size)}
            </p>
            <span className="text-xs px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground shrink-0">
              {getTypeName(image.type)}
            </span>
          </div>
          <div className="flex gap-1 mt-1.5">
            {image.tags.map((tag) => (
              <span
                key={tag}
                className="text-xs px-1.5 py-0.5 rounded-full bg-secondary text-secondary-foreground"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
        <div
          className={`flex items-center gap-1 sm:gap-2 ml-1 shrink-0 ${
            batchMode
              ? "hidden"
              : "sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
          }`}
        >
          {isTrash ? (
            <>
              <button
                onClick={() => restoreMutation.mutate()}
                className="p-1.5 rounded-lg hover:bg-green-50 dark:hover:bg-green-950/30 text-muted-foreground hover:text-green-500 transition-colors"
                title="恢复"
              >
                <Undo2 size={15} />
              </button>
              <button
                onClick={() => setForceConfirmOpen(true)}
                className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-muted-foreground hover:text-red-500 transition-colors"
                title="彻底删除"
              >
                <Trash2 size={15} />
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => starMutation.mutate()}
                className={`p-1.5 rounded-lg hover:bg-accent transition-colors ${starred ? "text-amber-400" : "text-muted-foreground"}`}
              >
                <Star size={15} fill={starred ? "currentColor" : "none"} />
              </button>
              <DownloadButton url={image.file_url} filename={image.title} />
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen(!menuOpen)}
                  className="p-1.5 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
                >
                  <MoreHorizontal size={15} />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 top-full mt-1 bg-popover text-popover-foreground rounded-xl shadow-lg border border-border py-1.5 z-50 min-w-28">
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        setEditOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-accent transition-colors"
                    >
                      <Pencil size={14} />
                      编辑
                    </button>
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        handleDelete();
                      }}
                      className="w-full flex items-center gap-2 px-3.5 py-2 text-sm text-destructive hover:bg-accent transition-colors"
                    >
                      <Trash2 size={14} />
                      删除
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
        <EditDialog
          open={editOpen}
          onClose={() => setEditOpen(false)}
          imageId={image.id}
          title={image.title}
          folderId={image.folder_id}
          folders={folders}
          tagNames={image.tags}
        />
        <ConfirmDialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            deleteMutation.mutate();
          }}
          title="删除图片"
          description="确定要删除这张图片吗？此操作不可撤销。"
          confirmText="删除"
        />
        <ConfirmDialog
          open={forceConfirmOpen}
          onClose={() => setForceConfirmOpen(false)}
          onConfirm={() => {
            setForceConfirmOpen(false);
            forceDeleteMutation.mutate();
          }}
          title="彻底删除"
          description="将永久删除该图片及文件，无法恢复。确定继续吗？"
          confirmText="彻底删除"
        />
      </div>
    );
  }

  return (
    <>
      <div
        ref={cardRef}
        onClick={() => onToggleSelect(image.id)}
        className={`group/card relative rounded-xl overflow-hidden bg-card border transition-all duration-200 cursor-pointer ${selected ? "border-primary/50 shadow-lg" : "border-border hover:border-primary/30 hover:shadow-lg"}`}
        tabIndex={0}
      >
        <div className="relative w-full h-50 overflow-hidden bg-muted">
          <AuthImage
            src={fallbackSrc}
            alt=""
            className="absolute inset-0 w-full h-full object-cover blur-xl scale-110 opacity-60"
          />
          <AuthImage
            src={fallbackSrc}
            alt={image.title}
            className="relative w-full h-full object-contain transition-transform duration-300 group-hover/card:scale-105"
          />
          {!isTrash && !batchMode && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                starMutation.mutate();
              }}
              className={`absolute top-2 right-2 z-10 p-1.5 rounded-lg backdrop-blur-sm ${
                starred
                  ? "bg-amber-400/90 text-white block"
                  : `bg-white/80 text-gray-500 ${
                      selected ? "block" : "hidden group-hover/card:block"
                    }`
              }`}
            >
              <Star size={14} fill={starred ? "currentColor" : "none"} />
            </button>
          )}

          <div
            className={`absolute inset-0 items-center justify-center transition-opacity duration-200 ${
              batchMode
                ? "hidden"
                : selected
                  ? "flex"
                  : "hidden group-hover/card:flex"
            }`}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                onZoom();
              }}
              className="p-2.5 rounded-full bg-white/90 backdrop-blur-sm text-gray-700 hover:bg-white shadow-lg transform hover:scale-110 transition-all"
            >
              <ZoomIn size={16} />
            </button>
          </div>

          {/* Top-left checkbox — always in batch mode, hover in normal mode */}
          <div
            className={`absolute top-2.5 left-2.5 z-10 ${
              batchMode ? "block" : "hidden"
            }`}
          >
            <Checkbox />
          </div>
        </div>
        <div className="px-3 py-2.5">
          <p className="text-sm font-medium text-card-foreground truncate">
            {image.title}
          </p>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-xs text-muted-foreground">
              {formatSize(image.size)}
            </p>
            <span className="text-xs px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground">
              {getTypeName(image.type)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1 mt-1.5 h-6 overflow-hidden">
            <div className="flex gap-1 flex-wrap overflow-hidden">
              {image.tags.map((tag) => (
                <span
                  key={tag}
                  className="text-xs px-1.5 py-0.5 rounded-full bg-secondary text-secondary-foreground whitespace-nowrap"
                >
                  {tag}
                </span>
              ))}
            </div>
            <div
              className={`items-center gap-1 shrink-0 ${
                batchMode
                  ? "hidden"
                  : selected
                    ? "flex"
                    : "hidden group-hover/card:flex"
              }`}
            >
              {isTrash ? (
                <>
                  <button
                    onClick={() => restoreMutation.mutate()}
                    className="p-1 rounded text-muted-foreground hover:text-green-500 transition-colors"
                    title="恢复"
                  >
                    <Undo2 size={13} />
                  </button>
                  <button
                    onClick={() => setForceConfirmOpen(true)}
                    className="p-1 rounded text-muted-foreground hover:text-red-500 transition-colors"
                    title="彻底删除"
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              ) : (
                <>
                  <DownloadButton url={image.file_url} filename={image.title} />
                  <button
                    onClick={() => setEditOpen(true)}
                    className="p-1 rounded text-muted-foreground hover:text-primary transition-colors"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    onClick={() => handleDelete()}
                    className="p-1 rounded text-muted-foreground hover:text-destructive transition-colors"
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      <EditDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        imageId={image.id}
        title={image.title}
        folderId={image.folder_id}
        folders={folders}
        tagNames={image.tags}
      />
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          deleteMutation.mutate();
        }}
        title="删除图片"
        description="确定要删除这张图片吗？此操作不可撤销。"
        confirmText="删除"
      />
      <ConfirmDialog
        open={forceConfirmOpen}
        onClose={() => setForceConfirmOpen(false)}
        onConfirm={() => {
          setForceConfirmOpen(false);
          forceDeleteMutation.mutate();
        }}
        title="彻底删除"
        description="将永久删除该图片及文件，无法恢复。确定继续吗？"
        confirmText="彻底删除"
      />
    </>
  );
}
