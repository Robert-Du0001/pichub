import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  MoreHorizontal,
  ZoomIn,
  Star,
  Pencil,
  Trash2,
  Undo2,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { api, apiError } from "@/app/lib/api";
import type { ImageItem } from "./ImageGrid";
import { ConfirmDialog } from "./ConfirmDialog";
import { EditDialog } from "./EditDialog";

interface FolderItem {
  id: number;
  name: string;
  parentId: number;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  const kb = bytes / 1024;
  if (kb < 1024) return kb.toFixed(1) + " KB";
  const mb = kb / 1024;
  return mb.toFixed(1) + " MB";
}

export function ImageCard({
  image,
  viewMode,
  onZoom,
  folders,
  isTrash,
}: {
  image: ImageItem;
  viewMode: "grid" | "list";
  onZoom: () => void;
  folders: FolderItem[];
  isTrash?: boolean;
}) {
  const [starred, setStarred] = useState(image.starred);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const fallbackSrc = image.thumbUrl || image.fileUrl;
  const queryClient = useQueryClient();

  useEffect(() => {
    setStarred(image.starred);
  }, [image.id, image.starred]);

  const starMutation = useMutation({
    mutationFn: async () => {
      const res = await api.fetch(`/api/pictures/${image.id}/star`, {
        method: "PUT",
      });
      if (!res.ok) throw await apiError(res, "操作失败");
      return res.json();
    },
    onMutate: () => setStarred((prev) => !prev),
    onError: (e: Error) => {
      setStarred(image.starred);
      toast.error(e.message);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["pictures"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await api.fetch(`/api/pictures/${image.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw await apiError(res, "删除失败");
    },
    onSuccess: () => {
      toast.success("已删除");
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleDelete = () => setConfirmOpen(true);

  const [forceConfirmOpen, setForceConfirmOpen] = useState(false);
  const [selected, setSelected] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  // 点击卡片外部取消选中
  useEffect(() => {
    if (!selected) return;
    const handler = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setSelected(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [selected]);

  const restoreMutation = useMutation({
    mutationFn: async () => {
      const res = await api.fetch(`/api/pictures/${image.id}/restore`, {
        method: "PUT",
      });
      if (!res.ok) throw await apiError(res, "恢复失败");
    },
    onSuccess: () => {
      toast.success("已恢复");
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const forceDeleteMutation = useMutation({
    mutationFn: async () => {
      const res = await api.fetch(`/api/pictures/${image.id}/force`, {
        method: "DELETE",
      });
      if (!res.ok) throw await apiError(res, "彻底删除失败");
    },
    onSuccess: () => {
      toast.success("已彻底删除");
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (viewMode === "list") {
    return (
      <div
        className="flex items-center gap-3 sm:gap-4 px-3 sm:px-4 py-3 bg-card rounded-xl border border-border hover:border-primary/30 hover:shadow-sm transition-all group"
        onMouseLeave={() => setMenuOpen(false)}
      >
        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg overflow-hidden shrink-0 bg-muted">
          <img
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
              {image.typeName}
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
        <div className="flex items-center gap-1 sm:gap-2 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity ml-1 shrink-0">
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
              <a
                href={image.fileUrl}
                download={image.title}
                onClick={(e) => e.stopPropagation()}
                className="p-1.5 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors inline-flex"
              >
                <Download size={15} />
              </a>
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
          folderId={image.folderId}
          folderName={image.folderName}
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
        onClick={() => setSelected(!selected)}
        className={`group/card relative rounded-xl overflow-hidden bg-card border transition-all duration-200 cursor-pointer ${selected ? "border-primary/50 shadow-lg" : "border-border hover:border-primary/30 hover:shadow-lg"}`}
        tabIndex={0}
      >
        <div className="relative w-full h-[200px] overflow-hidden bg-muted">
          <img
            src={fallbackSrc}
            alt=""
            className="absolute inset-0 w-full h-full object-cover blur-xl scale-110 opacity-60"
          />
          <img
            src={fallbackSrc}
            alt={image.title}
            className="relative w-full h-full object-contain transition-transform duration-300 group-hover/card:scale-105"
          />
          {!isTrash && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (!selected) {
                  setSelected(true);
                  return;
                }
                starMutation.mutate();
              }}
              className={`absolute top-2 right-2 z-10 p-1.5 rounded-lg backdrop-blur-sm shadow-sm transition-opacity ${starred ? "bg-amber-400/90 text-white opacity-100" : "bg-white/80 text-gray-500 opacity-0 group-hover/card:opacity-100"} ${!starred && selected ? "opacity-100!" : ""}`}
            >
              <Star size={14} fill={starred ? "currentColor" : "none"} />
            </button>
          )}
          <div
            className={`absolute inset-0 bg-linear-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover/card:opacity-100 transition-opacity duration-200 ${selected ? "opacity-100!" : ""}`}
          />
          <div
            className={`absolute inset-0 flex items-center justify-center opacity-0 group-hover/card:opacity-100 transition-opacity duration-200 ${selected ? "opacity-100!" : ""}`}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (!selected) {
                  setSelected(true);
                  return;
                }
                onZoom();
              }}
              className="p-2.5 rounded-full bg-white/90 backdrop-blur-sm text-gray-700 hover:bg-white shadow-lg transform hover:scale-110 transition-all"
            >
              <ZoomIn size={16} />
            </button>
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
              {image.typeName}
            </span>
          </div>
          <div className="flex items-center justify-between mt-1.5">
            <div className="flex gap-1 flex-wrap">
              {image.tags.map((tag) => (
                <span
                  key={tag}
                  className="text-xs px-1.5 py-0.5 rounded-full bg-secondary text-secondary-foreground"
                >
                  {tag}
                </span>
              ))}
            </div>
            <div
              className={`flex items-center gap-1 opacity-0 group-hover/card:opacity-100 transition-opacity ${selected ? "opacity-100!" : ""}`}
            >
              {isTrash ? (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!selected) {
                        setSelected(true);
                        return;
                      }
                      restoreMutation.mutate();
                    }}
                    className="p-1 rounded text-muted-foreground hover:text-green-500 transition-colors"
                    title="恢复"
                  >
                    <Undo2 size={13} />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!selected) {
                        setSelected(true);
                        return;
                      }
                      setForceConfirmOpen(true);
                    }}
                    className="p-1 rounded text-muted-foreground hover:text-red-500 transition-colors"
                    title="彻底删除"
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              ) : (
                <>
                  <a
                    href={image.fileUrl}
                    download={image.title}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!selected) {
                        setSelected(true);
                        e.preventDefault();
                      }
                    }}
                    className="p-1 rounded text-muted-foreground hover:text-primary transition-colors"
                  >
                    <Download size={13} />
                  </a>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!selected) {
                        setSelected(true);
                        return;
                      }
                      setEditOpen(true);
                    }}
                    className="p-1 rounded text-muted-foreground hover:text-primary transition-colors"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!selected) {
                        setSelected(true);
                        return;
                      }
                      handleDelete();
                    }}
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
        folderId={image.folderId}
        folderName={image.folderName}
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
