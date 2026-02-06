import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef } from "react";

export const Route = createFileRoute("/single-upload/")({
  component: RouteComponent,
});

function RouteComponent() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    console.log(file);

    if (file) {
      // 验证是否为图片文件
      if (!file.type.startsWith("image/")) {
        alert("请选择图片文件");
        return;
      }
      setSelectedFile(file);
      setUploadSuccess(false);
      setPreviewUrl(null);
      setUploadProgress(0);
    }
  };

  const handleUpload = () => {
    if (!selectedFile) return;

    setUploading(true);
    setUploadProgress(0);

    // 创建 FormData
    const formData = new FormData();
    formData.append("avatar", selectedFile);

    // 创建 XMLHttpRequest 对象
    const xhr = new XMLHttpRequest();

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

      if (xhr.status >= 200 && xhr.status < 300) {
        // 上传成功
        setUploadSuccess(true);
        setUploadProgress(100);
        // 创建预览 URL
        const url = URL.createObjectURL(selectedFile);
        setPreviewUrl(url);
      } else {
        // 上传失败
        alert("上传失败，请重试");
        setUploadProgress(0);
      }
    };

    // 监听上传错误事件
    xhr.onerror = () => {
      setUploading(false);
      setUploadProgress(0);
      console.error("上传错误");
      alert("上传失败，请重试");
    };

    // 监听上传中止事件
    xhr.onabort = () => {
      setUploading(false);
      setUploadProgress(0);
      console.log("上传已取消");
    };

    // 发送请求
    xhr.open("POST", "http://127.0.0.1:8000/upload/single");
    xhr.send(formData);
  };

  const handleReset = () => {
    setSelectedFile(null);
    setUploadProgress(0);
    setPreviewUrl(null);
    setUploadSuccess(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl p-8">
          {/* 标题 */}
          <h1 className="text-3xl font-bold text-gray-900 mb-8 text-center">
            图片上传
          </h1>

          {/* 上传区域 */}
          <div className="space-y-6">
            {/* 文件选择按钮 */}
            <div className="flex flex-col items-center justify-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
                id="file-input"
              />
              <label
                htmlFor="file-input"
                className="cursor-pointer inline-flex items-center px-6 py-3 border-2 border-dashed border-gray-300 rounded-lg text-base font-medium text-gray-700 bg-white hover:bg-gray-50 hover:border-indigo-500 transition-all duration-200 ease-in-out"
              >
                <svg
                  className="w-6 h-6 mr-2"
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
                选择图片
              </label>
            </div>

            {/* 已选择的文件信息 */}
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
                        d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                      />
                    </svg>
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                  </div>
                  {!uploading && !uploadSuccess && (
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
                    : "bg-indigo-600 hover:bg-indigo-700 active:scale-95"
                }`}
              >
                {uploading ? "上传中..." : "开始上传"}
              </button>
            )}

            {/* 上传进度条 */}
            {uploading && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm text-gray-600">
                  <span>上传进度</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                  <div
                    className="bg-indigo-600 h-full rounded-full transition-all duration-300 ease-out"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* 上传成功提示 */}
            {uploadSuccess && (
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
                  <span className="text-green-800 font-medium">上传成功！</span>
                </div>
              </div>
            )}

            {/* 图片预览 */}
            {previewUrl && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  图片预览
                </h3>
                <div className="rounded-lg overflow-hidden border-2 border-gray-200">
                  <img
                    src={previewUrl}
                    alt="预览"
                    className="w-full h-auto object-contain max-h-96"
                  />
                </div>
                <button
                  onClick={handleReset}
                  className="w-full py-3 px-4 rounded-lg font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-all duration-200"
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
