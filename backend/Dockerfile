FROM rust:bookworm AS build
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY migrations ./migrations
COPY src ./src
RUN cargo build --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/target/release/neocean-backend /usr/local/bin/neocean-backend
ENV FILE_DIR=/data/files
EXPOSE 8080
CMD ["neocean-backend"]
