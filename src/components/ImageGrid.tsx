import { Loader2, ZoomIn } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FolderIndexResponseData, PictureIndexItem } from "@/types/dto";
import { FolderEntry } from "@/components/FolderEntry";
import { ImageCard } from "@/components/ImageCard";
import { ImageView } from "@/components/ImageView";

interface ImageGridProps {
  images: PictureIndexItem[];
  isLoading: boolean;
  viewMode: "grid" | "list";
  folders: FolderIndexResponseData[];
  /** 当前目录下的子目录（按层级只给直接下级），会和图片一起显示 */
  subFolders?: FolderIndexResponseData[];
  /** 打开某个子目录 */
  onOpenFolder?: (folderId: number) => void;
  isTrash?: boolean;
  fetchNextPage?: () => void;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  batchMode: boolean;
  selectedIds: Set<number>;
  onToggleSelect: (id: number) => void;
}

export function ImageGrid({
  images,
  isLoading,
  viewMode,
  folders,
  subFolders = [],
  onOpenFolder,
  isTrash,
  fetchNextPage,
  hasNextPage,
  isFetchingNextPage,
  batchMode,
  selectedIds,
  onToggleSelect,
}: ImageGridProps) {
  // 用 id 记录当前查看的图片：列表刷新（编辑保存后）也不会错位
  const [fullscreenId, setFullscreenId] = useState<number | null>(null);
  const fullscreenIndex =
    fullscreenId == null
      ? -1
      : images.findIndex((img) => img.id === fullscreenId);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // 批量模式选的是图片，目录不参与，先藏起来免得误点
  const showFolders = subFolders.length > 0 && !batchMode && !isTrash;

  const listClass =
    viewMode === "grid"
      ? "grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3"
      : "flex flex-col gap-2";

  // 触底加载
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !fetchNextPage || !hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) fetchNextPage();
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage]);

  useEffect(() => {
    if (fullscreenId == null) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreenId(null);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [fullscreenId]);

  if (isLoading && !showFolders) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 size={32} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (images.length === 0 && !showFolders) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
        <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center mb-4">
          <ZoomIn size={24} className="text-primary/40" />
        </div>
        <p className="font-medium">未找到匹配的图片</p>
        <p className="text-sm mt-1">尝试其他关键词</p>
      </div>
    );
  }

  return (
    <>
      {showFolders && (
        <div className={`${listClass} mb-2 sm:mb-3`}>
          {subFolders.map((folder) => (
            <FolderEntry
              key={folder.id}
              folder={folder}
              viewMode={viewMode}
              onOpen={() => onOpenFolder?.(folder.id)}
            />
          ))}
        </div>
      )}

      {images.length > 0 && (
        <div className={listClass}>
          {images.map((img) => (
            <div
              key={img.id}
              className={
                viewMode === "grid" ? "break-inside-avoid mb-2 sm:mb-3" : ""
              }
            >
              <ImageCard
                image={img}
                viewMode={viewMode}
                batchMode={batchMode}
                onZoom={() => setFullscreenId(img.id)}
                folders={folders}
                selected={selectedIds.has(img.id)}
                isTrash={isTrash}
                onToggleSelect={onToggleSelect}
              />
            </div>
          ))}
        </div>
      )}

      {showFolders && images.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          该目录下还没有图片
        </p>
      )}

      {/* 触底加载哨兵 */}
      <div ref={sentinelRef} className="h-4" />
      {isFetchingNextPage && (
        <div className="flex items-center justify-center py-4">
          <Loader2 size={20} className="animate-spin text-muted-foreground" />
        </div>
      )}

      {fullscreenIndex >= 0 && (
        <ImageView
          img={images[fullscreenIndex]}
          index={fullscreenIndex}
          total={images.length}
          onNavigate={(nextIndex) =>
            setFullscreenId(images[nextIndex]?.id ?? null)
          }
          onClose={() => setFullscreenId(null)}
        />
      )}
    </>
  );
}
