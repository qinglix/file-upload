package handler

import (
	"file-upload/pkg/log"
	"github.com/spf13/viper"
)

type Handler struct {
	logger *log.Logger
	config *viper.Viper
}

func NewHandler(logger *log.Logger, config *viper.Viper) *Handler {
	return &Handler{
		logger: logger,
		config: config,
	}
}
