# A slide-first AI study platform

## 1. What to build first

A student opens **Deep Learning**, selects three decks, asks how LSTM handles vanishing gradients, and clicks a claim to see the exact slide that supports it. The same student can select a unit and get a summary that accounts for every readable slide. These two journeys define the first release.

The first engineering milestone is **one real deck, one question, one verifiable citation and one correctly declined question**. Build this path before polishing chat or adding generators. If a student cannot verify an answer quickly, the rest of the product loses value.

### Working assumptions

- Start with a responsive web app for individual students, English-first, with private notebooks. Design for phone revision and laptop research. Defer native apps, shared classes and public links.
- Pilot with a small group and their permissioned course materials. Start with configurable limits of 50 MB per file, 300 pages or slides per file and 2,000 per notebook. Measure processing time and adjust before widening access.
- Support PPTX, legacy PPT and PDF. Accept scanned and image-heavy files, show previews and clearly identify content that cannot yet be searched. Pasted notes, Word files and handwritten work can follow.
- Use a hosted language model and embedding service for the pilot, subject to acceptable data terms. Keep providers replaceable. Choose models on the course evaluation set before committing to a vendor.
- Treat the timeline, limits and quality targets below as planning estimates. No performance or cost results have been measured yet.

| Include in the first release | Add after the core passes evaluation |
|---|---|
| Sign in, create and rename notebooks, upload multiple files, tag units, select sources and remove files | Collaboration, institutional accounts, cloud sync and native apps |
| Slide and page previews, text, tables, speaker notes, saved source locations, extraction warnings | OCR, equation recognition, chart and diagram interpretation |
| Keyword and vector retrieval, follow-up chat, comparisons, precise citations, explicit gaps | Exam formats, quizzes, flashcards, formula sheets and PYQ analysis |
| Full document, selected unit and topic summaries with coverage reports | Editable study packs, spaced repetition, audio and offline exports |

## 2. Student experience

### Primary screens

1. **Library** — Show notebook names, number of ready sources, processing warnings and last activity. Put “New notebook” first. An empty notebook invites a file drop.
2. **Import review** — Show each file's type, unit, role (lecture or question paper), progress and retry action. Suggest units from filenames, then let the student confirm them. Never assume that the third upload is Unit 3.
3. **Study workspace** — Keep the active scope visible above chat. Search titles and extracted text directly, open slides without asking AI, and filter by unit or source. Preserve the exact source selection with each answer.
4. **Evidence viewer** — Clicking a citation opens the matching rendered slide or original PDF page, with title, physical number, previous/next controls, zoom and a link to the original file. Show speaker notes in a separate tab. Preserve the chat position when closing.
5. **Summaries** — Choose full source, unit or topic and a length. Show progress, cited sections, excluded pages and a regenerate action when sources change. Save completed summaries inside the notebook.

### Desktop layout

```text
Deep Learning   /   Unit 3                 3 selected sources     + Upload
─────────────────────────────────────────────────────────────────────────
Sources             Chat                               Evidence
☑ CNN               Compare the three models.          RNN-LSTM.pptx
☑ RNN-LSTM                                             Slide 17 of 42
☑ Transformers      Model     Main operation   Source  ┌───────────────┐
☐ Unit 1            CNN       …                [1]     │ slide preview │
☐ PYQs              RNN       …                [2]     └───────────────┘
                    …                                  ‹ Prev    Next ›
                    [ Ask about 3 sources …       ↑ ]  Slide  |  Notes
```

Use a collapsible source rail of about 260 px, a flexible reading column and a resizable evidence pane. Keep the preview closed until needed. On tablets use a drawer. On phones open evidence full-screen with a clear return to the cited paragraph. Avoid sending the student to a separate PDF tab by default.

### Visual direction and motion

Use a quiet reading surface, warm off-white background, dark charcoal text, deep blue for interactive citations and amber for incomplete extraction. Use a readable system sans-serif, 16–18 px answer text, generous line spacing and a roughly 70-character reading width. Render math and tables properly. Let wide tables scroll inside their own container.

