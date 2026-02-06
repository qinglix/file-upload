import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";

export const Route = createFileRoute("/avatar-upload/")({
  component: RouteComponent,
});

// 文件验证配置
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
];

interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ImageTransform {
  rotation: number; // 0, 90, 180, 270
  scale: number; // 0.5 to 3
  flipHorizontal: boolean;
  flipVertical: boolean;
}

function RouteComponent() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 裁剪相关状态
  const [cropArea, setCropArea] = useState<CropArea>({
    x: 50,
    y: 50,
    width: 200,
    height: 200,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [dragHandle, setDragHandle] = useState<string | null>(null);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [croppedPreview, setCroppedPreview] = useState<string | null>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  // 图片变换状态
  const [imageTransform, setImageTransform] = useState<ImageTransform>({
    rotation: 0,
    scale: 1,
    flipHorizontal: false,
    flipVertical: false,
  });
  const [aspectRatioLocked, setAspectRatioLocked] = useState(true);

  // 清理预览 URL 以防止内存泄漏
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      if (croppedPreview) {
        URL.revokeObjectURL(croppedPreview);
      }
    };
  }, [previewUrl, croppedPreview]);

  // 当图片加载完成后，更新裁剪预览
  useEffect(() => {
    if (previewUrl && imageRef.current) {
      updateCroppedPreview();
    }
  }, [previewUrl, cropArea, imageTransform]);

  // 更新裁剪预览
  const updateCroppedPreview = () => {
    if (!imageRef.current || !cropCanvasRef.current) return;

    const canvas = cropCanvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = imageRef.current;
    const scaleX = img.naturalWidth / img.width;
    const scaleY = img.naturalHeight / img.height;

    // 根据旋转角度调整画布大小
    const isRotated =
      imageTransform.rotation === 90 || imageTransform.rotation === 270;
    const finalWidth = isRotated
      ? cropArea.height * scaleX
      : cropArea.width * scaleX;
    const finalHeight = isRotated
      ? cropArea.width * scaleY
      : cropArea.height * scaleY;

    canvas.width = finalWidth;
    canvas.height = finalHeight;

    // 保存上下文状态
    ctx.save();

    // 移动到画布中心
    ctx.translate(canvas.width / 2, canvas.height / 2);

    // 应用缩放
    ctx.scale(imageTransform.scale, imageTransform.scale);

    // 应用翻转
    if (imageTransform.flipHorizontal) ctx.scale(-1, 1);
    if (imageTransform.flipVertical) ctx.scale(1, -1);

    // 应用旋转
    ctx.rotate((imageTransform.rotation * Math.PI) / 180);

    // 绘制裁剪后的图片（从中心点绘制）
    ctx.drawImage(
      img,
      cropArea.x * scaleX,
      cropArea.y * scaleY,
      cropArea.width * scaleX,
      cropArea.height * scaleY,
      -finalWidth / 2,
      -finalHeight / 2,
      cropArea.width * scaleX,
      cropArea.height * scaleY,
    );

    // 恢复上下文状态
    ctx.restore();

    // 生成预览URL
    canvas.toBlob((blob) => {
      if (blob) {
        if (croppedPreview) {
          URL.revokeObjectURL(croppedPreview);
        }
        const url = URL.createObjectURL(blob);
        setCroppedPreview(url);
      }
    });
  };

  // 处理鼠标按下事件
  const handleMouseDown = (e: React.MouseEvent, handle: string) => {
    e.preventDefault();
    setIsDragging(true);
    setDragHandle(handle);
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  // 处理鼠标移动事件
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !dragHandle || !imageRef.current) return;

    const deltaX = e.clientX - dragStart.x;
    const deltaY = e.clientY - dragStart.y;
    const imgRect = imageRef.current.getBoundingClientRect();
    const maxX = imgRect.width;
    const maxY = imgRect.height;

    let newCrop = { ...cropArea };

    if (dragHandle === "move") {
      // 移动整个裁剪框
      newCrop.x = Math.max(
        0,
        Math.min(maxX - cropArea.width, cropArea.x + deltaX),
      );
      newCrop.y = Math.max(
        0,
        Math.min(maxY - cropArea.height, cropArea.y + deltaY),
      );
    } else {
      // 调整裁剪框大小
      const minSize = 50;

      if (aspectRatioLocked) {
        // 1:1 比例锁定模式
        if (dragHandle.includes("top") && dragHandle.includes("left")) {
          const delta = Math.min(deltaX, deltaY);
          const newSize = Math.max(minSize, cropArea.width - delta);
          const maxSize =
            Math.min(
              cropArea.x,
              cropArea.y,
              maxX - cropArea.x,
              maxY - cropArea.y,
            ) + cropArea.width;
          const finalSize = Math.min(newSize, maxSize);
          newCrop.x = cropArea.x + cropArea.width - finalSize;
          newCrop.y = cropArea.y + cropArea.height - finalSize;
          newCrop.width = finalSize;
          newCrop.height = finalSize;
        } else if (dragHandle.includes("top") && dragHandle.includes("right")) {
          const delta = Math.max(-deltaX, deltaY);
          const newSize = Math.max(minSize, cropArea.width + delta);
          const maxSize =
            Math.min(maxX - cropArea.x, cropArea.y, maxY - cropArea.y) +
            cropArea.height;
          const finalSize = Math.min(newSize, maxSize);
          newCrop.y = cropArea.y + cropArea.height - finalSize;
          newCrop.width = finalSize;
          newCrop.height = finalSize;
        } else if (
          dragHandle.includes("bottom") &&
          dragHandle.includes("left")
        ) {
          const delta = Math.max(deltaX, -deltaY);
          const newSize = Math.max(minSize, cropArea.width - delta);
          const maxSize =
            Math.min(cropArea.x, maxY - cropArea.y, maxX - cropArea.x) +
            cropArea.width;
          const finalSize = Math.min(newSize, maxSize);
          newCrop.x = cropArea.x + cropArea.width - finalSize;
          newCrop.width = finalSize;
          newCrop.height = finalSize;
        } else if (
          dragHandle.includes("bottom") &&
          dragHandle.includes("right")
        ) {
          const delta = Math.max(deltaX, deltaY);
          const newSize = Math.max(minSize, cropArea.width + delta);
          const maxSize = Math.min(maxX - cropArea.x, maxY - cropArea.y);
          const finalSize = Math.min(newSize, maxSize);
          newCrop.width = finalSize;
          newCrop.height = finalSize;
        }
      } else {
        // 自由调整模式
        if (dragHandle.includes("top")) {
          const newY = Math.max(0, cropArea.y + deltaY);
          const newHeight = cropArea.height + (cropArea.y - newY);
          if (newHeight >= minSize) {
            newCrop.y = newY;
            newCrop.height = newHeight;
          }
        }
        if (dragHandle.includes("bottom")) {
          newCrop.height = Math.max(
            minSize,
            Math.min(maxY - cropArea.y, cropArea.height + deltaY),
          );
        }
        if (dragHandle.includes("left")) {
          const newX = Math.max(0, cropArea.x + deltaX);
          const newWidth = cropArea.width + (cropArea.x - newX);
          if (newWidth >= minSize) {
            newCrop.x = newX;
            newCrop.width = newWidth;
          }
        }
        if (dragHandle.includes("right")) {
          newCrop.width = Math.max(
            minSize,
            Math.min(maxX - cropArea.x, cropArea.width + deltaX),
          );
        }
      }
    }

    setCropArea(newCrop);
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  // 处理鼠标释放事件
  const handleMouseUp = () => {
    setIsDragging(false);
    setDragHandle(null);
  };

  // 图片变换控制函数
  const handleRotate = (degrees: number) => {
    setImageTransform((prev) => ({
      ...prev,
      rotation: (prev.rotation + degrees) % 360,
    }));
  };

  const handleZoomIn = () => {
    setImageTransform((prev) => ({
      ...prev,
      scale: Math.min(prev.scale + 0.1, 3),
    }));
  };

  const handleZoomOut = () => {
    setImageTransform((prev) => ({
      ...prev,
      scale: Math.max(prev.scale - 0.1, 0.5),
    }));
  };

  const handleResetZoom = () => {
    setImageTransform((prev) => ({
      ...prev,
      scale: 1,
    }));
  };

  const handleFlipHorizontal = () => {
    setImageTransform((prev) => ({
      ...prev,
      flipHorizontal: !prev.flipHorizontal,
    }));
  };

  const handleFlipVertical = () => {
    setImageTransform((prev) => ({
      ...prev,
      flipVertical: !prev.flipVertical,
    }));
  };

  const handleResetTransform = () => {
    setImageTransform({
      rotation: 0,
      scale: 1,
      flipHorizontal: false,
      flipVertical: false,
    });
  };

  // 统一的文件验证逻辑
  const validateFile = (file: File): { valid: boolean; error?: string } => {
    if (!file.type.startsWith("image/")) {
      return { valid: false, error: "请选择图片文件" };
    }

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      return {
        valid: false,
        error: "不支持的图片格式，请选择 JPEG、PNG、GIF 或 WebP 格式",
      };
    }

    if (file.size > MAX_FILE_SIZE) {
      return {
        valid: false,
        error: `文件大小超过限制（最大 ${MAX_FILE_SIZE / 1024 / 1024}MB）`,
      };
    }

    return { valid: true };
  };

  // 处理文件选择
  const processFile = (file: File) => {
    const validation = validateFile(file);

    if (!validation.valid) {
      setErrorMessage(validation.error || "文件验证失败");
      return;
    }

    setSelectedFile(file);
    setUploadSuccess(false);
    setErrorMessage(null);

    // 清理旧的预览 URL
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    // 立即创建预览
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setUploadProgress(0);

    // 重置裁剪区域
    setCropArea({ x: 50, y: 50, width: 200, height: 200 });
  };

  // 重新选择图片
  const handleReselect = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setCroppedPreview(null);
    setUploadSuccess(false);
    setErrorMessage(null);
    setUploadProgress(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleLocalImageClick = () => {
    fileInputRef.current?.click();
  };

  const handleDigitalAvatarClick = () => {
    // 数字艺术头像功能待实现
    alert("数字艺术头像功能即将推出");
  };

  const handleUpload = () => {
    if (!selectedFile || !cropCanvasRef.current) return;

    setUploading(true);
    setUploadProgress(0);

    // 从canvas获取裁剪后的图片
    cropCanvasRef.current.toBlob((blob) => {
      if (!blob) {
        setErrorMessage("生成裁剪图片失败");
        setUploading(false);
        return;
      }

      // 创建 FormData
      const formData = new FormData();
      // 使用原文件名，但内容是裁剪后的
      const croppedFile = new File([blob], selectedFile.name, {
        type: selectedFile.type,
      });
      formData.append("avatar", croppedFile);

      // 创建 XMLHttpRequest 对象
      const xhr = new XMLHttpRequest();

      // 监听上传进度事件
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const percentComplete = Math.round(
            (event.loaded / event.total) * 100,
          );
          setUploadProgress(percentComplete);
        }
      };

      // 监听上传完成事件
      xhr.onload = () => {
        setUploading(false);

        if (xhr.status >= 200 && xhr.status < 300) {
          setUploadSuccess(true);
          setUploadProgress(100);
          setErrorMessage(null);
        } else {
          setErrorMessage(`上传失败: ${xhr.statusText || "服务器错误"}`);
          setUploadProgress(0);
        }
      };

      // 监听上传错误事件
      xhr.onerror = () => {
        setUploading(false);
        setUploadProgress(0);
        setErrorMessage("网络错误，请检查连接后重试");
      };

      // 监听上传中止事件
      xhr.onabort = () => {
        setUploading(false);
        setUploadProgress(0);
        setErrorMessage("上传已取消");
      };

      // 发送请求
      xhr.open("POST", "http://127.0.0.1:8000/upload/single");
      xhr.send(formData);
    }, selectedFile.type);
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-slate-50 via-blue-50 to-indigo-100 py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-linear-to-br from-blue-200/30 to-indigo-200/30 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-linear-to-tr from-purple-200/30 to-pink-200/30 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }}></div>
      </div>

      <div className="max-w-6xl mx-auto relative z-10">
        {/* 页面标题 */}
        <div className="text-center mb-16">
          <h1 className="text-5xl font-extrabold bg-linear-to-r from-gray-900 via-blue-900 to-indigo-900 bg-clip-text text-transparent mb-4 tracking-tight">
            头像上传
          </h1>
          <p className="text-lg text-gray-600 font-medium">
            选择本地图片或数字艺术头像作为您的个人头像
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          {/* 左侧：上传选项 */}
          <div className="space-y-5">
            {/* 隐藏的文件输入 */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelect}
              className="hidden"
            />

            {/* 选择本地图片 */}
            <button
              onClick={handleLocalImageClick}
              className="group w-full bg-white/80 backdrop-blur-xl rounded-3xl shadow-lg p-7 hover:shadow-2xl transition-all duration-500 hover:scale-[1.02] active:scale-[0.98] border border-white/20 hover:border-indigo-200/50 hover:bg-white/90"
            >
              <div className="flex items-center space-x-6">
                <div className="shrink-0 bg-linear-to-br from-blue-100 to-indigo-100 p-5 rounded-2xl group-hover:from-blue-200 group-hover:to-indigo-200 transition-all duration-300 shadow-md group-hover:shadow-lg group-hover:scale-110">
                  <svg
                    className="w-14 h-14 text-indigo-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                <div className="flex-1 text-left">
                  <h3 className="text-xl font-bold text-gray-900 mb-1.5 group-hover:text-indigo-700 transition-colors">
                    选择本地图片
                  </h3>
                  <p className="text-sm text-gray-600 font-medium">从您的设备中选择图片</p>
                </div>
              </div>
            </button>

            {/* 选择数字艺术头像 */}
            <button
              onClick={handleDigitalAvatarClick}
              className="group w-full bg-white/80 backdrop-blur-xl rounded-3xl shadow-lg p-7 hover:shadow-2xl transition-all duration-500 hover:scale-[1.02] active:scale-[0.98] border border-white/20 hover:border-purple-200/50 hover:bg-white/90"
            >
              <div className="flex items-center space-x-6">
                <div className="shrink-0 bg-linear-to-br from-purple-100 to-pink-100 p-5 rounded-2xl group-hover:from-purple-200 group-hover:to-pink-200 transition-all duration-300 shadow-md group-hover:shadow-lg group-hover:scale-110">
                  <svg
                    className="w-14 h-14 text-purple-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01"
                    />
                  </svg>
                </div>
                <div className="flex-1 text-left">
                  <h3 className="text-xl font-bold text-gray-900 mb-1.5 group-hover:text-purple-700 transition-colors">
                    选择数字艺术头像
                  </h3>
                  <p className="text-sm text-gray-600 font-medium">
                    使用 AI 生成的艺术头像
                  </p>
                </div>
              </div>
            </button>

            {/* 已选择文件信息 */}
            {selectedFile && (
              <div className="bg-linear-to-r from-indigo-50/80 to-blue-50/80 backdrop-blur-sm rounded-2xl p-5 border border-indigo-200/50 shadow-sm">
                <div className="flex items-start space-x-4">
                  <svg
                    className="w-7 h-7 text-indigo-600 mt-0.5 shrink-0"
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
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900 truncate">
                      {selectedFile.name}
                    </p>
                    <div className="flex items-center space-x-3 mt-1.5">
                      <span className="text-xs text-gray-700 font-semibold">
                        {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                      </span>
                      <span className="text-xs text-gray-400">•</span>
                      <span className="text-xs text-gray-700 font-semibold uppercase">
                        {selectedFile.type.split("/")[1]}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 错误提示 */}
            {errorMessage && (
              <div className="bg-red-50/90 backdrop-blur-sm border-l-4 border-red-500 rounded-2xl p-5 shadow-lg">
                <div className="flex items-start">
                  <svg
                    className="w-7 h-7 text-red-500 mr-4 shrink-0 mt-0.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                  <div className="flex-1">
                    <h4 className="text-sm font-bold text-red-800 mb-1.5">
                      上传失败
                    </h4>
                    <p className="text-sm text-red-700 font-medium">{errorMessage}</p>
                  </div>
                </div>
              </div>
            )}

            {/* 上传按钮 */}
            {selectedFile && !uploadSuccess && (
              <button
                onClick={handleUpload}
                disabled={uploading}
                className={`w-full py-5 px-6 rounded-2xl font-bold text-white transition-all duration-500 shadow-xl ${
                  uploading
                    ? "bg-gray-400 cursor-not-allowed"
                    : "bg-linear-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 active:scale-[0.98] hover:shadow-2xl hover:scale-[1.02]"
                }`}
              >
                {uploading ? (
                  <span className="flex items-center justify-center">
                    <svg
                      className="animate-spin -ml-1 mr-3 h-6 w-6 text-white"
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
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    上传中...
                  </span>
                ) : (
                  "上传头像"
                )}
              </button>
            )}

            {/* 上传进度条 */}
            {uploading && (
              <div className="bg-white/80 backdrop-blur-xl rounded-2xl p-6 shadow-lg border border-white/20">
                <div className="flex justify-between text-sm font-bold text-gray-800 mb-4">
                  <span>上传进度</span>
                  <span className="text-indigo-600 text-lg">{uploadProgress}%</span>
                </div>
                <div className="relative w-full bg-gray-200 rounded-full h-3 overflow-hidden shadow-inner">
                  <div
                    className="absolute top-0 left-0 h-full bg-linear-to-r from-indigo-600 to-blue-600 rounded-full transition-all duration-300 ease-out shadow-lg"
                    style={{ width: `${uploadProgress}%` }}
                  />
                  <div
                    className="absolute top-0 left-0 h-full bg-linear-to-r from-indigo-400 to-blue-400 rounded-full animate-pulse opacity-40"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* 上传成功提示 */}
            {uploadSuccess && (
              <div className="bg-linear-to-r from-green-50/90 to-emerald-50/90 backdrop-blur-sm border-l-4 border-green-500 rounded-2xl p-5 shadow-lg">
                <div className="flex items-center">
                  <div className="shrink-0 w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mr-4 shadow-md">
                    <svg
                      className="w-7 h-7 text-green-600"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2.5}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h4 className="text-sm font-bold text-green-800 mb-1">
                      上传成功！
                    </h4>
                    <p className="text-sm text-green-700 font-medium">您的头像已成功更新</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 右侧：裁剪区域和预览 */}
          <div className="space-y-6">
            {previewUrl ? (
              <>
                {/* 裁剪区域 */}
                <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl p-8 border border-white/20">
                  <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center">
                    <svg className="w-6 h-6 mr-2 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879M12 12L9.121 9.121m0 5.758a3 3 0 10-4.243 4.243 3 3 0 004.243-4.243zm0-5.758a3 3 0 10-4.243-4.243 3 3 0 004.243 4.243z" />
                    </svg>
                    调整裁剪区域
                  </h3>

                  {/* 图片编辑工具栏 */}
                  <div className="mb-6 space-y-4">
                    {/* 旋转和翻转控制 */}
                    <div className="flex flex-wrap gap-3">
                      <div className="flex items-center gap-2 bg-linear-to-br from-gray-50 to-gray-100 rounded-xl p-3 shadow-sm border border-gray-200/50">
                        <span className="text-xs font-bold text-gray-700">
                          旋转:
                        </span>
                        <button
                          onClick={() => handleRotate(90)}
                          className="p-2.5 bg-white rounded-lg hover:bg-indigo-50 transition-all duration-300 shadow-sm border border-gray-200 hover:border-indigo-300 hover:shadow-md active:scale-95"
                          title="顺时针旋转90°"
                        >
                          <svg
                            className="w-5 h-5 text-gray-700 hover:text-indigo-600 transition-colors"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                            />
                          </svg>
                        </button>
                        <button
                          onClick={() => handleRotate(-90)}
                          className="p-2.5 bg-white rounded-lg hover:bg-indigo-50 transition-all duration-300 shadow-sm border border-gray-200 hover:border-indigo-300 hover:shadow-md active:scale-95"
                          title="逆时针旋转90°"
                        >
                          <svg
                            className="w-5 h-5 text-gray-700 hover:text-indigo-600 transition-colors transform scale-x-[-1]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                            />
                          </svg>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 bg-linear-to-br from-gray-50 to-gray-100 rounded-xl p-3 shadow-sm border border-gray-200/50">
                        <span className="text-xs font-bold text-gray-700">
                          翻转:
                        </span>
                        <button
                          onClick={handleFlipHorizontal}
                          className={`p-2.5 rounded-lg transition-all duration-300 shadow-sm border active:scale-95 ${imageTransform.flipHorizontal ? "bg-indigo-100 border-indigo-400 shadow-md" : "bg-white border-gray-200 hover:bg-indigo-50 hover:border-indigo-300 hover:shadow-md"}`}
                          title="水平翻转"
                        >
                          <svg
                            className={`w-5 h-5 transition-colors ${imageTransform.flipHorizontal ? "text-indigo-600" : "text-gray-700 hover:text-indigo-600"}`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"
                            />
                          </svg>
                        </button>
                        <button
                          onClick={handleFlipVertical}
                          className={`p-2.5 rounded-lg transition-all duration-300 shadow-sm border active:scale-95 ${imageTransform.flipVertical ? "bg-indigo-100 border-indigo-400 shadow-md" : "bg-white border-gray-200 hover:bg-indigo-50 hover:border-indigo-300 hover:shadow-md"}`}
                          title="垂直翻转"
                        >
                          <svg
                            className={`w-5 h-5 transition-colors transform rotate-90 ${imageTransform.flipVertical ? "text-indigo-600" : "text-gray-700 hover:text-indigo-600"}`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"
                            />
                          </svg>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 bg-linear-to-br from-gray-50 to-gray-100 rounded-xl p-3 shadow-sm border border-gray-200/50">
                        <span className="text-xs font-bold text-gray-700">
                          缩放:
                        </span>
                        <button
                          onClick={handleZoomOut}
                          disabled={imageTransform.scale <= 0.5}
                          className="p-2.5 bg-white rounded-lg hover:bg-indigo-50 transition-all duration-300 shadow-sm border border-gray-200 hover:border-indigo-300 hover:shadow-md disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white active:scale-95"
                          title="缩小"
                        >
                          <svg
                            className="w-5 h-5 text-gray-700 hover:text-indigo-600 transition-colors"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM13 10H7"
                            />
                          </svg>
                        </button>
                        <span className="text-xs font-mono font-bold text-indigo-600 min-w-14 text-center bg-white px-2 py-1 rounded-md shadow-sm border border-indigo-200">
                          {Math.round(imageTransform.scale * 100)}%
                        </span>
                        <button
                          onClick={handleZoomIn}
                          disabled={imageTransform.scale >= 3}
                          className="p-2.5 bg-white rounded-lg hover:bg-indigo-50 transition-all duration-300 shadow-sm border border-gray-200 hover:border-indigo-300 hover:shadow-md disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white active:scale-95"
                          title="放大"
                        >
                          <svg
                            className="w-5 h-5 text-gray-700 hover:text-indigo-600 transition-colors"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m3-3H7"
                            />
                          </svg>
                        </button>
                        <button
                          onClick={handleResetZoom}
                          className="p-2.5 bg-white rounded-lg hover:bg-indigo-50 transition-all duration-300 shadow-sm border border-gray-200 hover:border-indigo-300 hover:shadow-md active:scale-95"
                          title="重置缩放"
                        >
                          <svg
                            className="w-5 h-5 text-gray-700 hover:text-indigo-600 transition-colors"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                            />
                          </svg>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 bg-gradient-to-br from-red-50 to-orange-50 rounded-xl p-3 shadow-sm border border-red-200/50">
                        <button
                          onClick={handleResetTransform}
                          className="px-4 py-2.5 bg-white rounded-lg hover:bg-red-50 transition-all duration-300 shadow-sm border border-red-200 hover:border-red-400 text-xs font-bold text-gray-700 hover:text-red-600 active:scale-95 hover:shadow-md"
                          title="重置所有变换"
                        >
                          重置全部
                        </button>
                      </div>

                      <div className="flex items-center gap-2 bg-linear-to-br from-gray-50 to-gray-100 rounded-xl p-3 shadow-sm border border-gray-200/50">
                        <label className="flex items-center gap-2.5 cursor-pointer group">
                          <input
                            type="checkbox"
                            checked={aspectRatioLocked}
                            onChange={(e) =>
                              setAspectRatioLocked(e.target.checked)
                            }
                            className="w-5 h-5 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500 focus:ring-2 cursor-pointer transition-all"
                          />
                          <span className="text-xs font-bold text-gray-700 group-hover:text-indigo-600 transition-colors">
                            1:1 比例
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div
                    className="relative inline-block max-w-full"
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                  >
                    <img
                      ref={imageRef}
                      src={previewUrl}
                      alt="原图"
                      className="max-w-full h-auto block transition-all duration-300 ease-in-out"
                      style={{
                        maxHeight: "400px",
                        transform: `
                          rotate(${imageTransform.rotation}deg)
                          scale(${imageTransform.scale})
                          scaleX(${imageTransform.flipHorizontal ? -1 : 1})
                          scaleY(${imageTransform.flipVertical ? -1 : 1})
                        `,
                      }}
                      onLoad={() => {
                        if (imageRef.current) {
                          const rect = imageRef.current.getBoundingClientRect();
                          setCropArea({
                            x: rect.width * 0.2,
                            y: rect.height * 0.2,
                            width: rect.width * 0.4,
                            height: rect.height * 0.4,
                          });
                        }
                      }}
                    />

                    {/* 裁剪框 */}
                    <div
                      className="absolute border-2 border-white shadow-2xl cursor-move rounded-lg"
                      style={{
                        left: `${cropArea.x}px`,
                        top: `${cropArea.y}px`,
                        width: `${cropArea.width}px`,
                        height: `${cropArea.height}px`,
                        boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.6), 0 10px 40px rgba(0, 0, 0, 0.3)",
                      }}
                      onMouseDown={(e) => handleMouseDown(e, "move")}
                    >
                      {/* 中心移动图标 */}
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="bg-white/90 backdrop-blur-sm rounded-full p-2 shadow-lg">
                          <svg
                            className="w-6 h-6 text-indigo-600"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2.5}
                              d="M12 4v16m8-8H4"
                            />
                          </svg>
                        </div>
                      </div>

                      {/* 四个角的拖拽手柄 */}
                      <div
                        className="absolute w-5 h-5 bg-white border-3 border-indigo-500 rounded-md cursor-nwse-resize shadow-lg hover:scale-125 transition-transform"
                        style={{ left: "-10px", top: "-10px" }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          handleMouseDown(e, "top-left");
                        }}
                      />
                      <div
                        className="absolute w-5 h-5 bg-white border-3 border-indigo-500 rounded-md cursor-nesw-resize shadow-lg hover:scale-125 transition-transform"
                        style={{ right: "-10px", top: "-10px" }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          handleMouseDown(e, "top-right");
                        }}
                      />
                      <div
                        className="absolute w-5 h-5 bg-white border-3 border-indigo-500 rounded-md cursor-nesw-resize shadow-lg hover:scale-125 transition-transform"
                        style={{ left: "-10px", bottom: "-10px" }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          handleMouseDown(e, "bottom-left");
                        }}
                      />
                      <div
                        className="absolute w-5 h-5 bg-white border-3 border-indigo-500 rounded-md cursor-nwse-resize shadow-lg hover:scale-125 transition-transform"
                        style={{ right: "-10px", bottom: "-10px" }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          handleMouseDown(e, "bottom-right");
                        }}
                      />
                    </div>
                  </div>

                  {/* 隐藏的canvas用于生成裁剪预览 */}
                  <canvas ref={cropCanvasRef} className="hidden" />
                </div>

                {/* 圆形预览 */}
                <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl p-8 border border-white/20">
                  <h3 className="text-xl font-bold text-gray-900 mb-6 text-center flex items-center justify-center">
                    <svg className="w-6 h-6 mr-2 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                    预览头像
                  </h3>
                  <div className="flex justify-center">
                    <div className="relative inline-block">
                      <div className="w-56 h-56 rounded-full overflow-hidden bg-linear-to-br from-gray-100 to-gray-200 shadow-2xl border-4 border-white ring-4 ring-indigo-100/50 transition-all duration-500 hover:ring-indigo-200 hover:scale-105">
                        {croppedPreview ? (
                          <img
                            src={croppedPreview}
                            alt="裁剪预览"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <svg
                              className="w-24 h-24 text-gray-400"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={1.5}
                                d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                              />
                            </svg>
                          </div>
                        )}
                      </div>

                      {/* 上传成功徽章 */}
                      {uploadSuccess && (
                        <div className="absolute -bottom-3 -right-3 bg-linear-to-br from-green-500 to-emerald-600 text-white rounded-full p-4 shadow-2xl ring-4 ring-white animate-bounce">
                          <svg
                            className="w-7 h-7"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={3}
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 重新选择按钮 */}
                <button
                  onClick={handleReselect}
                  className="w-full py-4 px-6 rounded-2xl font-bold text-gray-700 bg-white/80 backdrop-blur-xl border-2 border-gray-300 hover:border-indigo-400 hover:bg-white transition-all duration-300 flex items-center justify-center space-x-2 shadow-lg hover:shadow-xl active:scale-95"
                >
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  <span>重新选择</span>
                </button>
              </>
            ) : (
              <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl p-16 border border-white/20">
                <div className="text-center">
                  <div className="w-56 h-56 mx-auto rounded-full overflow-hidden bg-linear-to-br from-gray-100 to-gray-200 shadow-2xl border-4 border-white ring-4 ring-gray-200/50 flex items-center justify-center">
                    <svg
                      className="w-28 h-28 text-gray-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.5}
                        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                      />
                    </svg>
                  </div>
                  <h3 className="mt-8 text-2xl font-bold text-gray-900">
                    预览头像
                  </h3>
                  <p className="mt-3 text-base text-gray-600 font-medium">
                    请选择一张图片作为头像
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
