import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/binary-upload/")({
  component: RouteComponent,
});

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"];

function RouteComponent() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  // 清理预览 URL，防止内存泄漏
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // 文件验证函数
  const validateFile = useCallback((file: File): string | null => {
    // 验证文件类型
    if (!file.type.startsWith("image/")) {
      return "请选择图片文件";
    }

    // 验证文件扩展名
    const fileExtension = file.name
      .substring(file.name.lastIndexOf("."))
      .toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(fileExtension)) {
      return `不支持的文件格式。支持的格式：${ALLOWED_EXTENSIONS.join(", ")}`;
    }

    // 验证文件大小
    if (file.size > MAX_FILE_SIZE) {
      return `文件大小超过限制（最大 ${MAX_FILE_SIZE / 1024 / 1024}MB）`;
    }

    return null;
  }, []);

  // 格式化文件大小
  const formatFileSize = useCallback((bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }, []);

  const processFile = useCallback((file: File) => {
    // 验证文件
    const error = validateFile(file);
    if (error) {
      setErrorMessage(error);
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }

    setSelectedFile(file);
    setUploadSuccess(false);
    setErrorMessage(null);
    setUploadProgress(0);

    // 清理旧的预览 URL
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  }, [validateFile, previewUrl]);

  const handleFileSelect = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      processFile(file);
    }
  }, [processFile]);

  // 拖拽事件处理 - 优化后的统一处理函数
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      processFile(files[0]);
    }
  }, [processFile]);

  const handleUpload = useCallback(() => {
    if (!selectedFile) return;

    setUploading(true);
    setUploadProgress(0);
    setErrorMessage(null);

    // 获取文件扩展名
    const fileExtension = selectedFile.name.substring(
      selectedFile.name.lastIndexOf("."),
    );

    // 创建 XMLHttpRequest 对象
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;

    // 监听上传进度事件
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        // 计算上传进度百分比
        const percentComplete = Math.round((event.loaded / event.total) * 100);
        setUploadProgress(percentComplete);
      }
    };

    // 监听上传完成事件
    xhr.onload = () => {
      setUploading(false);
      xhrRef.current = null;

      if (xhr.status >= 200 && xhr.status < 300) {
        // 上传成功
        setUploadSuccess(true);
        setUploadProgress(100);

        // 创建预览 URL
        const url = URL.createObjectURL(selectedFile);
        setPreviewUrl(url);
      } else {
        // 上传失败
        let errorMsg = "上传失败，请重试";
        try {
          const response = JSON.parse(xhr.responseText);
          errorMsg = response.message || response.error || errorMsg;
        } catch (e) {
          errorMsg = xhr.statusText || errorMsg;
        }
        setErrorMessage(errorMsg);
        setUploadProgress(0);
      }
    };

    // 监听上传错误事件
    xhr.onerror = () => {
      setUploading(false);
      setUploadProgress(0);
      xhrRef.current = null;
      setErrorMessage("网络错误，请检查网络连接后重试");
    };

    // 监听上传中止事件
    xhr.onabort = () => {
      setUploading(false);
      setUploadProgress(0);
      xhrRef.current = null;
      setErrorMessage("上传已取消");
    };

    // 发送请求
    xhr.open("POST", "http://127.0.0.1:8000/upload/binary");
    // 设置请求头
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.setRequestHeader("x-ext", fileExtension);
    // 直接发送文件的二进制数据
    xhr.send(selectedFile);
  }, [selectedFile]);

  const handleCancelUpload = useCallback(() => {
    if (xhrRef.current) {
      xhrRef.current.abort();
    }
  }, []);

  const handleReset = useCallback(() => {
    // 清理预览 URL
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    setSelectedFile(null);
    setUploadProgress(0);
    setPreviewUrl(null);
    setUploadSuccess(false);
    setErrorMessage(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [previewUrl]);

  // 键盘快捷键：Escape 取消上传或重置
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (uploading) {
          handleCancelUpload();
        } else if (uploadSuccess || selectedFile) {
          handleReset();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [uploading, uploadSuccess, selectedFile, handleCancelUpload, handleReset]);

  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl p-8">
          {/* 标题 */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">
              二进制流上传
            </h1>
            <p className="text-sm text-gray-500">
              支持拖拽上传 · 最大 {MAX_FILE_SIZE / 1024 / 1024}MB
            </p>
          </div>

          {/* 上传区域 */}
          <div className="space-y-6">
            {/* 文件选择/拖拽区域 */}
            <div
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`relative border-2 border-dashed rounded-xl p-8 transition-all duration-200 ${
                isDragging
                  ? "border-indigo-500 bg-indigo-50 scale-105"
                  : "border-gray-300 bg-gray-50 hover:border-indigo-400 hover:bg-gray-100"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
                id="file-input"
                disabled={uploading}
              />
              <label
                htmlFor="file-input"
                className={`cursor-pointer flex flex-col items-center justify-center ${uploading ? "pointer-events-none opacity-50" : ""}`}
              >
                <svg
                  className={`w-16 h-16 mb-4 transition-colors ${
                    isDragging ? "text-indigo-500" : "text-gray-400"
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                  />
                </svg>
                <p className="text-lg font-medium text-gray-700 mb-1">
                  {isDragging ? "松开以上传文件" : "点击选择或拖拽文件到此处"}
                </p>
                <p className="text-sm text-gray-500">
                  支持 JPG、PNG、GIF、WebP 等格式
                </p>
              </label>
            </div>

            {/* 错误提示 */}
            {errorMessage && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 animate-shake">
                <div className="flex items-center">
                  <svg
                    className="w-6 h-6 text-red-500 mr-3 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <span className="text-red-800 font-medium">
                    {errorMessage}
                  </span>
                </div>
              </div>
            )}

            {/* 已选择的文件信息 */}
            {selectedFile && (
              <div className="bg-linear-to-r from-indigo-50 to-purple-50 rounded-lg p-4 border border-indigo-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3 flex-1 min-w-0">
                    <svg
                      className="w-10 h-10 text-indigo-500 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                      />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {formatFileSize(selectedFile.size)}
                      </p>
                    </div>
                  </div>
                  {!uploading && !uploadSuccess && (
                    <button
                      onClick={handleReset}
                      className="text-gray-400 hover:text-gray-600 transition-colors ml-2"
                      title="移除文件"
                    >
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M6 18L18 6M6 6l12 12"
                        />
                      </svg>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 上传按钮 */}
            {selectedFile && !uploadSuccess && (
              <button
                onClick={handleUpload}
                disabled={uploading}
                className={`w-full py-3 px-4 rounded-lg font-medium text-white transition-all duration-200 ${
                  uploading
                    ? "bg-gray-400 cursor-not-allowed"
                    : "bg-indigo-600 hover:bg-indigo-700 active:scale-95 shadow-lg hover:shadow-xl"
                }`}
              >
                {uploading ? (
                  <span className="flex items-center justify-center">
                    <svg
                      className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      ></circle>
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      ></path>
                    </svg>
                    上传中...
                  </span>
                ) : (
                  "开始上传"
                )}
              </button>
            )}

            {/* 上传进度条 */}
            {uploading && (
              <div className="space-y-3">
                <div className="flex justify-between text-sm text-gray-600">
                  <span className="font-medium">上传进度</span>
                  <span className="font-bold text-indigo-600">
                    {uploadProgress}%
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-4 overflow-hidden shadow-inner">
                  <div
                    className="bg-linear-to-r from-indigo-500 to-purple-500 h-full rounded-full transition-all duration-300 ease-out relative overflow-hidden"
                    style={{ width: `${uploadProgress}%` }}
                  >
                    <div className="absolute inset-0 bg-white opacity-20 animate-pulse"></div>
                  </div>
                </div>

                {/* 取消按钮 */}
                <button
                  onClick={handleCancelUpload}
                  className="w-full py-2 px-4 rounded-lg font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-all duration-200"
                >
                  取消上传
                </button>
              </div>
            )}

            {/* 上传成功提示 */}
            {uploadSuccess && (
              <div className="bg-linear-to-r from-green-50 to-emerald-50 border border-green-200 rounded-lg p-4 animate-fadeIn">
                <div className="flex items-start">
                  <svg
                    className="w-6 h-6 text-green-500 mr-3 shrink-0 mt-0.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <div className="flex-1">
                    <span className="text-green-800 font-medium block mb-2">
                      上传成功！
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 图片预览 */}
            {previewUrl && (
              <div className="space-y-4 animate-fadeIn">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center">
                  <svg
                    className="w-5 h-5 mr-2 text-indigo-500"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                  </svg>
                  图片预览
                </h3>
                <div className="rounded-xl overflow-hidden border-2 border-gray-200 shadow-lg hover:shadow-xl transition-shadow">
                  <img
                    src={previewUrl}
                    alt="预览"
                    className="w-full h-auto object-contain max-h-96 bg-gray-50"
                  />
                </div>
                <button
                  onClick={handleReset}
                  className="w-full py-3 px-4 rounded-lg font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-all duration-200 shadow hover:shadow-md"
                >
                  上传新图片
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
