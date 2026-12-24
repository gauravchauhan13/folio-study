"""Local review scheduler. Unix timestamps are seconds, daily goals use local dates."""
import json
import re
import time
import uuid
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, model_validator

from . import retrieval

DAY = 86400
GRADES = ("again", "hard", "good", "easy")
router = APIRouter(prefix="/api/books/{bid}/revision")


def init(c):
    c.executescript("""
    create table if not exists review_plans(
      book text primary key references books on delete cascade,
      goal integer not null, exam text);
    create table if not exists review_cards(
      id text primary key,book text not null references books on delete cascade,
      source text,n integer,field text,quote text,topic text,front text not null,back text not null,
      due real not null default 0, interval integer not null default 0,
      ease real not null default 2.3, seen integer not null default 0,
      streak integer not null default 0,rating text,paused integer not null default 0,
      version integer not null default 0,
      foreign key(source,n) references pages(source,n) on delete cascade);
    create unique index if not exists review_unique on review_cards(
      book,ifnull(source,''),ifnull(n,0),front collate nocase,back collate nocase);
    create table if not exists review_log(
      id integer primary key autoincrement,card text not null references review_cards on delete cascade,
      at real not null,rating text not null,previous text not null);
    create index if not exists review_history on review_log(card,at);
    """)


class Plan(BaseModel):
    goal: int = Field(default=15, ge=1, le=200)
    exam: date | None = None


class Draft(BaseModel):
    front: str = Field(min_length=1,max_length=1500)
    back: str = Field(min_length=1,max_length=4000)
    topic: str = Field(default="",max_length=150)
    source: str | None = None
    n: int | None = Field(default=None,ge=1)
    field: Literal["notes","text"] = "text"
    quote: str = Field(default="",max_length=2500)

    @model_validator(mode="after")
    def valid(self):
        self.front, self.back = self.front.strip(), self.back.strip()
        if not self.front or not self.back or (self.source is None)!=(self.n is None):
            raise ValueError("Incomplete card")
        return self


class Selection(BaseModel):
    sources: list[str] = Field(min_length=1,max_length=300)
    count: int = Field(default=15,ge=1,le=60)


class Deck(BaseModel):
    cards: list[Draft] = Field(min_length=1,max_length=100)


class Review(BaseModel):
    version: int
    grade: Literal["again","hard","good","easy"]


class Edit(BaseModel):
    version: int
    paused: bool | None = None
    content: Draft | None = None


def plan(c,bid):
    r = c.execute("select goal,exam from review_plans where book=?",(bid,)).fetchone()
    return Plan(**dict(r)) if r else Plan()


def schedule(card, grade, now, exam=None):
    """Short relearning step, then ease-adjusted intervals. Scheduling and preview share this code."""
    ease = card["ease"]
    old = card["interval"]
    streak = card["streak"]
    if grade=="again":
        days, ease, streak = 0, ease-.2, 0
    elif grade=="hard":
        days, ease, streak = max(1,round(old*1.15)), ease-.12, 0
    elif grade=="good":
        days, streak = (max(old+1,round(old*ease)) if old else 2), streak+1
    else:
        days, ease, streak = max(4,round(old*(ease+.65))), ease+.12, streak+1
    days = min(365,days)
    # Reserve a final review on the day before the exam if it is still in the future.
    remaining = (exam-datetime.fromtimestamp(now).date()).days if exam else 0
    if remaining>0:
        days = min(days,max(1,remaining-1))
    due = now + (days*DAY if days else 300)
    return dict(due=due,interval=days,ease=round(min(3.0,max(1.3,ease)),2),
                streak=streak,rating=grade,seen=card["seen"]+1)


def effective_due(card, exam, now):
    # A newly set exam date can bring previously scheduled reviews forward.
    due = card["due"]
    if exam and card["interval"] and exam >= datetime.fromtimestamp(now).date():
        cutoff = datetime.combine(exam-timedelta(days=1),datetime.min.time()).timestamp()
        last = due-card["interval"]*DAY
        if last < cutoff:
            return min(due,cutoff)
    return due


