import { Loader2, X, ZoomIn } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FolderResource } from "@/types/folder";
import type { PictureResource } from "@/types/picture";
import { AuthImage } from "@/components/auth/AuthImage";
import { ImageCard } from "@/components/ImageCard";

interface ImageGridProps {
  images: PictureResource[];
  isLoading: boolean;
  viewMode: "grid" | "list";
  folders: FolderResource[];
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
  isTrash,
  fetchNextPage,
  hasNextPage,
  isFetchingNextPage,
  batchMode,
  selectedIds,
  onToggleSelect,
}: ImageGridProps) {
  const [fullscreenImg, setFullscreenImg] = useState<PictureResource | null>(
    null,
  );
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
            ? "grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3"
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
              batchMode={batchMode}
              onZoom={() => setFullscreenImg(img)}
              folders={folders}
              selected={selectedIds.has(img.id)}
              isTrash={isTrash}
              onToggleSelect={onToggleSelect}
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
          <AuthImage
            src={fullscreenImg.file_url}
            alt={fullscreenImg.title}
            className="max-w-full max-h-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
