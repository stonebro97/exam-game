"""Copy the canonical bank into a Pages build and validate stable question identities."""

import argparse
import hashlib
import json
from pathlib import Path

LEVEL_LIMITS = {"chinese-history": 13, "english": 4, "ces": 2, "korean": 2, "science": 13}


def load_index(path):
    questions = json.loads(path.read_bytes())
    if not isinstance(questions, list) or not questions:
        raise ValueError(f"{path}: expected a nonempty list of questions")

    index = {}
    for question in questions:
        if not isinstance(question, dict):
            raise ValueError(f"{path}: expected each question to be an object")
        question_id = question.get("id")
        subject = question.get("subject")
        level = question.get("level")
        if not isinstance(question_id, str) or not question_id or question_id in index:
            raise ValueError(f"{path}: missing or duplicate question ID {question_id!r}")
        if (not isinstance(subject, str) or subject not in LEVEL_LIMITS or type(level) is not int
                or not 1 <= level <= LEVEL_LIMITS[subject]):
            raise ValueError(f"{path}: {question_id} uses an unknown subject or chapter ({subject!r}, {level!r})")
        index[question_id] = (subject, level)
    return index


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--previous", type=Path)
    args = parser.parse_args()

    try:
        current = load_index(args.source)
        if args.previous:
            previous = load_index(args.previous)
            changed = [question_id for question_id, location in previous.items()
                       if current.get(question_id) != location]
            if changed:
                examples = ", ".join(changed[:10])
                raise ValueError(f"{len(changed)} existing IDs were deleted, renamed or moved: {examples}")

        bank = args.source.read_bytes()
        args.destination.parent.mkdir(parents=True, exist_ok=True)
        args.destination.write_bytes(bank)
        print(hashlib.sha256(bank).hexdigest())
    except (ValueError, OSError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