def status(c,bid,now):
    settings = plan(c,bid)
    today = datetime.fromtimestamp(now).date()
    cards = []
    for r in c.execute("select * from review_cards where book=? order by rowid",(bid,)):
        row = dict(r)
        row["due"] = effective_due(row,settings.exam,now)
        row["next"] = {grade:effective_due(schedule(row,grade,now,settings.exam),settings.exam,now)
                       for grade in GRADES}
        cards.append(row)
    counts = Counter()
    last = None
    for log in c.execute("""select l.id,l.at,l.card from review_log l join review_cards r on l.card=r.id
                            where r.book=? order by l.id""",(bid,)):
        day = datetime.fromtimestamp(log["at"]).date()
        counts[day]+=1
        last = dict(log)
    streak = 0
    start = today if counts[today] else today-timedelta(days=1)
    while counts[start-timedelta(days=streak)]:
        streak+=1
    history = [counts[today-timedelta(days=i)] for i in range(6,-1,-1)]
    return dict(cards=cards,plan=settings,today=today,now=now,history=history,streak=streak,last=last)


def connection():
    from .server import db
    return db()


def require(c,bid):
    from .server import get
    get(c,"books",bid)


@router.get("")
def dashboard(bid:str):
    with connection() as c:
        require(c,bid)
        return status(c,bid,time.time())


@router.put("/plan")
def save_plan(bid:str,body:Plan):
    with connection() as c:
        require(c,bid)
        exam = body.exam.isoformat() if body.exam else None
        c.execute("insert or replace into review_plans values (?,?,?)",(bid,body.goal,exam))
        return status(c,bid,time.time())


def suggestions(rows, existing, count):
    """Select one strong sentence per page, interleaved across files."""
    per_source = defaultdict(list)
    seen = set(existing)
    pages = set()
    for r in rows:
        key = (r["source"],r["n"])
        if key in pages:
            continue
        body = re.sub(r"(?<![.!?])\n(?=[a-z])"," ",r["body"])
        lines = re.split(r"\n|(?<=[.!?])\s+",body)
        best = None
        for line in lines:
            line = re.sub(r"^[•◦▪\s–-]+","",line).strip()
            if not 32<=len(line)<=260 or len(line.split())<6 or line.endswith(("?",":")):
                continue
            if "|" in line or "http" in line.lower() or line.count(" ")<5 or "____" in line:
                continue
            words = re.findall(r"\b[A-Za-z][\w-]{2,}\b",line)
            valid = [w for w in words if retrieval.terms(w) and w.lower() not in {
                "has","have","not","than","also","each","may","such","through","where","other",
                "these","most","two","more","which","whether","should","could","using","example",
                "both","between","before","after","following","another","there","their","because",
                "different","some","given","when","while","into","will","being","this","often",
                "called","based","during","above","below","figure","lecture","chapter","university"}]
            if not valid:
                continue
            def weight(w):
                return (4*w.isupper()+3*(w.lower() in r["title"].lower())
                        +2*(line.startswith(w+" is ") or line.startswith(w+" are "))+min(len(w),12)/6)
            word=max(valid,key=weight)
            front = re.sub(r"\b"+re.escape(word)+r"\b","____",line,flags=re.I)
            if front.lower() in seen:
                continue
            score = weight(word)+2*bool(re.search(r"\b(is|are|means|refers|uses|called|allows|produces)\b",line))
            if not best or score>best[0]:
                best=(score,dict(front=front,back=word,topic=r["title"][:150],quote=line,
                                 source=r["source"],n=r["n"],field=r["field"]))
        if best:
            pages.add(key)
            seen.add(best[1]["front"].lower())
            per_source[r["source"]].append(best)
    ranked = []
    for deck in per_source.values():
        for i,(score,draft) in enumerate(sorted(deck,key=lambda item:-item[0])):
            ranked.append((i,-score,draft))
    return [d for _,_,d in sorted(ranked,key=lambda item:item[:2])[:count]]


