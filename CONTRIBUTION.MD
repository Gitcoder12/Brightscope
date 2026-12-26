# Contributing to BrightScope

## Adding a New Data Source
1. Create a fetch function in a new `api/<your_source>.js` file using shared helpers from `api/core.js`
2. Return normalized results with `{ title, abstract, url, date, year, source, type, citations, authors }`
3. Register it in `js/core/search.js` (`DEFAULT_PROVIDERS`) and wire it into `index.html` if exposed in the UI
4. Add fixture-based unit tests in `tests/` covering success, empty results, timeouts, and HTTP errors
5. Update documentation with the new source and its provenance/rate-limit notes

## Standard Result Format
```json
{
  "title": "Paper or patent title",
  "abstract": "Brief description",
  "url": "https://source.url",
  "date": "2025-01-01",
  "year": 2025,
  "source": "Provider Name",
  "type": "paper",
  "citations": 0,
  "authors": "Author One, Author Two"
}
```
