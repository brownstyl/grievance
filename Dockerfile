# Multi-stage Dockerfile for Still With Me
# Stage 1: Build Frontend (Expo Web)
FROM node:20-alpine AS frontend-builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx expo export --platform web --output-dir dist

# Stage 2: Build Backend (Go)
FROM golang:1.24-alpine AS backend-builder
WORKDIR /app/server
COPY server/go.* ./
RUN go mod download || true
COPY server/ ./
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /swm-server .

# Stage 3: Minimal Production Image
FROM alpine:3.20
RUN apk --no-cache add ca-certificates tzdata
WORKDIR /app

# Copy binary & static web dist
COPY --from=backend-builder /swm-server /app/swm-server
COPY --from=frontend-builder /app/dist /app/dist

# Persistent data directory
VOLUME ["/app/data"]

ENV PORT=8090
ENV WEB_DIR=/app/dist
ENV ENV=production

EXPOSE 8090

ENTRYPOINT ["/app/swm-server"]
