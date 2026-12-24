import io

import pytest
from fastapi.testclient import TestClient
from pptx import Presentation
from pptx.util import Inches
from PIL import Image

from folio import server, retrieval, documents
from folio.sample import make_pdf


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    server.DATA = tmp_path_factory.mktemp("folio")
    with TestClient(server.app) as client:
        yield client


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    monkeypatch.setenv("FOLIO_EXTRACT_ONLY", "true")


def sample(client):
    book = client.get("/api/books").json()["books"][0]
    return client.get("/api/books/"+book["id"]).json()


def study(client, book, ids, question, action="chat"):
    return client.post("/api/books/"+book["id"]+"/study/"+action,
                       json={"question":question, "sources":ids})


def test_scope_and_rank(client):
    b = sample(client)
    ids = [s["id"] for s in b["sources"]]
    out = study(client,b,ids,"What are LSTM gates?").json()
    assert out["parts"][0]["ref"]["source"] == ids[2]
    assert study(client,b,ids[:1],"What are LSTM gates?").json()["mode"]=="No match"
    assert study(client,b,ids,"Describe the citric acid cycle").json()["mode"]=="No match"
    q = "Explain CNN architecture for a 10-mark exam question."
    assert study(client,b,[ids[-1]],q).json()["mode"]=="No match"
    assert {p["ref"]["source"] for p in study(client,b,ids,q).json()["parts"]}=={ids[1]}
    out = study(client,b,ids,"Compare CNN, RNN and Transformers").json()
    assert len({p["ref"]["source"] for p in out["parts"]}) == 3
    assert study(client,b,ids,"Summarize Unit 7").json()["parts"][0].get("ref") is None
    other = client.post("/api/books",json={"name":"Private"}).json()
    assert study(client,other,ids,"CNN").status_code==409


def test_parser_assets_and_notes(tmp_path):
    deck=Presentation()
    slide=deck.slides.add_slide(deck.slide_layouts[5])
    slide.shapes.title.text="Table"
    table=slide.shapes.add_table(2,2,0,0,Inches(5), Inches(1)).table
    table.cell(0,0).text="Animals"
    table.cell(0,1).text="Penguins"
    group=slide.shapes.add_group_shape()
    group.shapes.add_textbox(0,0,Inches(1),Inches(1)).text="Grouped text"
    slide.notes_slide.notes_text_frame.text="Speaker context"
    img=io.BytesIO()
    Image.new("RGB",(50,50)).save(img,format="PNG")
    slide=deck.slides.add_slide(deck.slide_layouts[6])
    slide.shapes.add_picture(img,0,0)
    deck.save(tmp_path/"deck.pptx")
    pages,_=documents.extract(tmp_path/"deck.pptx")
    assert "Animals | Penguins" in pages[0]["text"]
    assert "Grouped text" in pages[0]["text"]
    assert pages[0]["notes"]=="Speaker context"
    assert not pages[1]["text"] and (tmp_path/pages[1]["boxes"][0]["image"]).exists()


def test_real_upload_and_cleanup(client,tmp_path):
    b=client.post("/api/books",json={"name":"New"}).json()
    path=tmp_path/"test.pdf"
    make_pdf(path,[("First","A long first passage describes reflection of light."),
                   ("Last","A prism splits white light into a spectrum of colors.")])
    url="/api/books/"+b["id"]
    assert client.post(url+"/sources",files={"file":("bad.pptx",b"bad")}).status_code==422
    sid=client.post(url+"/sources",files={"file":("study.pdf",path.read_bytes())}).json()["id"]
    assert client.get(f"/api/sources/{sid}/image/2").content.startswith(b"\x89PNG")
    assert client.get(f"/api/sources/{sid}/pages/2").json()["title"]=="Last"
    result=study(client,b,[sid],"prism").json()
    assert result["parts"][0]["ref"]["n"]==2
    result=study(client,b,[sid],"","summary").json()
    assert [p["ref"]["n"] for p in result["parts"]]==[1,2]
    assert client.delete("/api/sources/"+sid).status_code==200
    assert not (server.DATA/sid).exists()
    assert client.get(url).json()["entries"]==[]


def test_invalid_claims(monkeypatch):
    class Fake:
        def create_chat_completion(self, **kwargs):
            return {"choices":[{"message":{"content":
                "[8] A fake source\n[1] The model uses 980 weights.\n[1] Cells transform energy.\n[1] The model uses weights."}}]}
    monkeypatch.setattr(retrieval,"llm",Fake)
    parts=retrieval.generate("model",[{"source":"id","body":"The model uses weights.","field":"text","n":1}])
    assert [p["text"] for p in parts]==["The model uses weights."]


def test_units_and_exam_modes(client):
    b = sample(client)
    src = b["sources"][1]["id"]
    assert client.patch("/api/sources/"+src,json={"unit":"Unit 3"}).is_success
    scope = [s["id"] for s in b["sources"]]
    assert {p["ref"]["source"] for p in study(client,b,scope,"Summarize Unit 3").json()["parts"]} == {src}
    for marks in [2,5,10,15]:
        answer = client.post("/api/books/"+b["id"]+"/study/chat",json={
            "sources":scope,"marks":marks,"question":"Explain CNN architecture"}).json()
        assert str(marks) in answer["mode"]
        assert {p["ref"]["source"] for p in answer["parts"]} == {src}
    unrelated = next(s for s in b["sources"] if s["name"].startswith("RNN"))
    assert not study(client,b,[unrelated["id"]],"Explain CNN architecture").json()["parts"][0].get("ref")
    assert client.put("/api/model",json={"name":"unknown.gguf"}).status_code==400
    assert client.put("/api/model",json={"name":"Excerpts only"}).is_success


def test_office_math_and_formula_sources():
    import xml.etree.ElementTree as ET
    expression = ET.fromstring("<oMath><r><t>p=</t></r><f><num><t>a</t></num><den><t>b</t></den></f></oMath>")
    latex = documents.equation(expression)
    assert latex == r"p=\frac{a}{b}"
    row = dict(title="Probability",body="$"+latex+"$\nThis expression is a ratio.",
               n=4,source="lecture",field="text",vec=retrieval.encode([latex])[0].tobytes())
    parts = retrieval.formulas([row])
    assert parts[0]["text"]==latex
    assert parts[0]["ref"]["n"]==4 and parts[0]["context"]=="This expression is a ratio."

