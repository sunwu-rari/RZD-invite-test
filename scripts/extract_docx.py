from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

from docx import Document


ROOT = Path(__file__).resolve().parent.parent
SOURCE_DOCX = Path(r"C:\Users\Сан\Downloads\Otvety_k_ekzamenu_2026.docx")
OUTPUT_JSON = ROOT / "data" / "questions.json"
OUTPUT_JS = ROOT / "data" / "questions.js"

STOPWORDS = {
    "а",
    "без",
    "более",
    "бы",
    "бывает",
    "быть",
    "в",
    "вагон",
    "вагона",
    "вагоне",
    "вагонов",
    "вагоны",
    "все",
    "всех",
    "внутри",
    "во",
    "вот",
    "вы",
    "где",
    "для",
    "до",
    "должен",
    "должны",
    "его",
    "ее",
    "если",
    "есть",
    "же",
    "за",
    "из",
    "или",
    "их",
    "к",
    "как",
    "какие",
    "какой",
    "когда",
    "которого",
    "которые",
    "который",
    "ли",
    "места",
    "место",
    "может",
    "на",
    "над",
    "не",
    "него",
    "нее",
    "но",
    "нужно",
    "о",
    "об",
    "обязан",
    "обязаны",
    "один",
    "она",
    "они",
    "оно",
    "от",
    "по",
    "под",
    "при",
    "про",
    "с",
    "со",
    "так",
    "также",
    "такой",
    "там",
    "то",
    "того",
    "только",
    "у",
    "уже",
    "что",
    "это",
    "этого",
    "этой",
}


def clean_text(text: str) -> str:
    text = text.replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def split_blocks(doc: Document) -> list[list[str]]:
    blocks: list[list[str]] = []
    current: list[str] = []

    for para in doc.paragraphs:
        text = clean_text(para.text)
        if not text:
            if current:
                blocks.append(current)
                current = []
            continue
        current.append(text)

    if current:
        blocks.append(current)

    return blocks


def extract_section_titles(doc: Document) -> set[str]:
    titles: set[str] = set()
    for para in doc.paragraphs:
        text = clean_text(para.text)
        if not text:
            continue
        if para.style.name != "Normal":
            continue
        if len(text) > 80 or text.endswith((".", ":", ";", "?")) or text.isupper():
            continue
        titles.add(text)
    return titles


def is_section_title(block: list[str], section_titles: set[str]) -> bool:
    if len(block) != 1:
        return False
    return block[0] in section_titles


def is_continuation_block(first_line: str) -> bool:
    if re.match(r"^[\-–]", first_line):
        return True
    if re.match(r"^\d+[\)\.\-]", first_line):
        return True
    if first_line.isupper():
        return True
    if len(first_line) < 40 and first_line.endswith(":"):
        return True
    return False


def format_answer(lines: list[str]) -> str:
    parts: list[str] = []
    for line in lines:
        if not parts:
            parts.append(line)
            continue

        prev = parts[-1]
        if prev.endswith((":", ";")):
            parts.append("\n" + line)
        elif re.match(r"^[\-–]|^\d+[\)\.\-]", line):
            parts.append("\n" + line)
        else:
            parts.append(" " + line)

    text = "".join(parts).strip()
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text


def summarize_answer(answer: str) -> str:
    plain = answer.replace("\n", " ")
    sentences = re.split(r"(?<=[.!?])\s+", plain)
    summary = " ".join(sentences[:2]).strip()
    if len(summary) > 180:
        summary = summary[:177].rstrip(" ,;:") + "..."
    return summary


def build_keywords(question: str, answer: str) -> list[str]:
    tokens = re.findall(r"[А-Яа-яA-Za-zЁё0-9-]{4,}", f"{question} {answer}".lower())
    filtered = [
        token
        for token in tokens
        if token not in STOPWORDS and not token.isdigit() and len(token) > 3
    ]
    counts = Counter(filtered)
    keywords = [word for word, _ in counts.most_common(10)]
    return keywords


def build_cards(blocks: list[list[str]], section_titles: set[str]) -> list[dict]:
    cards: list[dict] = []
    current_section = "Общие вопросы"

    for block in blocks:
        if len(block) > 1 and block[0] in section_titles:
            current_section = block[0]
            block = block[1:]
            if not block:
                continue

        if is_section_title(block, section_titles):
            current_section = block[0]
            continue

        first_line = block[0]
        if cards and is_continuation_block(first_line):
            addition = format_answer(block)
            cards[-1]["answer"] = f"{cards[-1]['answer']}\n\n{addition}".strip()
            continue

        question = first_line.rstrip(".:; ")
        answer_lines = block[1:] or ["Ответ в конспекте не выделен отдельным абзацем."]
        answer = format_answer(answer_lines)
        cards.append(
            {
                "id": f"q{len(cards) + 1:03d}",
                "section": current_section,
                "question": question,
                "answer": answer,
            }
        )

    for card in cards:
        card["summary"] = summarize_answer(card["answer"])
        card["keywords"] = build_keywords(card["question"], card["answer"])

    return cards


def main() -> None:
    doc = Document(SOURCE_DOCX)
    blocks = split_blocks(doc)
    section_titles = extract_section_titles(doc)
    cards = build_cards(blocks, section_titles)
    payload = {
        "source": str(SOURCE_DOCX),
        "totalQuestions": len(cards),
        "sections": sorted({card["section"] for card in cards}),
        "cards": cards,
    }

    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    OUTPUT_JS.write_text(
        "window.EXAM_DATA = " + json.dumps(payload, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )

    print(f"Saved {len(cards)} cards to {OUTPUT_JSON} and {OUTPUT_JS}")


if __name__ == "__main__":
    main()
