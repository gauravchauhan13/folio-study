"""Fetch and verify local MiniLM and (optionally) Qwen weights."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
from pathlib import Path
import shutil
import subprocess
import sys

folder = Path(__file__).resolve().parent / ".models"
folder.mkdir(exist_ok=True)
base = "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/"
chat = "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf"


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()


def fetch(name, url, size, sha):
    dest = folder/name
    if dest.exists() and digest(dest) == sha:
        return
    step = 2*1024**2
    def part(start):
        end = min(size,start+step)-1
        path = folder/f"{name}.{start}-{end}.partial"
        if not path.exists() or path.stat().st_size != end-start+1:
            subprocess.run(["curl","-fsSL","--retry","3","--max-time","150",
                            "--range",f"{start}-{end}",url+f"?download=true&part={start}",
                            "-o",str(path)],check=True)
        if path.stat().st_size != end-start+1:
            raise ValueError(f"Unexpected response for {path}")
        print(f"{name} bytes {start}-{end}",flush=True)
        return path
    with ThreadPoolExecutor(8) as pool:
        files = list(pool.map(part,range(0,size,step)))
    temp = folder/(name+".tmp")
    with temp.open("wb") as out:
        for p in files:
            with p.open("rb") as f:
                shutil.copyfileobj(f,out)
    for p in files:
        p.unlink()
    if digest(temp) != sha:
        raise ValueError(f"Checksum mismatch for {name}")
    temp.replace(dest)


if __name__ == "__main__":
    fetch("model.onnx",base+"onnx/model_quantized.onnx",22972370,"afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1")
    fetch("tokenizer.json",base+"tokenizer.json",711661,"da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0")
    rerank = "https://huggingface.co/Xenova/ms-marco-MiniLM-L-6-v2/resolve/main/"
    fetch("rerank.json",rerank+"tokenizer.json",711396,"d241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66")
    fetch("rerank.onnx",rerank+"onnx/model_quantized.onnx",23143499,"e9d8ebf845c413e981c175bfe49a3bfa9b3dcce2a3ba54875ee5df5a58639fbe")
    if "--embed-only" not in sys.argv:
        fetch("qwen.gguf",chat,1117320736,"6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e")

