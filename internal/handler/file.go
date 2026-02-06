package handler

import (
	"encoding/base64"
	"file-upload/pkg/helper/resp"
	"file-upload/pkg/helper/uuid"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/gabriel-vasile/mimetype"
	"github.com/gin-gonic/gin"
)

type FileHandler struct {
	*Handler
}

func NewFileHandler(
	handler *Handler,
) *FileHandler {
	return &FileHandler{
		Handler: handler,
	}
}

// 允许的图片格式
var allowedImageExtensions = map[string]bool{
	".jpg":  true,
	".jpeg": true,
	".png":  true,
	".gif":  true,
	".bmp":  true,
	".webp": true,
}

func (h *FileHandler) SingleUpload(ctx *gin.Context) {
	// 获取上传的文件
	file, err := ctx.FormFile("avatar")
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "获取文件失败", nil)
		return
	}

	// 从配置中获取最大文件大小，默认5MB
	maxFileSize := h.config.GetInt64("upload.max_size")
	if maxFileSize == 0 {
		maxFileSize = 5 * 1024 * 1024
	}

	// 验证文件大小
	if file.Size > maxFileSize {
		resp.HandleError(ctx, http.StatusOK, 1, "文件体积过大", nil)
		return
	}

	// 获取文件扩展名并转换为小写
	ext := strings.ToLower(filepath.Ext(file.Filename))

	// 验证文件格式是否为图片
	if !allowedImageExtensions[ext] {
		resp.HandleError(ctx, http.StatusOK, 1, "后缀名不符合要求", nil)
		return
	}

	// 从配置中获取上传目录路径
	uploadDir := h.config.GetString("upload.path")
	if uploadDir == "" {
		uploadDir = "./storage/uploads"
	}

	// 获取项目根目录的绝对路径
	workDir, err := os.Getwd()
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "获取根目录失败", nil)
		return
	}

	// 拼接完整的上传目录路径
	fullUploadDir := filepath.Join(workDir, uploadDir)

	// 确保上传目录存在
	if err := os.MkdirAll(fullUploadDir, 0755); err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "创建上传目录失败", nil)
		return
	}

	// 保存文件
	filePath := filepath.Join(fullUploadDir, file.Filename)
	if err := ctx.SaveUploadedFile(file, filePath); err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "保存文件失败", nil)
		return
	}

	relativePath := filepath.Join("/uploads", file.Filename)
	resp.HandleSuccess(ctx, map[string]string{
		"url":      relativePath,
		"filename": file.Filename,
	})
}

// Base64UploadRequest 定义 Base64 上传请求结构
type Base64UploadRequest struct {
	Data string `json:"data" binding:"required"` // Base64 编码的文件数据
	Ext  string `json:"ext"`                     // 可选的文件扩展名
}

