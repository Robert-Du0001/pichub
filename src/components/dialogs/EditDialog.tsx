import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X, Loader2, ChevronRight, Folder, FolderOpen } from "lucide-react";
import { useRef, useState, useEffect } from "react";
import { z } from "zod";
import type { FolderIndexResponseData, TagItem } from "@/types/dto";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";

const schema = z.object({
  title: z.string().min(1, "请输入标题").max(100, "标题不能超过100个字符"),
  folderId: z.number().min(1, "请选择目录"),
});

interface Props {
  open: boolean;
  onClose: () => void;
  imageId: number;
  title: string;
  folderId: number;
  folders: FolderIndexResponseData[];
  tagNames?: string[];
}

export function EditDialog({
  open,
  onClose,
  imageId,
  title: defaultTitle,
  folderId: defaultFolderId,
  folders,
  tagNames = [],
}: Props) {
  const [title, setTitle] = useState(defaultTitle);
  const [selFolderId, setSelFolderId] = useState(defaultFolderId);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [error, setError] = useState("");
  const queryClient = useQueryClient();

  const selFolderName = folders.find((e) => e.id === selFolderId)?.name ?? "";

  const { data: tags = [] } = useQuery({
    queryKey: ["tags"],
    queryFn: async () => {
      try {
        const res = await api.get<TagItem[]>("/tags");
        return res.data;
      } catch (err: any) {
        toast.add({
          type: "error",
          description: err.message || "获取标签失败",
        });
        throw err;
      }
    },
    enabled: open,
  });
  const dropdownRef = useRef<HTMLDivElement>(null);
  /** 记录已按哪张图的 tagNames 初始化过标签选择，避免重复初始化把用户的修改冲掉 */
  const tagsInitFor = useRef<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(defaultTitle);
      setSelFolderId(defaultFolderId);
      setError("");
      setDropdownOpen(false);
      setExpanded(new Set());
      // 重新打开 / 换图片时先清空标签选择，下面的 effect 再按 tagNames 填回来
      setSelectedTags([]);
      tagsInitFor.current = null;
    }
  }, [open, defaultTitle, defaultFolderId]);

  // 标签列表就绪后，按当前图片的 tagNames 勾选一次。
  // ⚠️ 不能每次 tags 换个引用就重算：React Query 的 refetch（窗口重新聚焦、invalidate）
  // 会换掉数组引用，那样会把用户正在勾选的标签冲回图片原样。所以按「图 + 原标签」记一次。
  useEffect(() => {
    if (!open) {
      tagsInitFor.current = null;
      return;
    }
    const key = `${imageId}|${tagNames.join("\u0000")}`;
    if (tagsInitFor.current === key || tags.length === 0) return;
    tagsInitFor.current = key;
    const nameSet = new Set(tagNames);
    setSelectedTags(tags.filter((t) => nameSet.has(t.name)).map((t) => t.id));
  }, [open, imageId, tags, tagNames]);

  const reset = () => {
    setTitle("");
    setError("");
    setDropdownOpen(false);
    setExpanded(new Set());
  };

  const mutation = useMutation({
    mutationFn: async () => {
      return await api.put(`/pictures/${imageId}`, {
        title: title.trim(),
        folder_id: selFolderId,
        tag_ids: selectedTags,
      });
    },
    onSuccess: () => {
      toast.add({ type: "success", description: "更新成功" });
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
      reset();
      onClose();
    },
    onError: (e: Error) => toast.add({ type: "error", description: e.message }),
  });

  const handleSubmit = () => {
    const result = schema.safeParse({
      title: title.trim(),
      folderId: selFolderId,
    });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    setError("");
    mutation.mutate();
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={handleClose} />
      <div className="relative bg-card rounded-xl shadow-xl border border-border w-full max-w-sm mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-foreground">编辑图片</h3>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-3 relative" ref={dropdownRef}>
          <label className="text-sm font-medium text-foreground">目录</label>
          <button
            type="button"
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="w-full mt-1 flex items-center justify-between px-3 py-2 rounded-lg bg-muted border border-border text-sm text-foreground hover:bg-accent transition-colors"
          >
            <span className={selFolderId ? "" : "text-muted-foreground"}>
              {selFolderName || "请选择目录"}
            </span>
            <ChevronRight
              size={14}
              className={`transition-transform ${dropdownOpen ? "rotate-90" : ""}`}
            />
          </button>
          {dropdownOpen && (
            <div className="absolute left-0 right-0 top-full mt-1 bg-popover text-popover-foreground rounded-xl shadow-lg border border-border py-1.5 z-50 max-h-48 overflow-y-auto">
              {(() => {
                const map = new Map<number, any>();
                const roots: any[] = [];
                for (const f of folders) map.set(f.id, { ...f, children: [] });
                for (const f of folders) {
                  const node = map.get(f.id)!;
                  if (f.parent_id && map.has(f.parent_id))
                    map.get(f.parent_id)!.children.push(node);
                  else roots.push(node);
                }
                function renderNodes(
                  nodes: any[],
                  depth: number,
                ): React.ReactNode[] {
                  return nodes.map((n) => (
                    <div key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelFolderId(n.id);
                          if (n.children.length > 0) {
                            setExpanded((prev) => {
                              const next = new Set(prev);
                              if (prev.has(n.id)) {
                                next.delete(n.id);
                              } else {
                                next.add(n.id);
                              }
                              return next;
                            });
                          } else setDropdownOpen(false);
                        }}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm transition-colors ${n.id === selFolderId ? "bg-primary/10 text-primary" : "text-foreground hover:bg-accent"}`}
                        style={{ paddingLeft: `${12 + depth * 16}px` }}
                      >
                        {n.children.length > 0 ? (
                          <ChevronRight
                            size={12}
                            className={`shrink-0 transition-transform ${expanded.has(n.id) ? "rotate-90" : ""}`}
                          />
                        ) : (
                          <span className="w-3.5 shrink-0" />
                        )}
                        {n.children.length > 0 ? (
                          expanded.has(n.id) ? (
                            <FolderOpen
                              size={14}
                              className="shrink-0 text-primary/70"
                            />
                          ) : (
                            <Folder
                              size={14}
                              className="shrink-0 text-muted-foreground/60"
                            />
                          )
                        ) : (
                          <Folder
                            size={14}
                            className="shrink-0 text-muted-foreground/60"
                          />
                        )}
                        <span className="truncate">{n.name}</span>
                      </button>
                      {expanded.has(n.id) &&
                        n.children.length > 0 &&
                        renderNodes(n.children, depth + 1)}
                    </div>
                  ));
                }
                return renderNodes(roots, 0);
              })()}
            </div>
          )}
        </div>

        <div className="mt-3">
          <label className="text-sm font-medium text-foreground">
            标题 <span className="text-destructive">*</span>
          </label>
          <div className="relative mt-1">
            <Input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError("");
              }}
              placeholder="输入图片标题"
              maxLength={100}
              className="border-border bg-muted pr-16"
            />
            <span className="absolute right-8 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none select-none">
              {title.length}/100
            </span>
            {title && (
              <button
                onClick={() => setTitle("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-muted-foreground hover:text-foreground"
              >
                <X size={14} />
              </button>
            )}
          </div>
          {error && <p className="text-xs text-destructive mt-1">{error}</p>}
        </div>

        {/* 标签 */}
        <div className="mt-3">
          <label className="text-sm font-medium text-foreground">标签</label>
          {tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 mt-1">
              {tags.map((tag) => {
                const isSelected = selectedTags.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() =>
                      setSelectedTags((prev) =>
                        prev.includes(tag.id)
                          ? prev.filter((id) => id !== tag.id)
                          : [...prev, tag.id],
                      )
                    }
                    className={`inline-flex items-center px-3 py-1.5 rounded-lg text-sm transition-colors ${
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground border border-border"
                    }`}
                  >
                    {tag.name}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground mt-1">暂无标签</p>
          )}
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <button
            onClick={handleClose}
            className="px-4 py-2 rounded-lg text-sm text-foreground hover:bg-accent border border-border transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={mutation.isPending}
            className="px-4 py-2 rounded-lg text-sm bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-colors flex items-center gap-1.5"
          >
            {mutation.isPending && (
              <Loader2 size={14} className="animate-spin" />
            )}
            保存
          </button>
        </div>
      </div>
    </div>
  );
}
