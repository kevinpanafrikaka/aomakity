# Résumé IA sur processeur : Gemma 4 E4B (Q4_K_M, Apache 2.0) + llama.cpp (llama-cpp-python, roue précompilée CPU).
# Choisi après un banc d'essai de 20 AO le 01/10/2026 (voir CLAUDE.md). Le modèle (~5 Go) est intégré à l'image.
FROM python:3.12-slim
COPY llama_cpp_python.whl /tmp/llama_cpp_python-0.3.36-py3-none-manylinux2014_x86_64.manylinux_2_17_x86_64.whl
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir /tmp/llama_cpp_python-*.whl && rm /tmp/*.whl
ENV PYTHONUNBUFFERED=1
WORKDIR /app
COPY model.gguf /app/model.gguf
COPY server.py ./
EXPOSE 8080
CMD ["python", "server.py"]
