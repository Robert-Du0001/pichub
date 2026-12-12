import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Folder, FolderOpen, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import z from "zod";
import type {
  FolderIndexResponseData,
  FolderStoreResponseData,
} from "@/types/dto";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";

interface Props {
  open: boolean;
  onClose: () => void;
  parentId: number;
  parentName: string;
  folders: FolderIndexResponseData[];
  /** 创建成功后回调，用于父级自动选中新目录 */
  onCreated?: (folder: FolderStoreResponseData) => void;
}

const schema = z.object({
  name: z.string().min(1, "请输入目录名").max(50, "目录名不能超过50个字符"),
  parentId: z.number().min(0),
});

export function CreateFolderDialog({
  open,
  onClose,
  parentId: defaultParentId,
  parentName: defaultParentName,
  folders,
  onCreated,
}: Props) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [selParentId, setSelParentId] = useState(defaultParentId);
  const [selParentName, setSelParentName] = useState(defaultParentName);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const queryClient = useQueryClient();
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setSelParentId(defaultParentId);
      setSelParentName(defaultParentName);
    }
  }, [open, defaultParentId, defaultParentName]);

  const reset = () => {
    setName("");
    setError("");
    setDropdownOpen(false);
    setExpanded(new Set());
  };

  const mutation = useMutation({
    mutationFn: async (folderName: string) => {
      return await api.post<FolderStoreResponseData>("/folders", {
        name: folderName,
        parent_id: selParentId || undefined,
      });
    },
    onSuccess: ({ msg, data }) => {
      toast.add({ type: "success", description: msg });
      queryClient.invalidateQueries({ queryKey: ["folders"] });
      onCreated?.(data);
      reset();
      onClose();
    },
    onError: (err: Error) => {
      toast.add({
        type: "error",
        title: "创建失败",
        description: err.message,
        priority: "high",
      });
    },
  });

  const handleSubmit = () => {
    const result = schema.safeParse({
      name: name.trim(),
      parentId: selParentId,
    });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    setError("");
    mutation.mutate(result.data.name);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* 遮罩层 */}
      <div className="absolute inset-0 bg-black/40" onClick={handleClose} />
      <div className="relative bg-card rounded-xl shadow-xl border border-border w-full max-w-sm mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-foreground">新建目录</h3>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* 父级目录 */}
        <div className="relative mb-3" ref={dropdownRef}>
          <label className="text-sm font-medium text-foreground">
            父级目录
          </label>
          <button
            type="button"
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="w-full mt-1 flex items-center justify-between px-3 py-2 rounded-lg bg-muted border border-border text-sm text-foreground hover:bg-accent transition-colors"
          >
            <span className={selParentId ? "" : "text-muted-foreground"}>
              {selParentName || "根目录"}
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
                          setSelParentId(n.id);
                          setSelParentName(n.name);
                          if (n.children.length > 0) {
                            setExpanded((prev) => {
                              const next = new Set(prev);
                              if (prev.has(n.id)) next.delete(n.id);
                              else next.add(n.id);
                              return next;
                            });
                          } else {
                            setDropdownOpen(false);
                          }
                        }}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm transition-colors ${
                          n.id === selParentId
                            ? "bg-primary/10 text-primary"
                            : "text-foreground hover:bg-accent"
                        }`}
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
                return (
                  <>
                    {/* 根目录：列表里只有已有目录，没有它的话选过子目录就回不到根了 */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelParentId(0);
                        setSelParentName("根目录");
                        setDropdownOpen(false);
                      }}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm transition-colors ${
                        selParentId === 0
                          ? "bg-primary/10 text-primary"
                          : "text-foreground hover:bg-accent"
                      }`}
                      style={{ paddingLeft: "12px" }}
                    >
                      <span className="w-3.5 shrink-0" />
                      <Folder
                        size={14}
                        className="shrink-0 text-muted-foreground/60"
                      />
                      <span className="truncate">根目录</span>
                    </button>
                    {renderNodes(roots, 0)}
                  </>
                );
              })()}
            </div>
          )}
        </div>

        <input
          type="text"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError("");
          }}
          onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          placeholder="输入目录名称"
          maxLength={50}
          autoFocus
          className="w-full px-3 py-2 rounded-lg bg-muted border border-border focus:border-primary/30 focus:outline-none focus:ring-2 focus:ring-primary/10 text-sm text-foreground placeholder:text-muted-foreground transition-all"
        />
        {error && <p className="text-xs text-destructive mt-1.5">{error}</p>}

        <div className="flex justify-end gap-2 mt-4">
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
            创建
          </button>
        </div>
      </div>
    </div>
  );
}
