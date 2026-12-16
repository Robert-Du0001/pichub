import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronRight,
  CircleCheck,
  CircleX,
  Folder,
  FolderOpen,
  FolderPlus,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from "react";
import z from "zod";
import type { FolderIndexResponseData, TagItem } from "@/types/dto";
import { CreateFolderDialog } from "@/components/dialogs/CreateFolderDialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";

interface UploadDialogProps {
  open: boolean;
  onClose: () => void;
  folderId: number;
  folderName: string;
  folders: FolderIndexResponseData[];
}

const schema = z.object({
  folderId: z.number({ message: "请选择目录" }).min(1, "请选择目录"),
});

type FileStatus = "pending" | "uploading" | "success" | "failed";

interface UploadItem {
  file: File;
  status: FileStatus;
  error?: string;
}

/** 去掉扩展名作为标题，并截断到后端允许的 100 字符 */
function titleFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, "").slice(0, 100);
}

/** 缩略图自己管理 ObjectURL，卸载时释放，批量时避免泄漏 */
function FileThumb({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return (
    <div className="w-14 h-14 shrink-0 rounded-lg overflow-hidden bg-muted flex items-center justify-center">
      {url ? (
        <img src={url} alt="" className="w-full h-full object-cover" />
      ) : (
        <Upload size={18} className="text-muted-foreground" />
      )}
    </div>
  );
}

interface MutatePayload {
  items: UploadItem[];
  title: string;
  folderId: number;
  tagIds: number[];
}

interface MutationResult {
  success: number;
  failed: { index: number; name: string; error: string }[];
}

export function UploadDialog({
  open,
  onClose,
  folderId: defaultFolderId,
  folderName: defaultFolderName,
  folders,
}: UploadDialogProps) {
  const [title, setTitle] = useState("");
  const [items, setItems] = useState<UploadItem[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [selFolderId, setSelFolderId] = useState(defaultFolderId);
  const [selFolderName, setSelFolderName] = useState(defaultFolderName);
  const [dialogOpen, setDialogOpen] = useState(false);
  const queryClient = useQueryClient();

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
          priority: "high",
        });
        throw err;
      }
    },
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      setSelFolderId(defaultFolderId);
      setSelFolderName(defaultFolderName);
    }
  }, [open, defaultFolderId, defaultFolderName]);

  useEffect(() => {
    if (!dropdownOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [dropdownOpen]);

  const mutation = useMutation({
    mutationFn: async ({
      items: uploadItems,
      title: singleTitle,
      folderId,
      tagIds,
    }: MutatePayload): Promise<MutationResult> => {
      const result: MutationResult = { success: 0, failed: [] };

      // 逐张上传：单张失败不影响其余，也不受单次请求 50MB 体积上限约束
      for (let i = 0; i < uploadItems.length; i++) {
        setItems((prev) =>
          prev.map((item, idx) =>
            idx === i
              ? { ...item, status: "uploading", error: undefined }
              : item,
          ),
        );

        const item = uploadItems[i];
        const formData = new FormData();
        formData.append("image", item.file);
        // 单张沿用可编辑标题，多张统一用各自文件名
        formData.append(
          "title",
          uploadItems.length === 1
            ? singleTitle.trim()
            : titleFromFileName(item.file.name),
        );
        formData.append("folder_id", String(folderId));
        if (tagIds.length > 0) {
          formData.append("tag_ids", tagIds.join(","));
        }

        try {
          await api.post<{}>("/pictures", formData);
          setItems((prev) =>
            prev.map((item2, idx) =>
              idx === i ? { ...item2, status: "success" } : item2,
            ),
          );
          result.success++;
        } catch (err: any) {
          setItems((prev) =>
            prev.map((item2, idx) =>
              idx === i
                ? { ...item2, status: "failed", error: err.message }
                : item2,
            ),
          );
          result.failed.push({
            index: i,
            name: item.file.name,
            error: err.message,
          });
        }
      }

      return result;
    },
    onSuccess: (result) => {
      if (result.success > 0) {
        queryClient.invalidateQueries({ queryKey: ["pictures"] });
        queryClient.invalidateQueries({ queryKey: ["folders"] });
      }

      if (result.failed.length === 0) {
        toast.add({
          type: "success",
          description: `上传成功，共 ${result.success} 张图片`,
        });
        reset();
        onClose();
        return;
      }

      toast.add({
        type: "warning",
        description: `成功 ${result.success} 张，失败 ${result.failed.length} 张：${result.failed
          .map((f) => f.name)
          .join("、")}`,
        priority: "high",
      });
      // 失败的保留在列表里，方便改目录后重试；成功的移除
      const failedIndexes = new Set(result.failed.map((f) => f.index));
      setItems((prev) => prev.filter((_, idx) => failedIndexes.has(idx)));
      setErrors({});
    },
    onError: (err: Error) => {
      toast.add({ type: "error", description: err.message, priority: "high" });
    },
  });

  const reset = () => {
    setTitle("");
    setItems([]);
    setErrors({});
    setDropdownOpen(false);
    setExpanded(new Set());
    setSelectedTags([]);
  };

  const handleClose = () => {
    if (mutation.isPending) return;
    reset();
    onClose();
  };

  const handleFiles = useCallback((incoming: FileList | File[]) => {
    const picked = Array.from(incoming).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (picked.length === 0) {
      toast.add({
        type: "warning",
        description: "仅支持图片文件",
        priority: "high",
      });
      return;
    }
    setItems((prev) => [
      ...prev,
      ...picked.map((file) => ({ file, status: "pending" as const })),
    ]);
    setTitle((prev) => prev || titleFromFileName(picked[0].name));
  }, []);

  const removeItem = (index: number) => {
    const next = items.filter((_, i) => i !== index);
    setItems(next);
    if (next.length === 1) setTitle(titleFromFileName(next[0].file.name));
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
  };

  const handleSubmit = () => {
    const result = schema.safeParse({ folderId: selFolderId });
    if (!result.success) {
      const errs: Record<string, string> = {};
      result.error.issues.forEach((i) => {
        errs[i.path[0] as string] = i.message;
      });
      setErrors(errs);
      return;
    }
    if (items.length === 1 && !title.trim()) {
      setErrors({ title: "请输入标题" });
      return;
    }
    setErrors({});
    mutation.mutate({
      items,
      title,
      folderId: selFolderId,
      tagIds: selectedTags,
    });
  };

  if (!open) return null;

  const doneCount = items.filter(
    (i) => i.status === "success" || i.status === "failed",
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={handleClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-md mx-4 flex-col rounded-xl border border-border bg-card shadow-xl">
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <h3 className="font-semibold text-foreground">上传图片</h3>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-2">
          {/* 拖拽 / 选择区域 */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`relative border-2 border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer ${
              dragOver
                ? "border-primary bg-primary/5"
                : "border-border hover:border-primary/40"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <Upload size={26} className="mx-auto text-muted-foreground" />
            <p className="mt-2 text-sm text-foreground">
              {items.length > 0
                ? `已选择 ${items.length} 张图片`
                : "拖拽图片到此处"}
            </p>
            <p className="text-xs text-muted-foreground">
              {items.length > 0
                ? "点击或拖拽可继续添加"
                : "或点击选择文件，支持多选"}
            </p>
          </div>

          {/* 已选文件列表：最多显示 3 个，超出在区域内滚动 */}
          {items.length > 0 && (
            <div className="mt-3 max-h-[228px] space-y-1.5 overflow-y-auto pr-1">
              {items.map((item, index) => (
                <div
                  key={`${item.file.name}-${index}`}
                  className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-2"
                >
                  <FileThumb file={item.file} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-foreground">
                      {item.file.name}
                    </p>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      {item.status === "pending" && "等待上传"}
                      {item.status === "uploading" && (
                        <>
                          <Loader2 size={11} className="animate-spin" /> 上传中
                        </>
                      )}
                      {item.status === "success" && (
                        <>
                          <CircleCheck size={12} className="text-green-600" />{" "}
                          成功
                        </>
                      )}
                      {item.status === "failed" && (
                        <>
                          <CircleX size={12} className="text-destructive" />
                          <span
                            className="truncate text-destructive"
                            title={item.error}
                          >
                            失败{item.error ? `：${item.error}` : ""}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  {!mutation.isPending && (
                    <button
                      onClick={() => removeItem(index)}
                      className="shrink-0 p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent"
                      aria-label="移除"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 标题：仅单张时可编辑，多张用文件名 */}
          {items.length <= 1 && (
            <div className="mt-4">
              <label className="text-sm font-medium text-foreground">
                标题 <span className="text-destructive">*</span>
              </label>
              <div className="relative mt-1">
                <Input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errors.title) setErrors((p) => ({ ...p, title: "" }));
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
              {errors.title && (
                <p className="text-xs text-destructive mt-1">{errors.title}</p>
              )}
            </div>
          )}
          {items.length > 1 && (
            <p className="mt-3 text-xs text-muted-foreground">
              多张上传时以文件名作为标题；目录和标签将应用到全部图片。
            </p>
          )}

          {/* 目录 */}
          <div className="mt-3 relative" ref={dropdownRef}>
            <label className="text-sm font-medium text-foreground">
              目录 <span className="text-destructive">*</span>
            </label>
            <button
              type="button"
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="w-full mt-1 flex items-center justify-between px-3 py-2 rounded-lg bg-muted border border-border text-sm text-foreground hover:bg-accent transition-colors"
            >
              <span className={selFolderId ? "" : "text-muted-foreground"}>
                {selFolderName || (selFolderId ? "" : "请选择目录")}
              </span>
              <ChevronRight
                size={14}
                className={`transition-transform ${dropdownOpen ? "rotate-90" : ""}`}
              />
            </button>

            {dropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-popover text-popover-foreground rounded-xl shadow-lg border border-border z-50 overflow-hidden">
                <div className="max-h-48 overflow-y-auto py-1.5">
                  {(() => {
                    const map = new Map<number, any>();
                    const roots: any[] = [];

                    for (const f of folders) {
                      map.set(f.id, { ...f, children: [] });
                    }

                    for (const f of folders) {
                      const node = map.get(f.id)!;

                      if (f.parent_id && map.has(f.parent_id)) {
                        map.get(f.parent_id)!.children.push(node);
                      } else {
                        roots.push(node);
                      }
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
                              setSelFolderName(n.name);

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
                              } else {
                                setDropdownOpen(false);
                              }
                            }}
                            className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm transition-colors ${
                              n.id === selFolderId
                                ? "bg-primary/10 text-primary"
                                : "text-foreground hover:bg-accent"
                            }`}
                            style={{ paddingLeft: `${12 + depth * 16}px` }}
                          >
                            {n.children.length > 0 ? (
                              <ChevronRight
                                size={12}
                                className={`shrink-0 transition-transform ${
                                  expanded.has(n.id) ? "rotate-90" : ""
                                }`}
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

                {/* 底部创建目录按钮 */}
                <div className="border-t border-border p-1.5 bg-popover">
                  <button
                    onClick={() => setDialogOpen(true)}
                    type="button"
                    className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-primary hover:bg-accent transition-colors"
                  >
                    <FolderPlus size={14} className="text-muted-foreground" />
                    <span>创建目录</span>
                  </button>
                </div>
              </div>
            )}
            {errors.folderId && (
              <p className="text-xs text-destructive mt-1">{errors.folderId}</p>
            )}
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
              <p className="text-xs text-muted-foreground mt-1">
                暂无标签，请先在标签管理中创建
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 px-6 py-4">
          <button
            onClick={handleClose}
            disabled={mutation.isPending}
            className="px-4 py-2 rounded-lg text-sm text-foreground hover:bg-accent border border-border transition-colors disabled:opacity-60"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={mutation.isPending || items.length === 0}
            className="px-4 py-2 rounded-lg text-sm bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-colors flex items-center gap-1.5"
          >
            {mutation.isPending && (
              <Loader2 size={14} className="animate-spin" />
            )}
            {mutation.isPending
              ? `上传中 ${doneCount}/${items.length}`
              : `上传${items.length > 1 ? ` ${items.length} 张` : ""}`}
          </button>
        </div>
      </div>

      {/* 创建目录弹框 */}
      <CreateFolderDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        parentId={0}
        parentName={"根目录"}
        folders={folders}
        onCreated={(folder) => {
          setSelFolderId(folder.id);
          setSelFolderName(folder.name);
        }}
      />
    </div>
  );
}
