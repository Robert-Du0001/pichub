import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Search,
  Grid3X3,
  List,
  SlidersHorizontal,
  ChevronDown,
  Upload,
  FolderPlus,
  X,
  Menu,
  ImageIcon,
  Sun,
  Moon,
  Trash2,
  Tags,
} from "lucide-react";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { api, apiError } from "@/app/lib/api";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { CreateFolderDialog } from "./components/CreateFolderDialog";
import { FolderTree } from "./components/FolderTree";
import { ImageGrid } from "./components/ImageGrid";
import { TagManagementDialog } from "./components/TagManagementDialog";
import { UploadDialog } from "./components/UploadDialog";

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

export default function App() {
  const [selectedFolder, setSelectedFolder] = useState<string | number>("all");
  const [searchText, setSearchText] = useState("");
  const [searchTags, setSearchTags] = useState<{ id: number; name: string }[]>(
    [],
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [tagSuggestOpen, setTagSuggestOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  // 实际提交的搜索条件（按回车触发）
  const [committedSearch, setCommittedSearch] = useState("");
  const [committedTagIds, setCommittedTagIds] = useState<number[]>([]);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [sortBy, setSortBy] = useState("date");
  const [sortOpen, setSortOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [trashConfirmOpen, setTrashConfirmOpen] = useState(false);
  const queryClient = useQueryClient();

  const isTrash = selectedFolder === "trash";

  const emptyTrashMutation = useMutation({
    mutationFn: async () => {
      const res = await api.fetch("/api/pictures/trash", { method: "DELETE" });
      if (!res.ok) throw await apiError(res, "清空失败");
    },
    onSuccess: () => {
      toast.success("回收站已清空");
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
    },
    onError: () => toast.error("清空回收站失败"),
  });

  const { data: allTags = [] } = useQuery({
    queryKey: ["tags"],
    queryFn: async () => {
      const res = await api.fetch("/api/tags");
      if (!res.ok) return [];
      const json = await res.json();
      return (json.data ?? []) as { id: number; name: string }[];
    },
  });

  // 标签建议：根据 tagInput 过滤（空白时显示全部未选标签）
  const tagSuggestions = allTags.filter(
    (t) =>
      !searchTags.some((st) => st.id === t.id) &&
      (tagInput === "" ||
        t.name.toLowerCase().includes(tagInput.toLowerCase())),
  );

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
        const res = await api.fetch("/api/pictures/trash");
        if (!res.ok) throw new Error("获取回收站列表失败");
        const json = await res.json();
        const items = json.data ?? [];
        return { items, total: items.length, page: 1, per_page: items.length };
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
      params.set("per_page", "100");
      const qs = params.toString();
      const res = await api.fetch(`/api/pictures${qs ? "?" + qs : ""}`);
      if (!res.ok) throw new Error("获取图片列表失败");
      const json = await res.json();
      return json.data;
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const { page, per_page, total } = lastPage;
      const maxPage = Math.ceil(total / per_page);
      return page < maxPage ? page + 1 : undefined;
    },
  });

  const images = pages?.pages.flatMap((p) => p.items) ?? [];

  const { data: folders = [] } = useQuery({
    queryKey: ["folders"],
    queryFn: async () => {
      const res = await api.fetch("/api/folders");
      if (!res.ok) throw new Error("获取目录列表失败");
      const json = await res.json();
      return json.data ?? [];
    },
  });

  const { data: stats } = useQuery({
    queryKey: ["pictures", "stats"],
    queryFn: async () => {
      const res = await api.fetch("/api/pictures/stats");
      if (!res.ok) return null;
      const json = await res.json();
      return json.data ?? null;
    },
  });

  const folderDisplayName =
    typeof selectedFolder === "string"
      ? (folderNames[selectedFolder] ?? selectedFolder)
      : (folders.find((f: any) => f.id === selectedFolder)?.name ??
        String(selectedFolder));

  // Sync dark class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  const handleFolderSelect = (id: string | number) => {
    setSelectedFolder(id);
    setSidebarOpen(false);
  };

  return (
    /* MARKER-MAKE-KIT-INVOKED */
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Mobile overlay backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar — drawer on mobile, fixed panel on desktop */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-40 w-64 bg-sidebar border-r border-border flex flex-col
          transition-transform duration-300
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
          lg:static lg:translate-x-0 lg:w-60 lg:shrink-0 lg:z-auto
        `}
      >
        <FolderTree
          selectedId={selectedFolder}
          onSelect={handleFolderSelect}
          stats={stats}
        />
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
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

          {/* Search */}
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
                autoFocus={searchOpen}
                className="flex-1 min-w-[80px] bg-transparent border-none outline-none text-sm text-foreground placeholder:text-muted-foreground py-0.5"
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
              onClick={() => setSearchOpen(true)}
              className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors lg:hidden"
              aria-label="搜索"
            >
              <Search size={20} />
            </button>
          )}

          {/* Dark mode toggle */}
          <button
            onClick={() => setDarkMode(!darkMode)}
            className={`p-1.5 rounded-lg transition-colors ${searchOpen ? "hidden" : ""} text-muted-foreground hover:bg-accent hover:text-accent-foreground`}
            aria-label={darkMode ? "切换亮色模式" : "切换暗色模式"}
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <button
            onClick={() => setTagDialogOpen(true)}
            className={`p-1.5 rounded-lg transition-colors ${searchOpen ? "hidden" : ""} text-muted-foreground hover:bg-accent hover:text-accent-foreground`}
            aria-label="标签管理"
          >
            <Tags size={18} />
          </button>

          {/* Desktop actions */}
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

        {/* Toolbar */}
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

          {/* Sort */}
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

          {/* View toggle */}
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

        {/* Image area — pb accounts for mobile bottom bar height + button overflow */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-5 pb-20 sm:pb-5">
          <ImageGrid
            images={images}
            isLoading={isLoading}
            viewMode={viewMode}
            folders={folders}
            isTrash={isTrash}
            fetchNextPage={fetchNextPage}
            hasNextPage={hasNextPage}
            isFetchingNextPage={isFetchingNextPage}
          />
        </main>

        {/* Mobile bottom action bar — z-10 so it paints above the scroll area */}
        <div className="sm:hidden relative z-10 shrink-0 flex items-center justify-around px-6 pt-2 pb-4 border-t border-border bg-card shadow-[0_-4px_16px_0_rgba(0,0,0,0.06)]">
          <button
            onClick={() => setDialogOpen(true)}
            className="flex flex-col items-center gap-1 text-xs text-muted-foreground"
          >
            <FolderPlus size={20} />
            新建
          </button>
          {/* Upload button floats above the bar */}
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

      {sortOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setSortOpen(false)}
        />
      )}

      <CreateFolderDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        parentId={typeof selectedFolder === "number" ? selectedFolder : 0}
        parentName={
          typeof selectedFolder === "number"
            ? (folders.find((f: any) => f.id === selectedFolder)?.name ?? "")
            : "根目录"
        }
        folders={folders}
      />

      <UploadDialog
        open={uploadDialogOpen}
        onClose={() => setUploadDialogOpen(false)}
        folderId={typeof selectedFolder === "number" ? selectedFolder : 0}
        folderName={
          typeof selectedFolder === "number"
            ? (folders.find((f: any) => f.id === selectedFolder)?.name ?? "")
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
