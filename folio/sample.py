"""Small original teaching fixtures for the removable example notebook."""
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor


DECKS = {
    "Neural Networks.pptx": [
        ("Unit 1 · Neural networks", "A neural network learns a mapping from inputs to outputs. Layers of neurons combine weighted inputs, add a bias and apply an activation function."),
        ("Activation functions", "ReLU returns the larger of zero and its input. A sigmoid maps a real value to a number between zero and one."),
        ("Backpropagation", "Backpropagation applies the chain rule to compute the gradient of the loss with respect to each weight. Gradient descent then adjusts the weights to reduce loss."),
        ("Training and validation", "Overfitting occurs when training accuracy improves while validation accuracy declines. Dropout randomly disables some activations during training to reduce overfitting.")],
    "CNN Architecture.pptx": [
        ("How a CNN works", "A convolutional neural network (CNN) learns to recognize images by extracting features in stages, from simple edges to complex shapes and objects."),
        ("Convolution", "Filters scan the input image to detect patterns like edges and textures. Each filter produces a feature map."),
        ("Pooling", "Pooling reduces the size of feature maps while keeping the strongest signals. Max pooling selects the largest value in each window."),
        ("Classification", "Fully connected layers use the extracted features to predict a class label. A softmax layer converts scores into class probabilities."),
        ("Weight sharing", "The same filter weights are reused across the image. This reduces the number of learned parameters compared with a fully connected layer.")],
    "RNN & LSTM.pptx": [
        ("Recurrent neural networks", "An RNN processes a sequence one step at a time. A hidden state carries information from earlier inputs to the current step."),
        ("Vanishing gradients", "During backpropagation through time, repeated multiplication by small derivatives can make gradients shrink. This makes it difficult for an RNN to learn long-range dependencies."),
        ("Long short-term memory", "LSTM is a recurrent architecture that uses a cell state and gates to remember information over long sequences. The cell state can provide a path for gradients to flow across many steps."),
        ("LSTM gates", "The forget gate controls what information is retained. The input gate controls new information written to memory. The output gate controls what is exposed as the hidden state.")],
    "Transformers.pdf": [
        ("Self-attention", "Transformers use self-attention to relate tokens in a sequence. Each token combines information from other tokens using attention weights."),
        ("Queries, keys and values", "A query is compared with keys to compute attention scores. Softmax converts the scaled scores into weights for combining the values."),
        ("Positional encoding", "Positional encodings provide information about the order of tokens. Unlike a recurrent network, a Transformer can process input positions in parallel during training.")],
    "Previous Year Questions.pdf": [
        ("Practice paper A", "1. Explain CNN architecture with an example. (10 marks)\n2. Describe the role of LSTM gates. (5 marks)\n3. Define overfitting. (2 marks)"),
        ("Practice paper B", "1. Compare RNN and LSTM. (5 marks)\n2. Explain the role of pooling in a CNN. (5 marks)\n3. Describe self-attention in a Transformer. (10 marks)")]
}


def make_deck(path, items):
    deck = Presentation()
    deck.slide_width = Inches(13.333)
    for i, (title, body) in enumerate(items):
        slide = deck.slides.add_slide(deck.slide_layouts[5])
        for y, text, size, bold, color in [
            (.8, f"DEEP LEARNING     /     {i+1:02}",15,True,"6852D9"),
            (1.7, title,36,True,"212136"),(3.1, body,24,False,"404055")]:
            box = slide.shapes.title if size == 36 else slide.shapes.add_textbox(0,0,1,1)
            box.left, box.top = Inches(.9), Inches(y)
            box.width, box.height = Inches(11.4), Inches(1 if size != 24 else 3.5)
            box.text_frame.word_wrap = True
            box.text = text
            run = box.text_frame.paragraphs[0].runs[0]
            run.font.size, run.font.bold, run.font.color.rgb = Pt(size), bold, RGBColor.from_string(color)
        if title == "LSTM gates":
            slide.notes_slide.notes_text_frame.text = "A forget gate value near zero removes most of the corresponding old memory."
    deck.save(str(path))


def make_pdf(path, pages):
    import textwrap
    def literal(t):
        return t.replace("(",r"\(").replace(")",r"\)")
    objs = ["<< /Type /Catalog /Pages 2 0 R >>",
            "<< /Type /Pages /Kids ["+" ".join(f"{4+i*2} 0 R" for i in range(len(pages)))+f"] /Count {len(pages)} >>",
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    for title, body in pages:
        objs.append("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 490] /Resources << /Font << /F1 3 0 R >> >> /Contents "+str(len(objs)+2)+" 0 R >>")
        lines = [l for p in body.splitlines() for l in textwrap.wrap(p,65)]
        data = f"BT /F1 22 Tf 48 420 Td ({literal(title)}) Tj /F1 15 Tf 25 TL 0 -30 Td "+" ".join(f"T* ({literal(l)}) Tj" for l in lines)+" ET"
        objs.append(f"<< /Length {len(data)} >>\nstream\n{data}\nendstream")
    pdf = "%PDF-1.4\n"
    offsets = []
    for n,obj in enumerate(objs,1):
        offsets.append(len(pdf))
        pdf += f"{n} 0 obj\n{obj}\nendobj\n"
    start = len(pdf)
    pdf += f"xref\n0 {len(objs)+1}\n0000000000 65535 f \n"
    pdf += "".join(f"{offset:010} 00000 n \n" for offset in offsets)
    pdf += f"trailer << /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF"
    path.write_bytes(pdf.encode("ascii"))


def seed(c):
    from .server import DATA, uid, entry, store
    bid, ids = uid(), []
    c.execute("insert into books(id,name,sample) values (?,'Deep Learning',1)", (bid,))
    for name, pages in DECKS.items():
        sid = uid()
        ids.append(sid)
        (DATA/sid).mkdir()
        path = DATA/sid/("original."+name.split(".")[-1])
        (make_pdf if name.endswith(".pdf") else make_deck)(path,pages)
        store(c,bid,sid,name,path)
    parts = [{"text":text.split(". ")[0].rstrip(".")+".","heading":title if i else "",
              "ref":{"source":ids[1],"n":i+1,"field":"text"}}
             for i,(title,text) in enumerate(DECKS["CNN Architecture.pptx"][:4])]
    entry(c,bid,"chat","How does a CNN work?",parts,ids,"Illustrated example")
    entry(c,bid,"note","RNN vs. LSTM",[{"text":"An RNN carries a hidden state through a sequence. An LSTM adds gated memory for longer dependencies. Review the input, forget and output gates before the exam."}])
    entry(c,bid,"note","Neural network basics",[{"text":"A neuron combines weighted inputs and a bias, then applies an activation function.\n\nTraining cycle\n1. Run a forward pass\n2. Compute the loss\n3. Backpropagate gradients\n4. Update weights"}])

