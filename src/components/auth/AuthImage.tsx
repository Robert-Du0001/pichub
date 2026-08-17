import { useState, useEffect } from "react";
import { toast } from "sonner";

interface AuthImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
}

export function AuthImage({ src, alt, ...props }: AuthImageProps) {
  const [blobUrl, setBlobUrl] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let currentObjectUrl = "";

    async function loadImage() {
      try {
        setLoading(true);

        const headers: Record<string, string> = {
          ...(import.meta.env.DEV ? { "X-Trim-Userid": "1000" } : {}),
        };

        // 🌟 1. 用 fetch 手动带上自定义请求头
        const res = await fetch(src, {
          headers,
        });

        if (!res.ok) throw new Error("图片加载失败");

        // 🌟 2. 转换成 Blob 数据
        const blob = await res.blob();
        currentObjectUrl = URL.createObjectURL(blob);
        setBlobUrl(currentObjectUrl);
      } catch (err: any) {
        toast.error(err.message || "获取目录失败");
      } finally {
        setLoading(false);
      }
    }

    if (src) loadImage();

    // 🌟 3. 组件卸载或 src 改变时释放内存，防止内存泄漏
    return () => {
      if (currentObjectUrl) {
        URL.revokeObjectURL(currentObjectUrl);
      }
    };
  }, [src]);

  if (loading)
    return <div className="animate-pulse bg-gray-200 w-full h-full min-h-25" />;

  return <img src={blobUrl} alt={alt} {...props} />;
}