func (h *FileHandler) Base64Upload(ctx *gin.Context) {
	var req Base64UploadRequest

	// 绑定并验证 JSON 请求体
	if err := ctx.ShouldBindJSON(&req); err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "请求参数错误", nil)
		return
	}

	// 验证 base64 数据不为空
	if strings.TrimSpace(req.Data) == "" {
		resp.HandleError(ctx, http.StatusOK, 1, "base64数据不能为空", nil)
		return
	}

	// 移除可能存在的 Data URL 前缀 (例如: data:image/png;base64,)
	base64Str := req.Data
	if idx := strings.Index(base64Str, ","); idx != -1 {
		base64Str = base64Str[idx+1:]
	}

	// 解码 Base64 数据
	fileData, err := base64.StdEncoding.DecodeString(base64Str)
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "base64解码失败", nil)
		return
	}

	// 验证解码后的数据不为空
	if len(fileData) == 0 {
		resp.HandleError(ctx, http.StatusOK, 1, "文件数据为空", nil)
		return
	}

	// 从配置中获取最大文件大小，默认5MB
	maxFileSize := h.config.GetInt64("upload.max_size")
	if maxFileSize == 0 {
		maxFileSize = 5 * 1024 * 1024
	}

	// 验证文件大小
	if int64(len(fileData)) > maxFileSize {
		resp.HandleError(ctx, http.StatusOK, 1, "文件体积过大", nil)
		return
	}

	// 检测文件的 MIME 类型
	mtype := mimetype.Detect(fileData)
	if mtype == nil {
		resp.HandleError(ctx, http.StatusOK, 1, "无法识别文件类型", nil)
		return
	}

	// 获取文件扩展名
	ext := mtype.Extension()

	// 验证文件格式是否为图片
	if !allowedImageExtensions[ext] {
		resp.HandleError(ctx, http.StatusOK, 1, "后缀名不符合要求", nil)
		return
	}

	// 生成唯一的文件名
	var filename string
	if req.Ext != "" {
		// 如果提供了扩展名，验证并使用
		providedExt := strings.ToLower(req.Ext)
		// 确保扩展名以点开头
		if !strings.HasPrefix(providedExt, ".") {
			providedExt = "." + providedExt
		}
		if allowedImageExtensions[providedExt] {
			// 如果提供的扩展名有效，使用它
			filename = uuid.GenUUID() + providedExt
		} else {
			// 如果提供的扩展名无效，使用检测到的扩展名
			filename = uuid.GenUUID() + ext
		}
	} else {
		// 没有提供扩展名，使用检测到的扩展名
		filename = uuid.GenUUID() + ext
	}

	// 从配置中获取上传目录路径
	uploadDir := h.config.GetString("upload.path")
	if uploadDir == "" {
		uploadDir = "./storage/uploads"
	}

	// 获取项目根目录的绝对路径
	workDir, err := os.Getwd()
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "获取根目录失败", nil)
		return
	}

	// 拼接完整的上传目录路径
	fullUploadDir := filepath.Join(workDir, uploadDir)

	// 确保上传目录存在
	if err := os.MkdirAll(fullUploadDir, 0755); err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "创建上传目录失败", nil)
		return
	}

	// 构建完整的文件路径
	filePath := filepath.Join(fullUploadDir, filename)

	// 写入文件到磁盘
	if err := os.WriteFile(filePath, fileData, 0644); err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "保存文件失败", nil)
		return
	}

	// 构建相对路径用于返回
	relativePath := filepath.Join("/uploads", filename)

	// 返回成功响应
	resp.HandleSuccess(ctx, map[string]any{
		"url":      relativePath,
		"filename": filename,
		"size":     len(fileData),
		"mime":     mtype.String(),
	})
}

