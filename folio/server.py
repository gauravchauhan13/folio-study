import json
import logging
import os
import shutil
import sqlite3
import time
import uuid
from contextlib import asynccontextmanager, contextmanager
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import documents, retrieval, revision

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.getenv("FOLIO_DATA", ROOT/".study")).resolve()


def uid():
    return uuid.uuid4().hex


@contextmanager
def db():
    conn = sqlite3.connect(DATA/"study.sqlite", timeout=20)
    conn.row_factory = sqlite3.Row
    conn.execute("pragma foreign_keys=on")
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def init():
    DATA.mkdir(parents=True, exist_ok=True)
    with db() as c:
        c.executescript("""
            pragma journal_mode=wal;
            create table if not exists books(id text primary key,name text, sample integer);
            create table if not exists sources(
              id text primary key,book text references books on delete cascade,
              name text,count integer,gaps text,preview text);
            create table if not exists pages(
              source text references sources on delete cascade,n integer, title text,
              content text,primary key(source,n));
            create table if not exists chunks(
              source text,n integer,field text,body text,vec blob,
              foreign key(source,n) references pages on delete cascade);
            create index if not exists chunk_page on chunks(source,n);
            create table if not exists entries(
              id text primary key, book text references books on delete cascade,
              kind text, title text, parts text, scope text, mode text, created real);
        """)
        revision.init(c)
        # Add labels without changing the IDs of existing citations.
        for table, labels in (("books", ("subject","semester")), ("sources", ("unit",))):
            fields = {r[1] for r in c.execute(f"pragma table_info({table})")}
            for label in labels:
                if label not in fields:
                    c.execute(f"alter table {table} add column {label} text not null default ''")
        c.execute("create table if not exists preferences(name text primary key, value text)")
        saved = c.execute("select value from preferences where name='model'").fetchone()
        if saved and saved[0] in retrieval.models():
            retrieval.select_model(saved[0])
        if not c.execute("select 1 from books").fetchone():
            from .sample import seed
            seed(c)
        # Once personal files have been added, treat the starter book as personal.
        c.execute("""update books set sample=0 where sample=1 and exists(
             select 1 from sources s where s.book=books.id and not exists(
               select 1 from entries e where e.book=books.id and e.mode='Illustrated example'
               and instr(e.scope,s.id)>0))""")


@asynccontextmanager
async def lifespan(_):
    init()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None)
app.include_router(revision.router)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1","localhost","testserver"])


@app.middleware("http")
async def same_origin(request, call_next):
    origin = request.headers.get("origin")
    if origin and urlsplit(origin).netloc != request.headers.get("host"):
        return Response(status_code=403)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response


def get(c, table, key):
    row = c.execute(f"select * from {table} where id=?", (key,)).fetchone()
    if not row:
        raise HTTPException(404, "This item no longer exists.")
    return row