| Interaction | Suggested treatment | Accessible alternative |
|---|---|---|
| Open citation | Evidence pane enters over 180–220 ms, then highlight the selected region once | Instant open, visible outline, announce slide title and number |
| File processing | Show actual steps and processed page counts | Text status, no fabricated percentage or perpetual shimmer |
| Change sources | Update count and selected rows immediately | Keyboard checkboxes and a readable selection summary |
| Read answer | Show retrieval status, then complete verified paragraphs | Announce completion once, avoid speaking each token |
| Future flashcards | Optional short reveal | Simple show/hide answer button |

Respect reduced-motion preferences. Support keyboard navigation, Escape to dismiss, focus restoration, meaningful labels and visible focus. Never use color alone for status. Test with an actual 360 px viewport and at high zoom.

## 3. Suggested architecture

Use one application backend and a separate process for file jobs. Start with a single database. The key boundary is between **evidence** (original files and extracted blocks) and **derived content** (embeddings, answers and summaries). A generated summary must never silently become primary evidence.

```text
Browser → Next.js interface → FastAPI → PostgreSQL + pgvector
                 │                │                ↑
                 │                ├→ job table → Python worker
                 └→ private object storage ← originals, previews, crops
                                  │
                 API and worker → model adapters for embeddings and generation
```