func (h *FileHandler) BinaryUpload(ctx *gin.Context) {
	// 从请求头获取文件扩展名
	ext := ctx.GetHeader("x-ext")
	if ext == "" {
		resp.HandleError(ctx, http.StatusOK, 1, "缺少文件扩展名", nil)
		return
	}

	// 确保扩展名以点开头并转换为小写
	ext = strings.ToLower(ext)
	if !strings.HasPrefix(ext, ".") {
		ext = "." + ext
	}

	// 验证文件格式是否为图片
	if !allowedImageExtensions[ext] {
		resp.HandleError(ctx, http.StatusOK, 1, "后缀名不符合要求", nil)
		return
	}

	// 读取请求体中的二进制数据
	fileData, err := ctx.GetRawData()
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "读取文件数据失败", nil)
		return
	}

	// 验证数据不为空
	if len(fileData) == 0 {
		resp.HandleError(ctx, http.StatusOK, 1, "文件数据为空", nil)
		return
	}

	// 从配置中获取最大文件大小，默认5MB
	maxFileSize := h.config.GetInt64("upload.max_size")
	if maxFileSize == 0 {
		maxFileSize = 5 * 1024 * 1024
	}

	// 验证文件大小
	if int64(len(fileData)) > maxFileSize {
		resp.HandleError(ctx, http.StatusOK, 1, "文件体积过大", nil)
		return
	}

	// 检测文件的 MIME 类型
	mtype := mimetype.Detect(fileData)
	if mtype == nil {
		resp.HandleError(ctx, http.StatusOK, 1, "无法识别文件类型", nil)
		return
	}

	// 验证检测到的 MIME 类型是否为图片
	detectedExt := mtype.Extension()
	if !allowedImageExtensions[detectedExt] {
		resp.HandleError(ctx, http.StatusOK, 1, "文件类型不符合要求", nil)
		return
	}

	// 生成唯一的文件名
	filename := uuid.GenUUID() + ext

	// 从配置中获取上传目录路径
	uploadDir := h.config.GetString("upload.path")
	if uploadDir == "" {
		uploadDir = "./storage/uploads"
	}

	// 获取项目根目录的绝对路径
	workDir, err := os.Getwd()
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "获取根目录失败", nil)
		return
	}

	// 拼接完整的上传目录路径
	fullUploadDir := filepath.Join(workDir, uploadDir)

	// 确保上传目录存在
	if err := os.MkdirAll(fullUploadDir, 0755); err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "创建上传目录失败", nil)
		return
	}

	// 构建完整的文件路径
	filePath := filepath.Join(fullUploadDir, filename)

	// 写入文件到磁盘
	if err := os.WriteFile(filePath, fileData, 0644); err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "保存文件失败", nil)
		return
	}

	// 构建相对路径用于返回
	relativePath := filepath.Join("/uploads", filename)

	// 返回成功响应
	resp.HandleSuccess(ctx, map[string]any{
		"url":      relativePath,
		"filename": filename,
		"size":     len(fileData),
		"mime":     mtype.String(),
	})
}

// ChunkUpload 处理分片上传
func (h *FileHandler) ChunkUpload(ctx *gin.Context) {
	// 获取分片文件
	chunk, err := ctx.FormFile("chunk")
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "获取分片文件失败", nil)
		return
	}

	// 获取分片元数据
	fileHash := ctx.PostForm("fileHash")
	chunkIndex := ctx.PostForm("chunkIndex")
	totalChunks := ctx.PostForm("totalChunks")
	fileName := ctx.PostForm("fileName")

	// 验证必需参数
	if fileHash == "" || chunkIndex == "" || totalChunks == "" || fileName == "" {
		resp.HandleError(ctx, http.StatusOK, 1, "缺少必需参数", nil)
		return
	}

	// 获取项目根目录
	workDir, err := os.Getwd()
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "获取根目录失败", nil)
		return
	}

	// 创建分片存储目录: ./storage/chunks/{fileHash}/
	chunkDir := filepath.Join(workDir, "storage", "chunks", fileHash)
	if err := os.MkdirAll(chunkDir, 0755); err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "创建分片目录失败", nil)
		return
	}

	// 保存分片文件，命名为 chunk-{index}
	chunkPath := filepath.Join(chunkDir, "chunk-"+chunkIndex)
	if err := ctx.SaveUploadedFile(chunk, chunkPath); err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "保存分片失败", nil)
		return
	}

	// 返回成功响应
	resp.HandleSuccess(ctx, map[string]any{
		"chunkIndex":  chunkIndex,
		"totalChunks": totalChunks,
		"uploaded":    true,
	})
}

// MergeChunksRequest 定义合并分片请求结构
type MergeChunksRequest struct {
	FileHash    string `json:"fileHash" binding:"required"`
	FileName    string `json:"fileName" binding:"required"`
	TotalChunks int    `json:"totalChunks" binding:"required"`
}

