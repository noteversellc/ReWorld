FROM python:3.12-slim-bookworm
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends blender python3-pil python3-numpy ffmpeg ca-certificates && apt-get clean
USER 65534:65534
WORKDIR /tmp
