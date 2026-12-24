# Folio

A single-user, on-device study notebook. React and TypeScript provide the interface. FastAPI extracts and indexes presentations and PDFs. SQLite stores notebooks, slide-level chunks, 384-dimensional vectors, citations, notes and chat history. The browser only talks to the local app.

## Start in the prepared Windows workspace

Double-click **start.cmd** or run it from PowerShell. Open [Folio](http://127.0.0.1:8765). If an instance is already running, use that link. Keep the terminal open while studying. Stop with Ctrl+C.

Open the Deep Learning dropdown and choose **New notebook**. Add a PPTX, PPT or PDF, wait for indexing, and choose the checkboxes that define your question's scope. Click a numbered citation to return to the slide, extracted text or speaker notes. Use the viewer's download button for the exact original file.

New installations start with a removable Deep Learning example. Its opening exchange and CNN diagram are prewritten. Both practice papers are fictional. A notebook with personal uploads is treated as a personal notebook. Deleting a notebook removes all its files, answers and notes.

## V3 daily revision

Open [Revision](http://127.0.0.1:8765/#revision) for the current notebook. Set a daily goal and optional exam date under **Study plan**. The default is 15 ratings a day. The plan, cards and review history stay in the local notebook database.

1. Choose source checkboxes in the workspace. **Build my deck** or **Add cards** suggests editable fill-in-the-blank cards from readable source sentences. Suggestions rotate among files, avoid recognizable past papers and retain the page reference. Review the wording and click **Add to revision**. You can also import an existing flashcard or quiz set, or write your own card.
2. **Start review** prioritizes difficult cards that are due, then other due cards, then new material. It uses all active cards in this notebook, regardless of the current chat selection. The daily target sets the session size. You may continue beyond it.
3. Recall the answer, press Space to reveal it, and rate it with keys 1–4. Again schedules a five-minute retry. For new cards Hard, Good and Easy start at one, two and four days. Subsequent ratings adjust intervals using a per-card multiplier. A selected exam date brings later reviews forward when a final pre-exam review is possible. The displayed interval includes that adjustment.
4. Use **Undo rating** in the same session to correct a mistake. **Practice** shows answers without changing schedules or completion counts. A streak counts consecutive local calendar days with a scheduled rating. The forecast excludes cards you have never reviewed.
5. **All cards** supports searching, filtering by source or unit, editing, pausing, resuming and deleting. Deleting a card also deletes its rating history. Removing a source removes the cards derived from it. Editing a card keeps its prior schedule.

The dashboard reports self-rated recall and searchable page coverage separately. It cannot establish mastery of a subject. Screenshots in this project use temporary example data.

## V2 study workflows

- Open [Library](http://127.0.0.1:8765/#library) to filter notebooks by semester or subject. Use Notebook settings → Edit notebook details to set those labels. The folder button beside Sources assigns files to units. Check a unit to include all of its sources.
- Open a citation to see its passage, the page preview and a searchable title outline. The Extracted text or Speaker notes tab highlights exact matches. Legacy answers may have only a paraphrase, which cannot be highlighted verbatim.
- Change Chat in the composer to an exam length of 2, 5, 10 or 15 marks. These are practice formats. The app reduces the answer length when evidence is limited. It does not grade against a university marking scheme.
- Choose Mind map in Studio to explore semantic groups of pages. Select a branch and then a leaf to inspect the cited excerpt. Formula sheet detects mathematical expressions in extracted text, groups related expressions by embedding similarity and includes nearby text. Always check the original notation. Some native Office formulas can be read on new imports. Image-only formulas and complex math structures can be missed.
- Notes and answers support Markdown, tables and dollar-delimited LaTeX. Open a note, generated study document or the download icon under a chat response for Markdown, Word, or Print / PDF. Choose Save as PDF in the print dialog. Word and Markdown retain mathematical source text. Print uses rendered math.
- Notebook settings → Answer model changes the local model for the entire app. Use Excerpts only, the bundled Qwen model, or an optional larger instruction-tuned GGUF compatible with the installed llama.cpp runtime. Place trusted weights with a suitable chat template in `.models`, refresh and select the file. The app loads one model at a time. Larger models require more memory and may take longer on CPU.

## Set up a clean checkout

Use Python 3.12, uv, curl, Node 22.17+ and npm. The following commands are for PowerShell from the project folder.

```powershell
uv venv .venv --python 3.12
uv pip install -r requirements.txt
uv pip install --only-binary llama-cpp-python --index https://abetlen.github.io/llama-cpp-python/whl/cpu llama-cpp-python==0.3.2
.venv\Scripts\python.exe download_models.py
npm.cmd ci
npm.cmd run build
.\start.cmd
```

The downloader verifies weights with SHA-256. Rerun it after interrupted transfers. It needs a few GB of free disk space during assembly. For a lighter installation skip the llama-cpp-python command and add `--embed-only` to the downloader. To force excerpts even when Qwen is installed, set `$env:FOLIO_EXTRACT_ONLY='1'` before starting.

- [MiniLM quantized ONNX](https://huggingface.co/Xenova/all-MiniLM-L6-v2) embeds chunks locally. Hybrid ranking combines cosine similarity, inverse-frequency term overlap and title matches. A local [MS MARCO cross-encoder](https://huggingface.co/Xenova/ms-marco-MiniLM-L-6-v2) reranks up to 18 candidates. Existing installations can add the reranker by running the downloader with `--embed-only`.
- [Qwen2.5 1.5B Instruct GGUF](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) generates answers locally on CPU. The first request loads the model. Generated lines must point to a retrieved block and pass term and numeric checks. Unusable output falls back to labeled excerpts. The model can still make factual mistakes. Verify citations.
- Full summaries pick highlights across readable pages and optionally add a generated overview of representative passages. The study guide collects source text. Comparisons present excerpts by topic. Quizzes and flashcards use fill-in-the-blank prompts. These tools work without the language model.
- Scanned text, diagrams and equations embedded as pictures are outside the search index. Previewed PowerPoint geometry is approximate. Legacy PPT uses LibreOffice if `soffice` is on PATH or `FOLIO_SOFFICE` points to the executable. Otherwise Folio attempts a text outline. Convert older files to PPTX if text is missing. Unit summaries use explicit unit labels in filenames or page titles.
- Source limits are 50 MB and 300 pages per upload, 2,000 pages per notebook. Keep the app open while a file is indexing. Data is stored unencrypted in `.study` unless `FOLIO_DATA` is set. Deleting a file also removes dependent answers and generated material. Back up this folder with the app stopped.
- This is a local MVP for trusted personal files. There are no remote accounts, isolated worker processes or multi-user permissions. Keep the service on loopback. See [the roadmap](STUDY_PLATFORM_PLAN.md) for production goals.

## Development and checks

Start the API with `start.cmd` and run `npm.cmd run dev` for Vite with an API proxy. Rebuild after frontend changes. Restart the API after Python changes. The browser test creates and removes its own temporary database, using installed Chrome by default.

```powershell
.venv\Scripts\python.exe -m pytest -q --basetemp=.test-tmp
npm.cmd run build
npm.cmd run test:ui
```

