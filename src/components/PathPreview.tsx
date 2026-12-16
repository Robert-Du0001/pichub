import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PictureIndexItem, UserShowResponseData } from "@/types/dto";
import { ImageView } from "@/components/ImageView";
import { api } from "@/lib/api";
import { checkUserFileACL, getTrimSdk, hasTrimHost } from "@/lib/trim";

/** 关闭当前预览应用：飞牛宿主内关闭应用窗口，独立浏览器尝试关闭标签页 */
async function closePreviewApp() {
  const sdk = getTrimSdk();
  try {
    await sdk.ready();
    if (!sdk.isStandaloneWeb) {
      await sdk.close();
      return;
    }
  } catch {
    // 宿主调用失败时退回浏览器关闭
  }
  window.close();
}

/**
 * 文件打开方式预览页：入口带 ?path= 时直接进入，不显示图库界面。
 * 关闭按钮隐藏，按 Esc 关闭应用。
 */
export function PathPreview({ filePath }: { filePath: string }) {
  const [image, setImage] = useState<PictureIndexItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const openedRef = useRef(false);

  // 预热 SDK 宿主探测，保证按 Esc 关闭应用时能立即响应
  useEffect(() => {
    void getTrimSdk()
      .ready()
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (openedRef.current) return;
    openedRef.current = true;

    (async () => {
      try {
        const res = await api.get<PictureIndexItem>(
          `/pictures/by-path?path=${encodeURIComponent(filePath)}`,
        );
        const item = res.data;

        // 图库外的图片（id=0）只能在飞牛宿主环境（桌面/App）中打开
        if (item.id === 0) {
          if (!(await hasTrimHost())) {
            setError("请在飞牛桌面或 App 中打开图库之外的图片");
            return;
          }
          // 通过飞牛前端 SDK 校验当前用户对该文件的读权限（trim.file.checkUserACL）
          let uid: number | undefined;
          try {
            uid = (await api.get<UserShowResponseData>("/user")).data.user_id;
          } catch {
            // 拿不到用户信息时不带 uid，交给宿主按当前登录用户判断
          }
          const acl = await checkUserFileACL(filePath, uid);
          if (acl && acl.readable === false) {
            setError("没有该图片的读取权限");
            return;
          }
        }

        setImage(item);
      } catch (err) {
        setError((err as Error).message || "打开图片失败");
      }
    })();
  }, [filePath]);

  // 加载中 / 加载失败时按 Esc 也可关闭应用
  useEffect(() => {
    if (image) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      void closePreviewApp();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [image]);

  if (error) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-2 bg-background px-6 text-center">
        <p className="text-sm font-medium text-foreground">{error}</p>
        <p className="text-xs text-muted-foreground">按 Esc 关闭</p>
      </div>
    );
  }

  if (!image) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background">
        <Loader2 size={28} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-background">
      <ImageView
        img={image}
        index={0}
        total={1}
        onNavigate={() => {}}
        onClose={() => {}}
        showClose={false}
        onExit={closePreviewApp}
      />
    </div>
  );
}