class Name(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class BookDetails(Name):
    subject: str = Field(default="",max_length=80)
    semester: str = Field(default="",max_length=50)


class Unit(BaseModel):
    unit: str = Field(default="",max_length=80)


class Study(BaseModel):
    marks: int = 0
    sources: list[str] = Field(min_length=1, max_length=300)
    question: str = Field(default="", max_length=1200)


class Note(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    text: str = Field(default="", max_length=80000)
    entry: str = ""


@app.get("/api/books")
def books():
    with db() as c:
        rows = c.execute("""select b.*,
          (select count(*) from sources where book=b.id) as files,
          (select coalesce(sum(count),0) from sources where book=b.id) as pages,
          (select count(*) from entries where book=b.id and kind!='chat') as notes,
          (select max(created) from entries where book=b.id) as updated
          from books b order by b.rowid""")
        return {"books":[dict(b) for b in rows], "ai":retrieval.available(),
                "models":retrieval.models(), "model":retrieval.current_model(),
                "rerank":retrieval.has_reranker()}


@app.put("/api/model")
def change_model(body: Name):
    if body.name not in retrieval.models():
        raise HTTPException(400,"Choose a locally installed model.")
    try:
        retrieval.select_model(body.name, verify=True)
    except Exception as exc:
        raise HTTPException(422,"Could not load this GGUF. Check compatibility and available memory.") from exc
    with db() as c:
        c.execute("insert or replace into preferences values ('model',?)",(body.name,))


@app.patch("/api/sources/{sid}")
def unit(sid: str, body: Unit):
    with db() as c:
        get(c,"sources",sid)
        c.execute("update sources set unit=? where id=?",(body.unit.strip(),sid))


@app.get("/api/sources/{sid}/outline")
def outline(sid: str):
    with db() as c:
        get(c,"sources",sid)
        return [dict(p) for p in c.execute(
            "select n,title from pages where source=? order by n",(sid,))]


@app.post("/api/books")
def create(body: BookDetails):
    key = uid()
    with db() as c:
        c.execute("insert into books(id,name,sample,subject,semester) values (?,?,0,?,?)",
                  (key,body.name.strip() or "Untitled",body.subject.strip(),body.semester.strip()))
    return {"id":key}


@app.patch("/api/books/{bid}")
def rename(bid: str, body: BookDetails):
    with db() as c:
        get(c, "books", bid)
        c.execute("update books set name=?,subject=?,semester=? where id=?",
                  (body.name.strip() or "Untitled",body.subject.strip(),body.semester.strip(),bid))


@app.delete("/api/books/{bid}")
def remove_book(bid: str):
    with db() as c:
        get(c, "books", bid)
        ids = [s[0] for s in c.execute("select id from sources where book=?", (bid,))]
        c.execute("delete from books where id=?", (bid,))
        if not c.execute("select 1 from books").fetchone():
            c.execute("insert into books(id,name,sample) values (?,'My notebook',0)", (uid(),))
    for sid in ids:
        shutil.rmtree(DATA/sid, ignore_errors=True)


def decode(row):
    return dict(dict(row), parts=json.loads(row["parts"]), scope=json.loads(row["scope"]))


@app.get("/api/books/{bid}")
def notebook(bid: str):
    with db() as c:
        book = get(c, "books", bid)
        sources = [dict(dict(s), gaps=json.loads(s["gaps"])) for s in
                   c.execute("select * from sources where book=? order by rowid", (bid,))]
        entries = [decode(e) for e in c.execute("select * from entries where book=? order by rowid",(bid,))]
        return dict(dict(book), sources=sources, entries=entries)


def store(c, bid, sid, name, path):
    pages, preview = documents.extract(path)
    vectors = retrieval.chunks(pages)
    gaps = [n for n,p in enumerate(pages,1) if not p["text"] and not p["notes"]]
    get(c, "books", bid)
    total = c.execute("select coalesce(sum(count),0) from sources where book=?", (bid,)).fetchone()[0]
    if total + len(pages) > 2000:
        raise ValueError("This notebook would exceed 2,000 pages. Try a new notebook.")
    c.execute("insert into sources(id,book,name,count,gaps,preview) values (?,?,?,?,?,?)", (sid, bid, name, len(pages), json.dumps(gaps), preview))
    c.executemany("insert into pages values (?,?,?,?)",
                  [(sid,n,p["title"],json.dumps(p)) for n,p in enumerate(pages,1)])
    c.executemany("insert into chunks values (?,?,?,?,?)", [(sid,*v) for v in vectors])


@app.post("/api/books/{bid}/sources")
def upload(bid: str, file: UploadFile):
    with db() as c:
        get(c,"books",bid)
    sid = uid()
    name = Path(file.filename or "").name[:240]
    ext = Path(name).suffix.lower()
    if ext not in {".pdf",".pptx",".ppt"} or not file.size or file.size > 50*1024*1024:
        raise HTTPException(400, "Choose a nonempty PPT, PPTX or PDF up to 50 MB.")
    folder = DATA/sid
    folder.mkdir()
    path = folder/("original"+ext)
    try:
        with path.open("wb") as f:
            shutil.copyfileobj(file.file, f)
        with db() as c:
            store(c,bid,sid,name,path)
            c.execute("update books set sample=0 where id=?",(bid,))
    except Exception as exc:
        shutil.rmtree(folder, ignore_errors=True)
        if isinstance(exc, HTTPException):
            raise
        logging.exception("Import failed")
        error = str(exc) if isinstance(exc,ValueError) else "Could not read this document. Check its format and password protection."
        raise HTTPException(422,error) from exc
    return {"id":sid}


@app.delete("/api/sources/{sid}")
def remove_source(sid: str):
    with db() as c:
        s = get(c,"sources",sid)
        c.execute("delete from entries where book=? and instr(scope,?)>0", (s["book"],sid))
        c.execute("delete from sources where id=?", (sid,))
    shutil.rmtree(DATA/sid, ignore_errors=True)


@app.get("/api/sources/{sid}/original")
def original(sid: str):
    with db() as c:
        s = get(c,"sources",sid)
        return FileResponse(next((DATA/sid).glob("original.*")), filename=s["name"])


@app.get("/api/sources/{sid}/pages/{n}")
def page(sid: str,n: int):
    with db() as c:
        p = c.execute("select content from pages where source=? and n=?", (sid,n)).fetchone()
        if not p:
            raise HTTPException(404, "Page not found.")
        return json.loads(p[0])


@app.get("/api/sources/{sid}/image/{asset}")
def image(sid: str, asset: str):
    import re
    with db() as c:
        s = get(c, "sources", sid)
        if s["preview"] == "pdf" and asset.isdecimal() and 1 <= int(asset) <= s["count"]:
            return Response(documents.pdf_image(DATA/sid/"original.pdf", int(asset)),media_type="image/png")
        if re.fullmatch(r"\d+-\d+\.png", asset) and (DATA/sid/asset).is_file():
            return FileResponse(DATA/sid/asset)
        raise HTTPException(404)


def entry(c,bid,kind,title,parts,scope=(),mode="",eid=None):
    key = eid or uid()
    if eid:
        c.execute("delete from entries where id=? and book=? and kind='note'",(eid,bid))
    c.execute("insert into entries values (?,?,?,?,?,?,?,?)",
              (key,bid,kind,title,json.dumps(parts),json.dumps(scope),mode,time.time()))
    return decode(get(c,"entries",key))


def validate(c,bid,scope):
    get(c,"books",bid)
    allowed = {s[0] for s in c.execute("select id from sources where book=?", (bid,))}
    if not set(scope) <= allowed:
        raise HTTPException(409, "Sources changed. Refresh and try again.")


@app.post("/api/books/{bid}/study/{action}")
def study(bid: str,action: str,body: Study):
    with db() as c:
        validate(c,bid,body.sources)
        rows = c.execute("""select ch.*,p.title,s.name,s.unit from chunks ch join pages p using(source,n)
                        join sources s on s.id=ch.source where s.book=? and
                        ch.source in (select value from json_each(?)) order by s.rowid,ch.n,ch.rowid""",
                         (bid,json.dumps(body.sources))).fetchall()
        last = c.execute("select title from entries where book=? and kind='chat' and scope=? order by rowid desc limit 1",
                         (bid,json.dumps(body.sources))).fetchone()
    q = body.question.strip()
    if action == "chat" and q:
        if body.marks:
            if body.marks not in (2,5,10,15):
                raise HTTPException(400,"Choose 2, 5, 10 or 15 marks.")
            mode,parts = retrieval.exam(q,rows,body.marks)
        else:
            mode,parts = retrieval.respond(q,rows,last[0] if last else "")
        title = q
        if not parts:
            parts = [{"text":"I couldn't find an answer in the selected sources. Try a different term or include more sources."}]
    elif action in ("summary","guide"):
        title = "Source summary" if action == "summary" else "Study guide"
        mode = "Page highlights" if action == "summary" else "Reading notes"
        parts = retrieval.summarize(rows,action)
        if action=="summary":
            overview = retrieval.overview(retrieval.answer_rows("",rows))
            if overview:
                mode = "AI overview and page highlights"
                parts = overview + parts
    elif action == "map":
        title,mode = "Mind map","Semantic topics"
        parts = retrieval.mindmap(rows)
    elif action == "formulas":
        title,mode = "Formula sheet","Equations and context"
        parts = retrieval.formulas(rows)
        if not parts:
            raise HTTPException(422,"No readable equations found. Equations inside pictures need manual review.")
    elif action in ("cards","quiz"):
        title = "Flashcards" if action == "cards" else "Practice quiz"
        parts = retrieval.practice(rows)
        mode = "Fill in the blank"
    elif action == "search":
        return [dict(text=r["body"],heading=r["title"],ref=retrieval.cite(r)) for r in retrieval.rank(q,rows)]
    else:
        raise HTTPException(400,"Choose a study tool or ask a question.")
    if not parts:
        raise HTTPException(422,"There isn't enough readable text for this tool. Select another source.")
    with db() as c:
        validate(c,bid,body.sources)
        return entry(c,bid,action,title,parts,body.sources,mode)


@app.post("/api/books/{bid}/notes")
def save_note(bid: str, body: Note):
    with db() as c:
        get(c,"books",bid)
        if body.entry:
            old = decode(get(c,"entries",body.entry))
            if old["book"] != bid:
                raise HTTPException(404)
            if old["kind"] != "note":
                return entry(c,bid,"note",body.title,old["parts"],old["scope"],"Saved answer")
        return entry(c,bid,"note",body.title,[{"text":body.text}],eid=body.entry or None)


@app.delete("/api/entries/{eid}")
def delete_entry(eid:str):
    with db() as c:
        c.execute("delete from entries where id=?", (eid,))


if (ROOT/"dist").exists():
    app.mount("/",StaticFiles(directory=ROOT/"dist",html=True),name="web")

