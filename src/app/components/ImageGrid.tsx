import { ZoomIn, Loader2, X } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { ImageCard } from "./ImageCard";

export interface ImageItem {
  id: number;
  fileUrl: string;
  thumbUrl: string;
  title: string;
  size: number;
  date: string;
  type: number;
  typeName: string;
  starred: boolean;
  folderId: number;
  folderName: string;
  tags: string[];
}

interface FolderItem {
  id: number;
  name: string;
  parentId: number;
}

export function ImageGrid({
  images,
  isLoading,
  viewMode,
  folders,
  isTrash,
  fetchNextPage,
  hasNextPage,
  isFetchingNextPage,
}: {
  images: ImageItem[];
  isLoading: boolean;
  viewMode: "grid" | "list";
  folders: FolderItem[];
  isTrash?: boolean;
  fetchNextPage?: () => void;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
}) {
  const [fullscreenImg, setFullscreenImg] = useState<ImageItem | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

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
    if (!fullscreenImg) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreenImg(null);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [fullscreenImg]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 size={32} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (images.length === 0) {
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
      <div
        className={
          viewMode === "grid"
            ? "columns-2 xs:columns-3 sm:columns-3 md:columns-4 lg:columns-5 xl:columns-6 gap-2 sm:gap-3"
            : "flex flex-col gap-2"
        }
      >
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
              onZoom={() => setFullscreenImg(img)}
              folders={folders}
              isTrash={isTrash}
            />
          </div>
        ))}
      </div>

      {/* 触底加载哨兵 */}
      <div ref={sentinelRef} className="h-4" />
      {isFetchingNextPage && (
        <div className="flex items-center justify-center py-4">
          <Loader2 size={20} className="animate-spin text-muted-foreground" />
        </div>
      )}

      {fullscreenImg && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setFullscreenImg(null)}
        >
          <button
            onClick={() => setFullscreenImg(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
          >
            <X size={20} />
          </button>
          <img
            src={fullscreenImg.fileUrl}
            alt={fullscreenImg.title}
            className="max-w-full max-h-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
