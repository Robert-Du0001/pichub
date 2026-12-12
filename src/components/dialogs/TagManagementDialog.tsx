import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { TagItem } from "@/types/dto";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { ConfirmDialog } from "./ConfirmDialog";

interface Tag {
  id: number;
  name: string;
}

export function TagManagementDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [newName, setNewName] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Tag | null>(null);
  const queryClient = useQueryClient();

  const { data: tags = [], isLoading } = useQuery({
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

  const createMutation = useMutation({
    mutationFn: async (name: string) => {
      return await api.post("/tags", {
        name,
      });
    },
    onSuccess: () => {
      toast.add({ type: "success", description: "标签已创建" });
      setNewName("");
      queryClient.invalidateQueries({ queryKey: ["tags"] });
    },
    onError: (e: Error) =>
      toast.add({ type: "error", description: e.message, priority: "high" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return await api.delete(`/tags/${id}`);
    },
    onSuccess: () => {
      toast.add({ type: "success", description: "标签已删除" });
      queryClient.invalidateQueries({ queryKey: ["tags"] });
    },
    onError: (e: Error) => toast.add({ type: "error", description: e.message }),
  });

  const handleCreate = () => {
    const name = newName.trim();
    if (!name) return;
    createMutation.mutate(name);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative bg-card rounded-2xl shadow-xl border border-border w-full max-w-sm mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-card-foreground">
            标签管理
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Create input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleCreate();
          }}
          className="flex items-center gap-2 mb-4"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="输入标签名..."
            maxLength={50}
            className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/30"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="flex items-center justify-center gap-1 h-9 shrink-0 whitespace-nowrap px-3 rounded-lg bg-primary text-primary-foreground text-sm hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            <Plus size={15} />
            添加
          </button>
        </form>

        {/* Tag list */}
        <div className="max-h-64 overflow-y-auto flex flex-wrap gap-1.5">
          {isLoading ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              加载中...
            </p>
          ) : tags.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              暂无标签
            </p>
          ) : (
            tags.map((tag) => (
              <div
                key={tag.id}
                className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1.5 rounded-lg bg-secondary transition-colors"
              >
                <span className="text-sm text-secondary-foreground">
                  {tag.name}
                </span>
                <button
                  onClick={() => setDeleteTarget(tag)}
                  className="p-1 rounded text-muted-foreground hover:text-destructive transition-colors"
                  title="删除标签"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteMutation.mutate(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        title="删除标签"
        description={`确定要删除标签「${deleteTarget?.name}」吗？`}
        confirmText="删除"
      />
    </div>
  );
}