// MergeChunks 合并所有分片
func (h *FileHandler) MergeChunks(ctx *gin.Context) {
	var req MergeChunksRequest

	// 绑定并验证 JSON 请求体
	if err := ctx.ShouldBindJSON(&req); err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "请求参数错误", nil)
		return
	}

	// 获取项目根目录
	workDir, err := os.Getwd()
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "获取根目录失败", nil)
		return
	}

	// 分片目录路径
	chunkDir := filepath.Join(workDir, "storage", "chunks", req.FileHash)

	// 验证所有分片是否都已上传
	for i := 0; i < req.TotalChunks; i++ {
		chunkPath := filepath.Join(chunkDir, fmt.Sprintf("chunk-%d", i))
		if _, err := os.Stat(chunkPath); os.IsNotExist(err) {
			resp.HandleError(ctx, http.StatusOK, 1, "分片不完整", nil)
			return
		}
	}

	// 从配置中获取上传目录路径
	uploadDir := h.config.GetString("upload.path")
	if uploadDir == "" {
		uploadDir = "./storage/uploads"
	}

	fullUploadDir := filepath.Join(workDir, uploadDir)

	// 确保上传目录存在
	if err := os.MkdirAll(fullUploadDir, 0755); err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "创建上传目录失败", nil)
		return
	}

	// 生成最终文件名
	ext := filepath.Ext(req.FileName)
	finalFileName := uuid.GenUUID() + ext
	finalFilePath := filepath.Join(fullUploadDir, finalFileName)

	// 创建最终文件
	finalFile, err := os.Create(finalFilePath)
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "创建最终文件失败", nil)
		return
	}
	defer finalFile.Close()

	// 按顺序读取并合并所有分片
	for i := 0; i < req.TotalChunks; i++ {
		chunkPath := filepath.Join(chunkDir, fmt.Sprintf("chunk-%d", i))
		chunkData, err := os.ReadFile(chunkPath)
		if err != nil {
			resp.HandleError(ctx, http.StatusOK, 1, "读取分片失败", nil)
			return
		}

		// 写入最终文件
		if _, err := finalFile.Write(chunkData); err != nil {
			resp.HandleError(ctx, http.StatusOK, 1, "写入最终文件失败", nil)
			return
		}
	}

	// 删除分片目录
	os.RemoveAll(chunkDir)

	// 构建相对路径用于返回
	relativePath := filepath.Join("/uploads", finalFileName)

	// 返回成功响应
	resp.HandleSuccess(ctx, map[string]any{
		"url":      relativePath,
		"filename": finalFileName,
		"message":  "文件合并成功",
	})
}

// VerifyChunks 验证已上传的分片
func (h *FileHandler) VerifyChunks(ctx *gin.Context) {
	fileHash := ctx.Param("hash")

	if fileHash == "" {
		resp.HandleError(ctx, http.StatusOK, 1, "缺少文件哈希", nil)
		return
	}

	// 获取项目根目录
	workDir, err := os.Getwd()
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "获取根目录失败", nil)
		return
	}

	// 分片目录路径
	chunkDir := filepath.Join(workDir, "storage", "chunks", fileHash)

	// 检查目录是否存在
	if _, err := os.Stat(chunkDir); os.IsNotExist(err) {
		// 目录不存在，返回空列表
		resp.HandleSuccess(ctx, map[string]any{
			"uploadedChunks": []int{},
		})
		return
	}

	// 读取目录中的所有文件
	files, err := os.ReadDir(chunkDir)
	if err != nil {
		resp.HandleError(ctx, http.StatusOK, 1, "读取分片目录失败", nil)
		return
	}

	// 提取已上传的分片索引
	uploadedChunks := []int{}
	for _, file := range files {
		if strings.HasPrefix(file.Name(), "chunk-") {
			// 提取分片索引
			indexStr := strings.TrimPrefix(file.Name(), "chunk-")
			if index, err := strconv.Atoi(indexStr); err == nil {
				uploadedChunks = append(uploadedChunks, index)
			}
		}
	}

	// 返回已上传的分片列表
	resp.HandleSuccess(ctx, map[string]any{
		"uploadedChunks": uploadedChunks,
	})
}
