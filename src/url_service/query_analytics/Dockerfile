FROM amazonlinux:2023 as build

# Install Go and build tools
RUN dnf install -y golang gcc gcc-c++ git

WORKDIR /app
# Copy dependencies list
COPY go.mod go.sum ./
# Download dependencies
RUN go mod download
# Copy ALL source code (internal, cmd, etc.)
COPY . .
# Build the binary (point to cmd/main.go)
# CGO_ENABLED=1 is required for DuckDB
RUN CGO_ENABLED=1 GOOS=linux GOARCH=arm64 go build -tags lambda.norpc -o main cmd/main.go

# Copy artifacts to a clean image
FROM public.ecr.aws/lambda/provided:al2023
# Install libstdc++ if needed (DuckDB might need it)
RUN dnf install -y libstdc++

COPY --from=build /app/main ./main
ENTRYPOINT [ "./main" ]
