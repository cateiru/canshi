# canshi-image のコンテナ。wrangler deploy がビルドして、Cloudflare のレジストリに push する
FROM golang:1.27.5-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
# nodynamic を付けないと、WebP のライブラリが libwebp を探すために動的リンクになり、static のイメージで起動しない
RUN CGO_ENABLED=0 go build -tags nodynamic -trimpath -ldflags="-s -w" -o /image-server .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /image-server /image-server
# basic（1GiB）に収まるよう、使い終わったメモリを早めに返させる。大きい画像で 1GiB に届くと、コンテナごと止まる
ENV GOMEMLIMIT=850MiB
EXPOSE 8080
ENTRYPOINT ["/image-server"]
