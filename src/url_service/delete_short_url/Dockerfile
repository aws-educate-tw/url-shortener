FROM golang:1.24 as build
WORKDIR /app
# Copy dependencies list
COPY go.mod go.sum ./
# Copy ALL source code (internal, cmd, etc.)
COPY . .
# Build the binary (point to cmd/main.go)
RUN go build -tags lambda.norpc -o main cmd/main.go

# Copy artifacts to a clean image
FROM public.ecr.aws/lambda/provided:al2023
COPY --from=build /app/main ./main
ENTRYPOINT [ "./main" ]
