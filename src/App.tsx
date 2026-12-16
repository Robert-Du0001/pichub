import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { cn } from "cn";
import {
  ChevronDown,
  FolderPlus,
  Grid3X3,
  ImageIcon,
  List,
  Menu,
  Moon,
  Search,
  SlidersHorizontal,
  Sun,
  Tags,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useMemo, useState } from "react";
import type {
  FolderIndexResponseData,
  PictureIndexItem,
  PictureTrashItem,
  TagItem,
} from "@/types/dto";
import { BatchEntryButton, BatchToolbar } from "@/components/BatchToolbar";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { CreateFolderDialog } from "@/components/dialogs/CreateFolderDialog";
import { TagManagementDialog } from "@/components/dialogs/TagManagementDialog";
import { UploadDialog } from "@/components/dialogs/UploadDialog";
import { FolderTree, type StatsProps } from "@/components/FolderTree";
import { ImageGrid } from "@/components/ImageGrid";
import { NotificationsPanel } from "@/components/NotificationsPanel";
import { PathPreview } from "@/components/PathPreview";
import { toast } from "@/components/ui/toast";
import { UserProfile } from "@/components/UserProfile";
import { useNotifications } from "@/hooks/useNotifications";
import { api } from "@/lib/api";
import { isDesktop, isMobile } from "@/lib/utils";

const folderNames: Record<string, string> = {
  starred: "已收藏",
  recent: "最近上传",
  all: "所有图片",
  trash: "回收站",
};

const sortOptions = [
  { value: "date", label: "按日期" },
  { value: "name", label: "按名称" },
  { value: "size", label: "按大小" },
];

/** 每页显示图片数 */
const PAGE_SIZE = 100;

export default function App() {
  // 文件打开方式：入口带 ?path= 时进入独立预览页，不显示图库界面
  const [initialPath] = useState(
    () => new URLSearchParams(window.location.search).get("path") ?? "",
  );
  if (initialPath) return <PathPreview filePath={initialPath} />;
  return <GalleryApp />;
}

