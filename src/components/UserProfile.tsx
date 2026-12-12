import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Folder,
  FolderInput,
  ImageIcon,
  Plus,
  ScanSearch,
  Trash2,
  User,
} from "lucide-react";
import { useState } from "react";
import type {
  FolderIndexResponseData,
  UserShowResponseData,
} from "@/types/dto";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { MountConfigDialog } from "@/components/dialogs/MountConfigDialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { ScanLayoutEnum } from "@/types/enums";

interface UserProfileProps {
  onBack: () => void;
}

export function UserProfile({ onBack }: UserProfileProps) {
  const [configOpen, setConfigOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<FolderIndexResponseData | null>(null);

  // 用户信息
  const { data: user } = useQuery({
    queryKey: ["user"],
    queryFn: async () => {
      const res = await api.get<UserShowResponseData>("/user");
      return res.data;
    },
  });
  const userName = user?.user_name ?? "";

  // 挂载目录（来自目录列表：path 非空且存在scan_layout不为0即为挂载目录）
  const { data: folders = [] } = useQuery({
    queryKey: ["folders"],
    queryFn: async () => {
      const res = await api.get<FolderIndexResponseData[]>("/folders");
      return res.data;
    },
  });
  const mounts = folders.filter(
    (f) => f.path.trim() !== "" && f.scan_layout !== 0,
  );

  const queryClient = useQueryClient();
  const deleteMount = useMutation({
    mutationFn: async (id: number) => {
      return await api.delete<unknown>(`/folders/mounts/${id}`);
    },
    onSuccess: () => {
      toast.add({ type: "success", description: "已删除挂载" });
      queryClient.invalidateQueries({ queryKey: ["folders"] });
      queryClient.invalidateQueries({ queryKey: ["pictures"] });
      queryClient.invalidateQueries({ queryKey: ["pictures", "stats"] });
    },
    onError: (e: any) =>
      toast.add({
        type: "error",
        description: e.message || "删除失败",
        priority: "high",
      }),
  });

  // 单个挂载目录扫描
  const scanMount = useMutation({
    mutationFn: async (id: number) => {
      return await api.post<{ imported: number }>(`/folders/${id}/scan`);
    },
    onSuccess: (res) => {
      toast.add({
        type: "info",
        title: "扫描任务已在后台执行",
        description: res.msg,
      });
    },
    onError: (e: any) =>
      toast.add({
        type: "error",
        description: e.message || "扫描失败",
        priority: "high",
      }),
  });

  return (
    <div className="flex-1 overflow-y-auto bg-background">
      <div className="max-w-2xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* 头像 + 名字 */}
        <div className="bg-card border border-border rounded-2xl p-6 relative">
          {/* 返回按钮：卡片左上角 */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onBack}
            className="absolute top-3 left-3 text-muted-foreground"
            title="返回"
          >
            <ArrowLeft size={18} />
          </Button>

          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 pt-3 sm:pt-0 sm:pl-10">
            {userName ? (
              <div className="w-16 h-16 rounded-full bg-primary flex items-center justify-center shrink-0">
                <span className="text-primary-foreground text-lg font-semibold leading-none">
                  {userName.charAt(0).toUpperCase()}
                </span>
              </div>
            ) : (
              <div className="w-16 h-16 rounded-full bg-primary flex items-center justify-center shrink-0">
                <ImageIcon size={28} className="text-primary-foreground" />
              </div>
            )}
            <div className="text-center sm:text-left">
              <h1 className="text-xl font-semibold text-foreground truncate">
                {userName || "图库管理"}
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5 flex items-center justify-center sm:justify-start gap-1">
                <User size={13} />
                {user ? `用户ID：${user.user_id}` : "加载中..."}
              </p>
            </div>
          </div>
        </div>

        {/* 挂载目录 + 扫描 */}
        <div className="bg-card border border-border rounded-2xl p-5">
          <button
            type="button"
            onClick={() => setConfigOpen(true)}
            className="w-full flex items-center justify-between group cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <FolderInput size={15} className="text-muted-foreground" />
              <h2 className="text-sm font-semibold text-foreground">
                挂载目录
              </h2>
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground transition-colors group-hover:bg-muted">
              <Plus size={13} />
              新增挂载
            </span>
          </button>

          {/* 当前挂载路径摘要（路径 + 对应目录 + 删除/扫描） */}
          <div className="mt-3 space-y-1.5">
            {mounts.length > 0 ? (
              mounts.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center gap-1 rounded-md bg-muted px-2.5 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <code className="block truncate text-xs text-foreground">
                      {f.path}
                    </code>
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <Folder size={11} className="shrink-0" />
                      对应目录：{f.name}
                      <span className="text-muted-foreground/60">·</span>
                      {f.scan_layout === ScanLayoutEnum.Flat
                        ? "平铺扫描"
                        : "按原文件目录布局"}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setDeleteTarget(f)}
                    title="删除挂载"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 size={14} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => scanMount.mutate(f.id)}
                    disabled={scanMount.isPending}
                    title="扫描该挂载目录"
                    className="shrink-0 text-muted-foreground"
                  >
                    <ScanSearch size={14} />
                  </Button>
                </div>
              ))
            ) : (
              <p className="text-xs text-muted-foreground">尚未配置挂载目录</p>
            )}
          </div>

          {/* 全部扫描（已注释：暂不使用）
          <Button
            type="button"
            variant="secondary"
            className="mt-3 h-9 w-full"
            title="全部扫描（待接入）"
          >
            <ScanSearch size={15} />
            全部扫描
          </Button>
          */}
        </div>

        <MountConfigDialog
          open={configOpen}
          onClose={() => setConfigOpen(false)}
        />

        {/* 删除挂载确认弹框 */}
        <ConfirmDialog
          open={deleteTarget !== null}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => {
            if (deleteTarget) deleteMount.mutate(deleteTarget.id);
            setDeleteTarget(null);
          }}
          title="删除挂载"
          description={
            deleteTarget
              ? `确定删除「${deleteTarget.name}」的挂载吗？其下所有子目录及图片记录将被删除（不会删除磁盘上的真实文件）。`
              : ""
          }
          confirmText="删除"
          cancelText="取消"
        />

        {/* 版本号：构建期由 git tag 注入（vite define __APP_VERSION__）；本地 dev 也显示 */}
        <p className="pt-2 pb-1 text-center text-xs text-muted-foreground select-text">
          图库 {__APP_VERSION__}
        </p>
      </div>
    </div>
  );
}
