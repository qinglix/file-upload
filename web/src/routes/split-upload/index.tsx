import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";
import SparkMD5 from "spark-md5";

export const Route = createFileRoute("/split-upload/")({
  component: RouteComponent,
});

const CHUNK_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_CONCURRENT_UPLOADS = 3;
const MAX_RETRIES = 3;

type ChunkStatus = "pending" | "uploading" | "completed" | "failed";

interface ChunkInfo {
  index: number;
  status: ChunkStatus;
  progress: number;
  retries: number;
}

function RouteComponent() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fileHash, setFileHash] = useState<string>("");
  const [hashProgress, setHashProgress] = useState(0);
  const [isHashing, setIsHashing] = useState(false);
  const [chunks, setChunks] = useState<Blob[]>([]);
  const [chunkInfos, setChunkInfos] = useState<ChunkInfo[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadedFileUrl, setUploadedFileUrl] = useState<string>("");
  const [isMerging, setIsMerging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllersRef = useRef<Map<number, AbortController>>(new Map());

  // 清理函数
  useEffect(() => {
    return () => {
      // 取消所有正在进行的上传
      abortControllersRef.current.forEach((controller) => controller.abort());
      abortControllersRef.current.clear();
    };
  }, []);

  // 创建文件分片
  const createChunks = (file: File): Blob[] => {
    const chunks: Blob[] = [];
    for (let i = 0; i < file.size; i += CHUNK_SIZE) {
      chunks.push(file.slice(i, i + CHUNK_SIZE));
    }
    return chunks;
  };

  // 计算文件哈希
  const calculateHash = async (chunks: Blob[]): Promise<string> => {
    return new Promise((resolve, reject) => {
      const spark = new SparkMD5.ArrayBuffer();

      function readChunk(index: number) {
        if (index >= chunks.length) {
          resolve(spark.end());
          return;
        }

        const blob = chunks[index];
        const reader = new FileReader();

        reader.onload = (e) => {
          if (e.target?.result) {
            spark.append(e.target.result as ArrayBuffer);
            setHashProgress(Math.round(((index + 1) / chunks.length) * 100));
            readChunk(index + 1);
          }
        };

        reader.onerror = () => {
          reject(new Error("读取文件失败"));
        };

        reader.readAsArrayBuffer(blob);
      }

      readChunk(0);
    });
  };

  // 处理文件选择
  const processFile = async (file: File) => {
    setErrorMessage(null);
    setSelectedFile(file);
    setUploadSuccess(false);
    setUploadedFileUrl("");
    setHashProgress(0);
    setUploadProgress(0);

    try {
      setIsHashing(true);
      const fileChunks = createChunks(file);
      setChunks(fileChunks);

      // 初始化分片信息
      const initialChunkInfos: ChunkInfo[] = fileChunks.map((_, index) => ({
        index,
        status: "pending",
        progress: 0,
        retries: 0,
      }));
      setChunkInfos(initialChunkInfos);

      // 计算文件哈希
      const hash = await calculateHash(fileChunks);
      setFileHash(hash);
      setIsHashing(false);
    } catch (error) {
      setIsHashing(false);
      setErrorMessage(error instanceof Error ? error.message : "处理文件失败");
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  // 拖拽事件处理
  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);

    const files = event.dataTransfer.files;
    if (files && files.length > 0) {
      processFile(files[0]);
    }
  };

  // 上传单个分片
  const uploadChunk = async (
    chunkIndex: number,
    retryCount = 0,
  ): Promise<boolean> => {
    if (!selectedFile || !chunks[chunkIndex]) return false;

    const controller = new AbortController();
    abortControllersRef.current.set(chunkIndex, controller);

    try {
      // 更新状态为上传中
      setChunkInfos((prev) =>
        prev.map((info) =>
          info.index === chunkIndex
            ? { ...info, status: "uploading", progress: 0 }
            : info,
        ),
      );

      const formData = new FormData();
      formData.append("chunk", chunks[chunkIndex]);
      formData.append("fileHash", fileHash);
      formData.append("chunkIndex", chunkIndex.toString());
      formData.append("totalChunks", chunks.length.toString());
      formData.append("fileName", selectedFile.name);

      const response = await fetch("http://127.0.0.1:8000/upload/chunk", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`上传失败: ${response.statusText}`);
      }

      // 更新状态为完成
      setChunkInfos((prev) =>
        prev.map((info) =>
          info.index === chunkIndex
            ? { ...info, status: "completed", progress: 100 }
            : info,
        ),
      );

      abortControllersRef.current.delete(chunkIndex);
      return true;
    } catch (error) {
      abortControllersRef.current.delete(chunkIndex);

      if (error instanceof Error && error.name === "AbortError") {
        return false;
      }

      // 重试逻辑
      if (retryCount < MAX_RETRIES) {
        setChunkInfos((prev) =>
          prev.map((info) =>
            info.index === chunkIndex
              ? { ...info, retries: retryCount + 1 }
              : info,
          ),
        );
        return uploadChunk(chunkIndex, retryCount + 1);
      }

      // 标记为失败
      setChunkInfos((prev) =>
        prev.map((info) =>
          info.index === chunkIndex
            ? { ...info, status: "failed", progress: 0 }
            : info,
        ),
      );

      return false;
    }
  };

  // 上传所有分片
  const uploadAllChunks = async () => {
    setIsUploading(true);
    setErrorMessage(null);

    const uploadQueue = [...Array(chunks.length).keys()];
    const activeUploads = new Set<Promise<boolean>>();

    while (uploadQueue.length > 0 || activeUploads.size > 0) {
      // 启动新的上传任务
      while (
        uploadQueue.length > 0 &&
        activeUploads.size < MAX_CONCURRENT_UPLOADS
      ) {
        const chunkIndex = uploadQueue.shift()!;
        const uploadPromise = uploadChunk(chunkIndex);
        activeUploads.add(uploadPromise);

        uploadPromise.finally(() => {
          activeUploads.delete(uploadPromise);
        });
      }

      // 等待至少一个上传完成
      if (activeUploads.size > 0) {
        await Promise.race(activeUploads);
      }

      // 更新总体进度
      const completedCount = chunkInfos.filter(
        (info) => info.status === "completed",
      ).length;
      setUploadProgress(Math.round((completedCount / chunks.length) * 100));
    }

    // 检查是否所有分片都上传成功
    const allCompleted = chunkInfos.every(
      (info) => info.status === "completed",
    );

    if (allCompleted) {
      // 合并分片
      await mergeChunks();
    } else {
      setIsUploading(false);
      setErrorMessage("部分分片上传失败，请重试");
    }
  };

  // 合并分片
  const mergeChunks = async () => {
    if (!selectedFile) return;

    setIsMerging(true);

    try {
      const response = await fetch("http://127.0.0.1:8000/upload/merge", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fileHash,
          fileName: selectedFile.name,
          totalChunks: chunks.length,
        }),
      });

      if (!response.ok) {
        throw new Error(`合并失败: ${response.statusText}`);
      }

      const result = await response.json();

      if (result.code === 0) {
        setUploadSuccess(true);
        setUploadedFileUrl(result.data.url);
      } else {
        throw new Error(result.msg || "合并失败");
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "合并分片失败");
    } finally {
      setIsMerging(false);
      setIsUploading(false);
    }
  };

  // 开始上传
  const handleStartUpload = () => {
    if (!selectedFile || chunks.length === 0) return;
    uploadAllChunks();
  };

  // 重置
  const handleReset = () => {
    // 取消所有正在进行的上传
    abortControllersRef.current.forEach((controller) => controller.abort());
    abortControllersRef.current.clear();

    setSelectedFile(null);
    setFileHash("");
    setHashProgress(0);
    setIsHashing(false);
    setChunks([]);
    setChunkInfos([]);
    setIsUploading(false);
    setUploadProgress(0);
    setUploadSuccess(false);
    setUploadedFileUrl("");
    setErrorMessage(null);
    setIsMerging(false);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl p-8">
          {/* 标题 */}
          <h1 className="text-3xl font-bold text-gray-900 mb-8 text-center">
            分片上传
          </h1>

          {/* 上传区域 */}
          <div className="space-y-6">
            {/* 拖拽上传区域 */}
            {!selectedFile && (
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative border-2 border-dashed rounded-xl p-12 transition-all duration-200 ease-in-out ${
                  isDragging
                    ? "border-indigo-500 bg-indigo-50 scale-105"
                    : "border-gray-300 bg-gray-50 hover:border-indigo-400 hover:bg-gray-100"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleFileSelect}
                  className="hidden"
                  id="file-input"
                />
                <label
                  htmlFor="file-input"
                  className="cursor-pointer flex flex-col items-center justify-center"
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
                  <p className="text-lg font-medium text-gray-700 mb-2">
                    {isDragging ? "释放以上传文件" : "拖拽文件到此处"}
                  </p>
                  <p className="text-sm text-gray-500 mb-4">或</p>
                  <span className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 transition-colors">
                    点击选择文件
                  </span>
                  <p className="text-xs text-gray-400 mt-4">
                    支持大文件上传，自动分片处理
                  </p>
                </label>
              </div>
            )}

            {/* 错误提示 */}
            {errorMessage && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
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

            {/* 文件信息 */}
            {selectedFile && (
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <svg
                      className="w-8 h-8 text-indigo-500"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {(selectedFile.size / 1024 / 1024).toFixed(2)} MB •{" "}
                        {chunks.length} 个分片
                      </p>
                    </div>
                  </div>
                  {!isUploading && !uploadSuccess && (
                    <button
                      onClick={handleReset}
                      className="text-gray-400 hover:text-gray-600"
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

                {/* 文件哈希 */}
                {fileHash && (
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <p className="text-xs text-gray-500">
                      文件哈希: <span className="font-mono">{fileHash}</span>
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 哈希计算进度 */}
            {isHashing && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm text-gray-600">
                  <span>计算文件哈希...</span>
                  <span>{hashProgress}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                  <div
                    className="bg-indigo-600 h-full rounded-full transition-all duration-300 ease-out"
                    style={{ width: `${hashProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* 开始上传按钮 */}
            {selectedFile && fileHash && !isUploading && !uploadSuccess && (
              <button
                onClick={handleStartUpload}
                className="w-full py-3 px-4 rounded-lg font-medium text-white bg-indigo-600 hover:bg-indigo-700 active:scale-95 transition-all duration-200"
              >
                开始上传
              </button>
            )}

            {/* 上传进度 */}
            {isUploading && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm text-gray-600">
                    <span>{isMerging ? "合并分片中..." : "上传进度"}</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full transition-all duration-300 ease-out"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>

                {/* 分片状态列表 */}
                <div className="bg-gray-50 rounded-lg p-4 max-h-64 overflow-y-auto">
                  <h3 className="text-sm font-medium text-gray-700 mb-3">
                    分片上传状态
                  </h3>
                  <div className="space-y-2">
                    {chunkInfos.map((info) => (
                      <div
                        key={info.index}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="text-gray-600">
                          分片 {info.index + 1}
                        </span>
                        <div className="flex items-center space-x-2">
                          {info.retries > 0 && (
                            <span className="text-orange-500">
                              重试 {info.retries}
                            </span>
                          )}
                          {info.status === "pending" && (
                            <span className="text-gray-400">等待中</span>
                          )}
                          {info.status === "uploading" && (
                            <span className="text-blue-500">上传中...</span>
                          )}
                          {info.status === "completed" && (
                            <span className="text-green-500">✓ 完成</span>
                          )}
                          {info.status === "failed" && (
                            <span className="text-red-500">✗ 失败</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 上传成功提示 */}
            {uploadSuccess && (
              <div className="space-y-4">
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="flex items-center">
                    <svg
                      className="w-6 h-6 text-green-500 mr-3"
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
                    <div>
                      <span className="text-green-800 font-medium">
                        上传成功！
                      </span>
                      {uploadedFileUrl && (
                        <p className="text-xs text-gray-600 mt-1">
                          文件路径: {uploadedFileUrl}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleReset}
                  className="w-full py-3 px-4 rounded-lg font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-all duration-200"
                >
                  上传新文件
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
