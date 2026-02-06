import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef } from "react";
import { Upload, FileIcon, FolderIcon } from "lucide-react";

export const Route = createFileRoute("/files-upload/")({
  component: RouteComponent,
});

interface FileItem {
  id: string;
  name: string;
  type: string;
  size: number;
  status: "待上传" | "上传中" | "已上传" | "失败";
  progress: number;
  file: File;
  abortController?: AbortController;
}

function RouteComponent() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0byte";
    if (bytes < 1024) return `${bytes}byte`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
  };

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;

    const newFiles: FileItem[] = Array.from(fileList).map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random()}`,
      name: file.name,
      type: file.type || "未知",
      size: file.size,
      status: "待上传" as const,
      progress: 0,
      file: file,
    }));

    setFiles((prev) => [...prev, ...newFiles]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handleFolderSelect = () => {
    folderInputRef.current?.click();
  };

  const handleDelete = (id: string) => {
    setFiles((prev) => prev.filter((file) => file.id !== id));
  };

  const handleCancelUpload = (id: string) => {
    const file = files.find((f) => f.id === id);
    if (file?.abortController) {
      file.abortController.abort();
    }
    setFiles((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, status: "失败" as const, progress: 0 } : f,
      ),
    );
  };

  const uploadFile = async (fileItem: FileItem): Promise<void> => {
    const abortController = new AbortController();

    // Update file with abort controller
    setFiles((prev) =>
      prev.map((f) =>
        f.id === fileItem.id
          ? { ...f, status: "上传中" as const, abortController }
          : f,
      ),
    );

    return new Promise((resolve, reject) => {
      // Simulate upload with XMLHttpRequest for progress tracking
      const xhr = new XMLHttpRequest();

      xhr.upload.addEventListener("progress", (e) => {
        if (e.lengthComputable) {
          const percentComplete = Math.round((e.loaded / e.total) * 100);
          setFiles((prev) =>
            prev.map((f) =>
              f.id === fileItem.id ? { ...f, progress: percentComplete } : f,
            ),
          );
        }
      });

      xhr.addEventListener("load", () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          setFiles((prev) =>
            prev.map((f) =>
              f.id === fileItem.id
                ? { ...f, status: "已上传" as const, progress: 100 }
                : f,
            ),
          );
          resolve();
        } else {
          setFiles((prev) =>
            prev.map((f) =>
              f.id === fileItem.id
                ? { ...f, status: "失败" as const, progress: 0 }
                : f,
            ),
          );
          reject(new Error(`Upload failed with status ${xhr.status}`));
        }
      });

      xhr.addEventListener("error", () => {
        setFiles((prev) =>
          prev.map((f) =>
            f.id === fileItem.id
              ? { ...f, status: "失败" as const, progress: 0 }
              : f,
          ),
        );
        reject(new Error("Upload failed"));
      });

      xhr.addEventListener("abort", () => {
        setFiles((prev) =>
          prev.map((f) =>
            f.id === fileItem.id
              ? { ...f, status: "失败" as const, progress: 0 }
              : f,
          ),
        );
        reject(new Error("Upload cancelled"));
      });

      abortController.signal.addEventListener("abort", () => {
        xhr.abort();
      });

      // Upload to the single file upload endpoint
      xhr.open("POST", "http://127.0.0.1:8000/upload/single");

      const formData = new FormData();
      formData.append("avatar", fileItem.file);

      xhr.send(formData);
    });
  };

  const handleStartUpload = async () => {
    const filesToUpload = files.filter((f) => f.status === "待上传");
    if (filesToUpload.length === 0) return;

    setIsUploading(true);

    // Upload files sequentially (you can modify this to upload in parallel if needed)
    for (const file of filesToUpload) {
      try {
        await uploadFile(file);
      } catch (error) {
        console.error(`Failed to upload ${file.name}:`, error);
      }
    }

    setIsUploading(false);
  };

  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  const successCount = files.filter((f) => f.status === "已上传").length;

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Upload Area */}
        <div
          className={`border-2 border-dashed rounded-lg p-12 mb-6 text-center transition-colors ${
            isDragging
              ? "border-blue-500 bg-blue-50"
              : "border-gray-300 bg-white"
          }`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className="flex flex-col items-center gap-4">
            <Upload className="w-16 h-16 text-gray-400" />
            <p className="text-lg text-gray-600">
              将目录或多个文件拖拽到此进行扫描
            </p>
            <p className="text-sm text-gray-500">
              支持的文件类型：.jpg、.jpeg、.bmp、.webp、.gif、.png
            </p>
            <p className="text-sm text-gray-500">每个文件允许的最大尺寸：1M</p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-4 mb-6">
          <button
            onClick={handleFileSelect}
            className="px-6 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors flex items-center gap-2"
          >
            <FileIcon className="w-4 h-4" />
            选择文件
          </button>
          <button
            onClick={handleFolderSelect}
            className="px-6 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors flex items-center gap-2"
          >
            <FolderIcon className="w-4 h-4" />
            选择文件夹
          </button>
        </div>

        {/* Hidden File Inputs */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.bmp,.webp,.gif,.png"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          // @ts-ignore - webkitdirectory is not in the type definitions
          webkitdirectory=""
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />

        {/* File List Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden mb-6">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-medium text-gray-700">
                  文件名
                </th>
                <th className="px-6 py-3 text-left text-sm font-medium text-gray-700">
                  类型
                </th>
                <th className="px-6 py-3 text-left text-sm font-medium text-gray-700">
                  大小
                </th>
                <th className="px-6 py-3 text-left text-sm font-medium text-gray-700">
                  状态
                </th>
                <th className="px-6 py-3 text-left text-sm font-medium text-gray-700">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {files.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center gap-4">
                      <div className="w-24 h-24 bg-gray-100 rounded-lg flex items-center justify-center">
                        <FileIcon className="w-12 h-12 text-gray-300" />
                      </div>
                      <p className="text-gray-400 text-lg">No Data</p>
                    </div>
                  </td>
                </tr>
              ) : (
                files.map((file) => (
                  <tr key={file.id} className="border-b hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {file.name}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">
                      {file.type}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">
                      {formatFileSize(file.size)}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      {file.status === "上传中" ? (
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-200 rounded-full h-2 max-w-30">
                            <div
                              className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                              style={{ width: `${file.progress}%` }}
                            />
                          </div>
                          <span className="text-xs text-gray-600 min-w-10">
                            {file.progress}%
                          </span>
                        </div>
                      ) : (
                        <span
                          className={`px-2 py-1 rounded text-xs ${
                            file.status === "已上传"
                              ? "bg-green-100 text-green-700"
                              : file.status === "失败"
                                ? "bg-red-100 text-red-700"
                                : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {file.status}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      {file.status === "上传中" ? (
                        <button
                          onClick={() => handleCancelUpload(file.id)}
                          className="text-orange-500 hover:text-orange-700"
                        >
                          取消
                        </button>
                      ) : (
                        <button
                          onClick={() => handleDelete(file.id)}
                          className="text-red-500 hover:text-red-700"
                          disabled={isUploading}
                        >
                          删除
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Statistics and Upload Button */}
        <div className="flex items-center justify-between">
          <div className="flex gap-6 text-sm">
            <span className="text-gray-600">
              文件数量：<span className="font-medium">{files.length}</span>
            </span>
            <span className="text-green-600">
              成功上传：<span className="font-medium">{successCount}</span>
            </span>
            <span className="text-gray-600">
              总大小：
              <span className="font-medium">{formatFileSize(totalSize)}</span>
            </span>
          </div>
          <button
            onClick={handleStartUpload}
            disabled={
              files.length === 0 ||
              isUploading ||
              files.every((f) => f.status !== "待上传")
            }
            className="px-8 py-2 bg-white border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isUploading ? "上传中..." : "开始上传"}
          </button>
        </div>
      </div>
    </div>
  );
}
