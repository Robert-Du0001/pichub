import { ChevronRight } from "lucide-react";
import type { FolderIndexResponseData } from "@/types/dto";

/**
 * 目录图标：静态资源，不走打包（Vite publicDir = src/static，构建时原样拷到
 * dist/app/server/public，由 routes/web.go 的 Static("app/pichub/assets") 提供）。
 * BASE_URL 已含结尾斜杠（/app/pichub/），不用手写前缀。
 */
const FOLDER_ICON = `${import.meta.env.BASE_URL}assets/folder.png`;

interface Props {
  folder: FolderIndexResponseData;
  viewMode: "grid" | "list";
  /** 点开该目录（进入它，看它下面的目录和图片） */
  onOpen: () => void;
}

/**
 * 图片列表里的「子目录」条目。
 * 和图片共用一套视图模式：grid = 卡片，list = 一行；点一下进入该目录。
 */
export function FolderEntry({ folder, viewMode, onOpen }: Props) {
  const mounted = !!folder.path;

  if (viewMode === "list") {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="flex items-center gap-3 sm:gap-4 px-3 sm:px-4 py-3 bg-card rounded-xl border border-border hover:border-primary/30 hover:shadow-sm transition-all text-left"
      >
        <img
          src={FOLDER_ICON}
          alt=""
          className="w-10 h-10 shrink-0 select-none"
          draggable={false}
        />
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm text-card-foreground truncate">
            {folder.name}
          </p>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-xs text-muted-foreground">
              {folder.picture_count} 张图片
            </span>
            {mounted && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground shrink-0">
                挂载目录
              </span>
            )}
          </div>
        </div>
        <ChevronRight size={16} className="shrink-0 text-muted-foreground" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className="self-start flex flex-col items-center gap-2 p-3 bg-card rounded-xl border border-border hover:border-primary/30 hover:shadow-sm transition-all"
    >
      <img
        src={FOLDER_ICON}
        alt=""
        className="w-14 h-14 shrink-0 select-none"
        draggable={false}
      />
      <div className="w-full min-w-0">
        <p className="text-sm font-medium text-card-foreground truncate text-center">
          {folder.name}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5 text-center truncate">
          {folder.picture_count} 张{mounted ? " · 挂载" : ""}
        </p>
      </div>
    </button>
  );
}
