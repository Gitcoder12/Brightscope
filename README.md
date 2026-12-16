# BrightScope

BrightScope is an open research discovery platform that helps users search across academic literature from multiple sources through a single interface.

**Live Demo:** https://gitcoder12.github.io/Brightscope/

---

## Overview

BrightScope queries multiple open academic sources and returns unified results in one place.

Instead of searching multiple databases separately, users can search once and explore research from a single interface.

Current data sources:

* OpenAlex
* Crossref

No API keys are required.

---

## Core Features

* Unified research search
* Multi-source aggregation
* Research paper discovery
* Author information
* Source attribution
* Deduplicated results
* Mobile-friendly interface
* GitHub Pages deployment

---

## Example

Search:

```text
graphene battery
```

Results:

* Research papers
* Author information
* Publication metadata
* Source attribution

---

## Quick Start

```bash
git clone https://github.com/Gitcoder12/Brightscope.git
cd Brightscope

python -m http.server 8000
```

Open:

```text
http://localhost:8000
```

---

## Roadmap

### V2 — Research Intelligence

* Top authors
* Top institutions
* Top topics
* Citation insights

### V3 — Research Analytics

* Trend detection
* Topic clustering
* Emerging research areas

### V4 — Patent Intelligence
 
* Patent search
* Inventor search
* Technology landscapes

### V5 — Innovation Engine

* Research gap detection
* Opportunity discovery
* Commercialization insights

---

## Technology Stack

* HTML
* CSS
* Vanilla JavaScript
* OpenAlex API
* Crossref API
* GitHub Pages

---

## Status

Current Version: **V1**

Active development.

---

## Goal

Make research discovery accessible to students, researchers, founders, inventors, and builders by providing a fast and open platform for exploring scientific knowledge.


---

## Validation status — 2026-12-16

- BrightScope is a browser-based research discovery demo using OpenAlex and Crossref; roadmap analytics and patent features are not shipped merely because they appear below.
- The inspected shared fetch helper returns HTTP error responses without checking `response.ok`; callers must handle non-2xx responses explicitly.
- The timeout currently covers the fetch request, not necessarily response-body parsing.
- No automated test suite or CI workflow was found in the inspected branch.
- Treat returned metadata as source-attributed discovery results, not a complete or authoritative literature index.

## Examples Used
- Discovering research on graphene batteries
- Aggregating the same paper from OpenAlex and Crossref
- Comparing publication metadata and author records

---

## Repository navigation

[Alphabetical file index](FILE_INDEX.md)
