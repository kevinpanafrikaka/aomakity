"""Résumé IA dans un conteneur : Gemma 4 E4B (Q4_K_M) via llama.cpp, sur processeur.
POST /generate {"prompt": "...", "maxTokens": 1024} -> {"text", "model", "promptTokens", "completionTokens"}
Le modèle se charge à la première requête (le port répond tout de suite) ; une requête à la fois (verrou)."""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MODEL_PATH = "/app/model.gguf"
MODEL_NAME = "gemma-4-e4b-q4"
N_CTX = 8192

_llm = None
_lock = threading.Lock()


def llm():
    global _llm
    if _llm is None:
        from llama_cpp import Llama

        _llm = Llama(model_path=MODEL_PATH, n_ctx=N_CTX, n_threads=4, verbose=False)
    return _llm


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        self._send(200, {"ok": True}) if self.path == "/health" else self._send(404, {"ok": False})

    def do_POST(self) -> None:
        body = self.rfile.read(int(self.headers.get("Content-Length", "0")))
        if self.path != "/generate":
            return self._send(404, {"ok": False})
        try:
            data = json.loads(body)
            prompt = str(data["prompt"])
            max_tokens = max(16, min(int(data.get("maxTokens", 1024)), 1536))
            with _lock:
                model = llm()
                # Garde-fou : le prompt doit tenir dans le contexte avec la place de la réponse.
                tokens = len(model.tokenize(prompt.encode("utf-8")))
                if tokens > N_CTX - max_tokens - 64:
                    return self._send(413, {"ok": False, "error": f"prompt trop long ({tokens} jetons)"})
                out = model.create_chat_completion(messages=[{"role": "user", "content": prompt}], max_tokens=max_tokens, temperature=0.2)
            text = out["choices"][0]["message"]["content"].strip()
            usage = out.get("usage", {})
            self._send(200, {"ok": True, "text": text, "model": MODEL_NAME, "promptTokens": usage.get("prompt_tokens"), "completionTokens": usage.get("completion_tokens")})
        except Exception as error:  # noqa: BLE001 — ai-gateway journalise et passe au repli suivant
            self._send(500, {"ok": False, "error": str(error)[:300]})

    def log_message(self, *_args) -> None:
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
