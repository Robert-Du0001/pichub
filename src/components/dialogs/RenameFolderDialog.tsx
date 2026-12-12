import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, X } from "lucide-react";
import { useEffect, useState } from "react";
import z from "zod";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";

interface Props {
  open: boolean;
  onClose: () => void;
  /** 待重命名的目录 */
  folder: { id: number; name: string } | null;
}

const schema = z.object({
  name: z.string().min(1, "请输入目录名").max(50, "目录名不能超过50个字符"),
});

export function RenameFolderDialog({ open, onClose, folder }: Props) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const queryClient = useQueryClient();

  // 只在「打开弹框」或「换了要重命名的目录」时把输入框填成原名。
  // ⚠️ 依赖里不能出现 folder 对象：父组件每次渲染都传一个新的 { id, name } 字面量，
  // 依赖对象的话，父组件一重渲染（通知流、列表 refetch……）就会把用户正在输入的内容冲回原名。
  // 拆成 id / name 两个原始值，值没变就不会重跑。
  const folderId = folder?.id;
  const folderName = folder?.name;
  useEffect(() => {
    if (!open || folderId == null) return;
    setName(folderName ?? "");
  }, [open, folderId, folderName]);

  const mutation = useMutation({
    mutationFn: async (newName: string) => {
      if (!folder) throw new Error("目录不存在");
      return await api.put(`/folders/${folder.id}`, { name: newName });
    },
    onSuccess: ({ msg }) => {
      toast.add({ type: "success", description: msg });
      queryClient.invalidateQueries({ queryKey: ["folders"] });
      onClose();
    },
    onError: (err: Error) => {
      toast.add({
        type: "error",
        title: "重命名失败",
        description: err.message,
        priority: "high",
      });
    },
  });

  if (!open || !folder) return null;

  const handleSubmit = () => {
    const result = schema.safeParse({ name: name.trim() });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    setError("");
    mutation.mutate(result.data.name);
  };

  const handleClose = () => {
    setError("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* 遮罩层 */}
      <div className="absolute inset-0 bg-black/40" onClick={handleClose} />
      <div className="relative bg-card rounded-xl shadow-xl border border-border w-full max-w-sm mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-foreground">重命名目录</h3>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <label className="text-sm font-medium text-foreground">目录名</label>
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
          className="mt-1 w-full px-3 py-2 rounded-lg bg-muted border border-border focus:border-primary/30 focus:outline-none focus:ring-2 focus:ring-primary/10 text-sm text-foreground placeholder:text-muted-foreground transition-all"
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
            确定
          </button>
        </div>
      </div>
    </div>
  );
}