function GalleryApp() {
  const [selectedFolder, setSelectedFolder] = useState<string | number>("all");
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    // >= 1024px (lg) 默认展开
    return isDesktop();
  });
  const [searchText, setSearchText] = useState("");
  const [searchTags, setSearchTags] = useState<{ id: number; name: string }[]>(
    [],
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [tagSuggestOpen, setTagSuggestOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { setTheme, resolvedTheme } = useTheme();
  // 实际提交的搜索条件（按回车触发）
  const [committedSearch, setCommittedSearch] = useState("");
  const [committedTagIds, setCommittedTagIds] = useState<number[]>([]);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [sortBy, setSortBy] = useState("date");
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [trashConfirmOpen, setTrashConfirmOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showProfile, setShowProfile] = useState(false);
  const queryClient = useQueryClient();
  // 通知实时推送（SSE，当前为扫描任务进度）
  const {
    notifications,
    runningCount: notificationRunningCount,
    clearNotifications,
  } = useNotifications();

  const isTrash = selectedFolder === "trash";

  const emptyTrashMutation = useMutation({
    mutationFn: async () => {
      return await api.delete<{}>("/pictures/trash");
    },
    onSuccess: () => {
      toast.add({ type: "success", description: "回收站已清空" });
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
    },
    onError: () =>
      toast.add({
        type: "error",
        description: "清空回收站失败",
        priority: "high",
      }),
  });

  const { data: allTags = [] } = useQuery({
    queryKey: ["tags"],
    queryFn: async () => {
      try {
        const res = await api.get<TagItem[]>("/tags");
        return res.data;
      } catch (err: any) {
        toast.add({
          type: "error",
          description: err.message || "获取标签失败",
          priority: "high",
        });
        throw err;
      }
    },
  });

  // 标签建议：根据 tagInput 过滤（空白时显示全部未选标签）
  const tagSuggestions = allTags.filter(
    (t) =>
      !searchTags.some((st) => st.id === t.id) &&
      (tagInput === "" ||
        t.name.toLowerCase().includes(tagInput.toLowerCase())),
  );

  const exitBatch = () => {
    setBatchMode(false);
    setSelectedIds(new Set());
  };

  // 批量删除（移入回收站）
  const batchDeleteMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      await api.delete("/pictures/batch", { ids });
    },
    onSuccess: (_data, ids) => {
      toast.add({
        type: "success",
        title: "删除成功",
        description: `已删除 ${ids.length} 张图片`,
      });
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
      queryClient.invalidateQueries({ queryKey: ["pictures", "stats"] });
      exitBatch();
    },
    onError: (e: any) =>
      toast.add({
        type: "error",
        description: e.message || "删除失败",
        priority: "high",
      }),
  });

  // 批量收藏
  const batchFavoriteMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      await api.put("/pictures/batch/star", { ids });
    },
    onSuccess: (_data, ids) => {
      toast.add({
        type: "success",
        description: `已收藏 ${ids.length} 张图片`,
      });
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
      queryClient.invalidateQueries({ queryKey: ["pictures", "stats"] });
      exitBatch();
    },
    onError: (e: any) =>
      toast.add({
        type: "error",
        description: e.message || "操作失败",
        priority: "high",
      }),
  });

  // 批量取消收藏
  const batchUnfavoriteMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      await api.put("/pictures/batch/unstar", { ids });
    },
    onSuccess: (_data, ids) => {
      toast.add({
        type: "success",
        description: `已取消收藏 ${ids.length} 张图片`,
      });
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
      queryClient.invalidateQueries({ queryKey: ["pictures", "stats"] });
      exitBatch();
    },
    onError: (e: any) =>
      toast.add({
        type: "error",
        description: e.message || "操作失败",
        priority: "high",
      }),
  });

  // 批量移动
  const batchMoveMutation = useMutation({
    mutationFn: async (payload: { ids: number[]; folderId: number }) => {
      await api.put("/pictures/batch/move", {
        ids: payload.ids,
        folder_id: payload.folderId,
      });
    },
    onSuccess: (_data, payload) => {
      toast.add({
        type: "success",
        title: `目标：${folderNames[payload.folderId] ?? payload.folderId}`,
        description: `已移动 ${payload.ids.length} 张图片`,
      });
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
      exitBatch();
    },
    onError: (e: any) =>
      toast.add({
        type: "error",
        description: e.message || "移动失败",
        priority: "high",
      }),
  });

  // 批量下载（打包 zip）
  const batchDownloadMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      const blob = await api.download("/pictures/batch/download", { ids });
      return { blob, count: ids.length };
    },
    onSuccess: ({ blob, count }) => {
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `pictures_${count}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      toast.add({ type: "success", description: `开始下载 ${count} 张图片` });
      exitBatch();
    },
    onError: (e: any) =>
      toast.add({
        type: "error",
        description: e.message || "下载失败",
        priority: "high",
      }),
  });

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const n = new Set(prev);

      if (n.has(id)) {
        n.delete(id);
      } else {
        n.add(id);
      }

      return n;
    });
  };

  const selectAll = () =>
    setSelectedIds(
      selectedIds.size === images.length
        ? new Set()
        : new Set(images.map((i) => i.id)),
    );

  // 选择目录
  const handleFolderSelect = (id: string | number) => {
    setSelectedFolder(id);
    // 只有小屏才当目录被选择时收起侧边栏
    if (isMobile()) {
      setSidebarOpen(false);
    }

    if (batchMode) exitBatch();
  };

  // 获取图片列表
  const {
    data: pages,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: [
      "pictures",
      selectedFolder,
      committedSearch,
      committedTagIds.join(","),
      sortBy,
    ],
    queryFn: async ({ pageParam = 1 }) => {
      if (selectedFolder === "trash") {
        try {
          const res = await api.get<PictureTrashItem[]>("/pictures/trash");
          const items = res.data;
          return {
            items,
            total: items.length,
            page: 1,
            per_page: items.length,
          };
        } catch (err: any) {
          toast.add({
            type: "error",
            description: err.message || "获取回收站列表失败",
            priority: "high",
          });
          throw err;
        }
      }

      const params = new URLSearchParams();
      if (selectedFolder === "starred") params.set("starred", "1");
      else if (selectedFolder === "recent") params.set("within_days", "7");
      else if (typeof selectedFolder === "number")
        params.set("folder_id", String(selectedFolder));
      if (committedSearch) params.set("search", committedSearch);
      if (committedTagIds.length > 0)
        params.set("tag_ids", committedTagIds.join(","));

      params.set("sort_by", sortBy);
      params.set("sort_order", "desc");
      params.set("page", String(pageParam));
      params.set("limit", String(PAGE_SIZE));
      const qs = params.toString();

      try {
        const res = await api.get<{
          total: number;
          page: number;
          items: PictureIndexItem[];
        }>(`/pictures${qs ? "?" + qs : ""}`);
        return res.data;
      } catch (err: any) {
        toast.add({
          type: "error",
          description: err.message || "获取图片失败",
          priority: "high",
        });
        throw err;
      }
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const { page, total } = lastPage;
      const maxPage = Math.ceil(total / PAGE_SIZE);
      return page < maxPage ? page + 1 : undefined;
    },
  });

  const images = pages?.pages.flatMap((p) => p.items) ?? [];

  // 获取目录层级数据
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
          priority: "high",
        });
        throw err;
      }
    },
  });

  // 当前目录的直接子目录：只取下一层，和图片一起显示在列表区上方
  const subFolders = useMemo(() => {
    if (typeof selectedFolder !== "number") return [];
    return folders.filter((f) => f.parent_id === selectedFolder);
  }, [folders, selectedFolder]);

  const {
    data: stats = {
      total: 0,
      starred: 0,
      recent: 0,
      trash: 0,
    },
  } = useQuery({
    queryKey: ["pictures", "stats"],
    queryFn: async () => {
      try {
        const res = await api.get<StatsProps>("/pictures/stats");
        return res.data;
      } catch (err: any) {
        toast.add({
          type: "error",
          description: err.message || "获取数据统计失败",
          priority: "high",
        });
        throw err;
      }
    },
  });

  // 当前显示（选中）的目录名
  const folderDisplayName =
    typeof selectedFolder === "string"
      ? (folderNames[selectedFolder] ?? selectedFolder)
      : (folders.find((f: any) => f.id === selectedFolder)?.name ??
        String(selectedFolder));

  const isDark = resolvedTheme === "dark";

  const allSelected = selectedIds.size === images.length && images.length > 0;

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* 移动端背景遮罩层 */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* 侧边栏主体 */}
      <aside
        className={cn(
          // 基础样式
          "fixed inset-y-0 left-0 z-40 w-64 bg-sidebar border-r border-border flex flex-col",
          // 平滑过渡
          "transition-all duration-300 ease-in-out",
          // 展开/收起
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:-ml-64",
          // 设置大屏时的效果（静态常驻在左侧）
          "lg:static lg:z-auto lg:translate-x-0",
        )}
      >
        <FolderTree
          selectedId={selectedFolder}
          onSelect={handleFolderSelect}
          stats={stats}
          onEnterProfile={() => {
            setShowProfile(true);
            // 进入详情页时收起侧边栏
            setSidebarOpen(false);
          }}
        />
      </aside>

      {/* 主体内容 */}
      {showProfile ? (
        <UserProfile
          onBack={() => {
            setShowProfile(false);
            // 大屏离开详情页时展开侧边栏
            if (isDesktop()) {
              setSidebarOpen(true);
            }
          }}
        />
      ) : (
        <div className="flex-1 flex flex-col min-w-0">
          {/* 页头 */}
          <header className="h-14 shrink-0 flex items-center gap-2 px-4 border-b border-border bg-card z-10">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors shrink-0"
              aria-label="切换侧边栏"
            >
              <Menu size={20} />
            </button>

            <div
              className={`flex items-center gap-2 ${searchOpen ? "hidden" : "flex"} lg:flex`}
            >
              <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shrink-0">
                <ImageIcon size={14} className="text-primary-foreground" />
              </div>
              <span className="font-semibold text-foreground text-sm hidden sm:inline">
                图库管理
              </span>
            </div>

            <div className="items-center gap-1.5 text-sm hidden lg:flex">
              <span className="text-muted-foreground">/</span>
              <span className="font-medium text-foreground">
                {folderDisplayName}
              </span>
            </div>

            <div className="flex-1" />

            {/* 搜索 */}
            <div
              className={`${searchOpen ? "flex flex-1" : "hidden"} lg:flex relative w-full lg:w-56 xl:w-64`}
            >
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
              <div
                className={`flex items-center gap-1 flex-wrap w-full pl-9 pr-9 py-1 rounded-lg bg-muted border border-transparent focus-within:border-primary/30 focus-within:bg-card focus-within:ring-2 focus-within:ring-primary/10 transition-all cursor-text`}
                onClick={() => {
                  const input = document.getElementById(
                    "search-input",
                  ) as HTMLInputElement;
                  input?.focus();
                }}
              >
                {searchTags.map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/10 text-primary text-xs font-medium shrink-0"
                  >
                    {tag.name}
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSearchTags((prev) =>
                          prev.filter((t) => t.id !== tag.id),
                        );
                      }}
                      className="p-0.5 rounded hover:bg-primary/20 transition-colors"
                    >
                      <X size={10} />
                    </button>
                  </span>
                ))}
                <input
                  id="search-input"
                  type="text"
                  placeholder={
                    searchTags.length === 0
                      ? "搜索文件名，#标签筛选..."
                      : "搜索文件名..."
                  }
                  value={searchText}
                  onChange={(e) => {
                    const val = e.target.value;
                    // 检测 # 触发标签建议
                    const hashIdx = val.lastIndexOf("#");
                    if (
                      hashIdx >= 0 &&
                      (hashIdx === 0 || val[hashIdx - 1] === " ") &&
                      !val.slice(hashIdx + 1).includes(" ")
                    ) {
                      setTagInput(val.slice(hashIdx + 1));
                      setTagSuggestOpen(true);
                      setHighlightIndex(0);
                    } else {
                      setTagSuggestOpen(false);
                    }
                    setSearchText(val);
                  }}
                  onKeyDown={(e) => {
                    if (tagSuggestOpen && tagSuggestions.length > 0) {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setHighlightIndex((prev) =>
                          prev < tagSuggestions.length - 1 ? prev + 1 : 0,
                        );
                        return;
                      }
                      if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setHighlightIndex((prev) =>
                          prev > 0 ? prev - 1 : tagSuggestions.length - 1,
                        );
                        return;
                      }
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const t = tagSuggestions[highlightIndex];
                        if (t) {
                          const hashIdx = searchText.lastIndexOf("#");
                          setSearchText(searchText.slice(0, hashIdx));
                          setSearchTags((prev) => [...prev, t]);
                        }
                        setTagSuggestOpen(false);
                        setTagInput("");
                        return;
                      }
                      if (e.key === "Escape") {
                        setTagSuggestOpen(false);
                        setTagInput("");
                        return;
                      }
                    }
                    if (e.key === "Enter") {
                      e.preventDefault();
                      // 提交搜索
                      const text = searchText
                        .replace(/#\S*/g, "")
                        .replace(/\s+/g, " ")
                        .trim();
                      setCommittedSearch(text);
                      setCommittedTagIds(searchTags.map((t) => t.id));
                    }
                    if (
                      e.key === "Backspace" &&
                      searchText === "" &&
                      searchTags.length > 0
                    ) {
                      setSearchTags((prev) => prev.slice(0, -1));
                    }
                  }}
                  onBlur={() => {
                    // 移动端：输入框失焦后收起搜索栏（桌面端 lg+ 始终展示，不收起）
                    if (isMobile()) {
                      setSearchOpen(false);
                    }
                  }}
                  autoFocus={searchOpen}
                  className="flex-1 min-w-20 bg-transparent border-none outline-none text-sm text-foreground placeholder:text-muted-foreground py-0.5"
                />
                {(searchText || searchTags.length > 0) && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setSearchText("");
                      setSearchTags([]);
                      setCommittedSearch("");
                      setCommittedTagIds([]);
                      setTagSuggestOpen(false);
                    }}
                    className="p-0.5 rounded text-muted-foreground hover:text-foreground shrink-0"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              {/* 标签建议下拉 */}
              {tagSuggestOpen && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-popover text-popover-foreground rounded-xl shadow-lg border border-border py-1.5 z-50 max-h-40 overflow-y-auto">
                  {tagSuggestions.length > 0 ? (
                    tagSuggestions.map((t, i) => (
                      <button
                        key={t.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          const hashIdx = searchText.lastIndexOf("#");
                          setSearchText(searchText.slice(0, hashIdx));
                          setSearchTags((prev) => [...prev, t]);
                          setTagSuggestOpen(false);
                          setTagInput("");
                        }}
                        className={`w-full text-left px-3.5 py-2 text-sm transition-colors ${
                          i === highlightIndex
                            ? "bg-accent text-accent-foreground"
                            : "hover:bg-accent"
                        }`}
                      >
                        #<span className="font-medium">{t.name}</span>
                      </button>
                    ))
                  ) : (
                    <p className="px-3.5 py-2 text-sm text-muted-foreground">
                      无匹配标签
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Search icon (mobile only) */}
            {!searchOpen && (
              <button
                onClick={() => {
                  setSearchOpen(true);
                  // 展开后聚焦输入框：autoFocus 只在挂载时生效，输入框一直挂载（仅 display:none），
                  // 需手动聚焦，否则输入框未聚焦、失焦事件不触发，移动端就没法收起搜索栏
                  setTimeout(() => {
                    (
                      document.getElementById(
                        "search-input",
                      ) as HTMLInputElement | null
                    )?.focus();
                  }, 0);
                }}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors lg:hidden"
                aria-label="搜索"
              >
                <Search size={20} />
              </button>
            )}

            {/* 亮/暗主题模式切换 */}
            <button
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className={`p-1.5 rounded-lg transition-colors ${searchOpen ? "hidden" : ""} text-muted-foreground hover:bg-accent hover:text-accent-foreground`}
              aria-label={isDark ? "切换亮色模式" : "切换暗色模式"}
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {/* 标签管理 */}
            <button
              onClick={() => setTagDialogOpen(true)}
              className={`p-1.5 rounded-lg transition-colors ${searchOpen ? "hidden" : ""} text-muted-foreground hover:bg-accent hover:text-accent-foreground`}
              aria-label="标签管理"
            >
              <Tags size={18} />
            </button>

            {/* 通知中心（铃铛，与主题/标签等工具图标放一起；搜索时隐藏） */}
            <NotificationsPanel
              notifications={notifications}
              runningCount={notificationRunningCount}
              onClear={clearNotifications}
              className={searchOpen ? "hidden" : ""}
            />

            <div
              className={`items-center gap-1.5 ${searchOpen ? "hidden" : "hidden sm:flex"}`}
            >
              <button
                onClick={() => setDialogOpen(true)}
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-foreground hover:bg-accent border border-border transition-colors"
              >
                <FolderPlus size={15} />
                新建目录
              </button>
              <button
                onClick={() => setUploadDialogOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-colors shadow-sm"
              >
                <Upload size={14} />
                <span className="hidden sm:inline">上传</span>
              </button>
            </div>
          </header>

          {/* 工具栏 */}
          <div className="h-11 shrink-0 flex items-center gap-2 px-4 border-b border-border bg-card/60">
            <span className="text-sm font-medium text-foreground truncate max-w-32 sm:max-w-none">
              {folderDisplayName}
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground shrink-0">
              {images.length} 张
            </span>

            {isTrash && images.length > 0 && (
              <button
                onClick={() => setTrashConfirmOpen(true)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
              >
                <Trash2 size={14} />
                <span className="hidden sm:inline">清空回收站</span>
              </button>
            )}

            <div className="flex-1" />

            {/* 批量按钮 */}
            <BatchEntryButton onClick={() => setBatchMode(true)} />

            {/* 排序按钮 */}
            <div className="relative">
              <button
                onClick={() => setSortOpen(!sortOpen)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-sm text-muted-foreground hover:bg-accent hover:text-foreground border border-transparent hover:border-border transition-colors"
              >
                <SlidersHorizontal size={14} />
                <span className="hidden sm:inline">
                  {sortOptions.find((s) => s.value === sortBy)?.label}
                </span>
                <ChevronDown
                  size={13}
                  className={`transition-transform ${sortOpen ? "rotate-180" : ""}`}
                />
              </button>
              {sortOpen && (
                <div className="absolute right-0 top-full mt-1 bg-popover text-popover-foreground rounded-xl shadow-lg border border-border py-1.5 z-50 min-w-32">
                  {sortOptions.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => {
                        setSortBy(opt.value);
                        setSortOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-sm transition-colors ${
                        sortBy === opt.value
                          ? "text-primary bg-secondary"
                          : "hover:bg-accent"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 视图切换按钮 */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-muted">
              <button
                onClick={() => setViewMode("grid")}
                className={`p-1.5 rounded-md transition-all ${
                  viewMode === "grid"
                    ? "bg-card text-primary shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                aria-label="网格视图"
              >
                <Grid3X3 size={15} />
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={`p-1.5 rounded-md transition-all ${
                  viewMode === "list"
                    ? "bg-card text-primary shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                aria-label="列表视图"
              >
                <List size={15} />
              </button>
            </div>
          </div>

          {/* 批量选择栏 */}
          {batchMode && (
            <div className="relative z-50 px-4 py-2 border-b border-border bg-background/80 backdrop-blur-sm">
              <BatchToolbar
                selectedCount={selectedIds.size}
                totalCount={images.length}
                allSelected={allSelected}
                folders={folders}
                onSelectAll={selectAll}
                onClearSelection={exitBatch}
                onDelete={() =>
                  batchDeleteMutation.mutate(Array.from(selectedIds))
                }
                onFavorite={() =>
                  batchFavoriteMutation.mutate(Array.from(selectedIds))
                }
                onUnfavorite={() =>
                  batchUnfavoriteMutation.mutate(Array.from(selectedIds))
                }
                onMove={(fid: number) =>
                  batchMoveMutation.mutate({
                    ids: Array.from(selectedIds),
                    folderId: fid,
                  })
                }
                onDownload={() =>
                  batchDownloadMutation.mutate(Array.from(selectedIds))
                }
              />
            </div>
          )}

          {/* 图片列表区 */}
          <main className="flex-1 overflow-y-auto p-3 sm:p-5 pb-20 sm:pb-5">
            <ImageGrid
              images={images}
              isLoading={isLoading}
              viewMode={viewMode}
              folders={folders}
              subFolders={subFolders}
              onOpenFolder={(id) => setSelectedFolder(id)}
              isTrash={isTrash}
              batchMode={batchMode}
              fetchNextPage={fetchNextPage}
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelect}
            />
          </main>

          {/* 移动端底部栏 */}
          <div className="sm:hidden relative z-10 shrink-0 flex items-center justify-around px-6 pt-2 pb-4 border-t border-border bg-card shadow-[0_-4px_16px_0_rgba(0,0,0,0.06)]">
            <button
              onClick={() => setDialogOpen(true)}
              className="flex flex-col items-center gap-1 text-xs text-muted-foreground"
            >
              <FolderPlus size={20} />
              新建
            </button>
            {/* 上传按钮 */}
            <div className="relative flex flex-col items-center gap-1 text-xs text-primary -mt-8">
              <button
                onClick={() => setUploadDialogOpen(true)}
                className="w-14 h-14 rounded-full bg-primary flex items-center justify-center shadow-lg shadow-primary/30 border-4 border-background"
              >
                <Upload size={22} className="text-primary-foreground" />
              </button>
              <span className="mt-0.5">上传</span>
            </div>
            <button
              onClick={() => setTagDialogOpen(true)}
              className="flex flex-col items-center gap-1 text-xs text-muted-foreground"
            >
              <Tags size={20} />
              标签
            </button>
          </div>
        </div>
      )}

      {sortOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setSortOpen(false)}
        />
      )}

      {/* 创建目录弹框 */}
      <CreateFolderDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        parentId={typeof selectedFolder === "number" ? selectedFolder : 0}
        parentName={
          typeof selectedFolder === "number"
            ? (folders.find(
                (f: FolderIndexResponseData) => f.id === selectedFolder,
              )?.name ?? "")
            : "根目录"
        }
        folders={folders}
      />

      {/* 上传图片弹框 */}
      <UploadDialog
        open={uploadDialogOpen}
        onClose={() => setUploadDialogOpen(false)}
        folderId={typeof selectedFolder === "number" ? selectedFolder : 0}
        folderName={
          typeof selectedFolder === "number"
            ? (folders.find(
                (f: FolderIndexResponseData) => f.id === selectedFolder,
              )?.name ?? "")
            : ""
        }
        folders={folders}
      />

      <TagManagementDialog
        open={tagDialogOpen}
        onClose={() => setTagDialogOpen(false)}
      />

      <ConfirmDialog
        open={trashConfirmOpen}
        onClose={() => setTrashConfirmOpen(false)}
        onConfirm={() => {
          setTrashConfirmOpen(false);
          emptyTrashMutation.mutate();
        }}
        title="清空回收站"
        description="将永久删除回收站中的所有图片及文件，无法恢复。确定继续吗？"
        confirmText="清空"
      />
    </div>
  );
}
