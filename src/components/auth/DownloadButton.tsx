import { cn } from "cn";
import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { API_BASE, api } from "@/lib/api";

interface DownloadButtonProps {
  url: string;
  filename?: string;
  className?: string;
}

export function DownloadButton({
  url,
  filename = "download",
  className,
}: DownloadButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleDownload = async () => {
    if (loading) return;

    try {
      setLoading(true);

      // url 可能是带 API_BASE 前缀的完整地址，去掉后再传给 api.download
      const path = url.startsWith(API_BASE) ? url.slice(API_BASE.length) : url;
      const blob = await api.download(path, undefined, "GET");

      const objectUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(objectUrl);
    } catch (err: any) {
      toast.add({
        type: "error",
        title: "下载文件失败",
        description: err.message,
        priority: "high",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={loading}
      className={cn(
        "p-1 rounded text-muted-foreground hover:text-primary transition-colors",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        className,
      )}
    >
      <Download size={13} />
    </button>
  );
}
