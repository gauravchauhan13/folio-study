from datetime import date,datetime,timedelta

import pytest
from fastapi.testclient import TestClient

from folio import revision as rev, server


@pytest.fixture
def context(tmp_path,monkeypatch):
    monkeypatch.setattr(server,"DATA",tmp_path)
    monkeypatch.setenv("FOLIO_EXTRACT_ONLY","true")
    with TestClient(server.app) as client:
        book=client.get("/api/books").json()["books"][0]
        path="/api/books/"+book["id"]
        sources=[s["id"] for s in client.get(path).json()["sources"]]
        yield client,path+"/revision",sources


def test_grade_intervals_and_exam():
    now=datetime(2026,2,20,9).timestamp()
    card=dict(interval=0,ease=2.3,streak=0,seen=0)
    times=[rev.schedule(card,g,now)["due"]-now for g in rev.GRADES]
    assert times==[300,86400,172800,345600]
    first=rev.schedule(card,"easy",now)
    second=rev.schedule(first,"good",first["due"])
    assert second["interval"]>first["interval"]
    assert rev.schedule(second,"again",second["due"])["streak"]==0
    assert rev.effective_due(first,date(2026,2,22),now)==datetime(2026,2,21).timestamp()
    assert rev.effective_due(first,None,now)==first["due"]


def test_create_review_undo_and_cascade(context):
    client,base,sources=context
    chosen=sources[1:3]
    cards=client.post(base+"/suggest",json={"sources":chosen,"count":10}).json()
    assert {d["source"] for d in cards}==set(chosen)
    assert client.post(base+"/cards",json={"cards":cards}).json()["added"]==len(cards)
    assert client.post(base+"/cards",json={"cards":cards}).json()["added"]==0
    result=client.put(base+"/plan",json={"goal":3,"exam":str(date.today()+timedelta(days=6))}).json()
    assert result["plan"]["goal"]==3
    card=result["cards"][0]
    url=base+"/cards/"+card["id"]+"/rate"
    body={"version":0,"grade":"again"}
    result=client.post(url,json=body).json()
    assert result["streak"]==1 and result["history"][-1]==1
    assert result["cards"][0]["due"]==result["now"]+300
    assert client.post(url,json=body).status_code==409
    assert client.post(url,json=dict(body,version=1)).status_code==409
    event=str(result["last"]["id"])
    result=client.post(base+"/undo/"+event).json()
    assert result["history"][-1]==0 and result["cards"][0]["seen"]==0
    assert client.post(base+"/undo/"+event).status_code==409
    assert client.post(url,json={"version":2,"grade":"good"}).is_success
    assert client.delete("/api/sources/"+card["source"]).is_success
    result=client.get(base).json()
    assert result["last"] is None and all(c["source"]!=card["source"] for c in result["cards"])


def test_manual_card_and_scope(context):
    client,base,sources=context
    other=client.post("/api/books",json={"name":"Other"}).json()["id"]
    other="/api/books/"+other+"/revision"
    card={"front":"What is 3 times 4?","back":"12"}
    assert client.post(other+"/cards",json={"cards":[card,dict(card,source=sources[0],n=1)]}).status_code==409
    assert not client.get(other).json()["cards"]
    assert client.post(base+"/cards",json={"cards":[card]}).json()["added"]==1
    cid=client.get(base).json()["cards"][0]["id"]
    assert client.patch(other+"/cards/"+cid,json={"version":0,"paused":True}).status_code==409
    assert client.patch(base+"/cards/"+cid,json={"version":0,"paused":True}).is_success
    assert client.post(base+"/cards/"+cid+"/rate",json={"grade":"easy","version":1}).status_code==409
    assert client.delete(base+"/cards/"+cid).json()["cards"]==[]