@router.post("/suggest")
def suggest(bid:str,body:Selection):
    from .server import validate
    with connection() as c:
        validate(c,bid,body.sources)
        rows=c.execute("""select ch.*,p.title,s.name from chunks ch join pages p using(source,n)
             join sources s on s.id=ch.source where s.book=? and s.id in
             (select value from json_each(?)) order by s.rowid,ch.n,ch.rowid""",
             (bid,json.dumps(body.sources))).fetchall()
        existing = [r[0].lower() for r in c.execute("select front from review_cards where book=?",(bid,))]
        return suggestions(retrieval.answer_rows("",rows),existing,body.count)


@router.post("/cards")
def add(bid:str,body:Deck):
    with connection() as c:
        require(c,bid)
        added=0
        for d in body.cards:
            if d.source:
                page=c.execute("""select title from pages p join sources s on p.source=s.id
                                where s.book=? and source=? and n=?""",(bid,d.source,d.n)).fetchone()
                if not page:
                    raise HTTPException(409,"The source page is no longer available in this notebook.")
                if not d.topic:
                    d.topic=page["title"]
            added+=c.execute("""insert or ignore into review_cards
                 (id,book,source,n,field,quote,topic,front,back) values (?,?,?,?,?,?,?,?,?)""",
                 (uuid.uuid4().hex,bid,d.source,d.n,d.field,d.quote,d.topic.strip(),d.front,d.back)).rowcount
        return {"added":added}


def checked(c,bid,cid,version):
    c.execute("begin immediate")
    card=c.execute("select * from review_cards where book=? and id=?",(bid,cid)).fetchone()
    if not card or card["version"]!=version:
        raise HTTPException(409,"This card has changed. Refresh the revision plan.")
    return card


@router.patch("/cards/{cid}")
def edit(bid:str,cid:str,body:Edit):
    with connection() as c:
        checked(c,bid,cid,body.version)
        if body.content:
            d=body.content
            if not c.execute("""update or ignore review_cards set front=?,back=?,topic=?,version=version+1
                              where id=?""",(d.front,d.back,d.topic.strip(),cid)).rowcount:
                raise HTTPException(409,"This card already exists.")
        if body.paused is not None:
            c.execute("update review_cards set paused=?,version=version+1 where id=?",(body.paused,cid))
        return status(c,bid,time.time())


@router.delete("/cards/{cid}")
def remove(bid:str,cid:str):
    with connection() as c:
        require(c,bid)
        c.execute("delete from review_cards where book=? and id=?",(bid,cid))
        return status(c,bid,time.time())


STATE=("due","interval","ease","seen","streak","rating")


def update(c,cid,values):
    c.execute("""update review_cards set due=?,interval=?,ease=?,seen=?,streak=?,rating=?,
               version=version+1 where id=?""",(*[values[k] for k in STATE],cid))


@router.post("/cards/{cid}/rate")
def rate(bid:str,cid:str,body:Review):
    with connection() as c:
        card=checked(c,bid,cid,body.version)
        now=time.time()
        if card["paused"] or effective_due(card,plan(c,bid).exam,now)>now:
            raise HTTPException(409,"This card is not due for review.")
        values=schedule(card,body.grade,now,plan(c,bid).exam)
        previous=json.dumps({k:card[k] for k in STATE})
        c.execute("insert into review_log(card,at,rating,previous) values (?,?,?,?)",
                  (cid,now,body.grade,previous))
        update(c,cid,values)
        return status(c,bid,now)


@router.post("/undo/{event}")
def undo(bid:str,event:int):
    with connection() as c:
        c.execute("begin immediate")
        last=c.execute("""select l.* from review_log l join review_cards r on r.id=l.card
                          where r.book=? order by l.id desc limit 1""",(bid,)).fetchone()
        if not last or last["id"]!=event:
            raise HTTPException(409,"Only the most recent review can be undone.")
        update(c,last["card"],json.loads(last["previous"]))
        c.execute("delete from review_log where id=?",(event,))
        return status(c,bid,time.time())