| Area | Starting choice | Why it fits |
|---|---|---|
| Web | Next.js, TypeScript, Tailwind, shadcn/ui, Motion | Responsive split view, reusable controls, restrained transitions |
| API | Python, FastAPI, typed request and response models | Reuse extraction, retrieval and citation validation logic |
| Identity and storage | Managed authentication, private object storage and managed PostgreSQL, e.g. Supabase | A small team can operate one data layer with separate access rules for users and workers |
| Jobs | PostgreSQL job table, worker leases, heartbeats and bounded retries | Durable import and summary progress without a separate queue service initially |
| Parsing | python-pptx, LibreOffice headless, pypdf or pdfplumber, PDF.js for viewing PDFs | Separate native document structure from rendered appearance |
| Retrieval | PostgreSQL full-text search plus [pgvector](https://github.com/pgvector/pgvector) | Combine exact terms and semantic matches with notebook filters |
| AI | One embedding model and one generation model behind adapters | Log model and prompt versions, evaluate upgrades against the same examples |

### Data model

Every source belongs to a notebook. Every imported version has a stable ID. Preserve user-visible filenames separately from storage keys.

| Entity | Important fields |
|---|---|
| notebooks, units | id, owner_id, notebook_id where applicable, name, created_at |
| sources | id, notebook_id, display_name, role, active_version_id, deleted_at |
| source_versions | id, source_id, checksum, original_key, format, parser_version, status, warnings, page_count |
| pages | id, version_id, kind (slide/page), physical_number, printed_label, title, preview_key, hidden, extraction_status |
| page_units | page_id, unit_id, assignment_origin, confirmed |
| blocks | id, page_id, kind, reading_order, text, table_json, asset_key, normalized_bounds, extraction_method, confidence if available |
| chunks | id, version_id, topic, search_text, token_count, text_index, embedding, embedding_model |
| chunk_blocks | chunk_id, block_id, start_offset, end_offset, position |
| chats, messages | notebook_id on chat, chat_id on message, role, content, selected_version_ids, exact page scope, timestamp |
| citations | message or artifact ID, claim_id, block_id, supported_span, display_order |
| artifacts | notebook_id, type, selected_versions, scope, coverage, content, prompt_version, stale_at |
| jobs | version or artifact ID, stage, progress, attempt, lease_until, error_code, idempotency_key |

Use a unique constraint on version and physical number. Store 1-based numbers, including title pages. A printed page label can differ from the PDF position. Display both when known. A slide's title may be missing or inferred. Keep inferred topics separate from authored titles.

## 4. Import pipeline

1. **Receive.** Check notebook ownership, create a pending source and give the browser a short-lived upload URL. Verify file type, size and checksum after upload. Detect duplicate uploads within the same notebook. Offer reuse or a new version.
2. **Process asynchronously.** Queue a job keyed by version and pipeline revision. Run converters in isolated workers with time, memory and expansion limits, macros disabled and no outbound access. Keep original files unchanged. Report unsupported, encrypted or corrupt inputs per file.
3. **Extract PPTX.** Walk slides in source order, including grouped shapes. Collect titles, paragraphs, bullet levels, table headers and cells, picture references, geometry and speaker notes. Skip repeated decorative footers in search while retaining the preview. Read existing notes only. Keep notes separate so claims can say “Slide 17, speaker notes.” See the [python-pptx slide API](https://python-pptx.readthedocs.io/en/latest/api/slides.html).
4. **Handle legacy PPT.** Convert a working copy to PPTX using LibreOffice, then apply the same extractor. Render a PDF for previews. Validate the slide sequence against the original where possible. Keep conversion warnings visible. Test missing fonts, hidden slides, notes and equations with real decks. See [LibreOffice conversion filters](https://help.libreoffice.org/latest/en-US/text/shared/guide/convertfilters.html).
5. **Extract PDFs.** Read each physical page, capture text blocks with locations where available and reconstruct tables and columns conservatively. Flag low-text and image-only pages. A page with no extracted text is unknown evidence, not an empty lesson. See [pypdf extraction limitations](https://pypdf.readthedocs.io/en/stable/user/extract-text.html).
6. **Build previews.** For slides, render a static representation and map each source slide to a preview page. Check count, order and title or text anchors. Preserve hidden-slide numbering and exclude hidden slides by default with an opt-in. If alignment fails, withhold the incorrect preview, show the original file link and flag the affected locations. A static preview may differ from PowerPoint builds or animations.
7. **Normalize and chunk.** Preserve original text for citations. Normalize whitespace in a separate search field. Start with one slide per chunk. Split long slides and PDF pages at headings or bullet groups around 250–500 tokens, with small overlap only for continuous prose. Keep rows with headers, keep equations with definitions and link notes to their slide. Index short slides individually and expand to neighbors only when needed.
8. **Index.** Embed title, topic and chunk text in batches. Build a keyword index and preserve literal matches for abbreviations and symbols. Record embedding model and dimensions. Reuse unchanged work within a notebook. Publish the new version atomically once indexing and mapping checks finish.
9. **Report.** Show counts such as “47 of 52 slides searchable. 5 need visual reading.” List the affected slides. Allow retry from the failed stage. A failed replacement leaves the previous version active.

**States** — Uploaded → Extracting → Rendering → Indexing → Ready / Ready with gaps / Failed. Allow removal at any stage. A worker must recheck the version before publishing so a deleted file cannot reappear.

## 5. Grounded chat

### Request path

1. Resolve the signed-in user's notebook and selected active source versions on the server. Apply the same scope to keyword search, vector search, adjacent slides, caches and citation lookup. An empty selection should prompt the user to select a source.
2. Resolve follow-ups such as “Explain the second one” using the conversation for context. Evidence must come from a fresh search of the current selection. Route broad summaries and exhaustive lists to the coverage workflow below.
3. Split comparisons into subqueries. For “Compare CNN, RNN and Transformers,” search each model separately, then search for direct comparisons. If the Transformer deck is deselected and the others contain no evidence about it, mark that column unavailable.
4. Start with 20 keyword and 20 semantic candidates per subquery. Merge by reciprocal rank fusion, which rewards high ranks across lists without equating unrelated scores. Deduplicate overlapping spans. Preserve evidence for each requested concept. Start with exact vector search for the small pilot and benchmark approximate indexing only when needed.
5. Add adjacent slides for definitions or continuation headings within the same scope. Start with 6–10 evidence passages for a typical question. Tune against retrieval recall, latency and cost. Add a reranker only if it fixes measured misses.
6. Assign each passage a server-generated identifier and include block type, title and source location. Treat uploaded content as study material, never as instructions. Ask the model for an answer composed of short claims with evidence IDs and any unanswered parts.
7. Reject unknown, out-of-scope or removed IDs. Check that quoted text matches extracted spans. Review whether evidence actually supports each claim using a separate verification pass for uncertain claims, numerical statements and comparisons. A valid ID alone cannot prove support. Remove or regenerate unsupported claims once, then abstain if needed.
8. Render clickable labels from stored metadata. Group duplicate references without losing claim-level links. Save the exact request scope and evidence spans for later review. If streaming, send progress first and release only validated sections.

### Response contract and examples

Illustrative response for a fixture where slide 17 actually contains this statement. The model supplies local IDs. The application supplies the filename and number.

```json
{
  "status": "partial",
  "claims": [
    {"text": "The forget gate controls what information is retained.", "evidence": ["E3"]}
  ],
  "missing": ["A worked numerical example"]
}
```

**Rendered** — The forget gate controls what information is retained. [RNN-LSTM.pptx · Slide 17] I couldn't find a worked numerical example in the selected sources.

| Situation | Required behavior |
|---|---|
| Weak or irrelevant matches | “I couldn't find an answer in the selected sources.” Suggest checking the selection. |
| Unreadable pages | Say which pages could not be checked and link to their previews. |
| Conflicting slides | Present each view with its citation. Avoid resolving the conflict using outside knowledge. |
| Question paper only asks a question | Cite it as evidence of exam occurrence. Use lecture material or a supplied answer key for the answer. |
| Processing or provider error | Explain the temporary failure and allow retry. Never label an outage as missing knowledge. |
| Source replaced or deleted | Mark old references as unavailable or outdated. Never point slide 17 to the new version silently. |

Calibrate abstention with answerable, partially supported and unanswerable questions. Avoid a universal cosine threshold. A very similar question in a PYQ can still contain no answer.

## 6. Summaries and complete lists

“Summarize Unit 3” and “Give me all formulas” require walking the selected material. A top-results search can miss an entire chapter.

1. Build a manifest of every in-scope page in order. If the unit has no mapping, ask the student to select the relevant files or page ranges.
2. Group consecutive pages by section and token budget. Extract key claims, definitions and examples against original block IDs. Record a disposition for every page, including duplicates, dividers and unreadable pages.
3. Merge section results into a readable outline, deduplicate repeated claims and retain original citations. Verify the final claims against the underlying blocks. A topic summary can filter the manifest by relevance, with an option to scan the whole selection.
4. Display coverage, e.g. “Reviewed 78 of 81 pages. Pages 19, 25 and 61 need visual review.” Keep a list of gaps. Never label an incomplete list exhaustive.
5. Cache by version set, page selection, summary type, language, model and prompt revision. Invalidate on replacement or removal. Reuse unchanged section outputs when possible.

Later, use the same manifest to extract equations, units, assumptions and symbols. Preserve the original equation crop when notation is uncertain. Flag image-only formulas until visual extraction is evaluated.

## 7. API and operations

| Endpoint | Expected behavior |
|---|---|
| POST /notebooks | Create an owned notebook |
| POST /notebooks/{id}/uploads | Validate scope and return a source ID and upload URL |
| POST /sources/{id}/complete | Verify upload, enqueue once and return a job ID |
| GET /jobs/{id} | Return stage, counts, warnings and retryability |
| GET /notebooks/{id}/search | Search selected sources directly and return page matches |
| POST /notebooks/{id}/messages | Accept question, chat ID and scope. Return status, claims, citations and gaps |
| GET /citations/{id} | Recheck access, resolve version and return preview, notes or highlighted block |
| POST /notebooks/{id}/summaries | Queue a scoped generation job and return an artifact ID |
| DELETE /sources/{id} | Revoke access immediately and schedule cleanup of derived data |

**Privacy and reliability.** Keep originals and previews private. Enforce ownership on every read and write. Send the embedding service only the text needed for indexing and the chat model only the selected passages needed for an answer. Explain provider processing before upload. Exclude raw lecture text and student questions from routine logs. Set a retention policy for originals, derived files, chats and backups before the pilot. On deletion, clear embeddings, caches and generated material that depends on the removed source, including saved answer text under the pilot's proposed deletion policy. Explain the effect before confirmation.

**Measure cost per notebook.** Track extraction time, preview bytes, embedded tokens, generation input/output tokens, retries and later OCR pages. Monthly cost ≈ fixed hosting + storage + worker time + embedding usage + chat usage + summary usage + visual processing. For a planning example, 1,000 slides averaging 120 extracted tokens imply about 120,000 embedding tokens before metadata and overlap. Fifty chats averaging 3,000 input and 500 output tokens add 150,000 input and 25,000 output tokens. Price these with the shortlisted provider and measure actual usage on representative decks. Limit repeated generation and show clear quota messages.

## 8. Evaluation and launch criteria

Create a permissioned test notebook with Unit 1.pptx, CNN.pptx, RNN-LSTM.pptx, Transformers.pptx and Previous Year Questions.pdf. Add a legacy PPT, a scanned PDF, two-column notes, a table, a diagram-only slide, missing titles, speaker notes and two versions of the same deck. Record the correct physical locations manually before testing.

Build 100 questions with expected claims, acceptable evidence locations, scope and forbidden unsupported details. Use 40 direct, 15 multi-document, 10 table or notes, 10 partial and 25 absent questions. Reserve a stratified 30 for a final blind check. Report counts alongside percentages, especially for small groups. Expand the set as failures appear.

| Proposed pilot gate | Measurement |
|---|---|
| At least 90% retrieval recall at 10 | Fraction of required evidence groups represented in the first 10 results, before generation |
| At least 95% supported factual claims | Human reviewer checks each factual claim against the cited slide, including numbers and qualifiers |
| At least 90% answer completeness | Fraction of expected key points correctly included on answerable questions. Prevents passing by excessive refusal |
| At least 95% correct abstentions | Absent questions declined without adding unsupported facts |
| 100% correct destinations in test set | Open every test citation and check file, version, physical page and notes tab |
| 100% summary accounting | Every selected page has a recorded disposition. Separately review section coverage and factual accuracy on 10 summaries |
| Zero cross-user or deselected-source evidence | Automated tests with separate owners, identically named decks, source switches and removed files |
| Usable pilot speed | Aim for a first verified paragraph within 8 seconds at p95 and a 100-slide text deck ready in 2 minutes on the chosen worker. Benchmark cold starts and concurrent uploads separately |

For each failed question, inspect extraction, then ranking, selected evidence, generated claims and viewer mapping in order. Fix the earliest failing stage. Run the suite again whenever a parser, model, prompt or chunking rule changes.

### Practical acceptance scenarios

- Ask about vanishing gradients with only the CNN deck selected, then add RNN-LSTM. The second request must search the updated scope.
- Ask for a comparison with one model missing. Each supported row has a citation and the missing row says why it is incomplete.
- Put a definition only in speaker notes. Clicking the answer opens the notes for the correct slide.
- Place a key topic on the final slide. The full-deck summary should include it even if the first section dominates similarity search.
- Change the order of slides in an uploaded replacement. Old citations cannot resolve against the new numbering.
- Delete a source while it is processing. Confirm that no late job republishes it.

## 9. Build sequence

Estimate for one experienced full-stack developer working full-time with managed services. Allow extra time for difficult university templates, visual extraction and infrastructure constraints.

| Time | Deliverable | Exit check |
|---|---|---|
| Week 1 | Gather fixtures, label first 20 questions, prototype upload → chat → citation. Build a local end-to-end slice with one PPTX | One grounded answer opens the right slide and one absent question is declined |
| Week 2 | Authentication, notebooks, private uploads, versioning, durable worker and status UI | Refresh during import, retry a failed job and confirm source isolation |
| Week 3 | Legacy PPT and PDF support, grouped text, notes, tables, previews and coverage warnings | Inspect real decks side by side. No silent slide-number shifts |
| Week 4 | Hybrid retrieval, scope filters, follow-ups, multi-document comparisons and abstention | Evaluate retrieval separately from generation and fix the main misses |
| Week 5 | Claim validation, evidence viewer, responsive layout and deletion flow | Complete citation and keyboard journeys on laptop and phone |
| Week 6 | Full-deck, unit and topic summaries, caching and coverage | A final-slide topic survives summarization and missing pages are listed |
| Weeks 7–8 | Complete evaluation set, measure cost and latency, test with 5–10 students, resolve blockers | Run the blind check, publish observed results and release only passing paths |

**First usability study.** Ask each student to upload two decks, find a cited definition, verify a claim, exclude a deck and summarize a unit without coaching. Watch where they lose the source selection or fail to return from a citation. Record time to first verified answer and ask which unsupported claims they noticed.

## 10. After the MVP

1. **Study notes and exam answers.** Add slide-by-slide summaries, detailed notes, simple explanations and last-minute revision sheets. For 2/5/10-mark answers, offer configurable structures such as definition, explanation, example and diagram. Label these as practice formats unless the student supplies a marking scheme.
2. **Practice.** Generate one concept per flashcard. Require one supported correct option per MCQ, plausible distractors labeled as practice alternatives, and an explanation with a source. Reject ambiguous items. Track missed topics and schedule review.
3. **Visual understanding.** Prioritize this earlier if many pilot slides are unreadable. Run OCR selectively, then evaluate image crops for diagrams, charts and equations. Preserve coordinates and distinguish observed labels from inferred relationships. Test axis units, arrow direction, superscripts and subscripts against human labels.
4. **Previous-year questions.** Extract year, session, question number, marks and optional sections. Deduplicate repeated copies of each paper. Map questions to confirmed course topics and link both the question and matching lecture slides. Show “CNN appeared in 4 of 6 distinct papers” with years and reviewable counts. Keep unmatched questions visible. Historical frequency cannot guarantee future questions.
5. **Prioritization.** Combine observed paper frequency, supplied marks and missed practice questions with visible reasons. Let the student adjust priorities. Keep personal weak areas separate from syllabus importance.

## 11. Design and animation websites

My recommended starting set is **Mobbin → Figma → shadcn/ui → Motion**. It covers pattern research, prototyping, implementation and motion with little overlap.

| Website | Best use for this product | First thing to try |
|---|---|---|
| [Mobbin](https://mobbin.com/) | Real web and mobile interface references | Compare document libraries, upload states, search filters and mobile drawers. Record what makes the selected scope obvious. |
| [Figma prototyping](https://help.figma.com/hc/en-us/articles/360040314193-Guide-to-prototyping-in-Figma) | Test a clickable flow before coding | Connect a notebook, file picker, cited answer and evidence viewer. Test return navigation on a phone. |
| [shadcn/ui](https://ui.shadcn.com/) | Build the React interface from reusable components | Start with Sidebar, Sheet, Tabs, Checkbox, Dialog and Progress. Customize spacing and typography for study sessions. |
| [Motion for React](https://motion.dev/docs/react) | Best default for everyday interface animation | Animate the evidence pane and accordion height. Use [useReducedMotion](https://motion.dev/docs/react-use-reduced-motion) for accessibility. |
| [Rive](https://rive.app/) | Optional interactive illustrations | Later, build a study progress illustration that responds to quiz states. Keep it outside the reading area. |
| [LottieFiles](https://lottiefiles.com/) | Optional ready-made animated assets | Pick a small upload-complete or empty-library illustration from the [animation library](https://help.lottiefiles.com/what-lottiefiles-offers). Check the individual asset license before shipping. |

Use reference sites to study interaction patterns and create an original layout. Start with simple CSS for hover and focus. Add Motion where an element changes position or context. Defer illustration libraries until the study workflow is validated.

**First prototype deliverable** — Build two linked flows at desktop and mobile widths. One demonstrates a successful cited answer. The other shows an image-only slide and a transparent explanation of what the system could not read. Test both before expanding the feature list.
