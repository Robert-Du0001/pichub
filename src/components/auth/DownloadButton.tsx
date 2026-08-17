import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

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

      const headers: Record<string, string> = {
        ...(import.meta.env.DEV ? { "X-Trim-Userid": "1000" } : {}),
      };

      const response = await fetch(url, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`Download failed: ${response.status}`);
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(objectUrl);
    } catch (err: any) {
      toast.error("下载文件失败:", err.message);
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
