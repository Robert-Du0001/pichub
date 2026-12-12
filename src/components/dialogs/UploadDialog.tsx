import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronRight,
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
  title: z.string().min(1, "请输入标题").max(100, "标题不能超过100个字符"),
  folderId: z.number({ message: "请选择目录" }).min(1, "请选择目录"),
});

export function UploadDialog({
  open,
  onClose,
  folderId: defaultFolderId,
  folderName: defaultFolderName,
  folders,
}: UploadDialogProps) {
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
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
    mutationFn: async () => {
      const formData = new FormData();
      formData.append("image", file!);
      formData.append("title", title.trim());
      formData.append("folder_id", String(selFolderId));
      if (selectedTags.length > 0) {
        formData.append("tag_ids", selectedTags.join(","));
      }

      return await api.post<{}>("/pictures", formData);
    },
    onSuccess: () => {
      toast.add({ type: "success", description: "上传成功" });
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
      queryClient.invalidateQueries({ queryKey: ["folders"] });
      reset();
      onClose();
    },
    onError: (err: Error) => {
      toast.add({ type: "error", description: err.message, priority: "high" });
    },
  });

  const reset = () => {
    setTitle("");
    setFile(null);
    setErrors({});
    setDropdownOpen(false);
    setExpanded(new Set());
    setSelectedTags([]);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFile = useCallback((f: File) => {
    setFile(f);
    setTitle(f.name.replace(/\.[^.]+$/, ""));
  }, []);

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFile(f);
  };

  const handleSubmit = () => {
    const result = schema.safeParse({
      title: title.trim(),
      folderId: selFolderId,
    });
    if (!result.success) {
      const errs: Record<string, string> = {};
      result.error.issues.forEach((i) => {
        errs[i.path[0] as string] = i.message;
      });
      setErrors(errs);
      return;
    }
    setErrors({});
    mutation.mutate();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={handleClose} />
      <div className="relative bg-card rounded-xl shadow-xl border border-border w-full max-w-md mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-foreground">上传图片</h3>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* 拖拽上传区域 */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
            dragOver
              ? "border-primary bg-primary/5"
              : "border-border hover:border-primary/40"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
          {file ? (
            <div className="space-y-2">
              <div className="w-16 h-16 mx-auto rounded-xl overflow-hidden bg-muted">
                <img
                  src={URL.createObjectURL(file)}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="text-sm text-foreground font-medium truncate">
                {file.name}
              </p>
              <p className="text-xs text-muted-foreground">点击或拖拽替换</p>
            </div>
          ) : (
            <div className="space-y-2">
              <Upload size={28} className="mx-auto text-muted-foreground" />
              <p className="text-sm text-foreground">拖拽图片到此处</p>
              <p className="text-xs text-muted-foreground">或点击选择文件</p>
            </div>
          )}
        </div>

        {/* 标题 */}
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

        <div className="flex justify-end gap-2 mt-5">
          <button
            onClick={handleClose}
            className="px-4 py-2 rounded-lg text-sm text-foreground hover:bg-accent border border-border transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={mutation.isPending || !file}
            className="px-4 py-2 rounded-lg text-sm bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-colors flex items-center gap-1.5"
          >
            {mutation.isPending && (
              <Loader2 size={14} className="animate-spin" />
            )}
            上传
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
